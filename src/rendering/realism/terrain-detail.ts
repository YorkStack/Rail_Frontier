// Owner C. Techniques 1 and 2: detail textures for the terrain shader and their lifecycle.
// The shader is in terrain-detail-shader.ts, its colours per biome in terrain-look.ts and
// the material that hosts both in ../terrain-material.ts.
//
// Two procedural textures serve every scale of the terrain:
//   noise  256², RG = two independent tileable fBm fields, BA = slope of R.
//          One fetch gives a mask value and a matching soft relief normal.
//   relief 512², RG = slope, B = height, A = cavity of tileable fractured rock.
// They are created when the terrain tier first reaches medium. At tier low they do not
// exist and the shader takes the GFX-R03 path.
import * as THREE from 'three';
import {tierAtLeast} from '../graphics-quality.js';
import type {RealismContext,RealismShared,RealismTechnique} from './shared.js';
import {createBallastTexture} from './ballast-texture.js';
import {createTrackCover} from './track-cover.js';
import {terrainLook} from './terrain-look.js';
import {disposeTrackMaterials} from './track-material.js';

export const DETAIL_NOISE_SIZE=256;
export const ROCK_RELIEF_SIZE=512;

const clamp01=(value:number)=>Math.max(0,Math.min(1,value));
const wrap=(value:number,period:number)=>((value%period)+period)%period;
const byte=(value:number)=>Math.round(clamp01(value)*255);

function hash(x:number,y:number,seed:number):number {
  let value=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(seed|0,1442695041);
  value=Math.imul(value^(value>>>13),1274126177);
  return ((value^(value>>>16))>>>0)/4294967295;
}

/** Adds one tileable value-noise octave with `cells` cells per tile. */
function addNoise(target:Float32Array,size:number,cells:number,amplitude:number,seed:number):void {
  for(let y=0;y<size;y++){
    const gy=y*cells/size,iy=Math.floor(gy),ty=gy-iy,fy=ty*ty*ty*(ty*(ty*6-15)+10);
    for(let x=0;x<size;x++){
      const gx=x*cells/size,ix=Math.floor(gx),tx=gx-ix,fx=tx*tx*tx*(tx*(tx*6-15)+10),x1=(ix+1)%cells,y1=(iy+1)%cells;
      const a=hash(ix,iy,seed),b=hash(x1,iy,seed),c=hash(ix,y1,seed),d=hash(x1,y1,seed);
      target[y*size+x]!+=amplitude*(a+(b-a)*fx+(c+(d-c)*fx-a-(b-a)*fx)*fy-.5);
    }
  }
}

/** Shifts to mean 0.5 and scales so that `sigmas` standard deviations reach 0 and 1. */
function normalise(values:Float32Array,sigmas:number):void {
  let sum=0,squares=0;for(const value of values){sum+=value;squares+=value*value;}
  const mean=sum/values.length,deviation=Math.sqrt(Math.max(1e-9,squares/values.length-mean*mean));
  for(let i=0;i<values.length;i++)values[i]=clamp01(.5+(values[i]!-mean)/(deviation*sigmas*2));
}

/** Writes the wrapped central-difference slope of `height` into two channels, 0.5 = flat. */
function writeSlope(data:Uint8Array,height:Float32Array,size:number,scale:number,channel:number):void {
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const at=(dx:number,dy:number)=>height[wrap(y+dy,size)*size+wrap(x+dx,size)]!,index=(y*size+x)*4+channel;
    data[index]=byte(.5+(at(1,0)-at(-1,0))*scale);data[index+1]=byte(.5+(at(0,1)-at(0,-1))*scale);
  }
}

export function detailNoiseData():Uint8Array {
  const size=DETAIL_NOISE_SIZE,data=new Uint8Array(size*size*4),first=new Float32Array(size*size),second=new Float32Array(size*size);
  let amplitude=1;for(const cells of [6,13,27,55,111]){addNoise(first,size,cells,amplitude,cells+11);addNoise(second,size,cells+1,amplitude,cells+907);amplitude*=.56;}
  normalise(first,2.3);normalise(second,2.3);writeSlope(data,first,size,2.6,2);
  for(let i=0;i<first.length;i++){data[i*4]=byte(first[i]!);data[i*4+1]=byte(second[i]!);}
  return data;
}

/** Fractured rock: every Voronoi cell is a flat facet with its own height and tilt, and the
 * joints between cells are cut in. A blocky distance metric gives straight-edged slabs and
 * three octaves give slabs, blocks and rubble; round cells would read as dried mud. */
