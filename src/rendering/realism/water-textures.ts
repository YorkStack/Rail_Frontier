// Owner B. CPU generators for the water textures: tileable wave slopes, gust noise and the
// depth / shore-distance map baked from the heightfield. Original procedural data, no assets.
// The generators return plain arrays so Node tests can check them; `create*Texture` wraps them.
import * as THREE from 'three';
import type {GridTerrain} from '../../world/terrain.js';

export const WAVE_TEXTURE_SIZE=512;
export const GUST_TEXTURE_SIZE=128;
/** Stored slopes are divided by this many standard deviations before quantisation. */
export const WAVE_SLOPE_RANGE=4;
/** Bias between the shaded surface and `terrain.sample().waterLevelM`: the Norway plane sits
 * 0.15 m above the level, the clipped river and coast meshes 0.12 m. */
export const WATER_SURFACE_OFFSET_M=.13;
/** Shore distance stored where a world has water but no shore within reach. */
const NO_SHORE_M=20_000;

function mulberry(seed:number):()=>number {
  let state=seed>>>0;return ()=>{state=(state+0x6D2B79F5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};
}

/** RG = wave slope (128 = flat, ±127 = ±WAVE_SLOPE_RANGE standard deviations), B = height, A = foam cells.
 * Every component uses integer wave numbers, so the tile is seamless by construction. */
export function waveTexels(size=WAVE_TEXTURE_SIZE):Uint8Array {
  const random=mulberry(0x5ea11),mask=size-1,crest=new Float32Array(size),height=new Float32Array(size*size);
  if((size&mask)!==0)throw new Error('Wave texture size must be a power of two');
  // Peaked crests and wide troughs instead of a pure sine.
  for(let i=0;i<size;i++)crest[i]=Math.pow(.5+.5*Math.sin(i/size*Math.PI*2),1.7);
  const components=72,maxWave=size*.17;
  for(let n=0;n<components;n++){
    const wave=3*Math.pow(maxWave/3,(n+random()*.8)/components),angle=(random()+random()+random()-1.5)*1.45,kx=Math.round(wave*Math.cos(angle)),kz=Math.round(wave*Math.sin(angle)),length=Math.hypot(kx,kz);
    if(length===0)continue;
    const amplitude=Math.pow(length,-1.18)*(.6+random()*.8),phase=Math.floor(random()*size);
    for(let z=0,index=0;z<size;z++){let step=(kz*z+phase)&mask;for(let x=0;x<size;x++,index++){height[index]!+=crest[step]!*amplitude;step=(step+kx)&mask;}}
  }
  const slopeX=new Float32Array(size*size),slopeZ=new Float32Array(size*size);let sum=0,low=Infinity,high=-Infinity;
  for(let z=0,index=0;z<size;z++)for(let x=0;x<size;x++,index++){
    const sx=height[z*size+((x+1)&mask)]!-height[z*size+((x-1)&mask)]!,sz=height[((z+1)&mask)*size+x]!-height[((z-1)&mask)*size+x]!,h=height[index]!;
    slopeX[index]=sx;slopeZ[index]=sz;sum+=sx*sx+sz*sz;if(h<low)low=h;if(h>high)high=h;
  }
  const scale=127/(Math.sqrt(sum/(2*size*size))*WAVE_SLOPE_RANGE),foam=foamCells(size,random),out=new Uint8Array(size*size*4),encode=(value:number)=>Math.max(1,Math.min(255,Math.round(128+value*scale)));
  for(let index=0;index<size*size;index++){out[index*4]=encode(slopeX[index]!);out[index*4+1]=encode(slopeZ[index]!);out[index*4+2]=Math.round((height[index]!-low)/(high-low)*255);out[index*4+3]=foam[index]!;}
  return out;
}

/** Tileable lace of bubbles: two octaves of cell borders. 255 = foam wall, 0 = open water. */
function foamCells(size:number,random:()=>number):Uint8Array {
  const total=new Float32Array(size*size);
  for(const [cells,weight] of [[14,.62],[37,.38]] as const){
    const px=new Float32Array(cells*cells),pz=new Float32Array(cells*cells);for(let i=0;i<cells*cells;i++){px[i]=random();pz[i]=random();}
    for(let z=0,index=0;z<size;z++)for(let x=0;x<size;x++,index++){
      const gx=x/size*cells,gz=z/size*cells,ix=Math.floor(gx),iz=Math.floor(gz);let first=9,second=9;
      for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
        const cx=(ix+dx+cells)%cells,cz=(iz+dz+cells)%cells,key=cz*cells+cx,ox=ix+dx+px[key]!-gx,oz=iz+dz+pz[key]!-gz,distance=ox*ox+oz*oz;
        if(distance<first){second=first;first=distance;}else if(distance<second)second=distance;
      }
      total[index]!+=weight*Math.max(0,1-(Math.sqrt(second)-Math.sqrt(first))*2.4);
    }
  }
  return Uint8Array.from(total,value=>Math.round(Math.min(1,value)*255));
}

