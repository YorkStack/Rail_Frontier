import type {GameState} from '../domain/model.js';
import type {GridTerrain} from '../world/terrain.js';
import {listPlots,resolveTownPlots,settlePending,type TownPlot} from './town/plots.js';
import {readTownViews} from './town/town-state.js';

export type SettlementComposition='harbour-row'|'farm-courts'|'mountain-terraces'|'industry';
/** `TownPlot` (town/plots.ts) adds plot id, slot, ordinal, era and more to these fields. */
export interface BuildingPlacement extends TownPlot {composition:SettlementComposition}
export {houseFinishes} from './town/plots.js';
type PlacementState=Pick<GameState,'world'|'railway'|'towns'|'industries'>&Partial<Pick<GameState,'stations'|'tick'|'startingYear'|'operations'|'daysPerYear'>>;
/** Reduced states from old callers get an empty company: no stations, day one, no growth. */
export const withPlacementDefaults=<T extends object>(state:T)=>({stations:[] as GameState['stations'],tick:0,startingYear:1900,railway:{nodes:[],edges:[],revision:0} as GameState['railway'],industries:[] as GameState['industries'],...state});
type Full=ReturnType<typeof withPlacementDefaults<PlacementState>>;
export const placementViews=(state:Full)=>state.operations?.townDevelopment?readTownViews(state as Full&Pick<GameState,'operations'>):undefined;

/** Deterministic visual settlement content. It is derived data and never enters saves.
 * Finished town buildings on their fixed plots (town/plots.ts), then the industry buildings.
 * A building whose plot a track has taken stands on the nearest spare plot; all others keep
 * their place and id. Paths and construction sites come from town/layout.ts. */
export function generateNorwaySettlements(terrain:GridTerrain,state:PlacementState,housesPerTown?:number):ReadonlyArray<BuildingPlacement> {
  const full=withPlacementDefaults(state),views=placementViews(full),resolved=resolveTownPlots(terrain,full,{...(views?{views}:{}),...(housesPerTown===undefined?{}:{norwayHousesPerTown:housesPerTown})});
  return [...listPlots(resolved),...settlePending(terrain,resolved,full.world.seed)] as BuildingPlacement[];
}
