import {eventDefinitions} from '../content/events.js';
import type {EventTypeId} from '../domain/events.js';
import type {GameState,Id} from '../domain/model.js';
import {vehicleDefinition} from '../content/vehicles.js';
import {announceExhibition,commitIncident,edgeUse} from '../simulation/events.js';
import {dayOf,inService,updateEdgeWear} from '../simulation/wear.js';

/** Test builds only. Places one event by hand, as the director would have committed it: warned today, due in `leadDays`,
 * certain to strike, its stated risk not drawn. Returns the event's id, or null where the type is opened by the
 * simulation itself on the next day (the boiler card). Pictures and browser specs use it; the game never calls it. */
export function forceEvent(state:GameState,type:EventTypeId,leadDays=2):string|null {
  const day=dayOf(state),definition=eventDefinitions[type],{events}=state.operations;
  if(type==='boiler'){const train=state.trains.find(item=>vehicleDefinition(item.locomotiveId)?.traction==='steam'&&state.operations.trainServices[item.id]);if(!train)throw new Error('No steam engine to certify');state.operations.trainServices[train.id]!.certifiedUntilDay=day+30;return null;}
  if(type==='exhibition'){const served=state.towns.filter(town=>state.stations.some(station=>station.townId===town.id)).sort((a,b)=>b.population-a.population),town=served[1]??served[0];if(!town)throw new Error('No town with a station');announceExhibition(state,town.id,day);return events.records.at(-1)!.id;}
  const common={type,category:definition.category,class:(definition.class||1) as 1|2|3|4,warnedDay:day,onsetDay:day+Math.max(1,leadDays),band:'likely' as const,strikeU:0,magnitudeU:.5,riskU:.999,impact:(definition.impact[0]+definition.impact[1])/2,closure:definition.closure,first:false};
  if(type==='failed'){const train=state.trains.find(item=>item.routeId!==null&&inService(state.operations.trainServices[item.id]));if(!train)throw new Error('No train in service');/* Only a worn engine fails: one in good condition counts as overhauled in time. */state.operations.trainServices[train.id]!.condition=Math.min(state.operations.trainServices[train.id]!.condition,.25);return commitIncident(state,{...common,siteId:train.id,lineId:train.routeId}).id;}
  const use=edgeUse(state),hazards=state.operations.wear.hazards,weight=(edgeId:Id<'edge'>)=>{const hazard=hazards[edgeId];if(!hazard)return 0;return (type==='tree'?hazard.forestM:type==='snowdrift'?hazard.openCutM:type==='flood'?hazard.lowM:type==='grassfire'?hazard.fireM:0)*10+hazard.groundM;};
  const site=[...use.keys()].filter(edgeId=>state.operations.wear.edges[edgeId]).sort((a,b)=>weight(b)-weight(a)||a.localeCompare(b))[0];if(!site)throw new Error('No track in use');
  if(type==='brokenrail')updateEdgeWear(state,site,{condition:.2});
  return commitIncident(state,{...common,siteId:site,lineId:use.get(site)!.routeId}).id;
}
