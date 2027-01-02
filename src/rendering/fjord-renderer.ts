import {consistCentre} from './consist-placement.js';
import {TunnelView,type TunnelStatus,type TunnelVehicle,type TunnelViewDiagnostics} from './tunnel-view.js';
import {followLift,type TunnelViewMode} from './tunnel-cover.js';
import {generateRegionalScenery} from './regional-placement.js';
import {emptySettlementNavigation} from '../world/settlement-navigation.js';
import {streetSurface,settlementEra,stationAssetFor,stationConstructionYear} from '../world/settlement-era.js';
import {readBuildingAccess,type BuildingAccess} from './building-access.js';
import type {SettlementAccess} from '../world/settlement-access.js';
import {createStationForecourt} from './station-forecourt.js';
import type {StationAccessPreview} from '../application/station-access-preview.js';
import {createStationPlatform,STATION_MODEL_OFFSET_M,STATION_PLATFORM_EDGE_M,STATION_PLATFORM_WIDTH_M} from './station-platform.js';
import {followTarget} from './follow-target.js';
import {createVillageRoads,streetEra} from './settlement-roads.js';
import {currentYear} from '../simulation/calendar.js';
import {setTerrainPortalOpenings} from './terrain-material.js';
import * as THREE from 'three';
import type {EngineeringInterval} from '../rail/planner.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameState,MotionState,Vec3 } from '../domain/model.js';
import type { MapOverlay,WorldRenderer,WorldSelection } from '../application/ports.js';
import type { GridTerrain } from '../world/terrain.js';
import {EngineeredTerrain,ENGINEERED_PATCH_CELL_M} from '../world/engineered-terrain.js';
import type { BiomeDefinition } from '../world/profiles.js';
import { SeededRandom } from '../world/random.js';
import { shorelineX } from '../world/fjord-study.js';
import { compileGraph } from '../rail/graph.js';
import { motionPosition } from '../simulation/motion.js';
import { disposeTerrainGeometry,setTerrainMaterial,terrainCellRange,terrainMesh,updateTerrainDraw } from './terrain-mesh.js';
import { createElectrification,createTrack } from './track-mesh.js';
import { turnoutLayout } from './turnout-layout.js';
import { createBufferStop,createLevelCrossings,createSignals,createTrackTwoFurniture,createTurnouts } from './turnout-mesh.js';
import { crossingCandidates,type CrossingCandidate } from '../world/level-crossings.js';
import {timed} from '../application/startup-timing.js';
import type {TownPlot} from './town/plots.js';
import type {SessionProgress} from '../application/session-host.js';
import { createDetailedTrackMaterials,createTrackMaterials,detailedTrack } from './realism/track-material.js';
import { sampleDistance,type TrackGeometry } from '../rail/geometry.js';
import { vehicleDefinition } from '../content/vehicles.js';
import { stationDefinition } from '../content/stations.js';
import { industryName } from '../content/industries.js';
import {generateNorwayScenery,type SceneryCategory} from './scenery-placement.js';
import type {CampaignContent} from '../content/registry.js';
import type {StationSite} from '../rail/station-layout.js';
import {BRIDGE_MODULE_LENGTH_M,deriveInfrastructurePlacements} from './infrastructure-placement.js';
import {waterSurfacePositions} from './water-surface.js';
import {graphicsPresets,defaultGraphicsPreset,type GraphicsQuality} from './graphics-quality.js';
import {EventLayer} from './events/event-layer.js';
import {RealismPipeline,markUiLayer,type RealismDiagnostics} from './realism/realism-pipeline.js';
import {sunOffsetFor} from './realism/atmosphere.js';
import {createWaterMaterial} from './realism/water-material.js';
import {WorksRenderer,type WorksDiagnostics} from './works/works-renderer.js';
import {TownScene} from './town/town-scene.js';
import {TrafficRenderer} from './traffic/traffic-renderer.js';
import {SiteLibrary} from './town/sites.js';
import type {FastForwardOptions} from './town/town-state.js';
import {townPlotPlan,TRACK_CLEARANCE_M} from './town/plots.js';

/** `calls` and `triangles` cover the view and its shadow maps, as they did before the reflection and post passes existed. Those passes, and the view without shadows, are listed under `realism`; `frameCalls` and `frameTriangles` are the sum of everything drawn. */
export interface RenderStats { calls:number;triangles:number;frameCalls:number;frameTriangles:number;terrainTriangles:number;terrainPatchTriangles:number;geometries:number;textures:number;trees:number;detailedTrees:number;simplifiedTrees:number;buildings:number;trains:number;lod:number;terrainErrorM:number;terrainPatchCells:number;bridgeModules:number;bridgeAbutments:number;tunnelPortals:number;retainingWalls:number;contextLost:boolean;tunnelView:TunnelViewDiagnostics;realism:RealismDiagnostics;works:WorksDiagnostics }
export interface AssetReport { name:string;lod:number;sizeM:number[];normalsFinite:boolean;materials:number;triangles:number }
interface PackAsset {id:string;kind:'vehicle'|'station'|'building'|'vegetation'|'rock'|'infrastructure';lods:{path:string}[]}
interface PackTexture {id:string;path:string;role:'baseColor'|'normal'|'roughness';colorSpace:'srgb'|'linear'}
interface PackBinding {materialPrefix:string;map:string;normalMap:string;roughnessMap:string;repeat:[number,number]}
interface PackManifest {version:number;campaignId:string;assets:PackAsset[];textures?:PackTexture[];materialBindings?:PackBinding[]}
export class FjordRenderer implements WorldRenderer {
  readonly scene=new THREE.Scene();
  readonly camera=new THREE.PerspectiveCamera(42,1,.5,50000);
  readonly renderer:THREE.WebGLRenderer;
  readonly controls:OrbitControls;
  landscape:THREE.Mesh;
  readonly assets:AssetReport[]=[];
  readonly labels:{name:string;position:Vec3;selection:WorldSelection}[];
  readonly terrain:GridTerrain;
  readonly profile:BiomeDefinition;
  private geometry:ReturnType<typeof compileGraph>;
  private railwayRevision:number;
  private terrainRevision:number;
  private railwaySignature:string;
  private syncSignals:(state:Readonly<GameState>)=>void=()=>{};
  private stationExtras=new THREE.Group();
  /** The railway revision the streets and paths were last derived for. */
  private settlementRevision=-1;
  /** The graphics tier the turnout timbers were built for; a change rebuilds the track. */
  private turnoutsDetailed=false;
  private electrificationSignature:string;
  private trackGroup=new THREE.Group();
  private assetLevels=new Map<string,THREE.Object3D[]>();
  private assetLibrary=new THREE.Group();
  private trainModels=new Map<string,{group:THREE.Group;cars:THREE.LOD[];assetIds:string[];signature:string}>();
  private stationModels=new Map<string,THREE.LOD>();
  private infrastructureModels=new THREE.Group();
  private modelState:Readonly<GameState>;
  private water:THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial>;
  private shoreContact:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
  private waterfall:THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial>;
  private trees:THREE.Group;
  private buildings=new THREE.Group();
  private buildingAccess=new Map<string,BuildingAccess>();
  private settlementPaths:SettlementAccess={paths:[],access:{},hubs:{},forecourts:[],navigation:emptySettlementNavigation(),crossingCandidates:[]};
  settlementPresentation():{era:string;stationAsset:string|null;platforms:string[];streets:string[];stationAssets:string[]} {
    const platforms:string[]=[],streets:string[]=[];this.trackGroup.traverse(o=>{if(o instanceof THREE.Mesh&&o.name==='platform-slab')platforms.push((o.material as THREE.Material[])[2]!.name);});this.buildings.traverse(o=>{if(o.name.startsWith('village-road-'))streets.push(o.name);});return {era:this.platformEra,stationAsset:this.content.presentation.assetRoles.station??null,platforms,streets,stationAssets:[...this.stationModels.values()].filter(m=>m.visible).map(m=>m.userData.assetId as string)};
  }
  settlementAccess():SettlementAccess {return structuredClone(this.settlementPaths);}
  /** Where a level crossing would reopen a street, and how many doors of each town the railway cuts off today. */
  levelCrossingFacts():{candidates:CrossingCandidate[];blocked:Record<string,number>;revision:number} {
    const blocked:Record<string,number>={};for(const [id,status] of Object.entries(this.settlementPaths.access))if(status==='blocked'){const entrance=this.settlementPaths.navigation.entrances[id],town=entrance&&entrance.kind!=='station'?entrance.townId:null;if(town)blocked[town]=(blocked[town]??0)+1;}
    return {candidates:structuredClone(this.settlementPaths.crossingCandidates),blocked,revision:this.settlementRevision};
  }
  /** Level crossings a planned line would need: the places where it meets today's streets. */
  plannedLevelCrossings(state:Readonly<GameState>,planned:readonly TrackGeometry[]):number {
    if(!planned.length)return 0;const streets=[...this.settlementPaths.paths,...this.settlementPaths.islands??[]].filter(path=>path.role!==undefined&&path.role!=='footpath'||path.kind==='street');
    const geometry=new Map(planned.map((track,index)=>[`edge:${900_000_000+index}` as const,track])),trial={...state,railway:{...state.railway,edges:[...state.railway.edges]},operations:{...state.operations,infrastructure:{}}} as unknown as Readonly<GameState>;
    return crossingCandidates(trial,geometry,streets,true).length;
  }
  buildingAccessCatalogue():[string,BuildingAccess][] {return structuredClone([...this.buildingAccess]);}
  stationAccess(id:string):string {return this.settlementPaths.access[id]??'remote';}
  private preview:THREE.Object3D|null=null;
  private marker:THREE.Object3D|null=null;
  private portHandles:THREE.Object3D|null=null;
  private selectionMarker:THREE.Object3D|null=null;
  private selection:WorldSelection|null=null;
  private inspectionModel:THREE.LOD|null=null;
  private inspectionAssetId='';
  private readonly sun:THREE.DirectionalLight;
  private readonly sunOffset:THREE.Vector3;
  private detailedTreeCount=0;
  private simplifiedTreeCount=0;
  private overlay=new THREE.Group();
  private overlayKind:MapOverlay='none';
  private readonly events:EventLayer;
  private overlaySignature='';
  private trainPosition=new THREE.Vector3();
  private follow=false;
  /** Height the follow camera currently holds above its chosen angle to clear the mountain. */
  private followLiftM=0;
  /** Trains and tunnels seen through the rock; see tunnel-view.ts. */
  private readonly tunnelView=new TunnelView(this.scene,this.assetLevels);
  private followedTrainId:string|undefined;
  private treeCount=0;
  private buildingCount=0;
  private structureCounts={bridgeModules:0,bridgeAbutments:0,tunnelPortals:0,retainingWalls:0};
  private terrainErrorM=0;
  private stressTrains:THREE.InstancedMesh|null=null;
  private stressTrack:THREE.LineSegments|null=null;
  private stressCount=1;
  private readonly onResize=()=>this.resize();
  private readonly keys=new Set<string>();
  private readonly keyDown=(event:KeyboardEvent)=>{if(event.target instanceof HTMLInputElement||document.querySelector('dialog[open]'))return;this.keys.add(event.code);};
  private readonly keyUp=(event:KeyboardEvent)=>this.keys.delete(event.code);
  private readonly clearKeys=()=>this.keys.clear();
  private readonly controlStart=()=>{this.follow=false;};

