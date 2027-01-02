import {GOODS_SHED,STATION_TRACK} from '../content/station-modules.js';
import { stationDefinition } from '../content/stations.js';
import { vehicleDefinition } from '../content/vehicles.js';
import type { GameState, Money } from '../domain/model.js';
import { postOperatingCost } from './finance.js';
import { UPKEEP,WORKS } from '../content/wear.js';

interface Charge {amount:Money;entityId:string;description:string;trainId?:string}

export function postDailyMaintenance(state:GameState):void {
  const charges:Charge[]=[];
  for(const [edgeId,infrastructure] of Object.entries(state.operations.infrastructure)) {
    // The upkeep level of a section scales what its track costs a day; at "standard" nothing changes.
    const level=state.operations.wear.edges[edgeId as keyof typeof state.operations.wear.edges]?.upkeep??'standard',upkeep=level==='standard'?infrastructure.maintenancePerDay:Math.round(infrastructure.maintenancePerDay*UPKEEP[level].cost);
    if(upkeep>0)charges.push({amount:upkeep,entityId:edgeId,description:'Track daily maintenance'});
    if(infrastructure.electrificationMaintenancePerDay>0)charges.push({amount:infrastructure.electrificationMaintenancePerDay,entityId:edgeId,description:'Electrification daily maintenance'});
  }
  for(const station of state.stations) {const modules=station.layout.kind==='single-platform'?(station.layout.tracks?.length??0)*STATION_TRACK.maintenancePerDay+(station.layout.freight?GOODS_SHED.maintenancePerDay:0):0,amount=(stationDefinition(station.classId)?.maintenancePerDay??0)+modules+(state.operations.wear.works[station.id]?WORKS.maintenancePerDay:0);if(amount)charges.push({amount,entityId:station.id,description:'Station daily maintenance'});}
  for(const train of state.trains) {
    const definitions=[vehicleDefinition(train.locomotiveId),...train.vehicleIds.map(vehicleDefinition)];
    if(definitions.some(value=>!value))throw new Error('Train contains unknown vehicle content');
    // A locomotive held in reserve at a works costs half its upkeep.
    const full=definitions.reduce((sum,value)=>sum+value!.maintenancePerDay,0),amount=state.operations.trainServices[train.id]?.status==='reserve'?Math.round(full*WORKS.reserveUpkeep):full;
    if(amount>0)charges.push({amount,entityId:train.id,description:'Train daily maintenance',trainId:train.id});
  }
  const total=charges.reduce((sum,charge)=>sum+charge.amount,0);
  if(!Number.isSafeInteger(total))throw new Error('Daily maintenance exceeds finance range');
  if(state.nextEntityId+charges.length>Number.MAX_SAFE_INTEGER)throw new Error('Invalid ID counter');
  for(const charge of charges) {
    const paid=postOperatingCost(state,charge.amount,charge.entityId,charge.description);
    if(charge.trainId) {
      const service=state.operations.trainServices[charge.trainId as keyof typeof state.operations.trainServices];
      if(service){service.operatingCosts+=paid;service.ageDays++;}
    }
  }
}
