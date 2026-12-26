export const ENGINEERING_RULES_VERSION=2;
export const engineeringRules=Object.freeze({
  version:ENGINEERING_RULES_VERSION,
  maxAlignmentPoints:128,
  minimumPointSpacingM:10,
  joinPositionToleranceM:.001,
  joinTangentToleranceRadians:.015
});

export function requireEngineeringRulesVersion(version:number|undefined):void {
  if((version??ENGINEERING_RULES_VERSION)!==ENGINEERING_RULES_VERSION)throw new Error('Engineering rules have changed');
}

/** Portal masonry reaches 8.2 m above rail; leave rock over the crown. */
export const MIN_TUNNEL_COVER_M=9;

/** Ground construction limits, shared by the certified quote and every route search.
 * They restate the classification the quote has always used; no saved railway changes.
 *  - A cutting may put the rail at most this far below natural ground. Deeper, the
 *    line is a tunnel: the same depth that leaves rock over the portal crown.
 *  - An embankment may lift the rail at most MAX_EMBANKMENT_HEIGHT_M above ground
 *    (and never stands in water). Higher, the line is a bridge.
 *  - The steepest ramp is the track class's maxGrade: 4 % local, 3 % regional,
 *    2.25 % main line (src/content/track-classes.ts). */
export const MAX_CUTTING_DEPTH_M=MIN_TUNNEL_COVER_M;
export const MAX_EMBANKMENT_HEIGHT_M=6;

export type GroundRegime='ground'|'bridge'|'tunnel';
/** Classifies one point of a route by rail level against natural ground. */
export const groundRegime=(clearanceM:number,wet:boolean):GroundRegime=>clearanceM< -MAX_CUTTING_DEPTH_M?'tunnel':wet||clearanceM>MAX_EMBANKMENT_HEIGHT_M?'bridge':'ground';