  private readonly ownsRenderer:boolean;
  private terrainSurfaceMaterial:THREE.Material;
  private terrainBlockoutMaterial:THREE.MeshStandardMaterial|null=null;
  /** Every realism technique is reached through this facade; see realism/realism-pipeline.ts. */
  private readonly realism:RealismPipeline;
  /** Production sites with moving machinery, stock piles and smoke; see works/works-renderer.ts. */
  private readonly works:WorksRenderer;
  /** Houses, construction sites and town growth; see town/town-scene.ts. */
  private readonly town:TownScene;
  /** Street vehicles and trams, scenery only; see traffic/traffic-renderer.ts. */
  private readonly traffic:TrafficRenderer;
  constructor(private readonly canvas:HTMLCanvasElement,terrain:GridTerrain,state:GameState,private readonly content:CampaignContent,sharedRenderer?:THREE.WebGLRenderer,quality:GraphicsQuality=graphicsPresets[defaultGraphicsPreset],private readonly packs:PackLibrary=new PackLibrary()) {
    this.terrain=terrain;this.profile=content.presentation.biome;this.modelState=state;this.geometry=compileGraph(state.railway);this.railwayRevision=state.railway.revision;this.terrainRevision=state.operations.terrain.revision;this.railwaySignature=railwayKey(state);this.electrificationSignature=this.electrificationKey(state);
    this.ownsRenderer=sharedRenderer===undefined;this.renderer=sharedRenderer??createWebGLRenderer(canvas);configureWebGLRenderer(this.renderer);
    const scale=terrainSize(terrain)/4000;this.scene.background=new THREE.Color(this.profile.palette.haze);this.scene.fog=new THREE.FogExp2(this.profile.palette.haze,.00018/scale);
    this.sunOffset=sunOffsetFor(content.presentation,this.profile,scale);this.sun=new THREE.DirectionalLight(this.profile.lighting.sunColor,this.profile.lighting.sunIntensity);this.sun.position.copy(this.sunOffset);this.sun.target.position.set(terrain.widthM*.45,0,terrain.depthM*.45);this.sun.castShadow=true;
    const shadowRadius=terrain.widthM>4000?700:360;this.sun.shadow.mapSize.set(2048,2048);this.sun.shadow.camera.left=-shadowRadius;this.sun.shadow.camera.right=shadowRadius;this.sun.shadow.camera.top=shadowRadius;this.sun.shadow.camera.bottom=-shadowRadius;this.sun.shadow.camera.near=100;this.sun.shadow.camera.far=this.sunOffset.length()+shadowRadius*2;this.sun.shadow.normalBias=1.2;
    this.scene.add(this.sun,this.sun.target,new THREE.HemisphereLight(this.profile.lighting.skyColor,this.profile.lighting.groundColor,2.1));
    this.realism=timed('scene: realism pipeline',()=>new RealismPipeline({renderer:this.renderer,scene:this.scene,camera:this.camera,sun:this.sun,terrain,profile:this.profile,content,landscape:()=>this.landscape,water:()=>this.water,controlsTarget:()=>this.controls.target},quality));
    const scenery=content.presentation.proceduralScenery;this.works=timed('scene: works plan',()=>new WorksRenderer({scene:this.scene,camera:this.camera,terrain,shared:this.realism.shared,region:scenery==='norway-fallback'?'norway':scenery==='rhine'||scenery==='tyne'?scenery:null,assetLevels:this.assetLevels,controlsTarget:()=>this.controls.target,groundColor:this.profile.palette.lowland,soilColor:this.profile.surface?.soil??'#6b6150'}));
    this.events=new EventLayer({scene:this.scene,terrain,shared:this.realism.shared,assetLevels:this.assetLevels,tracks:()=>this.geometry,trainPosition:id=>{const train=this.modelState.trains.find(item=>item.id===id);try{return train?motionPosition(train.motion,this.geometry):null;}catch{return null;}},smoke:emitters=>this.works.setExtraEmitters(emitters),workTime:()=>this.works.workTime});
    this.town=timed('scene: town plots',()=>new TownScene({terrain,scene:this.scene,camera:this.camera,southwest:content.presentation.proceduralScenery==='southwest-study',time:this.realism.shared.uniforms.rfTime,instanced:(id,lod,capacity)=>this.assetLevels.get(id)?.[lod]?this.instancedAsset(id,lod,Array.from({length:capacity},()=>new THREE.Matrix4())):null,hasAsset:id=>this.assetLevels.has(id),doors:()=>this.buildingAccess,assetHeight:id=>this.assets.find(asset=>asset.name===id&&asset.lod===0)?.sizeM[1]??9,skip:plot=>this.works.replaces(plot),workGrounds:()=>this.works.groundPlots()},state));
    this.traffic=new TrafficRenderer({scene:this.scene,camera:this.camera,terrain,shared:this.realism.shared,assetLevels:this.assetLevels,controlsTarget:()=>this.controls.target,southwest:content.presentation.proceduralScenery==='southwest-study',tracks:()=>this.geometry});
    this.landscape=timed('scene: terrain mesh',()=>terrainMesh(terrain,this.profile,this.realism.shared));this.terrainSurfaceMaterial=this.landscape.material as THREE.Material;this.scene.add(this.landscape);
    this.water=timed('scene: water',()=>this.createWater());this.water.visible=terrain.waterLevelM!==null;this.scene.add(this.water);
    this.shoreContact=timed('scene: water',()=>this.createShoreContact());this.scene.add(this.shoreContact);
    this.waterfall=timed('scene: water',()=>this.createWaterfall());this.waterfall.visible=content.worldGenerator.landforms.waterfall!==null;this.scene.add(this.waterfall);
    timed('scene: tracks',()=>this.rebuildTracks(state));
    this.trees=content.presentation.proceduralScenery==='norway-fallback'?timed('scene: fallback forest',()=>this.createForest(this.profile.vegetation.density)):new THREE.Group();this.scene.add(this.trees);
    timed('scene: fallback buildings',()=>{if(content.presentation.proceduralScenery==='southwest-study')this.createSouthwestBuildings(state,180);else if(content.presentation.proceduralScenery==='norway-fallback')this.createBuildings(state,terrain.widthM>4000?360:90);});this.scene.add(this.buildings);this.assetLibrary.visible=false;this.scene.add(this.assetLibrary);
    timed('scene: infrastructure',()=>this.rebuildAuthoredInfrastructure(state));
    this.labels=[
      ...state.towns.map(town=>({name:town.name,position:town.position,selection:{kind:'town' as const,id:town.id}})),
      ...state.industries.map(industry=>({name:industryName(industry.definitionId),position:industry.position,selection:{kind:'industry' as const,id:industry.id}}))
    ];
    this.scene.add(markUiLayer(this.overlay));
    this.controls=new OrbitControls(this.camera,canvas);this.controls.enableDamping=true;this.controls.dampingFactor=.075;
    this.controls.minDistance=18;this.controls.maxDistance=terrainSize(terrain)*1.45;this.controls.maxPolarAngle=Math.PI*.475;this.controls.minPolarAngle=.15;this.controls.screenSpacePanning=false;
    this.controls.addEventListener('start',this.controlStart);
    this.entry();this.resize();window.addEventListener('resize',this.onResize);
    window.addEventListener('keydown',this.keyDown);window.addEventListener('keyup',this.keyUp);window.addEventListener('blur',this.clearKeys);
    timed('scene: verify terrain',()=>this.verifyTerrain());
    timed('scene: realism ready',()=>{this.realism.sceneReady();this.realism.worldChanged(state,this.settlementPaths);});
  }
  async loadAssets(progress?:SessionProgress):Promise<void> {
    const assetManifestUrl=this.content.presentation.assetManifestUrl;if(assetManifestUrl===null)return;
    const fetchStarted=performance.now(),pack=await this.packs.load(assetManifestUrl,this.content.presentation.id),manifest=pack.manifest;
    if(manifest.version!==1||manifest.campaignId!==this.modelState.campaignId||!Array.isArray(manifest.assets))throw new Error(`${this.content.presentation.id} asset manifest is incompatible`);
    const textures=pack.textures,stationTextures=new Map<string,THREE.Texture>(),loadedAssets=pack.assets.map(({asset,scenes})=>({asset,loaded:scenes.map(scene=>({scene:freshCopy(scene)}))}));
    timed('assets: fetch and decode',()=>{},fetchStarted);const prepareStarted=performance.now();
    for(const {asset,loaded} of loadedAssets) {
      if(asset.lods.length!==2)throw new Error(`Asset ${asset.id} is missing an LOD`);
      const levels:THREE.Object3D[]=[];
      for(let lod=0;lod<loaded.length;lod++) {
        const group=loaded[lod]!.scene;group.updateMatrixWorld(true);if(SiteLibrary.wants(asset.id))this.town.library.capture(asset.id,lod,group);if(lod===0){const access=readBuildingAccess(group);if(access)this.buildingAccess.set(asset.id,access);}const dimensions=new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());let normalsFinite=true,triangles=0;const materials=new Set<THREE.Material>();
        group.traverse(object=>{if(object instanceof THREE.Mesh){object.castShadow=true;object.receiveShadow=true;const normal=object.geometry.getAttribute('normal');if(!normal)normalsFinite=false;else for(let index=0;index<normal.count;index++)if(!Number.isFinite(normal.getX(index)+normal.getY(index)+normal.getZ(index)))normalsFinite=false;triangles+=(object.geometry.index?.count??object.geometry.getAttribute('position').count)/3;for(const material of Array.isArray(object.material)?object.material:[object.material]){const binding=(manifest.materialBindings??[]).find(item=>material.name.startsWith(item.materialPrefix));if(binding&&material instanceof THREE.MeshStandardMaterial){material.map=textures.get(binding.map)??null;material.normalMap=textures.get(binding.normalMap)??null;material.roughnessMap=textures.get(binding.roughnessMap)??null;material.normalScale.set(.22,.22);for(const texture of [material.map,material.normalMap,material.roughnessMap])texture?.repeat.set(...binding.repeat);material.needsUpdate=true;}if(asset.kind==='station'&&material instanceof THREE.MeshStandardMaterial)for(const slot of ['map','normalMap','roughnessMap'] as const){const texture=material[slot];if(!texture)continue;const key=asset.id+':'+material.name+':'+slot,cached=stationTextures.get(key);if(cached){material[slot]=cached;if(cached!==texture)texture.dispose();}else stationTextures.set(key,texture);}for(const value of Object.values(material))if(value instanceof THREE.Texture){value.userData.assetLibrary=true;value.anisotropy=Math.min(4,this.renderer.capabilities.getMaxAnisotropy());}materials.add(material);}}});
        if(!normalsFinite)throw new Error(`Asset ${asset.id} has invalid normals`);this.assets.push({name:asset.id,lod,sizeM:dimensions.toArray(),normalsFinite,materials:materials.size,triangles});this.realism.prepareAsset(group,asset.id,asset.kind,lod);this.works.registerAsset(asset.id,lod,group);const optimized=this.optimizedAssetLevel(group,asset.id);levels.push(optimized);this.assetLibrary.add(optimized);disposeObject(group);
      }
      if(asset.kind==='vehicle') {const front=levels[0]!.getObjectByName('forward_probe')?.getWorldPosition(new THREE.Vector3()),up=levels[0]!.getObjectByName('up_probe')?.getWorldPosition(new THREE.Vector3());if(!front||!up||front.z>=0||Math.abs(up.y-2)>.001)throw new Error(`Asset ${asset.id} has invalid runtime axes`);}
      this.assetLevels.set(asset.id,levels);
    }
    timed('assets: prepare models',()=>{},prepareStarted);await progress?.('scenery');
    timed('assets: scenery, towns, streets',()=>this.replaceAuthoredScenery(this.modelState));timed('assets: infrastructure',()=>this.rebuildAuthoredInfrastructure(this.modelState));timed('assets: trains and stations',()=>{this.syncTrainModels(this.modelState);this.syncStationModels(this.modelState);});
  }
  private optimizedAssetLevel(source:THREE.Object3D,id:string):THREE.Group {
    source.updateMatrixWorld(true);const result=new THREE.Group(),batches=new Map<string,{material:THREE.Material;geometries:THREE.BufferGeometry[]}>(),markers=new Set(['coupler_front','coupler_rear','forward_probe','up_probe','platform_origin','track_side','ground_origin','footprint_nw','footprint_se','span_start','span_end','track_center']);
    source.traverse(object=>{if(object instanceof THREE.Mesh){if(id===this.content.presentation.assetRoles.station&&object.name==='RF_Station_Platform')return;const materials=Array.isArray(object.material)?object.material:[object.material];if(materials.length!==1)throw new Error(`Asset ${id} has unsupported multi-material geometry`);const material=materials[0]!,batch=batches.get(material.uuid)??{material,geometries:[] as THREE.BufferGeometry[]},geometry=object.geometry.clone();geometry.applyMatrix4(object.matrixWorld);batch.geometries.push(geometry);batches.set(material.uuid,batch);}else if(markers.has(object.name)){const marker=new THREE.Object3D();marker.name=object.name;marker.position.copy(object.getWorldPosition(new THREE.Vector3()));result.add(marker);}});
    for(const batch of batches.values()){const geometry=mergeGeometries(batch.geometries,false);batch.geometries.forEach(value=>value.dispose());if(!geometry)throw new Error(`Asset ${id} contains incompatible geometry attributes`);const mesh=new THREE.Mesh(geometry,batch.material.clone());mesh.castShadow=true;mesh.receiveShadow=true;result.add(mesh);}return result;
  }
  private cloneLod(id:string,distance=180):THREE.LOD {const levels=this.assetLevels.get(id);if(!levels)throw new Error(`Missing runtime asset: ${id}`);const lod=new THREE.LOD();levels.forEach((level,index)=>{const clone=level.clone(true);clone.traverse(object=>{if(object instanceof THREE.Mesh){object.geometry=object.geometry.clone();object.material=Array.isArray(object.material)?object.material.map(material=>material.clone()):object.material.clone();}});lod.addLevel(clone,index===0?0:distance,.15);});return lod;}
  private syncTrainModels(state:Readonly<GameState>):void {if(this.assetLevels.size===0)return;for(const model of this.trainModels.values())model.group.visible=false;for(const train of state.trains){const assetIds=[train.locomotiveId,...train.vehicleIds],signature=assetIds.join('|'),existing=this.trainModels.get(train.id);if(existing&&existing.signature!==signature){this.scene.remove(existing.group);this.trainModels.delete(train.id);}if(!this.trainModels.has(train.id)){const group=new THREE.Group(),cars=assetIds.map(id=>this.cloneLod(id));group.userData.selection={kind:'train',id:train.id} satisfies WorldSelection;for(const car of cars)group.add(car);this.scene.add(group);this.trainModels.set(train.id,{group,cars,assetIds,signature});}this.trainModels.get(train.id)!.group.visible=true;}}
  /** Track that continues straight past either end of a path: the other half of a platform track, or nothing at a railhead. */
  private pathRunout(motion:MotionState,end:boolean):number {
    const traversal=motion.path[end?motion.path.length-1:0];if(!traversal)return 0;const edge=this.modelState.railway.edges.find(candidate=>candidate.id===traversal.edgeId);if(!edge)return 0;
    const node=end===traversal.reverse?edge.from:edge.to;let runout=0;
    for(const other of this.modelState.railway.edges)if(other.id!==edge.id&&(other.from===node||other.to===node))runout=Math.max(runout,this.geometry.get(other.id)?.lengthM??0);
    return runout;
  }
  /** Places a consist of the given length around the train's motion position and returns a sampler for signed offsets
   * from the consist centre. The centre is the simulated stop point, so a standing train straddles the platform.
   * Where the track ends the whole consist shifts back onto it instead of telescoping into one point. */
  private consistSampler(motion:MotionState,consistLengthM:number):{centreM:number;pointAt(chainageM:number):Vec3;at(offsetM:number):{position:Vec3;ahead:Vec3}} {
    const lengths=motion.path.map(leg=>this.geometry.get(leg.edgeId)!.lengthM),total=lengths.reduce((sum,length)=>sum+length,0),half=consistLengthM/2;let origin=motion.distanceM;for(let leg=0;leg<motion.leg;leg++)origin+=lengths[leg]!;
    const centre=consistCentre(origin,total,consistLengthM,origin-half<0?this.pathRunout(motion,false):0,origin+half>total?this.pathRunout(motion,true):0);
    const onPath=(distance:number):Vec3=>{let leg=0,s=Math.min(Math.max(distance,0),total);while(leg<lengths.length-1&&s>lengths[leg]!){s-=lengths[leg]!;leg++;}const traversal=motion.path[leg]!,geometry=this.geometry.get(traversal.edgeId)!,clamped=Math.min(s,geometry.lengthM);return sampleDistance(geometry,traversal.reverse?geometry.lengthM-clamped:clamped);};
    const sample=(distance:number):Vec3=>{if(distance>=0&&distance<=total)return onPath(distance);const step=Math.min(1,total),end=distance<0?onPath(0):onPath(total),inner=distance<0?onPath(step):onPath(total-step),span=Math.hypot(end.x-inner.x,end.y-inner.y,end.z-inner.z)||1,beyond=distance<0?-distance:distance-total;return {x:end.x+(end.x-inner.x)/span*beyond,y:end.y+(end.y-inner.y)/span*beyond,z:end.z+(end.z-inner.z)/span*beyond};};
    return {centreM:centre,pointAt:sample,at:offsetM=>({position:sample(centre+offsetM),ahead:sample(centre+offsetM+.25)})};
  }
  private updateTrainModels(state:Readonly<GameState>):void {this.syncTrainModels(state);this.tunnelView.beginFrame();for(const train of state.trains){const model=this.trainModels.get(train.id);if(!model)continue;const locomotiveLength=vehicleDefinition(train.locomotiveId)?.lengthM??15.2,consistLength=train.vehicleIds.reduce((sum,id)=>sum+(vehicleDefinition(id)?.lengthM??12)+.6,locomotiveLength),lead=consistLength/2-locomotiveLength/2,consist=this.consistSampler(train.motion,consistLength),vehicles:TunnelVehicle[]=[];let offset=0,previousLength=locomotiveLength;for(let index=0;index<model.cars.length;index++){if(index>0){const length=vehicleDefinition(train.vehicleIds[index-1]!)?.lengthM??12;offset+=previousLength/2+length/2+.6;previousLength=length;}const {position,ahead}=consist.at(lead-offset),car=model.cars[index]!;car.position.set(position.x,position.y+.12,position.z);car.rotation.y=Math.atan2(-(ahead.x-position.x),-(ahead.z-position.z));vehicles.push({object:car,assetId:model.assetIds[index]!,offsetM:lead-offset,lengthM:previousLength});}model.group.visible=this.inspectionModel===null;if(this.tunnelView.active)this.tunnelView.addTrain({id:train.id,path:train.motion.path,centreM:consist.centreM,lengthM:consistLength,vehicles,pointAt:consist.pointAt},this.follow&&train.id===this.followedTrainId);}}
  private instancedAsset(id:string,lod:number,placements:THREE.Matrix4[],castShadow=lod===0):THREE.Group {
    const source=this.assetLevels.get(id)?.[lod];if(!source)throw new Error(`Missing instanced asset: ${id}`);source.updateMatrixWorld(true);const group=new THREE.Group(),batches=new Map<string,{material:THREE.Material;geometries:THREE.BufferGeometry[]}>();
    source.traverse(object=>{if(!(object instanceof THREE.Mesh))return;const materials=Array.isArray(object.material)?object.material:[object.material];if(materials.length!==1)throw new Error(`Instanced asset ${id} has unsupported multi-material geometry`);const material=materials[0]!,batch=batches.get(material.uuid)??{material,geometries:[] as THREE.BufferGeometry[]},geometry=object.geometry.clone();geometry.applyMatrix4(object.matrixWorld);batch.geometries.push(geometry);batches.set(material.uuid,batch);});
    for(const batch of batches.values()){const geometry=mergeGeometries(batch.geometries,false);batch.geometries.forEach(value=>value.dispose());if(!geometry)throw new Error(`Instanced asset ${id} contains incompatible geometry attributes`);const instances=new THREE.InstancedMesh(geometry,batch.material.clone(),placements.length);placements.forEach((placement,index)=>instances.setMatrixAt(index,placement));instances.castShadow=castShadow;instances.receiveShadow=true;instances.computeBoundingSphere();group.add(instances);}return group;
  }
  private authoredForest(count:number):THREE.Group {
    const random=new SeededRandom(708),placements:THREE.Matrix4[]=[],dummy=new THREE.Object3D();
    for(let tries=0;placements.length<count&&tries<count*30;tries++) {const x=random.next()*this.terrain.widthM,z=random.next()*this.terrain.depthM,y=this.terrain.sample(x,z).elevationM,corridor=this.corridorX(z);if(y<10||y>this.profile.vegetation.treelineM||Math.abs(x-corridor)<24||Math.abs(z-6100)<24)continue;const scale=.72+random.next()*.62;dummy.position.set(x,y,z);dummy.rotation.set(0,random.next()*Math.PI*2,0);dummy.scale.setScalar(scale);dummy.updateMatrix();placements.push(dummy.matrix.clone());}
    this.treeCount=placements.length;return this.instancedAsset('norway-spruce',1,placements);
  }
  private authoredScenery(state:Readonly<GameState>):THREE.Group {
    const source=(this.content.presentation.proceduralScenery==='norway-fallback'?generateNorwayScenery(this.terrain,state):generateRegionalScenery(this.terrain,state)).filter(record=>!this.works.covers(record.x,record.z,record.category==='tree'?5:record.category==='rock'?3:1.5)),dummy=new THREE.Object3D(),records=source.map(record=>{dummy.position.set(record.x,record.y,record.z);dummy.rotation.set(0,record.rotationY,0);dummy.scale.setScalar(record.scale);dummy.updateMatrix();return {...record,matrix:dummy.matrix.clone(),detail:1 as 0|1};});
    const group=new THREE.Group(),capacities=new Map<string,number>();for(const record of records)capacities.set(record.assetId,(capacities.get(record.assetId)??0)+1);
    const levels=new Map<string,THREE.Group>();for(const [id,count] of capacities)for(const lod of [0,1] as const){const level=this.instancedAsset(id,lod,Array.from({length:count},()=>new THREE.Matrix4()),lod===0);level.name=`${id}:lod${lod}`;levels.set(`${id}:${lod}`,level);group.add(level);}
    group.userData.scenery={records,levels,lastCamera:new THREE.Vector3(Number.POSITIVE_INFINITY,0,0),lastRotation:new THREE.Quaternion(),lastAspect:0};this.treeCount=records.filter(record=>record.category==='tree').length;this.updateSceneryLod(group,true);return group;
  }
  private updateSceneryLod(group=this.trees,force=false):void {
    const runtime=group.userData.scenery as {records:Array<{assetId:string;category:SceneryCategory;x:number;y:number;z:number;matrix:THREE.Matrix4;detail:0|1}>;levels:Map<string,THREE.Group>;lastCamera:THREE.Vector3;lastRotation:THREE.Quaternion;lastAspect:number}|undefined;if(!runtime)return;
    if(!force&&runtime.lastCamera.distanceToSquared(this.camera.position)<2500&&runtime.lastRotation.angleTo(this.camera.quaternion)<.015&&runtime.lastAspect===this.camera.aspect)return;runtime.lastCamera.copy(this.camera.position);runtime.lastRotation.copy(this.camera.quaternion);runtime.lastAspect=this.camera.aspect;
    this.camera.updateMatrixWorld();const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse)),bound=new THREE.Sphere(new THREE.Vector3(),40);
    const batches=new Map<string,THREE.Matrix4[]>();let detailed=0,simplified=0;
    for(const record of runtime.records){const dx=record.x-this.camera.position.x,dy=record.y-this.camera.position.y,dz=record.z-this.camera.position.z,distance=Math.hypot(dx,dy,dz),near=record.category==='rock'?620:record.category==='understorey'?220:300,far=record.category==='rock'?800:record.category==='understorey'?320:420;if(record.detail===1&&distance<near)record.detail=0;else if(record.detail===0&&distance>far)record.detail=1;if(record.category==='tree'){if(record.detail===0)detailed++;else simplified++;}const visible=record.category==='understorey'?distance<1800:record.category==='tree'?distance<2600:distance<6500;bound.center.set(record.x,record.y+8,record.z);if(!visible||!frustum.intersectsSphere(bound))continue;const key=`${record.assetId}:${record.detail}`,batch=batches.get(key)??[];batch.push(record.matrix);batches.set(key,batch);}
    for(const [key,level] of runtime.levels){const matrices=batches.get(key)??[];level.traverse(object=>{if(!(object instanceof THREE.InstancedMesh))return;object.count=matrices.length;matrices.forEach((matrix,index)=>object.setMatrixAt(index,matrix));object.instanceMatrix.needsUpdate=true;object.computeBoundingSphere();});}
    this.detailedTreeCount=detailed;this.simplifiedTreeCount=simplified;
  }
  private legacyAuthoredBuildings(state:Readonly<GameState>,count:number):THREE.Group {
    const random=new SeededRandom(144),placements:THREE.Matrix4[]=[],dummy=new THREE.Object3D();
    for(let index=0;index<count;index++){const town=state.towns[index%state.towns.length]!;let x=town.position.x,z=town.position.z;for(let attempt=0;attempt<24;attempt++){const angle=random.next()*Math.PI*2,radius=Math.sqrt(random.next())*400;x=Math.max(2,Math.min(this.terrain.widthM-2,town.position.x+Math.cos(angle)*radius));z=Math.max(2,Math.min(this.terrain.depthM-2,town.position.z+Math.sin(angle)*radius));if(Math.abs(x-this.corridorX(z))>58)break;}dummy.position.set(x,Math.max(.5,this.terrain.sample(x,z).elevationM),z);dummy.rotation.set(0,Math.round(random.next()*3)*Math.PI/2,0);dummy.scale.setScalar(.72+random.next()*.48);dummy.updateMatrix();placements.push(dummy.matrix.clone());}
    this.buildingCount=count;return this.instancedAsset('norway-house-red-white',0,placements);
  }
  /** Town buildings on their fixed plots with two detail levels, fixtures, roads and forecourts. */
  private authoredSettlements(state:Readonly<GameState>):THREE.Group {
    const group=new THREE.Group();group.userData.town=true;this.addVillageRoads(group,state);return group;
  }
  /** Buildings that stand in the towns: plots whose model the pack has, without the old industry fixtures that a works site now replaces. */
  private drawnBuildings(plots:readonly TownPlot[]):number {let count=0;for(const plot of plots)if(this.assetLevels.has(plot.assetId)&&!this.works.replaces(plot))count++;return count;}
  private addVillageRoads(group:THREE.Group,state:Readonly<GameState>):void {
    if(!group.userData.town)return;
    const layout=this.town.plan(state);this.town.populate(group,layout,this.realism.shared.quality);this.buildingCount=this.drawnBuildings(layout.plots);
    const old=group.getObjectByName('village-roads');if(old){group.remove(old);disposeObject(old);}
    const southwest=this.content.presentation.proceduralScenery==='southwest-study',year=currentYear(state);
    this.settlementPaths=layout.access;this.settlementRevision=state.railway.revision;
    group.add(createVillageRoads(this.terrain,this.settlementPaths.paths.map(path=>({points:path.points,width:path.width,surface:streetSurface(year,southwest,!southwest&&path.townId===state.towns[1]?.id,path.kind==='street')})),southwest,{year}));
    const oldCourts=group.getObjectByName('station-forecourts');if(oldCourts){group.remove(oldCourts);disposeObject(oldCourts);}const courts=new THREE.Group();courts.name='station-forecourts';for(const court of this.settlementPaths.forecourts)courts.add(createStationForecourt(court,this.terrain));group.add(courts);
    group.userData.roadEra=streetEra(currentYear(state));group.userData.roadTerrainRevision=state.operations.terrain.revision;
    this.realism.worldChanged(state,this.settlementPaths);this.traffic.setWorld(this.town.effective(state),layout.access,layout.accessPlots);
  }
  /** Every plot of the town plan, reserve plots for later growth included, and its fixtures: ground a works site must leave free. */
  private townObstacles(state:Readonly<GameState>) {
    const plan=townPlotPlan(this.terrain,state);
    return [...plan.towns.flatMap(town=>town.slots.map(slot=>({id:`plot:${slot.townId}:${slot.slot}`,assetId:slot.initialAssetId??'reserve',townId:slot.townId as string|null,composition:slot.composition,x:slot.x,z:slot.z,footprintRadiusM:Math.max(slot.footprintRadiusM,10.5),scale:1}))),...plan.fixtures.map(item=>({id:item.id,assetId:item.assetId,townId:item.townId,composition:item.composition,x:item.x,z:item.z,footprintRadiusM:item.footprintRadiusM,scale:item.scale}))];
  }
  private replaceAuthoredScenery(state:Readonly<GameState>):void {
    // Works are planned first: trees keep off their ground, and they keep off the houses.
    const southwest=this.content.presentation.proceduralScenery==='southwest-study';if(!southwest)timed('place: works plan',()=>this.works.prepare(state,this.townObstacles(state)));
    this.scene.remove(this.trees);disposeObject(this.trees);this.trees=timed('place: forest and rocks',()=>this.authoredScenery(state));this.scene.add(this.trees);
    this.scene.remove(this.buildings);disposeObject(this.buildings);this.town.reset();
    this.buildings=timed('place: towns and streets',()=>this.authoredSettlements(state));this.scene.add(this.buildings);
    // Built once the streets are known; a growing town (`growTowns`) never comes through here, so the works keep running.
    if(!southwest)timed('place: works build',()=>this.works.build(state,this.settlementPaths));
  }
  private syncStationModels(state:Readonly<GameState>):void {
    const assetId=this.content.presentation.assetRoles.station;if(!assetId||!this.assetLevels.has(assetId))return;for(const model of this.stationModels.values())model.visible=false;
    for(const station of state.stations){if(station.layout.kind==='works-siding')continue;if(!this.stationModels.has(station.id)){const chosen=stationAssetFor(assetId,stationConstructionYear(state,station.id)),model=this.cloneLod(chosen,260);model.userData.assetId=chosen;model.userData.selection={kind:'station',id:station.id} satisfies WorldSelection;this.scene.add(model);this.stationModels.set(station.id,model);}const model=this.stationModels.get(station.id)!,node=state.railway.nodes.find(candidate=>candidate.id===station.nodeId),edge=state.railway.edges.find(candidate=>candidate.from===station.nodeId||candidate.to===station.nodeId);if(!node||!edge)continue;const otherId=edge.from===node.id?edge.to:edge.from,other=state.railway.nodes.find(candidate=>candidate.id===otherId);if(!other)continue;const yaw=station.layout.kind==='single-platform'?station.layout.orientationRad:Math.atan2(-(other.position.x-node.position.x),-(other.position.z-node.position.z));model.position.set(node.position.x+Math.cos(yaw)*STATION_MODEL_OFFSET_M,node.position.y,node.position.z-Math.sin(yaw)*STATION_MODEL_OFFSET_M);model.rotation.y=yaw;model.visible=this.inspectionModel===null;}
  }
  private rebuildAuthoredInfrastructure(state:Readonly<GameState>):void {
    this.scene.remove(this.infrastructureModels);disposeObject(this.infrastructureModels);this.infrastructureModels=new THREE.Group();
    const layout=deriveInfrastructurePlacements(this.geometry,state.operations.infrastructure,state.operations.terrain,this.terrain),bridgeAsset=this.content.presentation.assetRoles.bridgeSpan,tunnelAsset=this.content.presentation.assetRoles.tunnelPortal,dummy=new THREE.Object3D();
    this.structureCounts={bridgeModules:layout.bridgeModules.length,bridgeAbutments:layout.transitions.filter(item=>item.kind==='bridge-abutment').length,tunnelPortals:layout.transitions.filter(item=>item.kind==='tunnel-portal').length,retainingWalls:layout.retainingWalls.length};
    // The deck top must stay below the ballast crown (about 0.2 m under the railhead) and follow the track gradient, or it hides the track on a climbing bridge.
    const bridgeMatrices=layout.bridgeModules.map(item=>{dummy.position.set(item.position.x,item.position.y-1.25,item.position.z);dummy.rotation.order='YXZ';dummy.rotation.set(item.pitchRad,item.rotationY,0);dummy.scale.set(1,1,item.lengthM/BRIDGE_MODULE_LENGTH_M);dummy.updateMatrix();return dummy.matrix.clone();});dummy.rotation.order='XYZ';dummy.rotation.set(0,0,0);
    if(bridgeMatrices.length>0){if(bridgeAsset&&this.assetLevels.has(bridgeAsset))this.infrastructureModels.add(this.instancedAsset(bridgeAsset,0,bridgeMatrices));else{const deckMatrices=layout.bridgeModules.map(item=>{dummy.position.set(item.position.x,item.position.y-.72,item.position.z);dummy.rotation.set(0,item.rotationY,0);dummy.scale.set(7,.8,item.lengthM);dummy.updateMatrix();return dummy.matrix.clone();}),deck=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:'#40514e',roughness:.68,metalness:.3}),deckMatrices.length);deckMatrices.forEach((matrix,index)=>deck.setMatrixAt(index,matrix));deck.castShadow=true;deck.receiveShadow=true;deck.computeBoundingSphere();this.infrastructureModels.add(deck);}}
    const tunnelPortals=layout.transitions.filter(item=>item.kind==='tunnel-portal');
    setTerrainPortalOpenings(this.terrainSurfaceMaterial,tunnelPortals);
    for(const item of tunnelPortals){
      const recess=new THREE.Group();recess.position.set(item.position.x,item.position.y,item.position.z);recess.rotation.y=item.rotationY;
      const darkness=new THREE.Mesh(new THREE.PlaneGeometry(4.8,6.4),new THREE.MeshBasicMaterial({color:'#080c0a'}));darkness.position.set(0,2.8,-3.9);recess.add(darkness);
      const stone=new THREE.MeshStandardMaterial({color:'#55584f',roughness:1});
      for(const side of [-1,1]){const wall=new THREE.Mesh(new THREE.BoxGeometry(.3,6.4,5.2),stone);wall.position.set(side*2.5,2.8,-1.4);recess.add(wall);}
      const roof=new THREE.Mesh(new THREE.BoxGeometry(5.3,.3,5.2),stone);roof.position.set(0,6.1,-1.4);recess.add(roof);
      const floor=new THREE.Mesh(new THREE.BoxGeometry(4.8,.2,10),stone);floor.position.set(0,-.55,1);recess.add(floor);this.infrastructureModels.add(recess);
    }
    if(tunnelAsset&&this.assetLevels.has(tunnelAsset))for(const item of tunnelPortals){const model=this.cloneLod(tunnelAsset,280);model.position.set(item.position.x,item.position.y,item.position.z);model.rotation.y=item.rotationY;this.infrastructureModels.add(model);}else if(tunnelPortals.length>0){const material=new THREE.MeshStandardMaterial({color:'#8b887c',roughness:.98});for(const item of tunnelPortals){const portal=new THREE.Group();for(const x of [-3.3,3.3]){const pillar=new THREE.Mesh(new THREE.BoxGeometry(1.5,5,3),material);pillar.position.set(x,2.1,0);portal.add(pillar);}const arch=new THREE.Mesh(new THREE.TorusGeometry(3.3,.8,7,18,Math.PI),material);arch.position.y=4.6;portal.add(arch);portal.position.set(item.position.x,item.position.y,item.position.z);portal.rotation.y=item.rotationY;this.infrastructureModels.add(portal);}}
    // The abutment hangs from the deck: on a graded embankment the ground reaches up to it, and a block set on the ground would cover the rails.
    const abutmentMatrices:THREE.Matrix4[]=[];
    for(const item of layout.transitions.filter(item=>item.kind==='bridge-abutment')){const ground=this.terrain.sample(item.position.x,item.position.z).elevationM,top=item.position.y-.7,height=Math.max(3,Math.min(12,top-ground+1));dummy.position.set(item.position.x,top-height/2,item.position.z);dummy.rotation.set(0,item.rotationY,0);dummy.scale.set(9,height,3.2);dummy.updateMatrix();abutmentMatrices.push(dummy.matrix.clone());}
    const wallParts:THREE.BufferGeometry[]=[];
    for(const item of layout.retainingWalls){
      const geometry=new THREE.BoxGeometry(.7,1,item.lengthM),positions=geometry.getAttribute('position');
      for(let i=0;i<positions.count;i++){const start=positions.getZ(i)>0,height=start?item.startHeightM:item.endHeightM,railY=start?item.startRailY:item.endRailY,base=railY-.55,upper=item.earthwork==='cut'?base+height:base,lower=item.earthwork==='cut'?base:base-height;positions.setY(i,positions.getY(i)>0?upper:lower);}
      geometry.rotateY(item.rotationY);geometry.translate(item.position.x,0,item.position.z);geometry.computeVertexNormals();wallParts.push(geometry);
    }
    if(wallParts.length){const combined=mergeGeometries(wallParts),walls=new THREE.Mesh(combined,new THREE.MeshStandardMaterial({color:'#777b6d',roughness:.97}));walls.castShadow=true;walls.receiveShadow=true;this.infrastructureModels.add(walls);for(const part of wallParts)part.dispose();}
    const addMasonry=(matrices:THREE.Matrix4[],color:string)=>{if(matrices.length===0)return;const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color,roughness:.96}),matrices.length);matrices.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix));mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();this.infrastructureModels.add(mesh);};
    addMasonry(abutmentMatrices,'#81796a');
    this.scene.add(this.infrastructureModels);
  }
  private createWater():THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial> {
    const material=createWaterMaterial(this.realism.shared,this.profile,this.terrain);
    if(this.content.presentation.proceduralScenery==='rhine'||this.content.presentation.proceduralScenery==='tyne'){
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(waterSurfacePositions(this.terrain),3));geometry.computeVertexNormals();return new THREE.Mesh(geometry,material);
    }
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(terrainSize(this.terrain),terrainSize(this.terrain)),material);mesh.rotation.x=-Math.PI/2;mesh.position.set(this.terrain.widthM/2,.15,this.terrain.depthM/2);return mesh;
  }
  private createWaterfall():THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial> {
    const production=this.terrain.widthM>4000,landmark=this.content.worldGenerator.landforms.waterfall,watercourse=this.content.worldGenerator.landforms.watercourse,z=production&&landmark?landmark.z:2470,crossSection=this.content.worldGenerator.landforms.waterCrossSection(z),bank=production&&landmark?(landmark.bank==='east'?crossSection.eastBankX:crossSection.westBankX):shorelineX(z),direction=production&&landmark?.bank==='west'?-1:1,offset=production&&landmark?landmark.offsetFromBankM:260,positions:number[]=[],uv:number[]=[],indices:number[]=[];
    const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{time:{value:0}},vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:`varying vec2 vUv; uniform float time; void main(){float edge=smoothstep(0.0,.16,vUv.x)*smoothstep(0.0,.16,1.0-vUv.x);float flow=.5+.5*sin(vUv.y*38.0-time*5.5+sin(vUv.x*9.0)*1.2);float broken=.5+.5*sin(vUv.x*19.0+vUv.y*13.0-time*2.0);vec3 color=mix(vec3(.48,.72,.76),vec3(.86,.96,.95),.35+flow*.25+broken*.12);gl_FragColor=vec4(color,edge*(.56+flow*.2));}`});
    if(landmark===null)return new THREE.Mesh(new THREE.BufferGeometry(),material);
    if(bank===null)throw new Error('Waterfall landmark has no matching water bank');
    const points=watercourse?[watercourse.upstream,watercourse.lip,...Array.from({length:18},(_,index)=>({x:watercourse.lip.x+(watercourse.plunge.x-watercourse.lip.x)*(index+1)/19,z:watercourse.lip.z+(watercourse.plunge.z-watercourse.lip.z)*(index+1)/19})),watercourse.plunge,watercourse.outlet]:Array.from({length:81},(_,i)=>({x:bank!+direction*(offset-i*(production?7.5:3.5)),z}));
    const lipY=watercourse?this.terrain.sample(watercourse.lip.x,watercourse.lip.z).elevationM+1.5:0,plungeY=watercourse?this.terrain.sample(watercourse.plunge.x,watercourse.plunge.z).elevationM+2:0;
    for(let i=0;i<points.length;i++) {
      const point=points[i]!,previous=points[Math.max(0,i-1)]!,next=points[Math.min(points.length-1,i+1)]!,length=Math.hypot(next.x-previous.x,next.z-previous.z)||1,nx=-(next.z-previous.z)/length,nz=(next.x-previous.x)/length,width=(watercourse?4.5:5)+(watercourse?5.5:3)*Math.sin(i/(points.length-1)*Math.PI),fallStart=watercourse?2:-1,fallEnd=watercourse?points.length-2:-1;
      for(const side of [-1,1]) {const sampleX=point.x+nx*side*width,sampleZ=point.z+nz*side*width,fallT=watercourse&&i>=fallStart&&i<=fallEnd?(i-fallStart)/(fallEnd-fallStart):null,y=fallT===null?Math.max(.6,this.terrain.sample(sampleX,sampleZ).elevationM+1.3):lipY+(plungeY-lipY)*fallT;positions.push(sampleX,y,sampleZ);uv.push((side+1)/2,1-i/(points.length-1));}
      if(i>0){const a=(i-1)*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();const mesh=new THREE.Mesh(geometry,material);mesh.renderOrder=3;
    if(watercourse){
      const plungeY=this.terrain.sample(watercourse.plunge.x,watercourse.plunge.z).elevationM;
      const foamMaterial=new THREE.MeshBasicMaterial({color:'#d7efed',transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide}),foam=new THREE.Mesh(new THREE.CircleGeometry(14,48),foamMaterial);foam.rotation.x=-Math.PI/2;foam.position.set(watercourse.plunge.x,plungeY+1.1,watercourse.plunge.z);foam.renderOrder=4;mesh.add(foam);
      const sprayRandom=new SeededRandom(905),sprayPositions:number[]=[];for(let index=0;index<72;index++){const angle=sprayRandom.next()*Math.PI*2,radius=3+sprayRandom.next()*15,height=3+Math.pow(sprayRandom.next(),1.9)*34;sprayPositions.push(watercourse.plunge.x+Math.cos(angle)*radius,plungeY+height,watercourse.plunge.z+Math.sin(angle)*radius);}
      const sprayGeometry=new THREE.BufferGeometry();sprayGeometry.setAttribute('position',new THREE.Float32BufferAttribute(sprayPositions,3));const spray=new THREE.Points(sprayGeometry,new THREE.PointsMaterial({color:'#e2f2ef',size:1.8,transparent:true,opacity:.26,depthWrite:false,sizeAttenuation:true}));spray.renderOrder=4;mesh.add(spray);
    }
    return mesh;
  }
  private createShoreContact():THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial> {const positions:number[]=[],indices:number[]=[],middle=this.content.worldGenerator.landforms.waterCrossSection(this.terrain.depthM/2);if(this.terrain.widthM>4000&&middle.westBankX!==null&&middle.eastBankX!==null)for(const side of ['west','east'] as const)for(let index=0;index<=160;index++){const z=index/160*this.terrain.depthM,section=this.content.worldGenerator.landforms.waterCrossSection(z),edge=side==='west'?section.westBankX:section.eastBankX;if(edge===null)continue;const inside=side==='west'?1:-1,base=positions.length/3;positions.push(edge,.32,z,edge+inside*5,.34,z);if(index>0){const previous=base-2;indices.push(previous,previous+1,base,previous+1,base+1,base);}}const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);const material=new THREE.MeshBasicMaterial({color:'#c6d8d3',transparent:true,opacity:.24,depthWrite:false,side:THREE.DoubleSide});const mesh=new THREE.Mesh(geometry,material);mesh.renderOrder=2;return mesh;}
  private corridorX(z:number):number {return this.content.worldGenerator.landforms.corridorX(z);}
  private createForest(count:number):THREE.Group {
    const group=new THREE.Group(),random=new SeededRandom(708),mat=new THREE.MeshStandardMaterial({color:'#e7eedc',roughness:1});
    const crowns=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,5,1),mat,count),trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.05,.07,1,4),new THREE.MeshStandardMaterial({color:'#574d39'}),count),dummy=new THREE.Object3D(),color=new THREE.Color();
    let placed=0;
    for(let tries=0;placed<count&&tries<count*30;tries++) {
      const x=random.next()*this.terrain.widthM,z=random.next()*this.terrain.depthM,y=this.terrain.sample(x,z).elevationM;
      const production=this.terrain.widthM>4000,corridor=production?this.corridorX(z):shorelineX(z)+75;
      if(y<10||y>this.profile.vegetation.treelineM||Math.abs(x-corridor)<24||Math.abs(z-(production?6100:2470))<24)continue;
      const h=9+random.next()*15;dummy.position.set(x,y+h*.58,z);dummy.rotation.set(0,random.next()*Math.PI*2,0);dummy.scale.set(h*.27,h,h*.27);dummy.updateMatrix();crowns.setMatrixAt(placed,dummy.matrix);
      color.setHSL(.27+random.next()*.08,.22+random.next()*.2,.18+random.next()*.12);crowns.setColorAt(placed,color);
      dummy.position.y=y+h*.3;dummy.scale.set(h,h*.6,h);dummy.updateMatrix();trunks.setMatrixAt(placed,dummy.matrix);placed++;
    }
    crowns.count=trunks.count=placed;crowns.castShadow=true;crowns.computeBoundingSphere();trunks.computeBoundingSphere();group.add(crowns,trunks);this.treeCount=placed;return group;
  }
  private createSouthwestVegetation(count:number):THREE.Group {
    type Kind='shrub'|'grass'|'saguaro'|'juniper'|'mesquite';type SouthwestRecord={kind:Kind;x:number;y:number;z:number;detail:0|1;main:THREE.Matrix4;arms:THREE.Matrix4[]};
    const group=new THREE.Group(),random=new SeededRandom(270519),dummy=new THREE.Object3D(),records:SouthwestRecord[]=[],materials={shrub:new THREE.MeshStandardMaterial({color:'#777444',roughness:1}),grass:new THREE.MeshStandardMaterial({color:'#b49a58',roughness:1}),cactus:new THREE.MeshStandardMaterial({color:'#4d7048',roughness:.92}),juniper:new THREE.MeshStandardMaterial({color:'#415b3f',roughness:1}),mesquite:new THREE.MeshStandardMaterial({color:'#6b633a',roughness:1}),bark:new THREE.MeshStandardMaterial({color:'#5f4535',roughness:1})};
    let placed=0;
    for(let tries=0;placed<count&&tries<count*35;tries++){
      const town=random.next()<.34?this.modelState.towns[Math.floor(random.next()*this.modelState.towns.length)]:undefined,angle=random.next()*Math.PI*2,radius=260+Math.sqrt(random.next())*1150,x=town?Math.max(1,Math.min(this.terrain.widthM-1,town.position.x+Math.cos(angle)*radius)):random.next()*this.terrain.widthM,z=town?Math.max(1,Math.min(this.terrain.depthM-1,town.position.z+Math.sin(angle)*radius)):random.next()*this.terrain.depthM,sample=this.terrain.sample(x,z),y=sample.elevationM,slope=this.terrain.planeAt(x,z),grade=Math.hypot(slope.dx,slope.dz),wash=Math.abs(Math.sin(x*.00073+z*.00111)+Math.sin(z*.00029-x*.00041)*.55),patch=.5+.5*Math.sin(x*.00135+Math.sin(z*.00031)*2.7)*Math.cos(z*.00108-x*.00019);
      if(sample.urban>.16||sample.rock>.72||Math.abs(x-this.corridorX(z))<38||patch<.48)continue;
      const roll=random.next(),yaw=random.next()*Math.PI*2,cool=sample.forest+.28*Math.max(0,(y-520)/900),kind:Kind=cool>.42&&y>560?'juniper':wash<.13&&y<980?'mesquite':y<720&&grade<.22&&roll>.72?'saguaro':sample.rock>.38||grade>.24?'grass':'shrub',arms:THREE.Matrix4[]=[];dummy.rotation.set(0,yaw,0);dummy.position.set(x,y,z);
      if(kind==='shrub'){const h=.55+random.next()*1.05;dummy.position.y+=h*.42;dummy.scale.set(.9+random.next()*1.2,h,.75+random.next()*1.1);}
      else if(kind==='grass'){const h=.4+random.next()*.7;dummy.position.y+=h*.5;dummy.scale.set(.2+random.next()*.22,h,.2+random.next()*.22);}
      else if(kind==='saguaro'){const h=2.4+random.next()*5.1;dummy.position.y+=h*.5;dummy.scale.set(1,h,1);for(const side of [-1,1]){const arm=.7+random.next()*1.2;dummy.position.set(x+Math.cos(yaw)*side*arm*.28,y+h*(side<0?.4:.62),z+Math.sin(yaw)*side*arm*.28);dummy.rotation.set(0,yaw,Math.PI/2);dummy.scale.set(1,arm,1);dummy.updateMatrix();arms.push(dummy.matrix.clone());}dummy.position.set(x,y+h*.5,z);dummy.rotation.set(0,yaw,0);dummy.scale.set(1,h,1);}
      else {const h=kind==='juniper'?3.2+random.next()*4.2:2.2+random.next()*3.4;dummy.position.y+=h*.55;dummy.scale.set(kind==='juniper'?1.8:2.2,h,kind==='juniper'?1.7:2.0);}
      dummy.updateMatrix();records.push({kind,x,y,z,detail:1,main:dummy.matrix.clone(),arms});placed++;
    }
    const part=(geometry:THREE.BufferGeometry,position:THREE.Vector3,scale:THREE.Vector3)=>{const compatible=geometry.index?geometry.toNonIndexed():geometry;return compatible.applyMatrix4(new THREE.Matrix4().compose(position,new THREE.Quaternion(),scale));},juniperDetail=mergeGeometries([part(new THREE.CylinderGeometry(.12,.2,1,7),new THREE.Vector3(0,.35,0),new THREE.Vector3(1,.7,1)),part(new THREE.IcosahedronGeometry(1,1),new THREE.Vector3(-.12,.72,0),new THREE.Vector3(1,.42,.92)),part(new THREE.IcosahedronGeometry(1,1),new THREE.Vector3(.3,.78,.08),new THREE.Vector3(.72,.34,.7))],false)!,mesquiteDetail=mergeGeometries([part(new THREE.CylinderGeometry(.1,.18,1,7),new THREE.Vector3(0,.3,0),new THREE.Vector3(1,.6,1)),part(new THREE.IcosahedronGeometry(1,1),new THREE.Vector3(-.32,.68,0),new THREE.Vector3(.78,.3,.68)),part(new THREE.IcosahedronGeometry(1,1),new THREE.Vector3(.38,.72,.04),new THREE.Vector3(.86,.32,.72)),part(new THREE.IcosahedronGeometry(1,1),new THREE.Vector3(0,.82,-.18),new THREE.Vector3(.65,.27,.62))],false)!,geometries:Record<string,THREE.BufferGeometry>={
      'shrub:0':new THREE.DodecahedronGeometry(1,1),'shrub:1':new THREE.DodecahedronGeometry(1,0),'grass:0':new THREE.ConeGeometry(1,1,5),'grass:1':new THREE.ConeGeometry(1,1,3),'saguaro:0':new THREE.CylinderGeometry(.32,.42,1,10),'saguaro:1':new THREE.CylinderGeometry(.32,.42,1,6),'juniper:0':juniperDetail,'juniper:1':new THREE.IcosahedronGeometry(1,0),'mesquite:0':mesquiteDetail,'mesquite:1':new THREE.IcosahedronGeometry(1,0),'saguaro-arm:0':new THREE.CylinderGeometry(.18,.22,1,8)
    },materialFor=(kind:Kind)=>kind==='saguaro'?materials.cactus:materials[kind],meshes=new Map<string,THREE.InstancedMesh>();
    for(const kind of ['shrub','grass','saguaro','juniper','mesquite'] as Kind[])for(const lod of [0,1] as const){const mesh=new THREE.InstancedMesh(geometries[`${kind}:${lod}`]!,materialFor(kind),count);mesh.name=`southwest:${kind}:lod${lod}`;mesh.count=0;mesh.castShadow=lod===0;mesh.receiveShadow=true;meshes.set(`${kind}:${lod}`,mesh);group.add(mesh);}const arms=new THREE.InstancedMesh(geometries['saguaro-arm:0']!,materials.cactus,count*2);arms.name='southwest:saguaro-arms';arms.count=0;arms.castShadow=true;meshes.set('saguaro-arms:0',arms);group.add(arms);
    group.userData.southwest={records,meshes,lastCamera:new THREE.Vector3(Number.POSITIVE_INFINITY,0,0)};this.treeCount=placed;this.updateSouthwestLod(group,true);return group;
  }
  private updateSouthwestLod(group=this.trees,force=false):void {
    type Kind='shrub'|'grass'|'saguaro'|'juniper'|'mesquite';type Record={kind:Kind;x:number;y:number;z:number;detail:0|1;main:THREE.Matrix4;arms:THREE.Matrix4[]};const runtime=group.userData.southwest as {records:Record[];meshes:Map<string,THREE.InstancedMesh>;lastCamera:THREE.Vector3}|undefined;if(!runtime)return;
    if(!force&&runtime.lastCamera.distanceToSquared(this.camera.position)<6400)return;runtime.lastCamera.copy(this.camera.position);const batches=new Map<string,THREE.Matrix4[]>(),armMatrices:THREE.Matrix4[]=[];let detailed=0,simplified=0;
    for(const record of runtime.records){const distance=Math.hypot(record.x-this.camera.position.x,record.y-this.camera.position.y,record.z-this.camera.position.z),near=record.kind==='saguaro'||record.kind==='juniper'?620:430,far=near+180;if(record.detail===1&&distance<near)record.detail=0;else if(record.detail===0&&distance>far)record.detail=1;const key=`${record.kind}:${record.detail}`,batch=batches.get(key)??[];batch.push(record.main);batches.set(key,batch);if(record.detail===0){detailed++;if(record.kind==='saguaro')armMatrices.push(...record.arms);}else simplified++;}
    for(const [key,mesh] of runtime.meshes){const matrices=key==='saguaro-arms:0'?armMatrices:batches.get(key)??[];mesh.count=matrices.length;matrices.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();}this.detailedTreeCount=detailed;this.simplifiedTreeCount=simplified;
  }
  private createBuildings(state:GameState,count:number):void {
    const random=new SeededRandom(144),dummy=new THREE.Object3D();
    const body=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({roughness:.9}),count);
    const roof=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,4),new THREE.MeshStandardMaterial({color:'#484f4b',roughness:1}),count);
    const palettes=['#b04f3d','#e2dac0','#be914f','#8b392e','#b8c0b4'];
    for(let i=0;i<count;i++) {
      const town=state.towns[i%state.towns.length]!;let x=town.position.x,z=town.position.z;
      for(let attempt=0;attempt<24;attempt++){const angle=random.next()*Math.PI*2,radius=Math.sqrt(random.next())*(count>100?400:95);x=Math.max(2,Math.min(this.terrain.widthM-2,town.position.x+Math.cos(angle)*radius));z=Math.max(2,Math.min(this.terrain.depthM-2,town.position.z+Math.sin(angle)*radius));if(this.terrain.widthM<=4000||Math.abs(x-this.corridorX(z))>58)break;}
      const y=Math.max(.5,this.terrain.sample(x,z).elevationM);
      const w=7+random.next()*5,h=6+random.next()*7,d=9+random.next()*7,rotation=Math.round(random.next()*3)*Math.PI/2;
      dummy.position.set(x,y+h/2,z);dummy.rotation.set(0,rotation,0);dummy.scale.set(w,h,d);dummy.updateMatrix();body.setMatrixAt(i,dummy.matrix);body.setColorAt(i,new THREE.Color(palettes[i%palettes.length]!));
      dummy.position.y=y+h+2;dummy.rotation.y=rotation+Math.PI/4;dummy.scale.set(w*.82,5,d*.82);dummy.updateMatrix();roof.setMatrixAt(i,dummy.matrix);
    }
    body.castShadow=true;roof.castShadow=true;body.computeBoundingSphere();roof.computeBoundingSphere();this.buildings.add(body,roof);this.buildingCount=count;
  }
  private createSouthwestBuildings(state:GameState,count:number):void {
    const random=new SeededRandom(519),dummy=new THREE.Object3D(),body=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({roughness:1}),count),roof=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:'#6f4a38',roughness:1}),count),palettes=['#c9865d','#d7aa78','#b96949','#e0c092','#8f5544'];
    for(let i=0;i<count;i++){const town=state.towns[i%state.towns.length]!;let x=town.position.x,z=town.position.z;for(let attempt=0;attempt<24;attempt++){const angle=random.next()*Math.PI*2,radius=25+Math.sqrt(random.next())*300;x=Math.max(3,Math.min(this.terrain.widthM-3,town.position.x+Math.cos(angle)*radius));z=Math.max(3,Math.min(this.terrain.depthM-3,town.position.z+Math.sin(angle)*radius));if(Math.abs(x-this.corridorX(z))>70)break;}const y=this.terrain.sample(x,z).elevationM,w=7+random.next()*9,h=3.5+random.next()*4,d=8+random.next()*11,rotation=Math.round(random.next()*3)*Math.PI/2;dummy.position.set(x,y+h/2,z);dummy.rotation.set(0,rotation,0);dummy.scale.set(w,h,d);dummy.updateMatrix();body.setMatrixAt(i,dummy.matrix);body.setColorAt(i,new THREE.Color(palettes[i%palettes.length]!));dummy.position.y=y+h+.28;dummy.scale.set(w+1,.55,d+1);dummy.updateMatrix();roof.setMatrixAt(i,dummy.matrix);}
    body.castShadow=true;roof.castShadow=true;body.computeBoundingSphere();roof.computeBoundingSphere();this.buildings.add(body,roof);this.buildingCount=count;
  }
  private planningGesture=false;
  setPlanningGesture(active:boolean):void {if(active&&!this.planningGesture){this.follow=false;this.controls.enableDamping=false;this.controls.update();this.controls.enableDamping=true;}this.planningGesture=active;this.controls.enabled=!active;}
  frameRoute(points:readonly Vec3[],area?:{left:number;top:number;right:number;bottom:number}):void {
    if(!points.length)return;this.follow=false;const center=new THREE.Vector3();for(const p of points)center.add(new THREE.Vector3(p.x,p.y,p.z));center.multiplyScalar(1/points.length);
    const radius=Math.max(180,...points.map(p=>Math.hypot(p.x-center.x,p.z-center.z)));this.controls.target.copy(center);this.camera.position.copy(center).add(new THREE.Vector3(radius*.45,radius*1.5,radius*1.85));this.controls.update();
    if(!area)return;
    const height=this.canvas.getBoundingClientRect().height;
    // Fit the endpoints into the actually available map, above controls and beside the planner.
    for(let pass=0;pass<7;pass++){
      this.camera.updateMatrixWorld(true);const screens=points.map(p=>this.project(p,0)),xs=screens.map(p=>p.x),ys=screens.map(p=>p.y),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys),scale=Math.max(1,(right-left)/(area.right-area.left),(bottom-top)/(area.bottom-area.top));
      const offset=this.camera.position.clone().sub(this.controls.target);if(scale>1.001){this.camera.position.copy(this.controls.target).add(offset.multiplyScalar(scale*1.04));this.controls.update();continue;}
      const dx=(left+right-area.left-area.right)/2,dy=(top+bottom-area.top-area.bottom)/2;if(Math.abs(dx)+Math.abs(dy)<.5)break;
      const unit=2*offset.length()*Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2))/height,rightAxis=new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion),upAxis=new THREE.Vector3(0,1,0).applyQuaternion(this.camera.quaternion),shift=rightAxis.multiplyScalar(dx*unit).add(upAxis.multiplyScalar(-dy*unit));this.controls.target.add(shift);this.camera.position.add(shift);this.controls.update();
    }
  }
  setPreview(geometry:TrackGeometry|null,color='#edc879'):void {
    this.setAlignmentPreview(geometry?[geometry]:[],color);
  }
  /** `ribbonM` lays a band of that width under the line, for a plan the player did not draw and has to find on the map. */
  setAlignmentPreview(geometries:readonly TrackGeometry[],color='#edc879',spans?:readonly (readonly EngineeringInterval[])[],ribbonM=0):void {
    if(this.preview){this.scene.remove(this.preview);disposeObject(this.preview);this.preview=null;}
    if(geometries.length===0)return;
    const group=new THREE.Group(),material=new THREE.LineBasicMaterial({color,depthTest:false});
    if(ribbonM>0){
      const positions:number[]=[],half=ribbonM/2;
      for(const geometry of geometries)for(let index=1;index<geometry.samples.length;index++){
        const a=geometry.samples[index-1]!.position,b=geometry.samples[index]!.position,dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz)||1,nx=dz/length*half,nz=-dx/length*half;
        positions.push(a.x-nx,a.y+.5,a.z-nz,a.x+nx,a.y+.5,a.z+nz,b.x+nx,b.y+.5,b.z+nz,a.x-nx,a.y+.5,a.z-nz,b.x+nx,b.y+.5,b.z+nz,b.x-nx,b.y+.5,b.z-nz);
      }
      const band=new THREE.BufferGeometry();band.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      const mesh=new THREE.Mesh(band,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.82,depthTest:false,side:THREE.DoubleSide}));mesh.renderOrder=5;mesh.name='alignment-preview-band';group.add(mesh);
    }
    geometries.forEach((geometry,index)=>{
      const sections=spans?.[index];if(!sections){const points=geometry.samples.map(s=>new THREE.Vector3(s.position.x,s.position.y+.6,s.position.z));group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),material));return;}
      for(const span of sections){const count=Math.max(2,Math.min(128,Math.ceil((span.endM-span.startM)/12))),points=Array.from({length:count+1},(_,i)=>{const p=sampleDistance(geometry,span.startM+(span.endM-span.startM)*i/count);return new THREE.Vector3(p.x,p.y+1,p.z);});
        const lineMaterial=span.kind==='tunnel'?new THREE.LineDashedMaterial({color:'#f3d0b1',dashSize:8,gapSize:6,depthTest:false}):new THREE.LineBasicMaterial({color:span.kind==='bridge'?'#b1e6e0':color,depthTest:false});const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),lineMaterial);line.computeLineDistances();group.add(line);
        if(span.kind==='tunnel'&&span.endM-span.startM>15){for(const at of [0,points.length-1]){const portal=new THREE.Mesh(new THREE.TorusGeometry(4,.8,6,14),new THREE.MeshBasicMaterial({color:'#f3d0b1',depthTest:false}));portal.position.copy(points[at]!);portal.lookAt(points[at===0?1:points.length-2]!);group.add(portal);}}
        if(span.kind==='bridge'&&span.endM-span.startM>20){for(let i=1;i<points.length;i+=4){const p=points[i]!,ground=this.terrain.sample(p.x,p.z).elevationM,h=Math.max(0,p.y-ground);if(h>1){const support=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.6,h,5),new THREE.MeshBasicMaterial({color:'#b1e6e0',transparent:true,opacity:.6}));support.position.set(p.x,p.y-h/2,p.z);group.add(support);}}}
      }
    });
    group.renderOrder=10;this.preview=group;this.scene.add(markUiLayer(group));
  }
  setStationPreview(site:StationSite|null,valid=true,access?:StationAccessPreview):void {
    if(this.preview){this.scene.remove(this.preview);disposeObject(this.preview);this.preview=null;}
    if(!site)return;
    const color=valid?'#edc879':'#d7795f',group=new THREE.Group(),local=new THREE.Group();local.position.set(site.center.x,site.center.y+.2,site.center.z);local.rotation.y=site.orientationRad;group.add(local);
    const solid=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.8,depthTest:false}),ghost=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.10,depthTest:false});
    const box=(x:number,y:number,z:number,w:number,h:number,d:number,material:THREE.Material)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);mesh.position.set(x,y,z);local.add(mesh);};
    box(0,0,0,site.widthM,.15,site.lengthM,ghost);
    const rails=new THREE.MeshBasicMaterial({color:valid?'#e8eee4':'#f5b49b',depthTest:false});
    for(const x of [-.7175,.7175])box(x,.7,0,.18,.22,site.lengthM,rails);
    const sleeper=new THREE.InstancedMesh(new THREE.BoxGeometry(2.7,.16,.28),solid,Math.ceil(site.lengthM/1.9)),matrix=new THREE.Matrix4();for(let i=0;i<sleeper.count;i++){matrix.makeTranslation(0,.48,-site.lengthM/2+i*1.9);sleeper.setMatrixAt(i,matrix);}local.add(sleeper);
    box(STATION_MODEL_OFFSET_M,.35,0,7.5,1,site.lengthM,solid);
    // Match the actual building footprint and public entrance before purchase.
    const stationAsset=this.content.presentation.assetRoles.station;if(stationAsset&&this.assetLevels.has(stationAsset)){const building=this.cloneLod(stationAssetFor(stationAsset,currentYear(this.modelState)));building.position.x=STATION_MODEL_OFFSET_M;building.traverse(o=>{if(o instanceof THREE.Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material]){if(m instanceof THREE.MeshStandardMaterial){m.color.lerp(new THREE.Color(color),.45);m.transparent=true;m.opacity=.7;m.depthTest=false;m.depthWrite=false;}}});local.add(building);}else box(10.4,2.7,-1.5,8.5,5.4,15,ghost);
    if(access){group.add(createStationForecourt(access.court,this.terrain,true));for(const path of access.paths){const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(path.map(p=>new THREE.Vector3(p.x,p.y+.2,p.z))),new THREE.LineDashedMaterial({color:'#c5e9dd',dashSize:2,gapSize:1,depthTest:false}));line.computeLineDistances();group.add(line);}}
    for(const point of [site.portA,site.portB]){const ring=new THREE.Mesh(new THREE.TorusGeometry(5,.8,8,32),new THREE.MeshBasicMaterial({color,depthTest:false}));ring.rotation.x=Math.PI/2;ring.position.set(point.x,point.y+1.2,point.z);group.add(ring);}
    group.renderOrder=10;this.preview=group;this.scene.add(markUiLayer(group));
  }
  setMarker(position:Vec3|null,color='#edc879'):void {
    if(this.marker){this.scene.remove(this.marker);disposeObject(this.marker);this.marker=null;}
    if(!position)return;
    const group=new THREE.Group(),ring=new THREE.Mesh(new THREE.TorusGeometry(9,.7,8,36),new THREE.MeshBasicMaterial({color,depthTest:false})),pin=new THREE.Mesh(new THREE.CylinderGeometry(.7,.7,16,8),new THREE.MeshBasicMaterial({color,depthTest:false}));ring.rotation.x=Math.PI/2;pin.position.y=8;group.add(ring,pin);group.position.set(position.x,position.y+1.2,position.z);group.renderOrder=11;this.marker=group;this.scene.add(markUiLayer(group));
  }
  setRailPortHandles(points:readonly Vec3[]):void {
    if(this.portHandles){this.scene.remove(this.portHandles);disposeObject(this.portHandles);this.portHandles=null;}
    if(points.length===0)return;
    const group=new THREE.Group(),material=new THREE.MeshBasicMaterial({color:'#edc879',depthTest:false});
    for(const point of points){const ring=new THREE.Mesh(new THREE.TorusGeometry(6,.8,8,32),material);ring.rotation.x=Math.PI/2;ring.position.set(point.x,point.y+1.2,point.z);group.add(ring);}
    group.renderOrder=12;this.portHandles=group;this.scene.add(markUiLayer(group));
  }
  setSelection(selection:WorldSelection|null,state:Readonly<GameState>):void {
    this.selection=selection;
    if(this.selectionMarker){this.scene.remove(this.selectionMarker);disposeObject(this.selectionMarker);this.selectionMarker=null;}
    if(!selection)return;
    // A train gets a small ring only; the tall pin is for places seen from far away.
    const small=selection.kind==='train',group=new THREE.Group(),ring=new THREE.Mesh(new THREE.TorusGeometry(small?7:13,small?.3:.7,8,48),new THREE.MeshBasicMaterial({color:'#f1d78d',depthTest:false})),pin=new THREE.Mesh(new THREE.CylinderGeometry(.45,.45,22,8),new THREE.MeshBasicMaterial({color:'#f1d78d',transparent:true,opacity:.8,depthTest:false}));ring.rotation.x=Math.PI/2;pin.position.y=11;pin.visible=!small;group.add(ring,pin);group.renderOrder=12;this.selectionMarker=group;this.scene.add(markUiLayer(group));this.syncSelectionMarker(state);
  }
  private selectionPosition(state:Readonly<GameState>):Vec3|null {
    if(!this.selection)return null;
    if(this.selection.kind==='town')return state.towns.find(item=>item.id===this.selection!.id)?.position??null;
    if(this.selection.kind==='industry')return state.industries.find(item=>item.id===this.selection!.id)?.position??null;
    if(this.selection.kind==='station'){const station=state.stations.find(item=>item.id===this.selection!.id);return state.railway.nodes.find(item=>item.id===station?.nodeId)?.position??null;}
    const train=state.trains.find(item=>item.id===this.selection!.id);return train?motionPosition(train.motion,this.geometry):null;
  }
  private syncSelectionMarker(state:Readonly<GameState>):void {const position=this.selectionPosition(state);if(!this.selectionMarker||!position)return;this.selectionMarker.position.set(position.x,position.y+1.5,position.z);/* The camera already shows which train is followed. */this.selectionMarker.visible=!(this.follow&&this.selection?.kind==='train'&&this.selection.id===this.followedTrainId);}
  /** The list is rebuilt, not patched: another campaign has other towns and another number of industries. */
  private syncLabels(state:Readonly<GameState>):void {
    this.labels.splice(0,this.labels.length,...state.towns.map(town=>({name:town.name,position:town.position,selection:{kind:'town' as const,id:town.id}})),...state.industries.map(industry=>({name:industryName(industry.definitionId),position:industry.position,selection:{kind:'industry' as const,id:industry.id}})));
  }
  focusSelection(selection:WorldSelection,state:Readonly<GameState>):void {this.selection=selection;const position=this.selectionPosition(state);if(position)this.focus(position);}
  /** Marks the track a railway works reaches, while its station card is open. */
  setWorksReach(stationId:string|null):void {this.events.setReach(stationId);}
  eventStats():ReturnType<EventLayer['stats']> {return this.events.stats();}
  worksPosition(stationId:string):Vec3|null {return this.events.shedPosition(stationId);}
  setOverlay(kind:MapOverlay,state:Readonly<GameState>):void {this.overlayKind=kind;this.events.setConditionOverlay(kind==='condition');this.overlaySignature='';this.syncOverlay(state);}
  private syncOverlay(state:Readonly<GameState>):void {
    const signature=this.overlayKind==='traffic'?state.operations.reservations.map(item=>`${item.edgeId}:${item.trainId}`).join('|'):this.overlayKind==='catchment'?`${state.railway.revision}|${state.stations.map(item=>`${item.id}:${item.classId}:${item.nodeId}`).join('|')}`:this.overlayKind==='industry'?state.industries.map(item=>`${item.id}:${item.definitionId}`).join('|'):'none';
    if(signature===this.overlaySignature)return;this.overlaySignature=signature;this.scene.remove(this.overlay);disposeObject(this.overlay);this.overlay=new THREE.Group();
    const line=(points:THREE.Vector3[],color:string,opacity=.9,closed=false)=>{const material=new THREE.LineBasicMaterial({color,transparent:opacity<1,opacity,depthTest:false,vertexColors:false}),object=new THREE.Line(new THREE.BufferGeometry().setFromPoints(closed?[...points,points[0]!.clone()]:points),material);object.renderOrder=8;this.overlay.add(object);};
    const circle=(position:Vec3,radius:number,color:string)=>{const points=Array.from({length:64},(_,index)=>{const angle=index/64*Math.PI*2,x=position.x+Math.cos(angle)*radius,z=position.z+Math.sin(angle)*radius;return new THREE.Vector3(x,this.terrain.sample(x,z).elevationM+2,z);});line(points,color,.82,true);};
    if(this.overlayKind==='catchment')for(const station of state.stations){const node=state.railway.nodes.find(item=>item.id===station.nodeId),radius=stationDefinition(station.classId)?.coverageRadiusM;if(node&&radius)circle(node.position,radius,'#e7cf87');}
    if(this.overlayKind==='industry')for(const industry of state.industries){const color=industry.definitionId==='forest'?'#91bd79':'#d79b68';circle(industry.position,150,color);line([new THREE.Vector3(industry.position.x,industry.position.y+2,industry.position.z),new THREE.Vector3(industry.position.x,industry.position.y+95,industry.position.z)],color);}
    if(this.overlayKind==='traffic'){const reserved=new Set(state.operations.reservations.map(item=>item.edgeId));for(const [edgeId,track] of this.geometry){const points=track.samples.map(sample=>new THREE.Vector3(sample.position.x,sample.position.y+1.8,sample.position.z));line(points,reserved.has(edgeId)?'#ed8b68':'#93a99a',reserved.has(edgeId)?1:.42);}}
    this.scene.add(markUiLayer(this.overlay));
  }
  setStress(state:GameState,enabled:boolean):void {
    this.scene.remove(this.trees);disposeObject(this.trees);this.trees=enabled?(this.assetLevels.has('norway-spruce')?this.authoredForest(20000):this.createForest(20000)):(this.assetLevels.has('norway-pine')?this.authoredScenery(state):this.assetLevels.has('norway-spruce')?this.authoredForest(this.profile.vegetation.density):this.createForest(this.profile.vegetation.density));this.scene.add(this.trees);
    this.scene.remove(this.buildings);disposeObject(this.buildings);this.town.reset();this.buildings=new THREE.Group();if(enabled&&this.assetLevels.has('norway-house-red-white'))this.buildings=this.legacyAuthoredBuildings(state,2000);else if(!enabled&&this.assetLevels.has('norway-house-red-white'))this.buildings=this.authoredSettlements(state);else if(this.assetLevels.has('norway-house-red-white'))this.buildings=this.legacyAuthoredBuildings(state,360);else this.createBuildings(state,enabled?2000:90);this.scene.add(this.buildings);
    if(this.stressTrains){this.scene.remove(this.stressTrains);disposeObject(this.stressTrains);this.stressTrains=null;}
    if(this.stressTrack){this.scene.remove(this.stressTrack);disposeObject(this.stressTrack);this.stressTrack=null;}
    this.stressCount=enabled?100:1;
    if(enabled) {
      this.stressTrains=new THREE.InstancedMesh(new THREE.BoxGeometry(2.8,3.2,10),new THREE.MeshStandardMaterial({color:'#b24c37'}),99);this.stressTrains.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.stressTrains.frustumCulled=false;this.scene.add(this.stressTrains);
      const positions:number[]=[];
      for(let i=0;i<5000;i++){const x=200+(i%100)*32,z=200+Math.floor(i/100)*65,y=Math.max(4,this.terrain.sample(x,z).elevationM)+1;positions.push(x,y,z,x+25,y,z+10);}
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));this.stressTrack=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:'#bba784'}));this.scene.add(this.stressTrack);
    }
  }
  setTrees(visible:boolean):void {this.trees.visible=visible;}
  setTerrainBlockout(enabled:boolean):void {if(enabled){this.terrainBlockoutMaterial??=new THREE.MeshStandardMaterial({color:'#8b9188',roughness:1,metalness:0});setTerrainMaterial(this.landscape,this.terrainBlockoutMaterial);}else{setTerrainMaterial(this.landscape,this.terrainSurfaceMaterial);this.terrainBlockoutMaterial?.dispose();this.terrainBlockoutMaterial=null;}}
  private platformEra='';
  private electrificationKey(state:Readonly<GameState>):string {return Object.entries(state.operations.infrastructure).filter(([,item])=>item.electrified).map(([edgeId])=>edgeId).sort().join('|');}
  private rebuildTracks(state:Readonly<GameState>):void {
    this.scene.remove(this.trackGroup);disposeObject(this.trackGroup);this.trackGroup=new THREE.Group();
    this.platformEra=settlementEra(currentYear(state));this.geometry=compileGraph(structuredClone(state.railway));this.railwayRevision=state.railway.revision;this.railwaySignature=railwayKey(state);this.electrificationSignature=this.electrificationKey(state);
    // Turnouts and loop signals: timbers, frog and check rails on top of the two plain tracks that meet there.
    const turnouts=turnoutLayout(state,this.geometry),detailed=detailedTrack(this.realism.shared);this.turnoutsDetailed=detailed;
    for(const [edgeId,track] of this.geometry){this.trackGroup.add(createTrack(track,this.terrain,this.realism.shared,turnouts.options.get(edgeId)));if(state.operations.infrastructure[edgeId]?.electrified)this.trackGroup.add(createElectrification(track,this.realism.shared));}
    this.trackGroup.add(createTurnouts(turnouts.turnouts,{rail:createTrackMaterials(this.realism.shared).rail,sleeper:detailed?createDetailedTrackMaterials(this.realism.shared).sleeper:createTrackMaterials(this.realism.shared).sleeper},detailed));
    const signals=createSignals(turnouts.signals,currentYear(state));this.trackGroup.add(signals.group);this.syncSignals=signals.sync;
    // Level crossings: deck and ramps on the built track; the street itself comes from the road planner.
    const headingAt=(point:{x:number;z:number})=>{let best=Infinity,heading=0;for(const track of this.geometry.values())for(let i=1;i<track.samples.length;i++){const a=track.samples[i-1]!.position,b=track.samples[i]!.position,d=Math.hypot((a.x+b.x)/2-point.x,(a.z+b.z)/2-point.z);if(d<best){best=d;heading=Math.atan2(b.x-a.x,b.z-a.z);}}return heading;};
    this.trackGroup.add(createLevelCrossings(state.operations.network.crossings.map(crossing=>({...crossing,trackHeadingRad:headingAt(crossing.position)})),currentYear(state),(x,z)=>this.terrain.sample(Math.max(0,Math.min(this.terrain.widthM,x)),Math.max(0,Math.min(this.terrain.depthM,z))).elevationM));
    // Goods sheds are pack models shared with other scenes: they live outside the disposable track group.
    for(const child of [...this.stationExtras.children])this.stationExtras.remove(child);
    for(const station of state.stations){
      const node=state.railway.nodes.find(item=>item.id===station.nodeId);if(!node)continue;
      const edge=state.railway.edges.find(item=>item.from===node.id||item.to===node.id),other=edge?state.railway.nodes.find(item=>item.id===(edge.from===node.id?edge.to:edge.from)):undefined;
      // The loading point of a private siding: no platform and no building, a buffer stop at the end of its track.
      if(station.layout.kind==='works-siding'){
        if(other){const stop=createBufferStop();stop.position.set(node.position.x,node.position.y,node.position.z);stop.rotation.y=Math.atan2(node.position.x-other.position.x,node.position.z-other.position.z);stop.userData.selection={kind:'station',id:station.id} satisfies WorldSelection;this.trackGroup.add(stop);}
        continue;
      }
      const yaw=station.layout.kind==='single-platform'?station.layout.orientationRad:other?Math.atan2(-(other.position.x-node.position.x),-(other.position.z-node.position.z)):0;
      const platform=createStationPlatform(station.layout.kind==='single-platform'?station.layout.pad.lengthM:28,currentYear(state),this.content.presentation.proceduralScenery==='southwest-study');platform.position.set(node.position.x,node.position.y,node.position.z);platform.rotation.y=yaw;platform.userData.selection={kind:'station',id:station.id} satisfies WorldSelection;this.trackGroup.add(platform);
      if(station.layout.kind==='single-platform') {
        // Further platform tracks get a narrow side platform, a bay its buffer stop; a goods shed stands past the platform on the building side.
        for(const track of station.layout.tracks??[])platform.add(createTrackTwoFurniture(station.layout.pad.lengthM,track.offsetM,track.bay==='a'?1:track.bay==='b'?-1:null));
        platform.updateMatrixWorld(true);
        const shedId=['norway-goods-shed-1900-1','shared-goods-shed-1900-1'].find(id=>this.assetLevels.has(id));
        if(station.layout.freight&&shedId){const shed=this.cloneLod(shedId,320),spot=platform.localToWorld(new THREE.Vector3(STATION_PLATFORM_EDGE_M+STATION_PLATFORM_WIDTH_M+5,0,station.layout.pad.lengthM/2-12)),x=spot.x,z=spot.z;
          shed.position.set(x,this.terrain.sample(Math.max(0,Math.min(this.terrain.widthM,x)),Math.max(0,Math.min(this.terrain.depthM,z))).elevationM,z);shed.rotation.y=yaw+Math.PI;shed.userData.selection={kind:'station',id:station.id} satisfies WorldSelection;if(!this.stationExtras.parent)this.scene.add(this.stationExtras);this.stationExtras.add(shed);}
      }
    }
    this.tunnelView.rebuild(state,this.geometry);
    this.scene.add(this.trackGroup);if(this.assetLevels.size>0){this.rebuildAuthoredInfrastructure(state);this.replaceAuthoredScenery(state);}
    this.realism.worldChanged(state,this.settlementPaths);
  }
  private rebuildTerrain(state:Readonly<GameState>):void {const previous=this.landscape,next=terrainMesh(this.terrain,this.profile,this.realism.shared);next.visible=previous.visible;this.scene.remove(previous);disposeTerrainGeometry(previous);this.terrainSurfaceMaterial.dispose();this.landscape=next;this.terrainSurfaceMaterial=next.material;this.terrainRevision=state.operations.terrain.revision;if(this.terrainBlockoutMaterial)setTerrainMaterial(this.landscape,this.terrainBlockoutMaterial);this.scene.add(this.landscape);this.terrainErrorM=0;this.verifyTerrain();this.realism.worldChanged(state,this.settlementPaths);}
  focus(position:Vec3):void {this.follow=false;this.controls.target.set(position.x,position.y,position.z);this.camera.position.set(position.x+160,position.y+110,position.z+190);this.controls.update();}
  canFollowTrain():boolean {return followTarget(this.modelState)!==undefined;}
  followTrain(id?:string):boolean {
    const preferred=id??(this.selection?.kind==='train'?this.selection.id:undefined),train=followTarget(this.modelState,preferred)??(id===undefined?followTarget(this.modelState):undefined);
    if(!train)return false;
    const position=motionPosition(train.motion,this.geometry);this.trainPosition.set(position.x,position.y,position.z);this.focus(position);
    this.camera.position.copy(this.trainPosition).add(new THREE.Vector3(35,21,45));this.camera.position.y=Math.max(this.camera.position.y,this.terrain.sample(Math.max(0,Math.min(this.terrain.widthM,this.camera.position.x)),Math.max(0,Math.min(this.terrain.depthM,this.camera.position.z))).elevationM+8);
    this.followedTrainId=train.id;this.follow=true;this.followLiftM=Math.max(0,this.camera.position.y-position.y-21);this.controls.update();return true;
  }
  setVehicleInspection(view:'front'|'left'|'right'|'roof',assetId='nord-2-6-0'):void {if(!this.assetLevels.has(assetId))return;if(this.inspectionAssetId!==assetId){if(this.inspectionModel){this.scene.remove(this.inspectionModel);disposeObject(this.inspectionModel);}this.inspectionModel=this.cloneLod(assetId);this.inspectionAssetId=assetId;this.inspectionModel.position.set(0,100,0);this.scene.add(this.inspectionModel);}this.landscape.visible=false;this.water.visible=false;this.shoreContact.visible=false;this.waterfall.visible=false;this.trackGroup.visible=false;this.infrastructureModels.visible=false;this.buildings.visible=false;this.works.group.visible=false;this.trees.visible=false;for(const model of this.trainModels.values())model.group.visible=false;for(const station of this.stationModels.values())station.visible=false;const car=this.inspectionModel!;car.updateMatrixWorld(true);const origin=car.getWorldPosition(new THREE.Vector3()),target=origin.clone().add(new THREE.Vector3(0,2.5,0)),probe=car.getObjectByName('forward_probe')?.getWorldPosition(new THREE.Vector3()),forward=(probe??origin.clone().add(new THREE.Vector3(0,0,-1))).sub(origin).setY(0).normalize(),right=new THREE.Vector3(forward.z,0,-forward.x),offset=view==='front'?forward.multiplyScalar(21).add(new THREE.Vector3(0,4,0)):view==='left'?right.multiplyScalar(-24).add(new THREE.Vector3(0,5,0)):view==='right'?right.multiplyScalar(24).add(new THREE.Vector3(0,5,0)):right.multiplyScalar(10).addScaledVector(forward,-8).add(new THREE.Vector3(0,21,0));this.follow=false;this.controls.target.copy(target);this.camera.position.copy(target).add(offset);this.controls.update();}
  /** Carries the follow camera over a mountain ahead of time and lowers it again behind the tunnel. */
  private liftFollowCamera(delta:THREE.Vector3):void {
    const {camera,controls}=this,travelledM=Math.hypot(delta.x,delta.z),baseY=camera.position.y-this.followLiftM,ground=(aheadM:number)=>{const x=camera.position.x+(travelledM>0?delta.x/travelledM*aheadM:0),z=camera.position.z+(travelledM>0?delta.z/travelledM*aheadM:0);return x>=0&&z>=0&&x<=this.terrain.widthM&&z<=this.terrain.depthM?this.terrain.sample(x,z).elevationM:-Infinity;};
    const here=ground(0),needed=Math.max(here,ground(20),ground(45))+14-baseY;
    this.followLiftM=followLift(this.followLiftM,Math.max(needed,controls.target.y+4-baseY),here+9-baseY,travelledM);camera.position.y=baseY+this.followLiftM;
  }
  setTunnelViewMode(mode:TunnelViewMode):void {this.tunnelView.setMode(mode);}
  /** How far the followed train still has to go underground, or null in the open. */
  tunnelStatus():TunnelStatus|null {return this.tunnelView.currentStatus();}
  setCameraPreset(id:string):void {if(this.terrain.widthM<=4000){this.regional();return;}const preset=this.content.presentation.cameraPresets[id];if(!preset)throw new Error(`Unknown camera preset: ${id}`);const sample=this.terrain.sample(preset.targetXZ.x,preset.targetXZ.z),target=new THREE.Vector3(preset.targetXZ.x,sample.elevationM,preset.targetXZ.z);this.follow=false;this.controls.target.copy(target);this.camera.position.set(target.x+preset.offset.x,target.y+preset.offset.y,target.z+preset.offset.z);this.controls.update();}
  setCameraSweep(progress:number):void {const ids=this.content.presentation.cameraSweep;if(ids.length<2){this.regional();return;}const scaled=Math.max(0,Math.min(.999999,progress))*(ids.length-1),index=Math.floor(scaled),mix=scaled-index,a=this.content.presentation.cameraPresets[ids[index]!]!,b=this.content.presentation.cameraPresets[ids[index+1]!]!,x=THREE.MathUtils.lerp(a.targetXZ.x,b.targetXZ.x,mix),z=THREE.MathUtils.lerp(a.targetXZ.z,b.targetXZ.z,mix),target=new THREE.Vector3(x,this.terrain.sample(x,z).elevationM,z),offset=new THREE.Vector3(a.offset.x,a.offset.y,a.offset.z).lerp(new THREE.Vector3(b.offset.x,b.offset.y,b.offset.z),mix);this.follow=false;this.controls.target.copy(target);this.camera.position.copy(target).add(offset);this.controls.update();}
  private showWorld():void {if(this.inspectionModel){this.scene.remove(this.inspectionModel);disposeObject(this.inspectionModel);this.inspectionModel=null;this.inspectionAssetId='';}this.landscape.visible=true;this.water.visible=this.terrain.waterLevelM!==null;this.shoreContact.visible=this.terrain.waterLevelM!==null;this.waterfall.visible=this.content.worldGenerator.landforms.waterfall!==null;this.trackGroup.visible=true;this.infrastructureModels.visible=true;this.buildings.visible=true;this.works.group.visible=true;this.trees.visible=true;for(const model of this.trainModels.values())model.group.visible=true;for(const station of this.stationModels.values())station.visible=true;}
  entry():void {this.showWorld();if(this.terrain.widthM>4000){this.setCameraPreset(this.content.presentation.entryCameraId);return;}this.follow=false;this.controls.target.set(1850,80,1970);this.camera.position.set(2010,190,2160);this.controls.update();}
  regional():void {this.showWorld();if(this.terrain.widthM>4000){this.setCameraPreset('regional');return;}this.follow=false;this.controls.target.set(1850,80,1970);this.camera.position.set(3500,1750,3900);this.controls.update();}
  resize():void {const {width,height}=this.canvas.getBoundingClientRect();this.renderer.setSize(width,height,false);this.camera.aspect=width/height;this.camera.updateProjectionMatrix();this.realism.resize(width,height,this.renderer.getPixelRatio());}
  nudgeCamera(zoom:number,turnRad:number):void {if(turnRad)this.controls.rotateLeft(turnRad);if(zoom!==1)this.controls.dollyIn(zoom);}
  update(previous:Readonly<GameState>,current:Readonly<GameState>,alpha:number):void {
    this.modelState=current;this.syncLabels(current);if(current.operations.terrain.revision!==this.terrainRevision)this.rebuildTerrain(current);if(this.platformEra!==settlementEra(currentYear(current))||current.railway.revision!==this.railwayRevision||railwayKey(current)!==this.railwaySignature||this.electrificationKey(current)!==this.electrificationSignature||(current.railway.nodes.some(node=>node.turnout)&&detailedTrack(this.realism.shared)!==this.turnoutsDetailed))this.rebuildTracks(current);else if(this.buildings.userData.roadEra!==streetEra(currentYear(current))||this.buildings.userData.roadTerrainRevision!==current.operations.terrain.revision)this.addVillageRoads(this.buildings,current);else if(this.buildings.userData.town&&this.town.changed(current))this.growTowns(current);this.updateTrainModels(current);this.syncSignals(current);this.syncStationModels(current);
    this.syncOverlay(current);this.syncSelectionMarker(current);
    if(this.follow){const lead=followTarget(current,this.followedTrainId);if(!lead)this.follow=false;else{const old=this.trainPosition.clone(),position=motionPosition(lead.motion,this.geometry);this.trainPosition.set(position.x,position.y,position.z);const delta=this.trainPosition.clone().sub(old);this.controls.target.add(delta);this.camera.position.add(delta);this.liftFollowCamera(delta);}}
    const shift=new THREE.Vector3((this.keys.has('KeyD')?1:0)-(this.keys.has('KeyA')?1:0),0,(this.keys.has('KeyS')?1:0)-(this.keys.has('KeyW')?1:0)).applyAxisAngle(this.camera.up,this.controls.getAzimuthalAngle());
    if(!this.planningGesture&&shift.lengthSq()){shift.multiplyScalar(this.camera.position.distanceTo(this.controls.target)*.006);this.camera.position.add(shift);this.controls.target.add(shift);this.follow=false;}
    const {x,z}=this.camera.position;
    if(!this.inspectionModel&&x>=0&&z>=0&&x<=this.terrain.widthM&&z<=this.terrain.depthM)this.camera.position.y=Math.max(this.camera.position.y,this.terrain.sample(x,z).elevationM+8);
    if(!this.planningGesture)this.controls.update();this.sun.target.position.copy(this.controls.target);this.sun.position.copy(this.controls.target).add(this.sunOffset);this.updateSceneryLod();this.updateSouthwestLod();this.town.updateLod();
    const visualTimeS=this.realism.advanceClock(current.tick*.05);
    this.events.sync(current);
    this.works.update(previous,current,alpha);if(this.works.needsRebuild&&this.assetLevels.size>0)this.replaceAuthoredScenery(current);
    this.traffic.update(previous,current,alpha);
    this.water.material.uniforms.time!.value=visualTimeS;
    this.waterfall.material.uniforms.time!.value=visualTimeS;
    if(this.stressTrains){const dummy=new THREE.Object3D(),track=[...this.geometry.values()][1]!;for(let i=0;i<99;i++){const s=(i*11+current.tick*.9)%track.lengthM,p=sampleDistance(track,s),q=sampleDistance(track,Math.min(track.lengthM,s+1));dummy.position.set(p.x,p.y+1.6,p.z);dummy.rotation.y=Math.atan2(q.x-p.x,q.z-p.z);dummy.updateMatrix();this.stressTrains.setMatrixAt(i,dummy.matrix);}this.stressTrains.instanceMatrix.needsUpdate=true;}
    this.tunnelView.update({camera:this.camera,target:this.controls.target,followedId:this.follow?this.followedTrainId??null:null,viewportWidthPx:this.renderer.domElement.width,viewportHeightPx:this.renderer.domElement.height},this.inspectionModel===null);
    updateTerrainDraw(this.landscape,this.camera);
    this.realism.render();
  }
  project(position:Vec3,elevationOffset=25):{x:number;y:number;visible:boolean;front:boolean} {const vector=new THREE.Vector3(position.x,position.y+elevationOffset,position.z).project(this.camera),rect=this.canvas.getBoundingClientRect();return {x:(vector.x+1)*rect.width/2,y:(1-vector.y)*rect.height/2,visible:vector.z>-1&&vector.z<1&&Math.abs(vector.x)<1&&Math.abs(vector.y)<1,front:vector.z>-1&&vector.z<1};}
  pick(screenX:number,screenY:number):Vec3|null {const rect=this.canvas.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((screenX-rect.left)/rect.width*2-1,-(screenY-rect.top)/rect.height*2+1),this.camera);const point=ray.intersectObject(this.landscape)[0]?.point;return point?{x:point.x,y:point.y,z:point.z}:null;}
  pickEntity(screenX:number,screenY:number):WorldSelection|null {const rect=this.canvas.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((screenX-rect.left)/rect.width*2-1,-(screenY-rect.top)/rect.height*2+1),this.camera);const roots=[...this.trainModels.values()].map(item=>item.group as THREE.Object3D).concat([...this.stationModels.values()]);for(const hit of ray.intersectObjects(roots,true)){let object:THREE.Object3D|null=hit.object;while(object){if(object.userData.selection)return object.userData.selection as WorldSelection;object=object.parent;}}
    // A works is picked by the ground its buildings stand on.
    const ground=this.pick(screenX,screenY),industryId=ground?this.works.siteAt(ground.x,ground.z):null;return industryId?{kind:'industry',id:industryId} as WorldSelection:null;}
  /** Checks at four places that the drawn surface is the surface the simulation samples. A ray against the whole index walks all
   * 857,000 triangles (30 ms each); the cell under the point is looked for in its chunk of the index (terrain-mesh.ts). */
  private verifyTerrain():void {
    this.landscape.updateMatrixWorld(true);const scale=this.terrain.widthM/4000,geometry=this.landscape.geometry,range={...geometry.drawRange},{columns,rows,cellM}=this.terrain;
    for(const [x,z] of [[2173,1857],[2411,932],[1601,2047],[2809,2991]]){
      const sx=x!*scale,sz=z!*scale,ray=new THREE.Raycaster(new THREE.Vector3(sx,3000,sz),new THREE.Vector3(0,-1,0)),window=terrainCellRange(this.landscape,this.terrain,Math.min(columns-2,Math.floor(sx/cellM)),Math.min(rows-2,Math.floor(sz/cellM)));
      // First the chunk of the index that lists the cell, on the terrain mesh itself; if the cell is an earthwork patch, the chunk meshes answer.
      geometry.setDrawRange(window.start,window.count);this.landscape.userData.rayWindow=true;let hit=window.count>0?ray.intersectObject(this.landscape,false)[0]:undefined;this.landscape.userData.rayWindow=false;geometry.setDrawRange(range.start,range.count);hit??=ray.intersectObject(this.landscape)[0];
      if(!hit)throw new Error('Terrain raycast missed');this.terrainErrorM=Math.max(this.terrainErrorM,Math.abs(hit.point.y-this.terrain.sample(sx,sz).elevationM));
    }
    if(this.terrainErrorM>.001)throw new Error('Rendered terrain differs from simulation');
  }
  stats():RenderStats {const info=this.renderer.info,realism=this.realism.diagnostics(),measured=realism.calls.total>0,first=[...this.trainModels.values()][0]?.cars[0],terrainPatchCells=this.terrain instanceof EngineeredTerrain?this.terrain.affectedCellKeys().size:0,patchDivisions=Math.max(1,Math.ceil(this.terrain.cellM/ENGINEERED_PATCH_CELL_M));return {calls:measured?realism.calls.shadowAndMain:info.render.calls,triangles:measured?realism.triangles.main+realism.triangles.shadow:info.render.triangles,frameCalls:info.render.calls,frameTriangles:info.render.triangles,terrainTriangles:(this.landscape.geometry.getIndex()?.count??this.landscape.geometry.getAttribute('position').count)/3,terrainPatchTriangles:terrainPatchCells*patchDivisions*patchDivisions*2,geometries:info.memory.geometries,textures:info.memory.textures,trees:this.treeCount,detailedTrees:this.detailedTreeCount,simplifiedTrees:this.simplifiedTreeCount,buildings:this.buildingCount,trains:this.stressTrains?this.stressCount:this.trainModels.size,lod:first?.getCurrentLevel()??0,terrainErrorM:this.terrainErrorM,terrainPatchCells,...this.structureCounts,contextLost:this.renderer.getContext().isContextLost(),tunnelView:this.tunnelView.diagnostics(),realism,works:this.works.diagnostics()};}
  /** Test probe only: renders the current view `frames` times back to back and waits for the GPU to finish (a one-pixel read-back).
   * Returns milliseconds per frame, CPU submission and GPU execution together, free of vsync and of the GPU's idle clocking. */
  debugBenchmark(frames:number):number {
    const gl=this.renderer.getContext(),pixel=new Uint8Array(4),settle=()=>{this.renderer.setRenderTarget(null);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);};
    this.realism.render();settle();const started=performance.now();for(let frame=0;frame<frames;frame++)this.realism.render();settle();return (performance.now()-started)/frames;
  }
  /** Test probe only: the scene's top-level objects with drawable triangle totals; `toggle` shows or hides those whose label matches. Used to attribute GPU time to parts of the scene. */
  debugSceneParts(toggle?:{match:string;visible:boolean}):{index:number;label:string;visible:boolean;meshes:number;triangles:number}[] {
    const pattern=toggle?new RegExp(toggle.match):null;
    return this.scene.children.map((child,index)=>{
      let meshes=0,triangles=0,inner='';child.traverse(object=>{if(!inner&&object!==child&&object.name)inner=object.name;if(object instanceof THREE.Mesh&&object.visible){meshes++;const geometry=object.geometry as THREE.BufferGeometry,count=(geometry.getIndex()?.count??geometry.getAttribute('position')?.count??0)/3;triangles+=count*(object instanceof THREE.InstancedMesh?object.count:1);}});
      const label=`${index}:${child.type}:${child.name||String(child.userData.debugLabel??'')||inner}`;if(pattern?.test(label))child.visible=toggle!.visible;
      return {index,label,visible:child.visible,meshes,triangles:Math.round(triangles)};
    });
  }
  /** Player graphics settings. Applies to the running scene without rebuilding it. */
  setGraphicsQuality(quality:GraphicsQuality):void {this.realism.setQuality(quality);this.town.setQuality(quality);}
  /** A building or site changed. The houses move into a new group so that shadow stand-ins and ground cover take the new plots; streets stay, only new door paths are added. */
  private growTowns(state:Readonly<GameState>):void {
    const previous=this.buildings,next=new THREE.Group();next.userData.town=true;next.visible=previous.visible;
    for(const child of [...previous.children])next.add(child);
    this.scene.remove(previous);this.buildings=next;this.scene.add(next);this.addVillageRoads(next,state);
  }
  /** Test probe: camera at `offset` from `target`, for close views that no preset covers. */
  lookFrom(target:Vec3,offset:Vec3):void {this.follow=false;this.controls.target.set(target.x,target.y,target.z);this.camera.position.set(target.x+offset.x,target.y+offset.y,target.z+offset.z);this.controls.update();}
  /** Test probe: plots, sites and eras per town. */
  townReport():Record<string,unknown> {return this.town.report();}
  /** How many houses a platform track from `a` to `b` would take: the town rebuilds without the plots beside new track. */
  housesTakenBy(a:{x:number;z:number},b:{x:number;z:number}):number {return this.town.housesNearLine(a,b,TRACK_CLEARANCE_M);}
  /** Test probe: draw the towns as they would be `days` later (real rules, every town served). Nothing is saved. */
  townFastForward(options:Partial<FastForwardOptions>):Record<string,unknown> {this.town.setFastForward(options);if(this.buildings.userData.town&&this.town.changed(this.modelState))this.growTowns(this.modelState);return this.town.report();}
  dispose():void {window.removeEventListener('resize',this.onResize);window.removeEventListener('keydown',this.keyDown);window.removeEventListener('keyup',this.keyUp);window.removeEventListener('blur',this.clearKeys);this.controls.removeEventListener('start',this.controlStart);this.controls.dispose();if(this.terrainBlockoutMaterial){setTerrainMaterial(this.landscape,this.terrainSurfaceMaterial);this.terrainBlockoutMaterial.dispose();this.terrainBlockoutMaterial=null;}this.events.dispose();this.works.dispose();this.traffic.dispose();this.realism.dispose();this.tunnelView.dispose();this.town.dispose();disposeObject(this.scene);if(this.ownsRenderer){this.renderer.dispose();this.renderer.forceContextLoss();}}
}
export class CampaignRenderHost {
  readonly renderer:THREE.WebGLRenderer;
  private disposed=false;
  /** Decoded asset packs, kept from one session to the next. */
  private readonly packs=new PackLibrary();
  /** Applied to every scene this host creates. Player preference, never part of a save. */
  private quality:GraphicsQuality;
  constructor(private readonly canvas:HTMLCanvasElement,quality:GraphicsQuality=graphicsPresets[defaultGraphicsPreset]) {this.quality=quality;this.renderer=createWebGLRenderer(canvas);configureWebGLRenderer(this.renderer);}
  /** Quality for scenes created from now on. Update a running scene with FjordRenderer.setGraphicsQuality. */
  setQuality(quality:GraphicsQuality):void {this.quality=quality;}
  create(terrain:GridTerrain,state:GameState,content:CampaignContent):FjordRenderer {if(this.disposed)throw new Error('Render host is disposed');if(!['fjord','terrain-study'].includes(content.presentation.rendererId))throw new Error(`Unsupported renderer: ${content.presentation.rendererId}`);return new FjordRenderer(this.canvas,terrain,state,content,this.renderer,this.quality,this.packs);}
  dispose():void {if(this.disposed)return;this.packs.dispose();this.renderer.dispose();this.renderer.forceContextLoss();this.disposed=true;}
}
interface DecodedPack {manifest:PackManifest;textures:Map<string,THREE.Texture>;assets:{asset:PackAsset;scenes:THREE.Group[]}[]}
/** Fetches and decodes an asset pack once and keeps the result for the next sessions of the same region: a company started from
 * the menu used to fetch and parse all model files a second time. The decoded scenes are never drawn and never changed; every
 * session works on `freshCopy`. Holds the two packs used last. */
