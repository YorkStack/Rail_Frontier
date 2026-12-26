import type {Money} from '../domain/model.js';
import {vehicleRegion} from './vehicles.js';

/**
 * Cash target when no two served towns are connected yet: two halts, a short line and a small train.
 * The Rhine valley is the dearest opening: the suggested line along the river bank costs about 5 million,
 * a hand-drawn line over the heights several times that.
 */
const lineTargets:Readonly<Record<string,Money>>=Object.freeze({norway:80_000_000,rhine:1_500_000_000,tyne:370_000_000});
export const starterLineTarget=(campaignId:string):Money=>lineTargets[vehicleRegion(campaignId)]!;
