import type {TurnoutTemplateId} from '../domain/operations.js';
import type {TrackClassId} from './track-classes.js';

export interface TurnoutTemplate {id:TurnoutTemplateId;radiusM:number;angleRad:number;branchSpeedMps:number;price:number}
/** Prices in minor currency units. The branch leg limits speed; the through track keeps its own. */
export const turnoutTemplates:Readonly<Record<TurnoutTemplateId,TurnoutTemplate>>=Object.freeze({
  T190:Object.freeze({id:'T190',radiusM:190,angleRad:Math.atan(1/9),branchSpeedMps:40/3.6,price:1_200_000}),
  T300:Object.freeze({id:'T300',radiusM:300,angleRad:Math.atan(1/12),branchSpeedMps:60/3.6,price:1_800_000})
});
export const turnoutFor=(trackClassId:TrackClassId|string|undefined):TurnoutTemplate=>turnoutTemplates[trackClassId==='regional'||trackClassId==='mainline'?'T300':'T190'];
/** Centre-line distance of the two tracks of a passing loop. */
export const LOOP_SPACING_M=4.5;
/** Two tracks this far apart do not foul each other. */
export const CLEAR_SPACING_M=3.5;
/** A waiting train stops this far before the clearance point. */
export const CLEAR_STOP_MARGIN_M=5;
export const TURNOUT_RULES=Object.freeze({
  minHostRadiusM:300,maxBranchGrade:.025,maxLoopGrade:.02,maxGradeChange:.003,portDistanceM:80,junctionDistanceM:50,openEndDistanceM:5,
  trainDistanceM:60,snapDistanceM:15,slideM:60,slideStepM:10,minLoopUsableM:110,loopLengthReserveM:20,parallelClearanceM:4,parallelToleranceM:10,gradeSeparationM:6.5
});
