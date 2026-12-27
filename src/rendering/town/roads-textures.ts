/** Original ground textures for streets and paths, generated in code: one layer per material,
 * 256² for a 3 m tile. `colour` holds albedo and height, `relief` slope and roughness. */
import * as THREE from 'three';

export const ROAD_TILE_M=3;
export const roadLayers=['earth','gravel','setts','asphalt','slabs','brick'] as const;
export type RoadLayer=typeof roadLayers[number];
const SIZE=256;
const clamp01=(v:number)=>Math.max(0,Math.min(1,v)),wrap=(v:number,n:number)=>((v%n)+n)%n,smooth=(a:number,b:number,v:number)=>{const t=clamp01((v-a)/(b-a));return t*t*(3-2*t);};
function hash(x:number,y:number,seed:number):number {let v=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(seed|0,1442695041);v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967295;}
/** Tileable value noise, 0..1. */
function noise(u:number,v:number,cells:number,seed:number):number {
 const x=u*cells,y=v*cells,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,s=a*a*(3-2*a),t=b*b*(3-2*b),at=(p:number,q:number)=>hash(wrap(p,cells),wrap(q,cells),seed);
 return (at(i,j)*(1-s)+at(i+1,j)*s)*(1-t)+(at(i,j+1)*(1-s)+at(i+1,j+1)*s)*t;
}
/** Nearest stone of a jittered grid: distance to its rim (0 at the joint) and its random number. */
function stone(u:number,v:number,columns:number,rows:number,jitter:number,seed:number):{rim:number;id:number} {
 const x=u*columns,y=v*rows,i=Math.floor(x),j=Math.floor(y);let first=9,second=9,id=0;
 for(let q=-1;q<=1;q++)for(let p=-1;p<=1;p++){
  const cx=wrap(i+p,columns),cy=wrap(j+q,rows),shift=(cy%2)*.5*(jitter<.5?1:0),dx=i+p+.5+(hash(cx,cy,seed)-.5)*jitter+shift-x,dy=j+q+.5+(hash(cx,cy,seed+9)-.5)*jitter-y,d=Math.max(Math.abs(dx),Math.abs(dy))*.55+Math.hypot(dx,dy)*.45;
  if(d<first){second=first;first=d;id=hash(cx,cy,seed+31);}else if(d<second)second=d;
 }
 return {rim:second-first,id};
}
type Sample=[number,number,number,number,number];// r g b (0..255) height roughness
const tint=(c:readonly number[],shade:number,h:number,r:number):Sample=>[c[0]!*shade,c[1]!*shade,c[2]!*shade,h,r];
function sample(layer:RoadLayer,u:number,v:number,x:number,y:number):Sample {
 const grain=hash(x,y,3);
 switch(layer){
  case 'earth':{
   const lump=noise(u,v,7,1)*.5+noise(u,v,17,2)*.3+noise(u,v,41,4)*.2,s=stone(u,v,46,46,.95,71),pebble=s.id>.9?smooth(.05,.35,s.rim):0;
   const c=pebble>.3?[139,132,118]:[108,92,70];return tint(c,.72+lump*.46+grain*.07+pebble*.1,lump*.4+pebble*.45,.96);
  }
  case 'gravel':{
   const s=stone(u,v,74,74,.9,11),t=stone(u,v,43,43,.95,12),big=t.id>.72,m=big?t:s,body=smooth(.0,.3,m.rim),warm=m.id>.55;
   return tint(warm?[146,136,117]:[131,130,125],(.5+.5*body)*(.74+m.id*.42)+grain*.04,body*(big?.75:.5),.93);
  }
  case 'setts':{
   const s=stone(u,v,20,24,.46,21),body=smooth(.03,.24,s.rim),c=s.id>.82?[131,117,103]:s.id>.4?[112,113,112]:[126,125,119];
   return tint(body<.12?[74,68,57]:c,(.55+.45*body)*(.70+s.id*.52)+grain*.05,body*.8,.72+.2*(1-body));
  }
  case 'asphalt':{
   const s=stone(u,v,110,110,.95,33),chip=s.id>.62?smooth(.0,.3,s.rim):0;
   return tint([80,84,88],.8+chip*.34*s.id+grain*.1+noise(u,v,5,35)*.1,chip*.25+grain*.05,.9);
  }
  case 'slabs':{
   const rows=5,j=Math.floor(v*rows),x2=u*rows+(j%2)*.5,i=wrap(Math.floor(x2),rows),fx=x2-Math.floor(x2),fy=v*rows-j,edge=Math.min(fx,1-fx,fy,1-fy),body=smooth(.012,.045,edge),id=hash(i,j,41),crack=id>.8&&Math.abs(fx-.5+(noise(u,v,13,42)-.5)*.35-(fy-.5)*.4)<.008?1:0;
   return tint([157,152,142],(.52+.48*body)*(.84+id*.2+noise(u,v,9,43)*.12)*(1-crack*.45)+grain*.03,body*.45-crack*.3,.86);
  }
  default:{
   // Herringbone of 1:2 bricks on a lattice of 32 half-bricks.
   const n=32,x2=u*n,y2=v*n,i=Math.floor(x2),j=Math.floor(y2),m=wrap(i-j,4),fx=x2-i,fy=y2-j,flat=m<2,ci=m===1?i-1:i,cj=m===2?j-1:j;
   const left=flat&&m===1?1:fx,right=flat&&m===0?1:1-fx,low=!flat&&m===2?1:fy,high=!flat&&m===3?1:1-fy,body=smooth(.04,.16,Math.min(left,right,low,high)),id=hash(wrap(ci,n),wrap(cj,n),51);
   return tint(id>.75?[122,98,88]:[143,112,98],(.55+.45*body)*(.8+id*.32)+grain*.05,body*.4,.85);
  }
 }
}
interface RoadTextures {colour:THREE.DataArrayTexture;relief:THREE.DataArrayTexture;noise:THREE.DataTexture}
let shared:RoadTextures|null=null;
/** Created once, shared by every town and scene; marked like the asset library so that a rebuild keeps them. */
export function roadTextures():RoadTextures {
 if(shared)return shared;
 const depth=roadLayers.length,colour=new Uint8Array(SIZE*SIZE*4*depth),relief=new Uint8Array(SIZE*SIZE*4*depth),height=new Float32Array(SIZE*SIZE);
 roadLayers.forEach((layer,index)=>{
  const base=index*SIZE*SIZE*4;
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){const [r,g,b,h,rough]=sample(layer,x/SIZE,y/SIZE,x,y),i=y*SIZE+x;height[i]=h;colour.set([r,g,b,clamp01(h)*255].map(v=>Math.round(Math.max(0,Math.min(255,v)))),base+i*4);relief[base+i*4+2]=Math.round(rough*255);relief[base+i*4+3]=255;}
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){const at=(a:number,b:number)=>height[wrap(b,SIZE)*SIZE+wrap(a,SIZE)]!,i=base+(y*SIZE+x)*4;relief[i]=Math.round(clamp01(.5+(at(x+1,y)-at(x-1,y))*.5)*255);relief[i+1]=Math.round(clamp01(.5+(at(x,y+1)-at(x,y-1))*.5)*255);}
 });
 const mottle=new Uint8Array(SIZE*SIZE*4);
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){const u=x/SIZE,v=y/SIZE;for(let c=0;c<4;c++){const cells=c<2?6:19;let value=0,weight=0;for(let octave=0;octave<4;octave++){const w=.55**octave;value+=noise(u,v,cells*2**octave,60+c*11+octave)*w;weight+=w;}mottle[(y*SIZE+x)*4+c]=Math.round(clamp01(.5+(value/weight-.5)*1.9)*255);}}
 const finish=<T extends THREE.Texture>(texture:T,srgb:boolean):T=>{texture.format=THREE.RGBAFormat;texture.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=8;texture.userData.assetLibrary=true;texture.needsUpdate=true;return texture;};
 return shared={colour:finish(new THREE.DataArrayTexture(colour,SIZE,SIZE,depth),true),relief:finish(new THREE.DataArrayTexture(relief,SIZE,SIZE,depth),false),noise:finish(new THREE.DataTexture(mottle,SIZE,SIZE),false)};
}