export function rockReliefData():Uint8Array {
  const size=ROCK_RELIEF_SIZE,height=new Float32Array(size*size),joints=new Float32Array(size*size).fill(1),data=new Uint8Array(size*size*4);
  const warp=new Float32Array(size*size);addNoise(warp,size,9,1,51);addNoise(warp,size,23,.5,52);
  for(const [columns,rows,amplitude,depth,seed] of [[5,3,1,.16,1],[13,7,.62,.15,2],[37,19,.3,.12,3]] as const){
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const index=y*size+x,bend=warp[index]!,u=x*columns/size+bend*.2,v=y*rows/size-bend*.16,iu=Math.floor(u),iv=Math.floor(v);
      let nearest=9,second=9,facet=0;
      for(let dv=-1;dv<=1;dv++)for(let du=-1;du<=1;du++){
        const cu=wrap(iu+du,columns),cv=wrap(iv+dv,rows),ox=iu+du+.15+hash(cu,cv,seed)*.7-u,oy=iv+dv+.15+hash(cu,cv,seed+40)*.7-v,ax=Math.abs(ox),ay=Math.abs(oy),distance=Math.max(ax,ay)*.62+(ax+ay)*.38;
        if(distance<nearest){second=nearest;nearest=distance;facet=hash(cu,cv,seed+80)*.55+(hash(cu,cv,seed+120)-.5)*ox*1.6+(hash(cu,cv,seed+160)-.35)*oy*1.7;}
        else if(distance<second)second=distance;
      }
      const joint=clamp01((second-nearest)/.13),open=joint*joint*(3-2*joint);
      height[index]!+=amplitude*(facet-depth*(1-open));joints[index]!*=1-(1-open)*.3*Math.sqrt(amplitude);
    }
  }
  addNoise(height,size,40,.16,61);addNoise(height,size,97,.1,62);
  normalise(height,2.4);writeSlope(data,height,size,1.7,0);
  for(let i=0;i<height.length;i++){data[i*4+2]=byte(height[i]!);data[i*4+3]=byte(joints[i]!);}
  return data;
}

// Generating the texels costs about 0.2 s, so they are kept for the next scene. GPU copies are per scene.
let noiseData:Uint8Array|null=null,reliefData:Uint8Array|null=null;

function detailTexture(name:string,data:Uint8Array,size:number,anisotropy:number):THREE.DataTexture {
  const texture=new THREE.DataTexture(data as Uint8Array<ArrayBuffer>,size,size,THREE.RGBAFormat);
  texture.name=name;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;
  texture.anisotropy=anisotropy;texture.colorSpace=THREE.NoColorSpace;texture.needsUpdate=true;
  return texture;
}

/** Uniform objects shared by the terrain material (rebuilt on earthworks) and the track materials. */
export interface DetailUniforms {readonly rtNoise:{value:THREE.Texture|null};readonly rtRelief:{value:THREE.Texture|null};
  /** Crushed stone for the ballast bed, see ballast-texture.ts. */
  readonly rtStones:{value:THREE.Texture|null};
  /** Meadow, dry and lush grass of the region, for track embankments. */
  readonly rtTurf:{value:THREE.Color[]};
  /** World metres covered by one CSS pixel at one metre view distance. */
  readonly rtPixelAngle:{value:number}}
const detailUniforms=new WeakMap<RealismShared,DetailUniforms>();

export function terrainDetailUniforms(shared:RealismShared):DetailUniforms {
  let uniforms=detailUniforms.get(shared);
  if(!uniforms){uniforms={rtNoise:{value:null},rtRelief:{value:null},rtStones:{value:null},rtTurf:{value:[new THREE.Color(),new THREE.Color(),new THREE.Color()]},rtPixelAngle:{value:.00085}};detailUniforms.set(shared,uniforms);}
  return uniforms;
}

export function createTerrainDetail(context:RealismContext,shared:RealismShared):RealismTechnique {
  const uniforms=terrainDetailUniforms(shared),{colors}=terrainLook(context.profile);
  uniforms.rtTurf.value=[colors.meadow,colors.dryGrass,colors.lushGrass].map(value=>new THREE.Color(value));
  const release=()=>{for(const uniform of [uniforms.rtNoise,uniforms.rtRelief,uniforms.rtStones]){uniform.value?.dispose();uniform.value=null;}};
  const apply=()=>{
    if(!tierAtLeast(shared.quality.terrainDetail,'medium')){release();return;}
    if(uniforms.rtNoise.value)return;
    noiseData??=detailNoiseData();reliefData??=rockReliefData();
    uniforms.rtNoise.value=detailTexture('terrain-detail-noise',noiseData,DETAIL_NOISE_SIZE,4);
    uniforms.rtRelief.value=detailTexture('terrain-rock-relief',reliefData,ROCK_RELIEF_SIZE,8);uniforms.rtStones.value=createBallastTexture();
  };
  const size=new THREE.Vector2(),cover=createTrackCover(context,shared);
  apply();
  return {
    worldChanged(state,paths){cover.worldChanged!(state,paths);},
    update(frame){cover.update!(frame);uniforms.rtPixelAngle.value=2*Math.tan(context.camera.fov*Math.PI/360)/Math.max(1,context.renderer.getSize(size).y);},
    qualityChanged(quality){apply();cover.qualityChanged!(quality);},
    diagnostics:()=>({...cover.diagnostics!(),detailTextures:uniforms.rtNoise.value?3:0,detailTextureKB:uniforms.rtNoise.value?Math.round((DETAIL_NOISE_SIZE**2+ROCK_RELIEF_SIZE**2*2)*4*4/3/1024):0}),
    dispose(){cover.dispose();release();disposeTrackMaterials(shared);}
  };
}
