import type {Money} from '../domain/model.js';
import {vehicleRegion} from './vehicles.js';

/**
 * Cash target when no two served towns are connected yet: two halts, a short line and a small train.
 * The Rhine valley is expensive: the first line the planner offers there costs about 28 million.
 */
const lineTargets:Readonly<Record<string,Money>>=Object.freeze({norway:80_000_000,rhine:3_000_000_000,tyne:370_000_000});
export const starterLineTarget=(campaignId:string):Money=>lineTargets[vehicleRegion(campaignId)]!;
