import * as THREE from 'three';
import type { GridTerrain } from '../world/terrain.js';
import type { BiomeDefinition } from '../world/profiles.js';
import {createTerrainMaterial} from './terrain-material.js';
import type {RealismShared} from './realism/shared.js';
import {terrainVariation} from './terrain-textures.js';
import {EngineeredTerrain,ENGINEERED_PATCH_CELL_M} from '../world/engineered-terrain.js';

/** Below this height a step is rounding, not a gap. */
const SEAM_TOLERANCE_M=1e-4;
const clamp01=(value:number)=>Math.max(0,Math.min(1,value));
const smooth=(start:number,end:number,value:number)=>{const t=clamp01((value-start)/(end-start));return t*t*(3-2*t);};

export function terrainMesh(terrain:GridTerrain,profile:BiomeDefinition,realism?:RealismShared):THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial> {
  const {columns,rows,cellM}=terrain,positions:number[]=[],colors:number[]=[],uvs:number[]=[],masks:number[]=[],indices:number[]=[];
  const surface=profile.surface,grass=new THREE.Color(profile.palette.lowland),forest=new THREE.Color(profile.palette.forest),rock=new THREE.Color(profile.palette.rock),scree=new THREE.Color(surface?.scree??'#898a80'),snow=new THREE.Color(profile.palette.snow),sand=new THREE.Color(surface?.sand??'#9e9b78'),soil=new THREE.Color(surface?.soil??'#756d52'),strata=(surface?.strata?.colors??[]).map(value=>new THREE.Color(value));
  const pushVertex=(x:number,z:number,height?:number)=>{
    const sample=terrain.sample(x,z),y=height??sample.elevationM;positions.push(x,y,z);uvs.push(x/720,z/720);masks.push(sample.forest,sample.rock,sample.urban);
    const left=terrain.sample(Math.max(0,x-cellM),z).elevationM,right=terrain.sample(Math.min(terrain.widthM,x+cellM),z).elevationM,near=terrain.sample(x,Math.max(0,z-cellM)).elevationM,far=terrain.sample(x,Math.min(terrain.depthM,z+cellM)).elevationM,dx=(right-left)/(2*cellM),dz=(far-near)/(2*cellM),slope=Math.hypot(dx,dz),normalY=1/Math.sqrt(1+slope*slope);
    const color=grass.clone().lerp(forest,sample.forest*.46),rockWeight=Math.max(sample.rock,smooth(.34,.95,slope)),screeWeight=rockWeight*smooth(.48,.84,normalY),snowNoise=terrainVariation(x+1700,z-2300,41),snowLine=surface?.snowLineM??1030,snowWeight=smooth(snowLine,snowLine+290,y)*(1-smooth(.45,1.05,slope))*smooth(.56,.82,snowNoise);
    color.lerp(scree,Math.min(.42,rockWeight*.34));color.lerp(rock,rockWeight*.82);if(strata.length>0&&surface?.strata){const period=surface.strata.bandHeightM*6.8,shift=(terrainVariation(x*.72,z*.72,137)-.5)*surface.strata.bandHeightM*2.1,phase=(((Math.max(0,y)+shift)%period)+period)%period/period,limits=[.13,.34,.58,.79,1],band=limits.findIndex(limit=>phase<limit);color.lerp(strata[Math.max(0,band)]!,rockWeight*surface.strata.strength*.82);}color.lerp(snow,snowWeight*.88);if(y<9)color.lerp(sand,.82);if(sample.urban>.2)color.lerp(soil,sample.urban*.12);
    const broad=.94+terrainVariation(x,z,profile.id==='southwest'?73:29)*.07+terrainVariation(x*2.7,z*2.7,profile.id==='southwest'?97:53)*.02;color.multiplyScalar(broad);colors.push(color.r,color.g,color.b);
  };
  // The coarse grid only draws untouched cells, so its corners carry natural ground.
  const engineered=terrain instanceof EngineeredTerrain?terrain:null,natural=engineered?.base;
  for(let iz=0;iz<rows;iz++)for(let ix=0;ix<columns;ix++)pushVertex(ix*cellM,iz*cellM,natural?.sample(ix*cellM,iz*cellM).elevationM);
  const affected=terrain instanceof EngineeredTerrain?terrain.affectedCellKeys():new Set<string>();
  for(let iz=0;iz<rows-1;iz++)for(let ix=0;ix<columns-1;ix++)if(!affected.has(`${ix}:${iz}`)){const a=iz*columns+ix,b=a+1,c=a+columns,d=c+1;indices.push(a,d,b,a,c,d);}
  const divisions=Math.max(1,Math.ceil(cellM/ENGINEERED_PATCH_CELL_M)),step=cellM/divisions;
  for(const key of affected){const [ix,iz]=key.split(':').map(Number),base=positions.length/3;for(let zIndex=0;zIndex<=divisions;zIndex++)for(let xIndex=0;xIndex<=divisions;xIndex++){const x=ix!*cellM+xIndex*step,z=iz!*cellM+zIndex*step;pushVertex(x,z,engineered?.elevationInCell(x,z,ix!,iz!));}for(let zIndex=0;zIndex<divisions;zIndex++)for(let xIndex=0;xIndex<divisions;xIndex++){const a=base+zIndex*(divisions+1)+xIndex,b=a+1,c=a+divisions+1,d=c+1;indices.push(a,d,b,a,c,d);}}
  // Earthworks of older saves can end in a step at the patch border. A rock face closes it without
  // changing the surveyed surface. It follows the patches, which other modules address by position.
  if(engineered&&natural)for(const key of affected){
    const [ix,iz]=key.split(':').map(Number) as [number,number],x0=ix*cellM,z0=iz*cellM;
    for(const [nx,nz,ax,az,bx,bz] of [[0,-1,0,0,1,0],[1,0,1,0,1,1],[0,1,1,1,0,1],[-1,0,0,1,0,0]] as const){
      if(ix+nx<0||iz+nz<0||ix+nx>=columns-1||iz+nz>=rows-1||affected.has(`${ix+nx}:${iz+nz}`))continue;
      const edge=Array.from({length:divisions+1},(_,i)=>{const t=i/divisions,x=x0+(ax+(bx-ax)*t)*cellM,z=z0+(az+(bz-az)*t)*cellM;return {x,z,patch:engineered.elevationInCell(x,z,ix,iz),ground:natural.sample(x,z).elevationM};});
      for(let i=0;i<divisions;i++){
        const p=edge[i]!,q=edge[i+1]!;if(Math.abs(p.patch-p.ground)<SEAM_TOLERANCE_M&&Math.abs(q.patch-q.ground)<SEAM_TOLERANCE_M)continue;
        const base=positions.length/3;for(const [point,y] of [[p,p.patch],[q,q.patch],[p,p.ground],[q,q.ground]] as const){pushVertex(point.x,point.z,y);uvs[uvs.length-1]!+=y/720;}
        // One winding serves both cases: with the patch below the ground the quad stands on its head and faces inward.
        indices.push(base,base+1,base+2,base+1,base+3,base+2);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setAttribute('terrainMask',new THREE.Float32BufferAttribute(masks,3));geometry.setIndex(indices);geometry.computeVertexNormals();if(engineered)joinPatchNormals(engineered,positions,geometry.getAttribute('normal') as THREE.BufferAttribute);geometry.computeTangents();
  const mesh=new THREE.Mesh(geometry,createTerrainMaterial(profile,realism));mesh.receiveShadow=true;mesh.name='authoritative-terrain';return mesh;
}

/** Patches and the coarse grid own separate vertices. Shared normals keep light, rock and snow
 * continuous across their borders; at a step in an older save each side keeps its own. */
function joinPatchNormals(terrain:EngineeredTerrain,positions:readonly number[],normals:THREE.BufferAttribute):void {
  const {columns,rows,cellM}=terrain,affected=terrain.affectedCellKeys(),n=Math.max(1,Math.ceil(cellM/ENGINEERED_PATCH_CELL_M)),stride=n+1,fineColumns=(columns-1)*n+1,groups=new Map<number,number[]>(),bases=new Map<string,number>();
  let base=columns*rows;const natural=(ix:number,iz:number)=>ix>=0&&iz>=0&&ix<columns-1&&iz<rows-1&&!affected.has(`${ix}:${iz}`),level=(a:number,b:number)=>Math.abs(positions[a*3+1]!-positions[b*3+1]!)<SEAM_TOLERANCE_M;
  for(const key of affected){
    const [ix,iz]=key.split(':').map(Number) as [number,number];bases.set(key,base);
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      if(i>0&&i<n&&j>0&&j<n)continue;const at=(iz*n+j)*fineColumns+ix*n+i,own=base+j*stride+i,group=groups.get(at);if(group){group.push(own);continue;}
      const list=[own];groups.set(at,list);if(i%n||j%n)continue;
      const cx=ix+i/n,cz=iz+j/n,corner=cz*columns+cx;if((natural(cx,cz)||natural(cx-1,cz)||natural(cx,cz-1)||natural(cx-1,cz-1))&&level(own,corner))list.push(corner);
    }
    base+=stride*stride;
  }
  const sum=new THREE.Vector3(),part=new THREE.Vector3();
  for(const list of groups.values()){if(list.length<2)continue;sum.set(0,0,0);for(const index of list)sum.add(part.fromBufferAttribute(normals,index));sum.normalize();for(const index of list)normals.setXYZ(index,sum.x,sum.y,sum.z);}
  // The coarse neighbour blends its two corner normals along the border; the fine side follows it.
  for(const [key,start] of bases){
    const [ix,iz]=key.split(':').map(Number) as [number,number];
    for(const [nx,nz,first,step] of [[0,-1,0,1],[0,1,n*stride,1],[-1,0,0,stride],[1,0,n,stride]] as const){
      if(!natural(ix+nx,iz+nz))continue;const a=start+first,b=a+n*step,ca=(iz+(nz>0?1:0))*columns+ix+(nx>0?1:0),cb=nx?ca+columns:ca+1;if(!level(a,ca)||!level(b,cb))continue;
      for(let i=1;i<n;i++){sum.fromBufferAttribute(normals,a).lerp(part.fromBufferAttribute(normals,b),i/n).normalize();normals.setXYZ(a+i*step,sum.x,sum.y,sum.z);}
    }
  }
}
