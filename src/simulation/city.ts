import type { GameState,Id } from '../domain/model.js';
import { townCoverage } from './coverage.js';
import { advanceTownDevelopment } from './town-development.js';

/** A town is connected only when its covered station appears on an operating route. */
export function connectedTowns(state:Pick<GameState,'towns'|'stations'|'railway'|'routes'|'trains'>):Set<Id<'town'>> {
  const coverage=townCoverage(state),assignedRoutes=new Set(state.trains.flatMap(train=>train.routeId===null?[]:[train.routeId])),servedStations=new Set(state.routes.filter(route=>assignedRoutes.has(route.id)).flatMap(route=>route.stops));
  return new Set([...coverage].filter(([,stationId])=>servedStations.has(stationId)).map(([townId])=>townId));
}

/** Growth, construction, mail and local demand, once per economic day. */
export function advanceTownEconomies(state:GameState):void {advanceTownDevelopment(state,connectedTowns(state));}
