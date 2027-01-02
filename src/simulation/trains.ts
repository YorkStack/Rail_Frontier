import type { GameState, Id, Train } from '../domain/model.js';
import { derivative } from '../rail/constraints.js';
import { RailNetwork } from '../rail/graph.js';
import { advanceMotion, motionPosition } from './motion.js';
import { FIXED_DT } from './clock.js';
import { accrueRunningCost } from './finance.js';
import { advanceDwell } from './station-service.js';
import { anticipatorySpeedLimit, consistPhysics, SERVICE_BRAKE_MPS2, tractionAcceleration } from './traction.js';
import { serviceStop } from './transfer.js';
import { coupleOrderedWagons } from '../application/extend-train.js';
import { updateReservations } from './occupancy.js';
import { edgeSpeedMps,inService,recordRun,recordSurcharge,trainLimits } from './wear.js';
import { fareShares } from './modifiers.js';

function remainingDistance(train:Train,network:RailNetwork):number {
  let result=network.geometry.get(train.motion.path[train.motion.leg]!.edgeId)!.lengthM-train.motion.distanceM;
  for(let index=train.motion.leg+1;index<train.motion.path.length;index++)result+=network.geometry.get(train.motion.path[index]!.edgeId)!.lengthM;
  return result;
}

function signedGrade(train:Train,network:RailNetwork):number {
  const traversal=train.motion.path[train.motion.leg]!,geometry=network.geometry.get(traversal.edgeId)!;
  const sample=geometry.samples;
  const forwardDistance=traversal.reverse?geometry.lengthM-train.motion.distanceM:train.motion.distanceM;
  let index=1;while(index<sample.length&&sample[index]!.distanceM<forwardDistance)index++;
  const a=sample[index-1]!,b=sample[Math.min(index,sample.length-1)]!,fraction=b.distanceM===a.distanceM?0:(forwardDistance-a.distanceM)/(b.distanceM-a.distanceM),t=a.t+(b.t-a.t)*fraction,d=derivative(geometry.curve,t),horizontal=Math.hypot(d.x,d.z);
  return horizontal<1e-9?0:(traversal.reverse?-d.y:d.y)/horizontal;
}

function stepTrain(state:GameState,train:Train,network:RailNetwork,authority:{distanceM:number;toEnd:boolean}|undefined):void {
  if(train.phase==='dwelling'||(train.phase==='blocked'&&train.motion.arrived)){advanceDwell(state,train,network);return;}
  if(train.phase!=='running'||train.motion.arrived||!authority)return;
  const traversal=train.motion.path[train.motion.leg];if(!traversal){train.phase='blocked';train.speedMps=0;return;}
  const geometry=network.geometry.get(traversal.edgeId);if(!geometry)throw new Error('Train path uses missing track');
  // The train may run to the end of the track it was granted: the whole leg, or a waiting place on the way.
  const currentRemaining=geometry.lengthM-train.motion.distanceM,stopDistance=authority.toEnd?remainingDistance(train,network):authority.distanceM;
  const base=consistPhysics(train),worn=trainLimits(state,train.id),physics=worn.speed===1&&worn.force===1&&worn.speedCapMps===Infinity?base:{...base,maxSpeedMps:Math.min(base.maxSpeedMps*worn.speed,worn.speedCapMps),tractiveForceN:base.tractiveForceN*worn.force};
  const edgeLimit=(edgeId:Id<'edge'>)=>edgeSpeedMps(state,state.railway.edges.find(edge=>edge.id===edgeId)!),limit=Math.min(physics.maxSpeedMps,edgeLimit(traversal.edgeId)),restrictions:{distanceM:number;limitMps:number}[]=[];
  {let distanceM=currentRemaining;for(let index=train.motion.leg+1;index<train.motion.path.length&&distanceM<stopDistance;index++){const leg=train.motion.path[index]!,nextLimit=Math.min(physics.maxSpeedMps,edgeLimit(leg.edgeId));if(nextLimit<limit)restrictions.push({distanceM,limitMps:nextLimit});distanceM+=network.geometry.get(leg.edgeId)!.lengthM;}}
  const target=anticipatorySpeedLimit(limit,restrictions,stopDistance);
  const acceleration=train.speedMps>target? -SERVICE_BRAKE_MPS2:tractionAcceleration(physics,train.speedMps,signedGrade(train,network));
  const nextSpeed=Math.max(0,Math.min(target,train.speedMps+acceleration*FIXED_DT)),travelLimit=authority.toEnd?stopDistance:Math.max(0,stopDistance-1e-6),distanceM=Math.min(travelLimit,(train.speedMps+nextSpeed)*.5*FIXED_DT);
  // Worn stock costs more to run; the surcharge is also kept apart for the monthly report.
  const costPerKm=worn.cost===1?physics.runningCostPerKm:Math.round(physics.runningCostPerKm*worn.cost);
  accrueRunningCost(state,train.id,distanceM,costPerKm);if(costPerKm>physics.runningCostPerKm)recordSurcharge(state,distanceM/1000*(costPerKm-physics.runningCostPerKm));
  const legBefore=train.motion.leg;
  advanceMotion(train.motion,distanceM,network.geometry);train.speedMps=nextSpeed;
  // Each edge the head has left counts once for wear, and a gap worked provisionally marks the run.
  for(let leg=legBefore;leg<train.motion.leg+(train.motion.arrived?1:0);leg++){const done=train.motion.path[leg]!,edge=state.railway.edges.find(item=>item.id===done.edgeId)!;recordRun(state,train,done.edgeId,network.geometry.get(done.edgeId)!.lengthM,done.reverse?edge.from:edge.to);const share=fareShares(state).get(done.edgeId);if(share!==undefined){const service=state.operations.trainServices[train.id];if(service)service.fareShare=Math.min(service.fareShare??1,share);}}
  for(const lot of train.cargo)lot.distanceM+=distanceM;
  if(train.motion.arrived){train.speedMps=0;train.phase='dwelling';train.dwellTicks=0;const service=state.operations.trainServices[train.id],route=train.routeId===null?null:state.routes.find(candidate=>candidate.id===train.routeId);if(service&&route)serviceStop(state,train,route.stops[service.nextStopIndex]!);coupleOrderedWagons(state,train);}
}

/** Cache graph geometry exactly once per revision and step trains in stable ID order. */
export function createTrainSimulation():(state:GameState)=>void {
  let revision=-1,network:RailNetwork|null=null;
  return state=>{
    if(network===null||revision!==state.railway.revision){network=new RailNetwork(state.railway);revision=state.railway.revision;}
    const occupancy=updateReservations(state,network);
    for(const train of [...state.trains].sort((a,b)=>a.id.localeCompare(b.id)))if(inService(state.operations.trainServices[train.id])&&(train.phase==='dwelling'||(train.phase==='blocked'&&train.motion.arrived)||occupancy.allowed.has(train.id)))stepTrain(state,train,network,occupancy.authority.get(train.id));
  };
}

export function trainPosition(state:GameState,trainId:Id<'train'>):ReturnType<typeof motionPosition> {
  const train=state.trains.find(candidate=>candidate.id===trainId);if(!train)throw new Error('Unknown train');
  return motionPosition(train.motion,new RailNetwork(state.railway).geometry);
}
