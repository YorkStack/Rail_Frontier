import type {Difficulty,SeverityClass} from '../domain/events.js';

/** The director's numbers (`docs/studio/events/DIRECTOR.md` 2 and 3, as resolved in `SELECTION.md` 4). Days are economic
 * days, a year Y is 360 of them in every calendar, impacts are shares of P30. */
export type Stage=0|1|2|3;
/** Negative events that strike, and good events, per 360 days on normal difficulty. */
export const STAGE_RATE:Readonly<Record<Stage,{negative:number;good:number}>>=Object.freeze({0:{negative:0,good:.5},1:{negative:1.2,good:.8},2:{negative:2,good:1},3:{negative:2.8,good:1.2}});
/** Share of opened incidents that strike; the open rate is the strike rate divided by it. It started at 0.55; with the
 * likelihood read from the weather most wave-1 warnings say "possible", and 0.43 is what the starter networks measure in the full simulation. A constant, like `MEAN_FOUND`. See CAREER_RESULTS.md. */
export const MEAN_STRIKE=.43;
/** Share of rolls that find a candidate which is lawful, affordable and does not lapse. `DIRECTOR.md` 2.3 divides the strike
 * rate by the strike chance only; with six types, most of them tied to weather and each admitted only where its cost fits its class,
 * most rolls find nothing, so the open rate is divided by this share as well. On the three starter networks in the full
 * simulation 8 rolls in 100 found a candidate (layer B, ordinary care); 0.15 is set between that and the model's 0.30 so
 * that a small company lands near 0.5 to 0.8 struck events a year. It is a constant and must stay one: an estimate kept per company would hand a well-protected company more rolls, and care would buy
 * nothing. Measure it again on full-simulation careers. See CAREER_RESULTS.md. */
export const MEAN_FOUND=.15;
export const BAND_CHANCE=Object.freeze({certain:1,likely:.7,possible:.3});
/** How far ahead the director may look for the weather a type needs. An incident that opens today is committed to the
 * first enabling day inside this horizon and announced at once: a gale forecast for the 14th, a river that will be over
 * the rails in nine days. Without it most rolls fall on days when nothing can strike; see CAREER_RESULTS.md. */
export const FORECAST_HORIZON_DAYS=14;
export const RISK_EXPONENT=.6,RISK_CLAMP=Object.freeze([.4,1.8] as const);
export interface DifficultyRules {rate:number;beta:number;graceDays:number;lead:number;quietAfterS3:number;mitigationFloor:number;soleLineDays:number;
  /** Upper impact of each class as a share of P30; 0 means the class does not occur. */
  cap:Readonly<Record<1|2|3|4,number>>;s3FromStage:Stage}
export const DIFFICULTY:Readonly<Record<Exclude<Difficulty,'off'>,DifficultyRules>>=Object.freeze({
  gentle:{rate:.6,beta:.03,graceDays:360,lead:1.5,quietAfterS3:180,mitigationFloor:.25,soleLineDays:1,cap:{1:.08,2:.25,3:.6,4:0},s3FromStage:3},
  normal:{rate:1,beta:.06,graceDays:180,lead:1,quietAfterS3:120,mitigationFloor:.25,soleLineDays:3,cap:{1:.1,2:.35,3:.9,4:2},s3FromStage:2},
  harsh:{rate:1.4,beta:.1,graceDays:120,lead:1,quietAfterS3:90,mitigationFloor:.35,soleLineDays:3,cap:{1:.1,2:.45,3:1.2,4:2.5},s3FromStage:2}
});
/** No negative event is smaller than this share of P30: below it, it is upkeep and not an event. */
export const MIN_IMPACT=.03;
/** Direct cash an event may take, as a share of liquid means, and full blockage in days, by class. */
export const CLASS_LIMITS:Readonly<Record<1|2|3|4,{cash:number;blockDays:number;slowDays:number;leadDays:number}>>=Object.freeze({1:{cash:.05,blockDays:1,slowDays:5,leadDays:1},2:{cash:.12,blockDays:4,slowDays:12,leadDays:3},3:{cash:.25,blockDays:10,slowDays:30,leadDays:7},4:{cash:.35,blockDays:20,slowDays:60,leadDays:14}});
export const FIRST_EVENT_LEAD_DAYS=5;
/** Trouble budget: ceiling and opening balance in P30. */
export const BUDGET=Object.freeze({ceiling:{0:0,1:1,2:1,3:2.2} as Readonly<Record<Stage,number>>,opening:.1});
/** Worst 30 days and worst year of event loss with default responses, in P30 (8, 12 and 15 % of a year's operating profit). */
export const WORST:Readonly<Record<Stage,{days30:number;year:number}>>=Object.freeze({0:{days30:0,year:0},1:{days30:.45,year:.96},2:{days30:1,year:1.44},3:{days30:1,year:1.8}});
/** Places one weather event may reach, by stage: a storm finds more of a larger railway. */
export const PLACES:Readonly<Record<Stage,number>>=Object.freeze({0:3,1:3,2:6,3:10});
/** The refractory ramp started at 10 and 40 days (`DIRECTOR.md` 2.6) and is one of the values that document leaves to
 * measurement: at 10 and 40 the gaps were too even and the month after an event too empty; see CAREER_RESULTS.md. */
export const QUIET=Object.freeze({refractoryDays:5,rampUntilDay:5,afterS2:45,s1OnlyAfterS3:240});
export const LIMITS=Object.freeze({minGapDays:5,windowDays:60,perWindow:2,s2GapDays:45,maxActive:2,worstMargin:.9});
/** Wave 1 ships six negative types, and a small company can meet only two or three of them. The 360-day hard cooldown per
 * type of `DIRECTOR.md` 2.6 then sets the rhythm by itself (gap variation 0.48 on a one-line company), so the hard part is
 * 90 days until wave 2 is in; the soft ramp over the following 360 days is unchanged. */
export const COOLDOWN=Object.freeze({typeHardDays:90,typeSoftDays:360,siteDays:180,categorySoft:.25,categorySoftDays:120,lineFactor:.5,lineDays:90,machineDays:90,
  /** The same type twice running: never within `repeatDays`; never a third time for a company that has had another type on offer.
   * A warning that did not strike rests its places for `falseAlarmSiteDays`. */
  repeatDays:180,falseAlarmSiteDays:60,
  /** A repeat that the rules allow is still taken only this often by a company that has another type to meet. */
  repeatChance:.3});
export const WARRANTY_DAYS=90,BADGE_DAYS=30,S2_FROM_DAY=360,S2_AFTER_FIRST_S1=60,S3_FROM_DAY=1_080,GOOD_FROM_DAY=90,NO_GOOD_AFTER_S2_DAYS=30;
/** Wave 1 has six negative types, so no type may exceed this share of struck events (12 % once wave 2 is in). */
export const VARIETY_CEILING=.3;
export const classCap=(difficulty:Exclude<Difficulty,'off'>,severity:SeverityClass):number=>severity===0?0:DIFFICULTY[difficulty].cap[severity];
