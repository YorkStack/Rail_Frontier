// Owner C. Loose stones, weeds and grass on and beside the ballast near the camera (tier high).
// Two instanced meshes serve the whole network, so the cost is at most two draw calls however
// many edges exist. Places are drawn per edge and 12 m stretch from a fixed seed: the same
// plant stands at the same sleeper after every rebuild and reload.
import * as THREE from 'three';
import type {GameState} from '../../domain/model.js';
import {compileGraph} from '../../rail/graph.js';
import type {TrackGeometry} from '../../rail/geometry.js';
import type {Terrain} from '../../world/terrain.js';
import {tierAtLeast} from '../graphics-quality.js';
import {bedSection} from './ballast-bed.js';
import type {RealismContext,RealismShared,RealismTechnique} from './shared.js';

const CHUNK_M=12,STONES=84,PLANTS=46,STONE_RANGE_M=75,PLANT_RANGE_M=150,MAX_STONES=2600,MAX_PLANTS=2400,MOVE_M=3;

const generator=(seed:number)=>()=>{seed=Math.imul(seed^seed>>>15,seed|1);seed^=seed+Math.imul(seed^seed>>>7,seed|61);return ((seed^seed>>>14)>>>0)/4294967296;};
const seedOf=(text:string,chunk:number)=>{let hash=2166136261;for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);return Math.imul(hash^chunk*374761393,668265263)|1;};

/** x, y, z, turn, width, height, r, g, b, rank. Low ranks stay visible longest. */
export const TRACK_COVER_STRIDE=10;
export interface TrackCoverChunk {readonly stones:Float32Array;readonly plants:Float32Array}

/** Pure and deterministic. `dry` thins the plants and bleaches them (Arizona). */
export function trackCoverChunk(edgeId:string,geometry:TrackGeometry,terrain:Terrain,chunk:number,dry=false):TrackCoverChunk {
  const next=generator(seedOf(edgeId,chunk)),start=chunk*CHUNK_M,length=Math.min(CHUNK_M,geometry.lengthM-start),stones:number[]=[],plants:number[]=[];
  // One look per stretch keeps clean and overgrown lengths apart.
  const growth=next()**1.4*(dry?.3:1),place=(out:number[],offset:number,distance:number,sink:number,values:number[])=>{
    const section=bedSection(geometry,terrain,distance);if(!section.natural)return;
    out.push(section.x+section.rightX*offset,section.y+section.height(offset)-sink,section.z+section.rightZ*offset,...values);
  };
  for(let i=0;i<STONES;i++){
    const along=start+next()*length,side=next()<.5?-1:1,kind=next(),spread=next(),size=.026+.05*next()**2.4,tone=next(),shade=.55+next()*.8,turn=next()*6.283,flat=.6+next()*.5;
    const offset=side*(kind<.34?spread*1.28:kind<.72?1.4+spread*.95:2.25+spread**2*1.75);
    const warm=tone<.22?1:0;place(stones,offset,along,size*.22,[turn,size,size*flat,shade*(warm?.205:.20),shade*(warm?.150:.195),shade*(warm?.110:.182),i/STONES]);
  }
  const wanted=Math.round(PLANTS*(.35+.65*growth)*(dry?.4:1));
  for(let i=0;i<wanted;i++){
    const clump=start+next()*length,side=next()<.5?-1:1,inside=next()<.08+.16*growth,spread=next(),turn=next()*6.283,width=.7+next()*1.0,tall=.55+next()**2*1.2,yellow=next(),shade=.75+next()*.5;
    const offset=side*(inside?spread*1.25:1.55+spread**1.25*2.6),small=inside?.55:1;
    const colour=dry?[.27,.22,.11]:[.080+.085*yellow,.150+.045*yellow,.032+.020*yellow];
    place(plants,offset,clump,.02,[turn,width*small,tall*small,colour[0]!*shade,colour[1]!*shade,colour[2]!*shade,i/wanted]);
  }
  return {stones:new Float32Array(stones),plants:new Float32Array(plants)};
}

function stoneGeometry():THREE.BufferGeometry {
  // A jittered icosahedron without the faces that lie in the bed. Flat faces look broken, not washed.
  const source=new THREE.IcosahedronGeometry(1,0),position=source.getAttribute('position'),kept:number[]=[],next=generator(77),moved=new Map<string,THREE.Vector3>(),corner=(i:number)=>{const key=[position.getX(i),position.getY(i),position.getZ(i)].map(value=>value.toFixed(3)).join();let value=moved.get(key);if(!value){value=new THREE.Vector3().fromBufferAttribute(position,i).multiply(new THREE.Vector3(.75+next()*.6,.7+next()*.45,.75+next()*.6));moved.set(key,value);}return value;};
  for(let i=0;i<position.count;i+=3){const a=corner(i),b=corner(i+1),c=corner(i+2);if((a.y+b.y+c.y)/3<-.45)continue;for(const v of [a,b,c])kept.push(v.x,v.y,v.z);}
  source.dispose();const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(kept,3));geometry.computeVertexNormals();return geometry;
}

