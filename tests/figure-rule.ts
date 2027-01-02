/**
 * The rule for money figures on event cards (`docs/studio/events/CORE_REVIEW_2.md` 2). A figure the game sets itself (a fee,
 * a price) may always be printed. A figure that predicts (lost revenue, what another answer would have cost) may be
 * printed only once it has been shown to predict in the full simulation:
 *  - plainly, when it lies within 15 % of the measured value in at least 90 % of 30 or more events;
 *  - with "about" ("etwa"), when it lies within 30 % in at least 80 % of them.
 * Every placeholder a text uses must be in one of the two lists below, and a predicted one needs its evidence.
 */
export interface FigureSample {predicted:number;measured:number}
export type FigureWording='exact'|'about';
export function mayPrintFigure(samples:readonly FigureSample[],wording:FigureWording):boolean {
  if(samples.length<30)return false;
  const tolerance=wording==='exact'?.15:.3,needed=wording==='exact'?.9:.8;
  const close=samples.filter(sample=>Math.abs(sample.predicted-sample.measured)<=tolerance*Math.max(Math.abs(sample.measured),1)).length;
  return close>=needed*samples.length;
}
/** Placeholders that are not predictions: names, dates, counts, and money or speeds the game itself sets or has recorded. */
export const SET_BY_THE_GAME=Object.freeze(['cost','capital','fee','repair','stuck','upkeep','takings','days','slow','out','extra','day','from','year','site','town','train','trains','station','band','percent','m','figure','places','list','weather','what','tomorrow','later','first','second','choice','used','limit','visitors','carried','leftBehind']);
/** Predicted figures that have passed the rule, with the wording they may be printed in. None has. */
export const VERIFIED_PREDICTIONS:Readonly<Record<string,FigureWording>>=Object.freeze({});
