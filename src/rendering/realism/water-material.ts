// Owner B. Technique 8: water shading. The geometry stays in FjordRenderer.createWater().
//
// Tier low (and off) is the shader from before the realism work, unchanged. Medium and high
// swap in the shader below: scrolling slope textures, depth colour from the heightfield,
// Schlick Fresnel, sun glint, scene fog; high adds foam. The planar reflection is sampled
// whenever planar-reflection.ts publishes one, on both tiers.
import * as THREE from 'three';
import type {GridTerrain} from '../../world/terrain.js';
import type {BiomeDefinition} from '../../world/profiles.js';
import {EngineeredTerrain} from '../../world/engineered-terrain.js';
import {tierAtLeast,type GraphicsQuality} from '../graphics-quality.js';
import type {RealismContext,RealismShared,RealismTechnique} from './shared.js';
import {WATER_SURFACE_OFFSET_M,WAVE_SLOPE_RANGE,bakeWaterDepth,packDepth,sampleDepth,shoreDistance,waterDepthTexture,waterGustTexture,waterNormalTexture,wetTiles,type WaterDepthField,type WetTile} from './water-textures.js';

/** Look of one water body. Colours are what an overcast noon would show, sRGB. */
interface WaterLook {
  deep:string;shallow:string;foam:string;
  /** Depth at which the shallow colour has mostly given way to the deep one, metres. */
  colourDepthM:number;
  /** Absorption per metre of the ground seen through the water. */
  extinction:number;
  /** Extra effective depth per metre from the shore; keeps flat inshore areas from looking like puddles. */
  offshoreSlope:number;
  /** Wave slope multiplier, foam band width in metres and foam strength. */
  waves:number;foamWidthM:number;foamAmount:number;
  /** Mean current, metres per second. */
  current:readonly [number,number];
}
const looks:Readonly<Record<string,WaterLook>>={
  // Fjord: cold, clear, sheltered. Rhine: silty, moving north. Tyne: open North Sea swell.
  norway:{deep:'#0f3a45',shallow:'#3f8f88',foam:'#e4efec',colourDepthM:11,extinction:.42,offshoreSlope:.05,waves:.8,foamWidthM:3.2,foamAmount:.7,current:[.05,.12]},
  rhine:{deep:'#36443a',shallow:'#737553',foam:'#dfe0d0',colourDepthM:4.2,extinction:.95,offshoreSlope:.012,waves:.72,foamWidthM:2.6,foamAmount:.45,current:[0,-.95]},
  tyne:{deep:'#1c3b49',shallow:'#5c8279',foam:'#edf1ec',colourDepthM:11,extinction:.5,offshoreSlope:.05,waves:1.15,foamWidthM:11,foamAmount:1,current:[-.1,.04]}
};
export function waterLook(profile:Readonly<BiomeDefinition>):WaterLook {
  const known=looks[profile.id];if(known)return known;
  const water=new THREE.Color(profile.palette.water),hex=(colour:THREE.Color)=>`#${colour.getHexString()}`;
  return {...looks.norway!,deep:hex(water.clone().multiplyScalar(.45)),shallow:hex(water.clone().lerp(new THREE.Color('#5fa39a'),.55))};
}

/** Slope layers: tile size in metres, rotation, scroll velocity in m/s, RMS slope. The first
 * two run against each other; the third is the long swell that survives at a distance. */
const layers=[
  {tileM:16.3,angle:.31,velocity:[.62,.34],slope:.075},
  {tileM:47.3,angle:-.83,velocity:[-1.05,-.58],slope:.058},
  {tileM:211,angle:1.21,velocity:[1.9,-1.3],slope:.034}
] as const;