function plantGeometry():THREE.BufferGeometry {
  // Seven arching blades of two triangles and five low leaves. Normals point up like the ground.
  const positions:number[]=[],normals:number[]=[],colors:number[]=[],next=generator(23);
  const push=(x:number,y:number,z:number,shade:number)=>{positions.push(x,y,z);normals.push(x*.6,1,z*.6);colors.push(shade,shade,shade);};
  for(let i=0;i<12;i++){
    const leaf=i>=7,angle=i*2.399963+next()*.6,root=.02+next()*.07,reach=leaf?.17+next()*.09:.08+next()*.16,height=leaf?.045+next()*.04:.17+next()*.2,wide=leaf?.052:.016,x=Math.cos(angle),z=Math.sin(angle),mid=.55;
    const bx=x*root,bz=z*root,mx=x*(root+reach*mid*.7),mz=z*(root+reach*mid*.7),my=height*(leaf?1:.72),tx=x*(root+reach),tz=z*(root+reach);
    push(bx,0,bz,.45);push(mx-z*wide,my,mz+x*wide,.9);push(mx+z*wide,my,mz-x*wide,.9);
    push(mx-z*wide,my,mz+x*wide,.9);push(tx,leaf?height*.6:height,tz,1.25);push(mx+z*wide,my,mz-x*wide,.9);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));return geometry;
}

interface Chunk {readonly edgeId:string;readonly geometry:TrackGeometry;readonly index:number;readonly x:number;readonly y:number;readonly z:number;content:TrackCoverChunk|null}

export function createTrackCover(context:RealismContext,shared:RealismShared):RealismTechnique {
  const {scene,camera,terrain,profile}=context,last=new THREE.Vector3(Infinity,0,0),dummy=new THREE.Object3D(),color=new THREE.Color();
  let railway:GameState['railway']|null=null,chunks:Chunk[]|null=null,meshes:{stones:THREE.InstancedMesh;plants:THREE.InstancedMesh}|null=null;
  const release=()=>{if(meshes)for(const mesh of Object.values(meshes)){scene.remove(mesh);mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();mesh.dispose();}meshes=null;last.x=Infinity;};
  const allocate=()=>{
    const make=(name:string,geometry:THREE.BufferGeometry,material:THREE.Material,capacity:number)=>{
      const mesh=new THREE.InstancedMesh(geometry,material,capacity);mesh.name=name;mesh.setColorAt(0,color);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.userData.noReflection=true;scene.add(mesh);return mesh;
    };
    return {stones:make('track-loose-stones',stoneGeometry(),new THREE.MeshStandardMaterial({roughness:.94,metalness:0}),MAX_STONES),plants:make('track-plants',plantGeometry(),new THREE.MeshStandardMaterial({roughness:1,metalness:0,vertexColors:true,side:THREE.DoubleSide}),MAX_PLANTS)};
  };
  const fill=(mesh:THREE.InstancedMesh,near:Chunk[],kind:'stones'|'plants',range:number,capacity:number)=>{
    let count=0;const eye=camera.position;
    for(const chunk of near){const data=chunk.content![kind];for(let at=0;at<data.length&&count<capacity;at+=TRACK_COVER_STRIDE){
      const x=data[at]!,y=data[at+1]!,z=data[at+2]!,distance=Math.hypot(x-eye.x,y-eye.y,z-eye.z);
      // Thins out with distance; every piece shrinks before it goes, so nothing pops.
      const allowed=1.15-distance/range,grown=Math.min(1,(allowed-data[at+9]!*.85)*6);if(grown<=.02)continue;
      dummy.position.set(x,y,z);dummy.rotation.set(0,data[at+3]!,0);dummy.scale.set(data[at+4]!*grown,data[at+5]!*grown,data[at+4]!*grown);dummy.updateMatrix();mesh.setMatrixAt(count,dummy.matrix);mesh.setColorAt(count,color.setRGB(data[at+6]!,data[at+7]!,data[at+8]!));count++;
    }}
    mesh.count=count;mesh.visible=count>0;mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor!.needsUpdate=true;
  };
  return {
    worldChanged(state){railway=state.railway;chunks=null;last.x=Infinity;},
    qualityChanged(){last.x=Infinity;},
    update(){
      if(!tierAtLeast(shared.quality.terrainDetail,'high')||!context.landscape().visible){if(meshes)release();return;}
      if(!railway||camera.position.distanceToSquared(last)<MOVE_M*MOVE_M)return;last.copy(camera.position);
      if(!chunks){
        chunks=[];for(const [edgeId,geometry] of compileGraph(structuredClone(railway) as GameState['railway']))for(let index=0;index*CHUNK_M<geometry.lengthM;index++){
          const near=geometry.samples[Math.min(geometry.samples.length-1,Math.round((index+.5)*CHUNK_M/geometry.lengthM*(geometry.samples.length-1)))]!.position;chunks.push({edgeId,geometry,index,x:near.x,y:near.y,z:near.z,content:null});}
      }
      const eye=camera.position,near:{chunk:Chunk;distance:number}[]=[];for(const chunk of chunks){const distance=Math.hypot(chunk.x-eye.x,chunk.y-eye.y,chunk.z-eye.z);if(distance<PLANT_RANGE_M+CHUNK_M)near.push({chunk,distance});else if(distance>PLANT_RANGE_M*3)chunk.content=null;}
      if(!near.length){if(meshes){meshes.stones.visible=meshes.plants.visible=false;}return;}
      near.sort((a,b)=>a.distance-b.distance);for(const {chunk} of near)chunk.content??=trackCoverChunk(chunk.edgeId,chunk.geometry,terrain,chunk.index,profile.id==='southwest');
      meshes??=allocate();const list=near.map(item=>item.chunk);
      fill(meshes.stones,list,'stones',STONE_RANGE_M,MAX_STONES);fill(meshes.plants,list,'plants',PLANT_RANGE_M,MAX_PLANTS);
    },
    diagnostics:()=>({trackStones:meshes?.stones.visible?meshes.stones.count:0,trackPlants:meshes?.plants.visible?meshes.plants.count:0}),
    dispose(){release();chunks=null;railway=null;}
  };
}