export class PackLibrary {
  private readonly packs=new Map<string,Promise<DecodedPack>>();
  load(manifestUrl:string,label:string):Promise<DecodedPack> {
    const known=this.packs.get(manifestUrl);if(known){this.packs.delete(manifestUrl);this.packs.set(manifestUrl,known);return known;}
    const loading=(async():Promise<DecodedPack>=>{
      const response=await fetch(manifestUrl);if(!response.ok)throw new Error(`${label} asset manifest could not be loaded`);
      const manifest=await response.json() as PackManifest;if(!Array.isArray(manifest.assets))throw new Error(`${label} asset manifest is incompatible`);
      const loader=new GLTFLoader(),textureLoader=new THREE.TextureLoader(),textures=new Map<string,THREE.Texture>();
      await Promise.all((manifest.textures??[]).map(async definition=>{const value=await textureLoader.loadAsync(definition.path);value.colorSpace=definition.colorSpace==='srgb'?THREE.SRGBColorSpace:THREE.NoColorSpace;value.wrapS=value.wrapT=THREE.RepeatWrapping;value.userData.assetLibrary=true;value.userData.packLibrary=true;textures.set(definition.id,value);}));
      const assets=await Promise.all(manifest.assets.map(async asset=>({asset,scenes:(await Promise.all(asset.lods.map(lod=>loader.loadAsync(lod.path)))).map(result=>result.scene)})));
      for(const {scenes} of assets)for(const scene of scenes)scene.traverse(object=>{if(object instanceof THREE.Mesh)for(const material of Array.isArray(object.material)?object.material:[object.material])for(const value of Object.values(material))if(value instanceof THREE.Texture)value.userData.packLibrary=true;});
      return {manifest,textures,assets};
    })();
    this.packs.set(manifestUrl,loading);loading.catch(()=>{if(this.packs.get(manifestUrl)===loading)this.packs.delete(manifestUrl);});
    while(this.packs.size>2){const [oldest,pack]=this.packs.entries().next().value!;this.packs.delete(oldest);void pack.then(release,()=>{});}
    return loading;
  }
  dispose():void {for(const pack of this.packs.values())void pack.then(release,()=>{});this.packs.clear();}
}
function release(pack:DecodedPack):void {for(const texture of pack.textures.values())texture.dispose();for(const {scenes} of pack.assets)for(const scene of scenes)disposeObject(scene,true,true);}
/** A copy of a decoded model for one session: own nodes, own geometry and own materials (a session merges and disposes
 * geometry, and binds textures and shader hooks to materials). Only the textures are shared. */