const lowVertexShader='varying vec3 world; void main(){ vec4 p=modelMatrix*vec4(position,1.0); world=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }';
const lowFragmentShader=`uniform float time; uniform vec3 deep; uniform vec3 light; uniform vec3 sky; varying vec3 world;
        void main(){ float a=world.x*.024+world.z*.039+time*.42,b=world.x*.011-world.z*.027-time*.31;
        vec3 normal=normalize(vec3(cos(a)*.075+cos(b)*.045,1.0,sin(a)*.12-sin(b)*.05));vec3 viewDir=normalize(cameraPosition-world);
        float fresnel=pow(1.0-max(0.0,dot(normal,viewDir)),3.2),spark=pow(max(0.0,dot(normal,normalize(vec3(-.35,.8,.48)))),72.0);
        float variation=.5+.5*sin(world.x*.0047+world.z*.0061+sin(world.z*.0013));vec3 color=mix(deep,light,.11+variation*.08);color=mix(color,sky,fresnel*.42);color+=spark*.18;gl_FragColor=vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`;

const vertexShader=/* glsl */`
  #include <fog_pars_vertex>
  varying vec3 vWorld;
  void main(){
    vec4 p=modelMatrix*vec4(position,1.0);vWorld=p.xyz;
    vec4 mvPosition=viewMatrix*p;gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
  }`;

