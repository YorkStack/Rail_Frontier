import {TOWN_MATERIAL_STORE} from '../domain/operations.js';
import type {CargoKind,Money} from '../domain/model.js';

/** Every growth and era constant lives here, so pacing can be tuned without touching the rules. */
export const GROWTH_POINTS_PER_SITE=600;
export const FIRST_SERVICE_POINTS=500;
export const MAX_ACTIVE_SITES=4;

export const activityPoints=Object.freeze({base:35,served:25,passengers:15,mail:5,material:20,growthFrom:45});
/** Mail counts as well served while no more than this many daily batches wait. */
export const MAIL_WAITING_DAYS=3;
export const SATISFACTION_DAYS=14;
/** Residents who arrive without construction, per 100,000 inhabitants and served day. */
export const NATURAL_GROWTH_PER_100K=15;

export const STAGE_MATERIALS=Object.freeze([10,20,10] as const);
export const STAGE_QUARTER_DAYS=24;
export const DEMOLITION_QUARTER_DAYS=12;
export const SUPPLIED_QUARTER_DAYS=4;
export const LOCAL_CART_QUARTER_DAYS=1;
export const RESIDENTS_PER_BUILDING=20;
export const RESIDENTS_PER_REPLACEMENT=10;

export const MATERIAL_STORE=TOWN_MATERIAL_STORE;
export const LOCAL_SUPPLY_PER_DAY=4;
/** Carts leave this much at the producer, so the paying railway is served first. */
export const LOCAL_SUPPLY_RESERVE=14;
export const MATERIAL_BONUS_PER_UNIT:Money=2_000;
/** A town uses building material every day for repairs, fences and firewood, whether it builds or not: one unit per this many inhabitants. */
export const MATERIAL_USE_PER_INHABITANTS=400;
/** Daily use leaves a whole building's worth in the store, so open building sites are served first. */
export const MATERIAL_USE_RESERVE=40;
/** Units of building material a town of this size uses per economic day, as long as its store holds more than the reserve. */
export const dailyMaterialUse=(population:number):number=>Math.max(1,Math.floor(population/MATERIAL_USE_PER_INHABITANTS));

export const REPLACEMENT_MIN_AGE_YEARS=40;
export const REPLACEMENT_SHARE_PER_YEAR=.05;
/** Below the building cap, every nth site renews an old building if one is due. */
export const REPLACEMENT_EVERY_NTH_SITE=3;
export const PROTECTED_ONE_IN=5;
/** Buildings of the starting town are this old when the campaign begins. */
export const STARTING_AGE_YEARS=Object.freeze({min:10,max:60});

export interface TownPlan {startingBuildings:number;buildingCap:number;material:CargoKind}
const plans:Readonly<Record<string,TownPlan>>=Object.freeze({
  fjord:Object.freeze({startingBuildings:15,buildingCap:60,material:'lumber'}),
  rhine:Object.freeze({startingBuildings:54,buildingCap:90,material:'materials'}),
  tyne:Object.freeze({startingBuildings:54,buildingCap:90,material:'materials'}),
  southwest:Object.freeze({startingBuildings:60,buildingCap:60,material:'lumber'})
});
/** Keyed by `state.world.biomeId`. */
export const townPlan=(biomeId:string):TownPlan=>plans[biomeId]??plans.fjord!;
