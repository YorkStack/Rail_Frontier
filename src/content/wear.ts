import type {ConditionBand,UpkeepLevel} from '../domain/events.js';
import type {Money} from '../domain/model.js';

/** Numbers of wear, overhaul, renewal and the railway works (`docs/studio/events/machines.md` A and B). Money in minor units. */
export const BAND_FLOOR:Readonly<Record<ConditionBand,number>>=Object.freeze({good:.7,worn:.5,poor:.3,bad:0});
export const STOCK_BAND=Object.freeze({
  good:{cost:1,speed:1},worn:{cost:1.1,speed:1},poor:{cost:1.25,speed:.9},bad:{cost:1.5,speed:.75}
} satisfies Record<ConditionBand,{cost:number;speed:number}>);
/** Share of line speed a worn track allows; below `TRACK_CRAWL_BELOW` the cap is `TRACK_CRAWL_MPS`. */
export const TRACK_BAND_SPEED:Readonly<Record<ConditionBand,number>>=Object.freeze({good:1,worn:1,poor:.75,bad:.5});
export const TRACK_CRAWL_BELOW=.15,TRACK_CRAWL_MPS=10;
/** Condition lost per metre run (1 is the whole life): 3.0, 2.0 and 1.5 points per 100 km; wagons 1.0. */
export const LOCO_WEAR_PER_M=Object.freeze({steam:3e-7,diesel:2e-7,electric:1.5e-7,none:0});
export const STOCK_WEAR_PER_M=1e-7;
export const STEEP_GRADE_PERMILLE=25,STEEP_WEAR_FACTOR=1.3,TIGHT_RADIUS_M=200,TIGHT_WEAR_FACTOR=1.5,HEAVY_LOAD_SHARE=.9,HEAVY_LOAD_FACTOR=1.5;
/** One point a year for anything that stands or runs; half a point for track; one for structures. */
export const AGE_WEAR_PER_YEAR=.01,TRACK_AGE_WEAR_PER_YEAR=.005,STRUCTURE_AGE_WEAR_PER_YEAR=.01;
/** Condition lost per gross tonne: 0.15, 0.11 and 0.08 points per 1,000 t by track class (told apart by line speed). */
export const TRACK_WEAR_PER_TONNE=Object.freeze({local:1.5e-6,regional:1.1e-6,mainline:.8e-6});
export const BRIDGE_WEAR_PER_TONNE=.3e-6,TURNOUT_WEAR_PER_PASS=.01/300;
export const UPKEEP:Readonly<Record<UpkeepLevel,{cost:number;wear:number}>>=Object.freeze({sparse:{cost:.6,wear:1.6},standard:{cost:1,wear:1},thorough:{cost:1.4,wear:.7}});
/** After this age the best an overhaul reaches falls by 1.5 points a year, never below `OVERHAUL_FLOOR`. */
export const OVERHAUL_FULL_YEARS=20,OVERHAUL_LOSS_PER_YEAR=.015,OVERHAUL_FLOOR=.4;
export const OVERHAUL=Object.freeze({works:{share:.08,days:5},contract:{share:.14,days:14}});
export const BOILER_OVERHAUL=Object.freeze({works:{share:.15,days:10},contract:{share:.25,days:25}});
export const BOILER_TERM_YEARS=8,BOILER_EXTENSION_YEARS=2,BOILER_EXTENSION_SHARE=.015,BOILER_EXTENSION_FORCE=.8,BOILER_NOTICE_DAYS=90;
/** Renewal: share of what the ground spans cost to build; days per kilometre; the dearer way under traffic. */
export const RENEWAL=Object.freeze({share:.15,daysPerKmWorks:1,daysPerKmContract:2,underTraffic:{cost:1.4,days:2,speed:.5}});
/** Cost weights of a metre of ground, bridge and tunnel, to split an edge's price between them. */
export const SPAN_COST_WEIGHT=Object.freeze({ground:1,station:1,bridge:10,tunnel:15});
export const WORKS=Object.freeze({
  /** Level 1, the engine shed. */
  price:6_000_000 as Money,maintenancePerDay:6_000 as Money,stalls:2,reachM:12_000,homeWearFactor:.6,
  /** The gang turns out in a day and covers 3 km a day; the relief engine 2 km a day. Outside every reach a contractor
   * comes in `contractorDays` and charges `contractorCost` times the materials. */
  gangKmPerDay:3,reliefKmPerDay:2,contractorDays:8,contractorCost:1.5,
  /** A locomotive held in reserve costs this share of its daily upkeep and does not wear. */
  reserveUpkeep:.5
});
/** A felled strip grows back. */
export const STRIP_LASTS_DAYS=3_600;