const fragmentShader=/* glsl */`
  #include <common>
  #include <fog_pars_fragment>
  uniform sampler2D waveMap;uniform sampler2D gustMap;uniform highp sampler2D depthMap;
  uniform vec4 gridInfo;            // columns, rows, cell size, surface offset
  uniform vec4 layerA[3];           // rotation cos/sin divided by tile size, tile size, RMS slope
  uniform vec2 layerOffset[3];uniform vec2 gustOffset;uniform vec2 foamOffset;uniform float lap;
  uniform vec3 waterDeep;uniform vec3 waterShallow;uniform vec3 foamColor;uniform vec3 skyLight;
  uniform vec4 optics;              // colour depth, extinction, offshore slope, foam width
  uniform float foamAmount;uniform float rfTierWater;
  uniform vec3 rfSunDirection;uniform vec3 rfSunColor;uniform vec3 rfHazeColor;uniform vec3 rfSkyZenith;uniform vec3 rfSkyHorizon;
  uniform sampler2D rfReflectionMap;uniform mat4 rfReflectionMatrix;uniform float rfReflectionStrength;
  uniform highp sampler2D reflectionDepth;uniform mat4 reflectionInverse;
  varying vec3 vWorld;

  // Depth and its ground slope on the same two triangles per cell the terrain mesh draws,
  // so foam and transparency end exactly where the land begins.
  vec3 groundPlane(vec2 grid){
    vec2 cell=clamp(floor(grid),vec2(0.0),gridInfo.xy-2.0),f=grid-cell;ivec2 i=ivec2(cell);
    float a=texelFetch(depthMap,i,0).r,b=texelFetch(depthMap,i+ivec2(1,0),0).r,c=texelFetch(depthMap,i+ivec2(0,1),0).r,d=texelFetch(depthMap,i+ivec2(1,1),0).r;
    vec2 gradient=f.x>=f.y?vec2(b-a,d-b):vec2(d-c,c-a);
    return vec3(a+dot(gradient,f),gradient/gridInfo.z);
  }
  vec3 skyRadiance(float up){return mix(rfSkyHorizon,rfSkyZenith,pow(clamp(up,0.0,1.0),.55));}

  // Metres from this water point to whatever its mirror ray hits.
  float mirrorDistance(vec2 uv){
    float z=texture2D(reflectionDepth,uv).r;if(z>=.999999)return 1e5;
    vec4 p=reflectionInverse*vec4(vec3(uv,z)*2.0-1.0,1.0);return distance(p.xyz/p.w,vWorld);
  }

  void main(){
    vec3 toEye=cameraPosition-vWorld;float eyeDistance=length(toEye);vec3 V=toEye/eyeDistance;V.y=max(V.y,.004);
    vec2 grid=vWorld.xz/gridInfo.z;vec3 plane=groundPlane(grid);
    // Dry ground keeps its own pixels even where the depth buffer cannot tell the two apart.
    if(plane.x+gridInfo.w<=0.0)discard;
    vec2 smoothDepth=texture2D(depthMap,(grid+.5)/gridInfo.xy).rg;
    float depth=max(0.0,plane.x+gridInfo.w),slope=max(length(plane.yz),.004);
    float cellShore=smoothstep(.04,.28,smoothDepth.y/gridInfo.z),shore=mix(min(depth/slope,gridInfo.z*2.0),max(smoothDepth.y,0.0),cellShore);

    // Metres of water covered by this pixel. Layers fade out before their detail can alias.
    vec2 px=dFdx(vWorld.xz),pz=dFdy(vWorld.xz);float major=max(length(px),length(pz)),minor=max(min(length(px),length(pz)),1e-4),footprint=max(minor,major/8.0);
    vec2 gust=texture2D(gustMap,vWorld.xz/2300.0+gustOffset).rg*.6+texture2D(gustMap,vec2(vWorld.z,-vWorld.x)/870.0-gustOffset*1.7).gr*.4;
    float breeze=smoothstep(.22,.78,gust.x),sheltered=smoothstep(0.0,90.0,shore);
    float energy=mix(.5,1.3,breeze)*mix(.6,1.0,sheltered);
    vec2 waveSlope=vec2(0.0);float lost=.00035;
    for(int i=0;i<3;i++){
      vec4 layer=layerA[i];vec2 uv=vec2(layer.x*vWorld.x-layer.y*vWorld.z,layer.y*vWorld.x+layer.x*vWorld.z)+layerOffset[i];
      vec2 s=(texture2D(waveMap,uv).rg*(255.0/127.0)-128.0/127.0)*${WAVE_SLOPE_RANGE.toFixed(1)};
      float rms=layer.w*energy,keep=1.0-smoothstep(.012,.14,footprint/layer.z);
      // Rotate the slope back from texture space into world space.
      waveSlope+=vec2(layer.x*s.x+layer.y*s.y,-layer.y*s.x+layer.x*s.y)*layer.z*rms*keep;
      lost+=rms*rms*(1.0-keep*keep*.92);
    }
    vec3 N=normalize(vec3(-waveSlope.x,1.0,-waveSlope.y));
    // Detail that no longer fits into a pixel becomes roughness instead of noise.
    float sigma=sqrt(lost),NoV=clamp(dot(N,V),.02,1.0);
    float fresnel=.02+.98*pow(1.0-NoV,5.0*exp(-2.69*sigma))/(1.0+22.7*pow(sigma,1.5));

    vec3 R=reflect(-V,N);R.y=abs(R.y);vec3 mirrored=skyRadiance(R.y+sigma*.35);
    if(rfReflectionStrength>0.0){
      vec4 p=rfReflectionMatrix*vec4(vWorld,1.0);vec2 uv=p.xy/p.w;
      vec3 right=normalize(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]));vec2 ahead=normalize(-V.xz+1e-5);
      // A tilted wave turns the ray by twice its slope. What stands close to the water (piers,
      // hulls, banks) moves little on screen, a distant mountain moves by the full angle.
      float hit=min(mirrorDistance(uv),min(mirrorDistance(uv+vec2(0.0,.012)),mirrorDistance(uv-vec2(0.0,.012))));
      float reach=clamp(hit/(hit+eyeDistance),.03,1.0);
      vec2 bend=clamp(vec2(dot(waveSlope,right.xz)*.5,dot(waveSlope,ahead)*1.35)*reach,-.12,.12);
      // A bent ray that lands on something much nearer would not have reached it: without this
      // check fragments of bridges and masts scatter over the water around their reflection.
      float landed=mirrorDistance(uv+bend);if(landed<hit){float nearer=clamp(landed/(landed+eyeDistance),.03,1.0);bend*=nearer/reach;reach=nearer;}
      uv+=bend;
      // Waves smear a reflection along the view direction, so the filter is vertical only.
      float smear=clamp(sigma*.5*reach,.0015,.045);
      vec4 seen=texture2D(rfReflectionMap,uv)*.34+(texture2D(rfReflectionMap,uv+vec2(.0008,smear*.5))+texture2D(rfReflectionMap,uv-vec2(.0008,smear*.5)))*.21+(texture2D(rfReflectionMap,uv+vec2(0.0,smear))+texture2D(rfReflectionMap,uv-vec2(0.0,smear)))*.12;
      // The target is cleared to alpha 0: where nothing was drawn the sky model shows through.
      mirrored=mirrored*(1.0-seen.a*rfReflectionStrength)+seen.rgb*rfReflectionStrength;
    }

    vec3 irradiance=(rfSunColor*max(rfSunDirection.y,0.0)+skyLight*2.1)*RECIPROCAL_PI;
    float opticalDepth=max(depth,max(smoothDepth.x,0.0)*cellShore)+shore*optics.z;
    vec3 body=mix(waterDeep,waterShallow,exp(-opticalDepth*2.2/optics.x));
    body*=(.9+.2*gust.y)*irradiance;
    // Light passing through wave flanks that face the sun.
    body*=1.0+clamp(dot(waveSlope,-rfSunDirection.xz),-.12,.2)*1.6;
    float path=(depth+shore*optics.z)/max(V.y,.25),clear=exp(-path*optics.y);

    vec3 H=normalize(V+rfSunDirection);float NoL=max(dot(N,rfSunDirection),0.0),NoH=max(dot(N,H),0.0),VoH=max(dot(V,H),0.0);
    float a2=clamp(2.0*lost,.0011,.09),lobe=NoH*NoH*(a2-1.0)+1.0,D=a2*RECIPROCAL_PI/(lobe*lobe);
    float visibility=.25/mix(max(NoL*NoV,.02),1.0,sqrt(a2)*.5);
    vec3 glint=min(rfSunColor*(D*visibility*(.02+.98*pow(1.0-VoH,5.0))*NoL),vec3(9.0));

    float alpha=1.0-(1.0-fresnel)*clear;
    vec3 color=(mirrored*fresnel+body*(1.0-fresnel)*(1.0-clear)+glint)/max(alpha,.02);
    // Fade out the last centimetres so the waterline is a soft wet edge, not a polygon cut.
    float edgeWidth=max(.45,major*1.2),edge=smoothstep(0.0,edgeWidth,shore);alpha*=edge;

    if(rfTierWater>2.5&&foamAmount>0.0){
      // Patches a few dozen metres long keep the foam from drawing an even outline.
      float patchy=texture2D(gustMap,vWorld.xz/310.0+gustOffset.yx).g*.65+texture2D(gustMap,vWorld.zx/97.0).r*.35;
      float width=optics.w*mix(.3,1.5,smoothstep(.25,.75,patchy));
      vec2 foamUv=vWorld.xz/11.0+foamOffset+waveSlope*.3;
      float cells=texture2D(waveMap,foamUv).a*.6+texture2D(waveMap,vec2(foamUv.y,-foamUv.x)*.37-foamOffset).a*.4;
      float wash=.5+.5*sin(lap+gust.x*19.0+patchy*9.0);
      float band=exp(-shore/(width*mix(.5,1.0,wash)));
      // A second, broken line travels toward the beach on open coasts.
      float swell=fract(shore/(optics.w*4.5)+lap*.16+patchy*1.6),breaker=smoothstep(.66,.93,swell)*(1.0-smoothstep(.93,1.0,swell))*exp(-shore/(optics.w*4.0))*smoothstep(.42,.62,patchy)*smoothstep(4.0,10.0,optics.w);
      float cover=clamp(band*.78+breaker*.6,0.0,.8),pattern=smoothstep(.92-cover,1.3-cover,cells+.16);
      // Too small to resolve: keep the average brightness instead of flickering texels.
      float resolved=1.0-smoothstep(.12,.7,footprint);
      float foam=clamp(mix(cover*.45,pattern,resolved),0.0,.92)*foamAmount*smoothstep(0.0,.5,shore+major*.1);
      color=mix(color,foamColor*irradiance*.86,foam/max(max(alpha,foam),.02));alpha=max(alpha,foam);
    }
    gl_FragColor=vec4(color,clamp(alpha,0.0,1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/** GPU data of one scene, shared by the material, the technique and the reflection pass. */
export class WaterResources {
  waves:THREE.DataTexture|null=null;gusts:THREE.DataTexture|null=null;depth:THREE.DataTexture|null=null;
  tiles:readonly WetTile[]=[];
  readonly offsets=layers.map(()=>new THREE.Vector2());readonly gustOffset=new THREE.Vector2();readonly foamOffset=new THREE.Vector2();readonly lap={value:0};
  /** Depth of the reflection pass and the matrix back to world space. planar-reflection.ts writes. */
  readonly reflectionDepth:{value:THREE.Texture|null}={value:null};readonly reflectionInverse={value:new THREE.Matrix4()};
  bakeMs=0;
  private field:WaterDepthField|null=null;private revision=0;private touched:ReadonlySet<string>=new Set();
  constructor(private readonly terrain:GridTerrain,private readonly look:WaterLook){}
  /** Bakes and uploads on first use, so tier low never pays for any of it. */
  ensure():void {
    if(this.terrain.waterLevelM===null||this.depth)return;
    const start=performance.now();this.waves=waterNormalTexture();this.gusts=waterGustTexture();
    this.field=bakeWaterDepth(this.terrain);this.depth=waterDepthTexture(this.field);this.tiles=wetTiles(this.field,this.terrain);
    if(this.terrain instanceof EngineeredTerrain){this.revision=this.terrain.revision;this.touched=new Set(this.terrain.affectedCellKeys());}
    this.bakeMs=performance.now()-start;
  }
  /** Earthworks changed: resample only the cells that are or were engineered. */
  refresh():void {
    if(!this.field||!this.depth||!(this.terrain instanceof EngineeredTerrain)||this.terrain.revision===this.revision)return;
    const next=new Set(this.terrain.affectedCellKeys()),{columns,rows,cellM,depth}=this.field;
    for(const key of new Set([...next,...this.touched])){const [ix,iz]=key.split(':').map(Number) as [number,number];for(const [dx,dz] of [[0,0],[1,0],[0,1],[1,1]] as const)if(ix+dx<columns&&iz+dz<rows)depth[(iz+dz)*columns+ix+dx]=sampleDepth(this.terrain,ix+dx,iz+dz);}
    this.revision=this.terrain.revision;this.touched=next;this.field={columns,rows,cellM,depth,shore:shoreDistance(depth,columns,rows,cellM)};
    packDepth(this.field,this.depth.image.data as unknown as Uint16Array<ArrayBuffer>);this.depth.needsUpdate=true;this.tiles=wetTiles(this.field,this.terrain);
  }
  /** Wrapped on the CPU in double precision; a long game would jitter in shader floats. */
  animate(timeS:number):void {
    const wrap=(value:number)=>value-Math.floor(value),[cx,cz]=this.look.current;
    layers.forEach((layer,index)=>{const vx=-(layer.velocity[0]+cx),vz=-(layer.velocity[1]+cz),c=Math.cos(layer.angle),s=Math.sin(layer.angle);this.offsets[index]!.set(wrap((c*vx-s*vz)*timeS/layer.tileM),wrap((s*vx+c*vz)*timeS/layer.tileM));});
    this.gustOffset.set(wrap(timeS*.0011),wrap(timeS*-.0007));this.foamOffset.set(wrap(timeS*(.011-cx/9)),wrap(timeS*(.007-cz/9)));this.lap.value=timeS*.55%(Math.PI*200);
  }
  dispose():void {this.waves?.dispose();this.gusts?.dispose();this.depth?.dispose();this.waves=this.gusts=this.depth=null;this.field=null;this.tiles=[];}
}
const resourcesByScene=new WeakMap<RealismShared,WaterResources>();
/** Water data of a scene. The reflection pass uses `tiles` to decide whether water is in view. */
export const waterResources=(shared:RealismShared):WaterResources|undefined=>resourcesByScene.get(shared);
export const detailedWater=(quality:GraphicsQuality):boolean=>tierAtLeast(quality.water,'medium');

/** Material for the water mesh. Called from FjordRenderer.createWater() once per scene.
 * Keep the uniform named `time`: the renderer writes `material.uniforms.time.value` every
 * frame. The upper tiers animate from `shared.uniforms.rfTime` instead. */
export function createWaterMaterial(shared:RealismShared,profile:Readonly<BiomeDefinition>,terrain:GridTerrain):THREE.ShaderMaterial {
  const look=waterLook(profile);let resources=resourcesByScene.get(shared);if(!resources){resources=new WaterResources(terrain,look);resourcesByScene.set(shared,resources);}
  const data=resources,own=shared.uniforms;
  const uniforms:Record<string,THREE.IUniform>={
    time:{value:0},deep:{value:new THREE.Color('#173f4a')},light:{value:new THREE.Color('#73999b')},sky:{value:new THREE.Color('#b7c9c7')},
    fogColor:{value:new THREE.Color()},fogDensity:{value:0},fogNear:{value:1},fogFar:{value:2000},
    waveMap:{value:null},gustMap:{value:null},depthMap:{value:null},
    gridInfo:{value:new THREE.Vector4(terrain.columns,terrain.rows,terrain.cellM,WATER_SURFACE_OFFSET_M)},
    layerA:{value:layers.map(layer=>new THREE.Vector4(Math.cos(layer.angle)/layer.tileM,Math.sin(layer.angle)/layer.tileM,layer.tileM,layer.slope*look.waves))},
    layerOffset:{value:data.offsets},gustOffset:{value:data.gustOffset},foamOffset:{value:data.foamOffset},lap:data.lap,
    waterDeep:{value:new THREE.Color(look.deep)},waterShallow:{value:new THREE.Color(look.shallow)},foamColor:{value:new THREE.Color(look.foam)},skyLight:{value:new THREE.Color(shared.atmosphere.skyColor)},
    optics:{value:new THREE.Vector4(look.colourDepthM,look.extinction,look.offshoreSlope,look.foamWidthM)},foamAmount:{value:look.foamAmount},
    rfTierWater:own.rfTierWater,rfSunDirection:own.rfSunDirection,rfSunColor:own.rfSunColor,rfHazeColor:own.rfHazeColor,rfSkyZenith:own.rfSkyZenith,rfSkyHorizon:own.rfSkyHorizon,
    rfReflectionMap:own.rfReflectionMap,rfReflectionMatrix:own.rfReflectionMatrix,rfReflectionStrength:own.rfReflectionStrength,
    reflectionDepth:data.reflectionDepth,reflectionInverse:data.reflectionInverse
  };
  const material=new THREE.ShaderMaterial({uniforms,vertexShader:lowVertexShader,fragmentShader:lowFragmentShader});
  let detailed=false;
  const apply=(quality:GraphicsQuality)=>{
    const next=detailedWater(quality)&&terrain.waterLevelM!==null;if(next){data.ensure();uniforms.waveMap!.value=data.waves;uniforms.gustMap!.value=data.gusts;uniforms.depthMap!.value=data.depth;}
    if(next===detailed)return;detailed=next;
    material.vertexShader=next?vertexShader:lowVertexShader;material.fragmentShader=next?fragmentShader:lowFragmentShader;
    material.transparent=next;material.fog=next;
    // One depth step is about 17 m at 12 km (near plane 0.5 m, 24 bit), so a 4 m river bed or
    // a shelving beach used to show through in flakes. Pull the surface a few steps closer.
    material.polygonOffset=next;material.polygonOffsetFactor=0;material.polygonOffsetUnits=next?-6:0;material.needsUpdate=true;
  };
  apply(shared.quality);const unsubscribe=shared.subscribe(apply);material.addEventListener('dispose',unsubscribe);
  return material;
}

/** Lifecycle for water resources that live outside the material object, such as baked depth
 * and normal DataTextures. `disposeObject` cannot see textures inside ShaderMaterial
 * uniforms, so dispose them here. */
export function createWaterTechnique(context:RealismContext,shared:RealismShared):RealismTechnique {
  const resources=new WaterResources(context.terrain,waterLook(context.profile));resourcesByScene.set(shared,resources);
  return {
    update(frame){
      const detailed=detailedWater(shared.quality),order=detailed?-1:0;
      // Transparent water must be drawn before every other transparent surface.
      context.water().renderOrder=order;if(detailed)resources.animate(frame.timeS);
    },
    worldChanged(){resources.refresh();},
    diagnostics:()=>({detailed:resources.depth!==null&&detailedWater(shared.quality),textures:resources.depth?3:0,wetTiles:resources.tiles.length,bakeMs:Math.round(resources.bakeMs)}),
    dispose(){resources.dispose();resourcesByScene.delete(shared);}
  };
}
