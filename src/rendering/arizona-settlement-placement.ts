import type {GameState} from '../domain/model.js';
import type {GridTerrain} from '../world/terrain.js';
import {listPlots,resolveTownPlots,settlePending,type TownPlot} from './town/plots.js';
import {placementViews,withPlacementDefaults} from './settlement-placement.js';

export type ArizonaSettlementComposition='rail-outpost'|'commercial-grid'|'mining-town';
export interface ArizonaBuildingPlacement extends TownPlot {townId:string;composition:ArizonaSettlementComposition}
export {arizonaBuildingAssets} from './town/plots.js';

/** Deterministic visual plots arranged around a main street and four cross streets.
 * The grid of day one is fixed (town/plots.ts); only a building a track runs over moves,
 * to a spare plot. */
export function generateArizonaSettlements(terrain:GridTerrain,state:Pick<GameState,'world'|'towns'>&Partial<Pick<GameState,'railway'|'stations'|'industries'|'tick'|'startingYear'|'operations'|'daysPerYear'>>):ReadonlyArray<ArizonaBuildingPlacement> {
  const full=withPlacementDefaults(state),views=placementViews(full),resolved=resolveTownPlots(terrain,full,views?{views}:{});
  return [...listPlots(resolved),...settlePending(terrain,resolved,full.world.seed)].filter(plot=>plot.townId!==null&&plot.ordinal!==undefined) as ArizonaBuildingPlacement[];
}
