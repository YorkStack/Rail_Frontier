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
  const desert=profile.id==='southwest',snowLine=surface?.snowLineM??1030,bands=surface?.strata&&strata.length>0?surface.strata:null,limits=[.13,.34,.58,.79,1];
  /** One vertex with its colour. The colour needs the slope, taken from the elevations one cell to each side. Colours are mixed on plain numbers:
   * this runs 430,000 times per mesh. */
  const writeVertex=(x:number,z:number,y:number,forestMask:number,rockMask:number,urbanMask:number,left:number,right:number,near:number,far:number)=>{
    positions.push(x,y,z);uvs.push(x/720,z/720);masks.push(forestMask,rockMask,urbanMask);
    const dx=(right-left)/(2*cellM),dz=(far-near)/(2*cellM),slope=Math.hypot(dx,dz);
    let r=grass.r,g=grass.g,b=grass.b;const mix=(to:THREE.Color,amount:number)=>{r+=(to.r-r)*amount;g+=(to.g-g)*amount;b+=(to.b-b)*amount;};
    mix(forest,forestMask*.46);const rockWeight=Math.max(rockMask,smooth(.34,.95,slope)),snowNoise=terrainVariation(x+1700,z-2300,41),snowWeight=smooth(snowLine,snowLine+290,y)*(1-smooth(.45,1.05,slope))*smooth(.56,.82,snowNoise);
    mix(scree,Math.min(.42,rockWeight*.34));mix(rock,rockWeight*.82);
    if(bands){const period=bands.bandHeightM*6.8,shift=(terrainVariation(x*.72,z*.72,137)-.5)*bands.bandHeightM*2.1,phase=(((Math.max(0,y)+shift)%period)+period)%period/period,band=limits.findIndex(limit=>phase<limit);mix(strata[Math.max(0,band)]!,rockWeight*bands.strength*.82);}
    mix(snow,snowWeight*.88);if(y<9)mix(sand,.82);if(urbanMask>.2)mix(soil,urbanMask*.12);
    const broad=.94+terrainVariation(x,z,desert?73:29)*.07+terrainVariation(x*2.7,z*2.7,desert?97:53)*.02;colors.push(r*broad,g*broad,b*broad);
  };
  /** A vertex anywhere: samples its four neighbours. */
  const pushVertex=(x:number,z:number,height?:number)=>{
    const sample=terrain.sample(x,z);
    writeVertex(x,z,height??sample.elevationM,sample.forest,sample.rock,sample.urban,terrain.sample(Math.max(0,x-cellM),z).elevationM,terrain.sample(Math.min(terrain.widthM,x+cellM),z).elevationM,terrain.sample(x,Math.max(0,z-cellM)).elevationM,terrain.sample(x,Math.min(terrain.depthM,z+cellM)).elevationM);
  };
  // The coarse grid only draws untouched cells, so its corners carry natural ground.
  const engineered=terrain instanceof EngineeredTerrain?terrain:null,natural=engineered?.base;
  // The grid samples every vertex once and reads the neighbours' elevations from that pass: two samples per vertex instead of six.
  {
    const count=columns*rows,elevation=new Float64Array(count),layers=new Float32Array(count*3);
    for(let iz=0,at=0;iz<rows;iz++)for(let ix=0;ix<columns;ix++,at++){const sample=terrain.sample(ix*cellM,iz*cellM);elevation[at]=sample.elevationM;layers[at*3]=sample.forest;layers[at*3+1]=sample.rock;layers[at*3+2]=sample.urban;}
    for(let iz=0,at=0;iz<rows;iz++)for(let ix=0;ix<columns;ix++,at++){
      const x=ix*cellM,z=iz*cellM;
      writeVertex(x,z,natural?natural.sample(x,z).elevationM:elevation[at]!,layers[at*3]!,layers[at*3+1]!,layers[at*3+2]!,elevation[ix>0?at-1:at]!,elevation[ix<columns-1?at+1:at]!,elevation[iz>0?at-columns:at]!,elevation[iz<rows-1?at+columns:at]!);
    }
  }
  const affectedKeys=terrain instanceof EngineeredTerrain?terrain.affectedCellKeys():new Set<string>(),touched=new Uint8Array((columns-1)*(rows-1));
  for(const key of affectedKeys){const [ix,iz]=key.split(':').map(Number) as [number,number];touched[iz*(columns-1)+ix]=1;}
  const affected={has:(key:string)=>affectedKeys.has(key),[Symbol.iterator]:()=>affectedKeys[Symbol.iterator]()};
  // Untouched cells are listed chunk by chunk, so that each chunk is one range of the index and can be culled on its own.
  const chunkCells=terrainChunkCells(terrain),chunks:TerrainChunk[]=[];
  for(let cz=0;cz<rows-1;cz+=chunkCells)for(let cx=0;cx<columns-1;cx+=chunkCells){
    const start=indices.length,endX=Math.min(columns-1,cx+chunkCells),endZ=Math.min(rows-1,cz+chunkCells);let minY=Infinity,maxY=-Infinity;
    for(let iz=cz;iz<endZ;iz++)for(let ix=cx;ix<endX;ix++)if(touched[iz*(columns-1)+ix]===0){const a=iz*columns+ix,b=a+1,c=a+columns,d=c+1;indices.push(a,d,b,a,c,d);}
    for(let iz=cz;iz<=endZ;iz++)for(let ix=cx;ix<=endX;ix++){const y=positions[(iz*columns+ix)*3+1]!;if(y<minY)minY=y;if(y>maxY)maxY=y;}
    chunks.push({start,count:indices.length-start,minX:cx*cellM,maxX:endX*cellM,minZ:cz*cellM,maxZ:endZ*cellM,minY,maxY});
  }
  const patchStart=indices.length;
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
  if(indices.length>patchStart){
    // Earthwork patches and their seam faces follow the grid; together they form one more range.
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,minY=Infinity,maxY=-Infinity;
    for(let i=patchStart;i<indices.length;i++){const at=indices[i]!*3,x=positions[at]!,y=positions[at+1]!,z=positions[at+2]!;if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;if(z<minZ)minZ=z;if(z>maxZ)maxZ=z;}
    chunks.push({start:patchStart,count:indices.length-patchStart,minX,maxX,minZ,maxZ,minY,maxY});
  }
  const geometry=new THREE.BufferGeometry();geometry.userData.terrainChunks=chunks;geometry.userData.terrainChunkCells=chunkCells;geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setAttribute('terrainMask',new THREE.Float32BufferAttribute(masks,3));geometry.setIndex(indices);geometry.computeVertexNormals();if(engineered)joinPatchNormals(engineered,positions,geometry.getAttribute('normal') as THREE.BufferAttribute);geometry.computeTangents();
  const mesh=new THREE.Mesh(geometry,createTerrainMaterial(profile,realism));mesh.receiveShadow=true;mesh.name='authoritative-terrain';attachTerrainChunks(mesh,terrain);return mesh;
}