function freshCopy(source:THREE.Group):THREE.Group {
  const copy=source.clone(true),materials=new Map<THREE.Material,THREE.Material>(),own=(material:THREE.Material)=>{let clone=materials.get(material);if(!clone){clone=material.clone();materials.set(material,clone);}return clone;};
  const geometries=new Map<THREE.BufferGeometry,THREE.BufferGeometry>();
  copy.traverse(object=>{if(!(object instanceof THREE.Mesh))return;let geometry=geometries.get(object.geometry);if(!geometry){geometry=(object.geometry as THREE.BufferGeometry).clone();geometries.set(object.geometry,geometry);}object.geometry=geometry;object.material=Array.isArray(object.material)?object.material.map(own):own(object.material);});return copy;
}
function createWebGLRenderer(canvas:HTMLCanvasElement):THREE.WebGLRenderer {return new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}
function configureWebGLRenderer(renderer:THREE.WebGLRenderer):void {
  // Reading a program's log makes the browser finish compiling it on the spot (160 ms in a company start). Development and test
  // builds keep the check, because the browser specs fail on shader errors; a release build lets the driver compile in the background.
  const env=(import.meta as {env?:{DEV?:boolean;MODE?:string}}).env;renderer.debug.checkShaderErrors=env===undefined||env.DEV===true||env.MODE==='test';
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;}
function terrainSize(terrain:GridTerrain):number {return Math.max(terrain.widthM,terrain.depthM);}
function railwayKey(state:Readonly<GameState>):string {return `${state.railway.revision}|${state.railway.nodes.map(node=>`${node.id}:${node.position.x}:${node.position.y}:${node.position.z}`).join(',')}|${state.railway.edges.map(edge=>`${edge.id}:${edge.from}:${edge.to}`).join(',')}`;}
/** `pack`: also release textures that belong to a decoded pack (PackLibrary). A scene leaves them alone: the next session of the region draws with them. */
export function disposeObject(root:THREE.Object3D,disposeSharedTextures=root instanceof THREE.Scene,pack=false):void {
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();
  root.traverse(object=>{if(object instanceof THREE.Mesh||object instanceof THREE.Line||object instanceof THREE.Points){geometries.add(object.geometry);for(const material of Array.isArray(object.material)?object.material:[object.material])materials.add(material);}if(object instanceof THREE.InstancedMesh)object.dispose();if(object instanceof THREE.DirectionalLight||object instanceof THREE.SpotLight||object instanceof THREE.PointLight)object.shadow.dispose();});
  const textures=new Set<THREE.Texture>();for(const material of materials)for(const value of Object.values(material))if(value instanceof THREE.Texture)textures.add(value);
  geometries.forEach(g=>g.dispose());textures.forEach(t=>{if(t.userData.packLibrary===true?pack:disposeSharedTextures||!t.userData.assetLibrary)t.dispose();});materials.forEach(m=>m.dispose());
}