/** Tileable smooth noise in R (gusts) and G (independent, colour variation). */
export function gustTexels(size=GUST_TEXTURE_SIZE):Uint8Array {
  const out=new Uint8Array(size*size*4),smooth=(t:number)=>t*t*(3-2*t);
  for(const channel of [0,1]){
    const random=mulberry(0x90571+channel*977),field=new Float32Array(size*size);let low=Infinity,high=-Infinity;
    for(const [cells,weight] of [[4,1],[8,.55],[16,.3],[32,.16]] as const){
      const lattice=Float32Array.from({length:cells*cells},random);
      for(let z=0,index=0;z<size;z++)for(let x=0;x<size;x++,index++){
        const gx=x/size*cells,gz=z/size*cells,ix=Math.floor(gx),iz=Math.floor(gz),u=smooth(gx-ix),v=smooth(gz-iz),jx=(ix+1)%cells,jz=(iz+1)%cells;
        field[index]!+=weight*((lattice[iz*cells+ix]!*(1-u)+lattice[iz*cells+jx]!*u)*(1-v)+(lattice[jz*cells+ix]!*(1-u)+lattice[jz*cells+jx]!*u)*v);
      }
    }
    for(const value of field){if(value<low)low=value;if(value>high)high=value;}
    for(let index=0;index<size*size;index++)out[index*4+channel]=Math.round((field[index]!-low)/(high-low)*255);
  }
  for(let index=0;index<size*size;index++)out[index*4+3]=255;
  return out;
}

export interface WaterDepthField {
  readonly columns:number;readonly rows:number;readonly cellM:number;
  /** `waterLevel - elevation` per heightfield vertex, metres. Positive under water. */
  readonly depth:Float32Array;
  /** Signed distance to the shoreline per vertex, metres. Positive on the water side. */
  readonly shore:Float32Array;
}

/** Reads the authoritative heightfield. Presentation only; nothing here feeds back. */
export function bakeWaterDepth(terrain:GridTerrain):WaterDepthField {
  const {columns,rows,cellM}=terrain,depth=new Float32Array(columns*rows);
  for(let iz=0,index=0;iz<rows;iz++)for(let ix=0;ix<columns;ix++,index++)depth[index]=sampleDepth(terrain,ix,iz);
  return {columns,rows,cellM,depth,shore:shoreDistance(depth,columns,rows,cellM)};
}

export function sampleDepth(terrain:GridTerrain,ix:number,iz:number):number {
  const sample=terrain.sample(Math.min(terrain.widthM,ix*terrain.cellM),Math.min(terrain.depthM,iz*terrain.cellM));
  return sample.waterLevelM===null?-1000:sample.waterLevelM-sample.elevationM;
}

/** Nearest-crossing propagation (two raster sweeps). Crossings are taken on the same three
 * edge directions the terrain mesh uses, so distance 0 follows the rendered shoreline. */