/** One range of the terrain index with the box around its triangles. */
export interface TerrainChunk {start:number;count:number;minX:number;maxX:number;minZ:number;maxZ:number;minY:number;maxY:number}
/** About ten chunks along the longer side: few enough to add little to the draw calls, small enough that a close view draws a fraction of the terrain. */
export const terrainChunkCells=(terrain:Pick<GridTerrain,'columns'|'rows'>):number=>Math.max(8,Math.ceil((Math.max(terrain.columns,terrain.rows)-1)/10));
export const terrainChunks=(mesh:THREE.Mesh):readonly TerrainChunk[]=>(mesh.geometry.userData.terrainChunks??[]) as TerrainChunk[];
/** The index range that holds the untouched cell (ix, iz). */
export function terrainCellRange(mesh:THREE.Mesh,terrain:Pick<GridTerrain,'columns'|'rows'>,ix:number,iz:number):{start:number;count:number} {
  const cells=mesh.geometry.userData.terrainChunkCells as number,across=Math.ceil((terrain.columns-1)/cells),chunk=terrainChunks(mesh)[Math.floor(iz/cells)*across+Math.floor(ix/cells)]!;return {start:chunk.start,count:chunk.count};
}
/** Mirror image of the terrain in the water: every second vertex of the grid, a quarter of the triangles. Lives on this layer only. */
export const TERRAIN_REFLECTION_LAYER=2;
const REFLECTION_STRIDE=2;

