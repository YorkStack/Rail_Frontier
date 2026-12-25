/** Terrain self-shadow, baked on the CPU. Pure: no Three.js, so Node tests can run it. */
export interface ShadowMaskInput {
  readonly columns:number;readonly rows:number;readonly cellM:number;
  /** Height of the lit surface per vertex, row major. Pass water level for submerged vertices. */
  readonly heights:Float32Array;
  /** Vector toward the sun. Does not have to be normalised. */
  readonly sun:Readonly<{x:number;y:number;z:number}>;
}

const NO_CEILING=-1e9;

/** One byte per vertex: 255 = the sun reaches the ground, 0 = a ridge is in the way.
 *
 * The grid is swept once, starting at the edge nearest the sun. Every vertex inherits the
 * shadow ceiling of the point one step toward the sun, lowered by the slope of the sun ray.
 * That costs one interpolation per vertex instead of a ray march, about 10 ms for 641². */
export function bakeTerrainShadowMask({columns,rows,cellM,heights,sun}:ShadowMaskInput,out:Uint8Array<ArrayBuffer>=new Uint8Array(columns*rows)):Uint8Array<ArrayBuffer> {
  const flat=Math.hypot(sun.x,sun.z);
  if(sun.y<=0){out.fill(0);return out;}
  if(flat<sun.y*1e-3){out.fill(255);return out;}
  const alongX=Math.abs(sun.x)>=Math.abs(sun.z),major=alongX?sun.x:sun.z,minor=alongX?sun.z:sun.x;
  const towardSun=major>0?1:-1,drift=minor/Math.abs(major),stepM=cellM*Math.hypot(1,drift),dropM=stepM*sun.y/flat;
  const majorCount=alongX?columns:rows,minorCount=alongX?rows:columns,majorStride=alongX?1:columns,minorStride=alongX?columns:1;
  let ceiling=new Float32Array(minorCount).fill(NO_CEILING),reach=new Float32Array(minorCount),nextCeiling=new Float32Array(minorCount),nextReach=new Float32Array(minorCount);
  const lit=new Float32Array(columns*rows).fill(1);
  for(let step=0;step<majorCount;step++){
    const line=towardSun>0?majorCount-1-step:step,base=line*majorStride,upstream=base+towardSun*majorStride;
    for(let i=0;i<minorCount;i++){
      const at=base+i*minorStride;
      if(step===0){nextCeiling[i]=NO_CEILING;nextReach[i]=0;continue;}
      const position=Math.max(0,Math.min(minorCount-1,i+drift)),low=Math.min(minorCount-2,Math.floor(position)),mix=position-low;
      const ridge=heights[upstream+low*minorStride]!*(1-mix)+heights[upstream+(low+1)*minorStride]!*mix;
      const inherited=ceiling[low]!*(1-mix)+ceiling[low+1]!*mix,own=ridge>=inherited;
      const top=(own?ridge:inherited)-dropM,distance=(own?0:reach[low]!*(1-mix)+reach[low+1]!*mix)+stepM;
      nextCeiling[i]=top;nextReach[i]=distance;
      // The sun disc and the haze around it widen the edge with distance from the ridge.
      const penumbra=2.5+distance*.035,depth=top-heights[at]!;
      if(depth>0){const t=Math.min(1,depth/penumbra);lit[at]=1-t*t*(3-2*t);}
    }
    [ceiling,nextCeiling]=[nextCeiling,ceiling];[reach,nextReach]=[nextReach,reach];
  }
  // A small tent filter hides the vertex grid along diagonal shadow edges.
  for(let z=0;z<rows;z++)for(let x=0;x<columns;x++){
    const at=z*columns+x,left=x>0?-1:0,right=x<columns-1?1:0,up=z>0?-columns:0,down=z<rows-1?columns:0;
    const value=lit[at]!*4+(lit[at+left]!+lit[at+right]!+lit[at+up]!+lit[at+down]!)*2+lit[at+left+up]!+lit[at+right+up]!+lit[at+left+down]!+lit[at+right+down]!;
    out[at]=Math.round(value/16*255);
  }
  return out;
}