export function shoreDistance(depth:Float32Array,columns:number,rows:number,cellM:number):Float32Array {
  const size=columns*rows,nearX=new Float32Array(size).fill(NaN),nearZ=new Float32Array(size),best=new Float32Array(size).fill(Infinity),out=new Float32Array(size);
  const offer=(index:number,ix:number,iz:number,x:number,z:number)=>{const distance=Math.hypot(x-ix,z-iz);if(distance<best[index]!){best[index]=distance;nearX[index]=x;nearZ[index]=z;}};
  for(let iz=0;iz<rows;iz++)for(let ix=0;ix<columns;ix++)for(const [dx,dz] of [[1,0],[0,1],[1,1]] as const){
    const jx=ix+dx,jz=iz+dz;if(jx>=columns||jz>=rows)continue;
    const a=iz*columns+ix,b=jz*columns+jx,da=depth[a]!,db=depth[b]!;if(da>0===db>0)continue;
    const t=da/(da-db),x=ix+dx*t,z=iz+dz*t;offer(a,ix,iz,x,z);offer(b,jx,jz,x,z);
  }
  const pull=(index:number,ix:number,iz:number,dx:number,dz:number)=>{const jx=ix+dx,jz=iz+dz;if(jx<0||jz<0||jx>=columns||jz>=rows)return;const from=jz*columns+jx;if(best[from]!<Infinity)offer(index,ix,iz,nearX[from]!,nearZ[from]!);};
  for(let iz=0;iz<rows;iz++){
    for(let ix=0;ix<columns;ix++){const index=iz*columns+ix;pull(index,ix,iz,-1,0);pull(index,ix,iz,-1,-1);pull(index,ix,iz,0,-1);pull(index,ix,iz,1,-1);}
    for(let ix=columns-2;ix>=0;ix--)pull(iz*columns+ix,ix,iz,1,0);
  }
  for(let iz=rows-1;iz>=0;iz--){
    for(let ix=columns-1;ix>=0;ix--){const index=iz*columns+ix;pull(index,ix,iz,1,0);pull(index,ix,iz,1,1);pull(index,ix,iz,0,1);pull(index,ix,iz,-1,1);}
    for(let ix=1;ix<columns;ix++)pull(iz*columns+ix,ix,iz,-1,0);
  }
  for(let index=0;index<size;index++)out[index]=Math.min(NO_SHORE_M,best[index]!*cellM)*(depth[index]!>0?1:-1);
  return out;
}

export interface WetTile {minX:number;maxX:number;minZ:number;maxZ:number;level:number}
/** Coarse boxes around open water. The Norway plane spans the whole map under the mountains,
 * so its own bounding box cannot tell whether water is in view. */
export function wetTiles(field:WaterDepthField,terrain:GridTerrain,cellsPerTile=16):WetTile[] {
  const tiles:WetTile[]=[];
  for(let tz=0;tz<field.rows-1;tz+=cellsPerTile)for(let tx=0;tx<field.columns-1;tx+=cellsPerTile){
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(let iz=tz;iz<=Math.min(field.rows-1,tz+cellsPerTile);iz++)for(let ix=tx;ix<=Math.min(field.columns-1,tx+cellsPerTile);ix++)if(field.depth[iz*field.columns+ix]!>0){minX=Math.min(minX,ix-1);maxX=Math.max(maxX,ix+1);minZ=Math.min(minZ,iz-1);maxZ=Math.max(maxZ,iz+1);}
    if(minX>maxX)continue;
    const cell=field.cellM,level=terrain.sample(Math.min(terrain.widthM,tx*cell),Math.min(terrain.depthM,tz*cell)).waterLevelM??0;
    tiles.push({minX:Math.max(0,minX)*cell,maxX:Math.min(field.columns-1,maxX)*cell,minZ:Math.max(0,minZ)*cell,maxZ:Math.min(field.rows-1,maxZ)*cell,level});
  }
  return tiles;
}

const tiled=(data:Uint8Array,size:number,name:string,anisotropy:number):THREE.DataTexture=>{
  const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat,THREE.UnsignedByteType);texture.name=name;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.anisotropy=anisotropy;texture.colorSpace=THREE.NoColorSpace;texture.needsUpdate=true;return texture;
};
let waveCache:Uint8Array|null=null,gustCache:Uint8Array|null=null;
export const waterNormalTexture=():THREE.DataTexture=>tiled(waveCache??=waveTexels(),WAVE_TEXTURE_SIZE,'water-wave-slopes',8);
export const waterGustTexture=():THREE.DataTexture=>tiled(gustCache??=gustTexels(),GUST_TEXTURE_SIZE,'water-gusts',4);

/** RG16F: depth in metres and signed shore distance in metres, one texel per vertex. */
export function waterDepthTexture(field:WaterDepthField):THREE.DataTexture {
  const texture=new THREE.DataTexture(packDepth(field),field.columns,field.rows,THREE.RGFormat,THREE.HalfFloatType);
  texture.name='water-depth';texture.magFilter=texture.minFilter=THREE.LinearFilter;texture.wrapS=texture.wrapT=THREE.ClampToEdgeWrapping;texture.generateMipmaps=false;texture.colorSpace=THREE.NoColorSpace;texture.needsUpdate=true;return texture;
}
export function packDepth(field:WaterDepthField,target:Uint16Array<ArrayBuffer>=new Uint16Array(field.columns*field.rows*2)):Uint16Array<ArrayBuffer> {
  for(let index=0;index<field.depth.length;index++){target[index*2]=THREE.DataUtils.toHalfFloat(Math.max(-2000,Math.min(2000,field.depth[index]!)));target[index*2+1]=THREE.DataUtils.toHalfFloat(field.shore[index]!);}
  return target;
}