/** The terrain is one vertex buffer of up to 860,000 triangles. Drawn as one mesh, every pass paid for all of them, also in a close
 * view that shows a hundredth of the map. The mesh itself therefore draws nothing (`drawRange` 0): child meshes share its buffers and
 * each draws one chunk of the index, which the renderer culls against the camera (`updateTerrainDraw` hands a wide view back to the
 * parent). Everything else still finds positions, colours, the material and `visible` on the parent; rays hit the children.
 * A further child with every second grid vertex stands in for the terrain in the water reflection. */
function attachTerrainChunks(mesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>,terrain:GridTerrain):void {
  const source=mesh.geometry,view=()=>{const geometry=new THREE.BufferGeometry();for(const [name,attribute] of Object.entries(source.attributes))geometry.setAttribute(name,attribute);return geometry;};
  for(const chunk of terrainChunks(mesh)){
    if(chunk.count===0)continue;
    const geometry=view();geometry.setIndex(source.getIndex());geometry.setDrawRange(chunk.start,chunk.count);
    geometry.boundingBox=new THREE.Box3(new THREE.Vector3(chunk.minX,chunk.minY,chunk.minZ),new THREE.Vector3(chunk.maxX,chunk.maxY,chunk.maxZ));geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
    const part=new THREE.Mesh(geometry,mesh.material);part.name='terrain-chunk';part.receiveShadow=true;part.matrixAutoUpdate=false;part.userData.terrainChunk=true;part.userData.noReflection=true;mesh.add(part);
  }
  const {columns,rows}=terrain,index:number[]=[];
  for(let iz=0;iz<rows-1;iz+=REFLECTION_STRIDE)for(let ix=0;ix<columns-1;ix+=REFLECTION_STRIDE){const x1=Math.min(columns-1,ix+REFLECTION_STRIDE),z1=Math.min(rows-1,iz+REFLECTION_STRIDE),a=iz*columns+ix,b=iz*columns+x1,c=z1*columns+ix,d=z1*columns+x1;index.push(a,d,b,a,c,d);}
  const coarse=view();coarse.setIndex(index);coarse.boundingSphere=null;coarse.computeBoundingSphere();
  const proxy=new THREE.Mesh(coarse,mesh.material);proxy.name='terrain-reflection-proxy';proxy.matrixAutoUpdate=false;proxy.layers.set(TERRAIN_REFLECTION_LAYER);proxy.userData.terrainReflectionProxy=true;mesh.add(proxy);
  source.setDrawRange(0,0);
  // A ray is answered by the chunks. The parent answers only while a caller asks it for a range of its own (`userData.rayWindow`, the terrain check).
  const raycast=THREE.Mesh.prototype.raycast;mesh.raycast=function(raycaster,intersects){if(this.userData.rayWindow===true)raycast.call(this,raycaster,intersects);};
}
/** A wide view sees most chunks; then one call for the whole index is cheaper than sixty. */
export const TERRAIN_MAX_CHUNK_DRAWS=20;
const drawFrustum=new THREE.Frustum(),drawMatrix=new THREE.Matrix4();
/** Once per frame, before the passes: chunks for a view that sees few of them, the whole index otherwise. Returns the number of chunks in view. */
export function updateTerrainDraw(mesh:THREE.Mesh,camera:THREE.Camera):number {
  drawFrustum.setFromProjectionMatrix(drawMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));let inView=0;
  // The same test the renderer applies to each chunk, so the count is the number of calls.
  for(const child of mesh.children)if(child.userData.terrainChunk===true&&drawFrustum.intersectsSphere((child as THREE.Mesh).geometry.boundingSphere!))inView++;
  const whole=inView>TERRAIN_MAX_CHUNK_DRAWS;mesh.geometry.setDrawRange(0,whole?Infinity:0);for(const child of mesh.children)if(child.userData.terrainChunk===true)child.visible=!whole;
  return inView;
}
/** Assigns the surface material to the terrain and to the meshes that draw it. */
export function setTerrainMaterial(mesh:THREE.Mesh,material:THREE.Material):void {mesh.material=material;for(const child of mesh.children)if(child instanceof THREE.Mesh)child.material=material;}
/** Releases the terrain's buffers, including the index views of its chunks. */
export function disposeTerrainGeometry(mesh:THREE.Mesh):void {for(const child of mesh.children)if(child instanceof THREE.Mesh)child.geometry.dispose();mesh.geometry.dispose();}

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
