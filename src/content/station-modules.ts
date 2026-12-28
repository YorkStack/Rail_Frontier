/** Prices in minor currency units; upkeep per day. */
export const STATION_TRACK=Object.freeze({price:2_500_000,maintenancePerDay:4_000,offsetM:4.5,
  /** The second track runs this far past each platform end, so a long train on track 1 stays clear of the throat. */
  extensionsM:Object.freeze([35,20,10,0,60,90,130]),
  /** Station tracks are run slowly: they may follow a tighter approach than a turnout on the open line, down to these radii. */
  minApproachRadiusM:110,minTrackRadiusM:85,maxApproachGrade:.02});
export const FREIGHT_PER_STOP=Object.freeze({base:80,'goods-shed':160,'freight-yard':400,/** At the loading track of a private siding. */siding:240});
export const FREIGHT_BUFFER=Object.freeze({'goods-shed':200,'freight-yard':600});
export const GOODS_SHED=Object.freeze({price:4_000_000,maintenancePerDay:3_000});
/** How much freight a station moves per kind while a train stops there. */
export const freightPerStop=(kind:'goods-shed'|'freight-yard'|null|undefined):number=>kind?FREIGHT_PER_STOP[kind]:FREIGHT_PER_STOP.base;
