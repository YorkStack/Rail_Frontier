import type {Terrain} from '../world/terrain.js';
import {surveyStationSite,type StationSite} from './station-layout.js';

/**
 * What the ground around a place would cost a station, cell by cell (blind test 2: fields that looked flat cost
 * 196,000 and 473,000 "on a slope", with no hint where it is cheaper). Each cell is surveyed as the build command
 * would survey it, with the platform turned as the preview is, so the tint and the price can never disagree.
 */
export interface SiteCell {x:number;z:number;
  /** Earthworks in minor units; null where no station can stand (too steep, in the water, off the map). */
  earthworkCost:number|null}
export interface SiteField {cellM:number;cells:SiteCell[];
  /** Cheapest and dearest buildable cell, for the scale. */
  cheapest:number|null;dearest:number|null}

/** A point of a station site under water by more than a hand's breadth. A bank that lies level with the river is land. */
const WET_MARGIN_M=.2;
export function siteInWater(terrain:Pick<Terrain,'sample'>,site:Pick<StationSite,'center'|'portA'|'portB'>):boolean {
  return [site.center,site.portA,site.portB].some(point=>{const ground=terrain.sample(point.x,point.z);return ground.waterLevelM!==null&&ground.elevationM<ground.waterLevelM-WET_MARGIN_M;});
}
/** A square of `2*radius+1` cells a side around `center`, each surveyed for a platform of `lengthM` turned by `orientationRad`. */
export function siteCostField(terrain:Terrain,center:{x:number;z:number},orientationRad:number,lengthM:number,cellM=60,radius=5):SiteField {
  const cells:SiteCell[]=[];let cheapest:number|null=null,dearest:number|null=null;
  const originX=Math.round(center.x/cellM)*cellM,originZ=Math.round(center.z/cellM)*cellM;
  for(let row=-radius;row<=radius;row++)for(let column=-radius;column<=radius;column++) {
    if(Math.hypot(row,column)>radius+.5)continue;
    const x=originX+column*cellM,z=originZ+row*cellM;let earthworkCost:number|null=null;
    try{const site=surveyStationSite(terrain,{x,z},orientationRad,lengthM);if(!siteInWater(terrain,site))earthworkCost=site.earthworkCost;}catch{earthworkCost=null;}
    if(earthworkCost!==null){cheapest=cheapest===null?earthworkCost:Math.min(cheapest,earthworkCost);dearest=dearest===null?earthworkCost:Math.max(dearest,earthworkCost);}
    cells.push({x,z,earthworkCost});
  }
  return {cellM,cells,cheapest,dearest};
}
/** Where a cell stands between cheap and dear, 0 to 1, on a scale anchored at the station's own price: earthworks of
 * the purchase price are still cheap, ten times that is as dear as it gets. */
export function siteCostShade(earthworkCost:number,purchaseCost:number):number {
  const low=purchaseCost,high=purchaseCost*10;return Math.max(0,Math.min(1,(earthworkCost-low)/Math.max(1,high-low)));
}
