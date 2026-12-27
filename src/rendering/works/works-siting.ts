/** How a works building sits on natural ground. Pure and deterministic: no Three.js, never saved.
 *
 * The models carry their own foundation: walls, posts and plinths reach 1.8 m below the floor
 * (docs/art/WORKS_ART_AUDIT.md). So a building needs no levelled yard. It needs a spot whose
 * ground under the footprint differs by less than the skirt, and a floor height at which the
 * skirt still reaches the lowest ground while the highest ground does not come through the floor. */

/** Depth of the foundation skirt below the floor of every works model. */
export const SKIRT_M=1.8;
/** Relief the skirt takes with a hand of wall left in the ground on the low side. */
export const SKIRT_REACH_M=SKIRT_M-.15;
/** Relief beyond the skirt's reach that still counts as within tolerance: a foot of earth against the uphill wall. */
export const SITE_SLACK_M=.3;
/** How far the floor may lie below the highest ground under the footprint. */
export const FLOOR_BURY_M=.12;
/** A site may stand this far from the position the simulation gives its industry. */
export const SITE_RADIUS_M=160;
/** Where no spot inside that radius is within the model's tolerance, the search goes on to here.
 * On the 13 % valley side of the Rhine a blast furnace has no level ground nearer. */
export const SITE_WIDE_RADIUS_M=320;
/** Spacing of the candidate spots inside that radius. */
export const SITE_GRID_M=20;
/** Headings tried at every spot. */
export const SITE_HEADINGS=16;

export interface SiteRect {
  /** Centre of the rectangle and the heading of its local +z, as Three.js turns a model. */
  readonly x:number;readonly z:number;readonly yaw:number;readonly halfX:number;readonly halfZ:number;
  /** Local z from which the ground counts; behind it the model is cut into rising ground (mine, quarry). */
  readonly fromZ?:number|undefined;
}
export interface SiteFit {
  /** Lowest and highest ground under the footprint. */
  readonly low:number;readonly top:number;
  /** Fall of the ground along local z (positive: falls toward +z, the rail side) and across, as fractions. */
  readonly slopeZ:number;readonly slopeX:number;
  /** Floor height of the model. */
  readonly y:number;
  /** Metres the highest ground stands above the floor: 0 within tolerance. */
  readonly buriedM:number;
  /** True when relief and both slopes are within what the model takes without a levelled yard, give or take `SITE_SLACK_M`. */
  readonly ok:boolean;
  /** Metres of relief beyond the tolerance. */
  readonly excessM:number;
}

/** Local (x, z) of a model turned by `yaw` about the vertical, as Three.js does it. */
export const turned=(yaw:number,x:number,z:number):{x:number;z:number}=>({x:x*Math.cos(yaw)+z*Math.sin(yaw),z:-x*Math.sin(yaw)+z*Math.cos(yaw)});
/** Yaw that points local +z along (dx, dz). */
export const facing=(dx:number,dz:number):number=>Math.atan2(dx,dz);
export const angleBetween=(a:number,b:number):number=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));

/** Floor height over ground that spans `low` to `top`: just below the highest ground, and never so
 * high that the skirt leaves the lowest ground. Beyond the skirt's reach the low side wins, and the
 * high side is reported as buried. */
export function seatHeight(low:number,top:number):number {
  return Math.min(top-Math.min(FLOOR_BURY_M,(top-low)*.25),low+SKIRT_REACH_M);
}

/** Measures the ground under a footprint on a 5 × 5 grid and seats the model on it.
 * `slope` is the fall toward +z the model tolerates; across it tolerates half of that. */
export function fitFootprint(ground:(x:number,z:number)=>number,rect:SiteRect,slope:number):SiteFit {
  const n=4,from=Math.max(-rect.halfZ,rect.fromZ??-rect.halfZ),rows:number[]=[],columns:number[]=new Array<number>(n+1).fill(0);let low=Infinity,top=-Infinity;
  for(let j=0;j<=n;j++){
    let sum=0;
    for(let i=0;i<=n;i++){const local=turned(rect.yaw,(i/n*2-1)*rect.halfX,from+(rect.halfZ-from)*j/n),height=ground(rect.x+local.x,rect.z+local.z);sum+=height;columns[i]!+=height;low=Math.min(low,height);top=Math.max(top,height);}
    rows.push(sum/(n+1));
  }
  // Mean fall between the outer rows and the outer columns: a bump in the middle shows up in the relief instead.
  const slopeZ=(rows[0]!-rows[n]!)/Math.max(1,rect.halfZ-from),slopeX=(columns[0]!-columns[n]!)/(n+1)/Math.max(1,2*rect.halfX);
  const excessM=Math.max(0,top-low-SKIRT_REACH_M,(Math.abs(slopeZ)-slope)*(rect.halfZ-from),(Math.abs(slopeX)-slope/2)*2*rect.halfX),y=seatHeight(low,top);
  return {low,top,slopeZ,slopeX,y,buriedM:Math.max(0,top-y-FLOOR_BURY_M),ok:excessM<=SITE_SLACK_M,excessM};
}

/** Candidate spots around an industry: the position itself, then a square grid inside the radius, nearest first.
 * The order is fixed, so equal costs always resolve the same way. */
export function siteCandidates(x:number,z:number,radiusM=SITE_RADIUS_M,gridM=SITE_GRID_M):{x:number;z:number;distanceM:number}[] {
  const spots:{x:number;z:number;distanceM:number;order:number}[]=[],span=Math.floor(radiusM/gridM);let order=0;
  for(let j=-span;j<=span;j++)for(let i=-span;i<=span;i++){const distanceM=Math.hypot(i,j)*gridM;if(distanceM<=radiusM+1e-9)spots.push({x:x+i*gridM,z:z+j*gridM,distanceM,order:order++});}
  return spots.sort((a,b)=>a.distanceM-b.distanceM||a.order-b.order).map(({x:sx,z:sz,distanceM})=>({x:sx,z:sz,distanceM}));
}
