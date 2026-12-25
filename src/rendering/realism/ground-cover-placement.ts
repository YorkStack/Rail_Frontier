/** Deterministic ground-cover candidates per cell. Pure: no Three.js, no shared RNG stream. */
import type {GridTerrain} from '../../world/terrain.js';
import type {BlockedGround} from './blocked-ground.js';

export const GROUND_COVER_CELL_M=20;
export type GroundCoverRegion='norway'|'southwest'|'rhine'|'tyne';
export type GroundCoverKind='grass'|'flower'|'stone';
export const groundCoverKinds:readonly GroundCoverKind[]=['grass','flower','stone'];
/** x, y, z, yaw · scale, height factor, normal x, normal z · red, green, blue, rank. */
export const GROUND_COVER_STRIDE=12;
/** Candidates per cell, best rank first. Rank decides how far away an instance survives. */
export const groundCoverCandidates:Readonly<Record<GroundCoverKind,number>>={grass:1500,flower:260,stone:50};

export interface GroundCoverSite {
  readonly region:GroundCoverRegion;readonly terrain:GridTerrain;readonly blocked:BlockedGround;readonly snowLineM:number;
  /** Linear ground colour as drawn, so plants grow out of the terrain instead of lying on it. */
  readonly groundColor:(x:number,z:number,out:[number,number,number])=>void;
}

const hash=(a:number,b:number,c:number):number=>{let h=Math.imul(a^0x9e3779b9,0x85ebca6b)^Math.imul(b+0x7f4a7c15,0xc2b2ae35)^Math.imul(c+0x165667b1,0x27d4eb2f);h=Math.imul(h^h>>>15,0x2c1b3c6d);h=Math.imul(h^h>>>12,0x297a2d39);return ((h^h>>>15)>>>0)/4294967296;};
const smooth=(low:number,high:number,value:number)=>{const t=Math.max(0,Math.min(1,(value-low)/(high-low)));return t*t*(3-2*t);};
const noise=(x:number,z:number,seed:number):number=>{const ix=Math.floor(x),iz=Math.floor(z),fx=smooth(0,1,x-ix),fz=smooth(0,1,z-iz),a=hash(ix,iz,seed),b=hash(ix+1,iz,seed),c=hash(ix,iz+1,seed),d=hash(ix+1,iz+1,seed);return (a+(b-a)*fx)*(1-fz)+(c+(d-c)*fx)*fz;};

const flowers:Readonly<Record<GroundCoverRegion,readonly (readonly [number,number,number])[]>>={
  norway:[[.72,.72,.66],[.7,.52,.1],[.36,.2,.42]],
  rhine:[[.72,.72,.64],[.68,.5,.08],[.52,.07,.05]],
  tyne:[[.72,.72,.66],[.66,.52,.09],[.4,.26,.45]],
  southwest:[[.68,.46,.08],[.6,.3,.12]]
};

/** Writes candidates `from`..`to` of one cell and returns the number accepted. The result for
 * a candidate never depends on the others, so cells can grow in steps while the camera nears. */
export function fillGroundCover(site:GroundCoverSite,kind:GroundCoverKind,cellX:number,cellZ:number,from:number,to:number,out:Float32Array,offset:number):number {
  const {terrain,region}=site,desert=region==='southwest',kindSeed=kind==='grass'?1:kind==='flower'?2:3,total=groundCoverCandidates[kind],color:[number,number,number]=[0,0,0];let accepted=0;
  for(let index=from;index<to;index++){
    const seed=index*8+kindSeed*100_003,roll=(n:number)=>hash(cellX,cellZ,seed+n),x=(cellX+roll(0))*GROUND_COVER_CELL_M,z=(cellZ+roll(1))*GROUND_COVER_CELL_M;
    if(x<2||z<2||x>terrain.widthM-2||z>terrain.depthM-2)continue;
    // Meadows are patchy: tall stands, short turf and bare spots at 45 m and 9 m.
    const broad=noise(x/45,z/45,11),fine=noise(x/9,z/9,23),stand=broad*.6+fine*.4;
    let density:number;
    if(kind==='grass')density=desert?smooth(.5,.72,stand)*.75:.26+.74*smooth(.34,.58,stand);
    else if(kind==='flower')density=(desert?.25:1)*smooth(.6,.78,noise(x/26,z/26,37))*(.35+.65*fine);
    else density=desert?.35+.65*smooth(.4,.7,noise(x/14,z/14,41)):.05+.35*smooth(.62,.85,noise(x/18,z/18,41));
    if(roll(2)>=density)continue;
    const sample=terrain.sample(x,z),y=sample.elevationM,shore=y-(sample.waterLevelM??-1e6);
    if(shore<.9||y>site.snowLineM-60)continue;
    const plane=terrain.planeAt(x,z),slope=Math.hypot(plane.dx,plane.dz);
    if(kind==='stone'?slope>.8:slope>.62||sample.rock>.55||roll(3)<smooth(.2,.5,sample.rock)||roll(4)<smooth(.38,.62,slope)||(!desert&&shore<7&&roll(5)>.25))continue;
    const free=site.blocked.clearance(x,z);
    if(free<(kind==='stone'?.5:.15))continue;
    site.groundColor(x,z,color);
    const vary=.86+roll(6)*.3,base=offset+accepted*GROUND_COVER_STRIDE,length=Math.hypot(plane.dx,1,plane.dz);
    let scale=1,height=1;
    if(kind==='grass'){
      // Trodden and mown ground beside paths, tracks and walls stays short.
      const kept=Math.min(1,.45+free*.14);height=(desert?.75:.5+.75*smooth(.35,.75,stand))*(.75+roll(7)*.55)*kept;scale=.8+roll(5)*.5;
      const dry=desert?1:smooth(.55,.9,noise(x/31,z/31,53))*.55+roll(3)*.12,straw=desert?[.34,.2,.075] as const:[.2,.17,.055] as const,mixing=desert?.7:dry*.5;
      for(let i=0;i<3;i++)color[i]=(color[i]!*(1-mixing)+straw[i]!*mixing)*vary;
      if(!desert){color[0]*=1.02;color[1]*=1.07;color[2]*=.86;}
    }else if(kind==='flower'){
      const palette=flowers[region],pick=palette[Math.floor(noise(x/17,z/17,61)*1.4*palette.length)%palette.length]!;height=.8+roll(7)*.5;scale=.8+roll(5)*.5;
      for(let i=0;i<3;i++)color[i]=pick[i]!*vary;
    }else{
      scale=desert?.1+roll(5)**3*.42:.09+roll(5)**3*.36;height=.6+roll(7)*.5;
      const grey=desert?[.3,.17,.1] as const:[.15,.15,.135] as const;for(let i=0;i<3;i++)color[i]=(color[i]!*.3+grey[i]!*.7)*vary;
    }
    out.set([x,y,z,roll(6)*Math.PI*2,scale,height,-plane.dx/length,-plane.dz/length,color[0],color[1],color[2],index/total],base);accepted++;
  }
  return accepted;
}
