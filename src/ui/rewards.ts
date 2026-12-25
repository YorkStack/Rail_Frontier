import type {CampaignDefinition,GameState,Id} from '../domain/model.js';
import {stationInternalEdges} from '../rail/station-layout.js';

/** Small, comparable picture of a company; two of them tell which first-time moments just happened. */
export interface RewardSnapshot {
  stations:number;trackEdges:number;trains:number;
  /** Number and sum of fare postings (passengers and mail). */
  fares:number;fareIncome:number;
  /** Number of ledger entries and sum of all positive ones, for the income tick. */
  ledgerEntries:number;income:number;
  passengersDelivered:number;
  completedObjectives:readonly string[];
  learning:'active'|'complete'|'dismissed'|null;
  firstStationTown:string|null;
}

export type RewardEvent=
  | {kind:'first-station';town:string|null}
  | {kind:'first-track'}
  | {kind:'first-train'}
  | {kind:'first-fare';amount:number}
  | {kind:'first-ride-complete';amount:number;passengers:number}
  | {kind:'objective';objectiveId:string}
  | {kind:'income';amount:number};

export function rewardSnapshot(state:Readonly<GameState>):RewardSnapshot {
  const internal=new Set<Id<'edge'>>(state.stations.flatMap(station=>[...stationInternalEdges(station)])),ledger=state.company.ledger;
  let fares=0,fareIncome=0,income=0;
  for(const entry of ledger){if(entry.amount<=0)continue;income+=entry.amount;if(entry.category==='passenger'||entry.category==='mail'){fares++;fareIncome+=entry.amount;}}
  const first=state.stations[0];
  return {stations:state.stations.length,trackEdges:state.railway.edges.filter(edge=>!internal.has(edge.id)).length,trains:state.trains.length,fares,fareIncome,ledgerEntries:ledger.length,income,passengersDelivered:state.operations.delivered.passengers,completedObjectives:[...state.operations.completedObjectives],learning:state.learning?.status??null,firstStationTown:first?state.towns.find(town=>town.id===first.townId)?.name??null:null};
}

/** Events between two snapshots of the same company, most important last so it stays on screen. */
export function rewardEvents(before:RewardSnapshot,after:RewardSnapshot):RewardEvent[] {
  const events:RewardEvent[]=[];
  if(after.income>before.income&&after.ledgerEntries>before.ledgerEntries)events.push({kind:'income',amount:after.income-before.income});
  if(before.stations===0&&after.stations>0)events.push({kind:'first-station',town:after.firstStationTown});
  if(before.trackEdges===0&&after.trackEdges>0)events.push({kind:'first-track'});
  if(before.trains===0&&after.trains>0)events.push({kind:'first-train'});
  for(const objectiveId of after.completedObjectives)if(!before.completedObjectives.includes(objectiveId))events.push({kind:'objective',objectiveId});
  const rideComplete=before.learning==='active'&&after.learning==='complete';
  if(rideComplete)events.push({kind:'first-ride-complete',amount:after.fareIncome,passengers:after.passengersDelivered});
  else if(before.fares===0&&after.fares>0)events.push({kind:'first-fare',amount:after.fareIncome});
  return events;
}

export interface GoalView {id:string;index:number;total:number;type:CampaignDefinition['objectives'][number]['type'];progress:number;target:number;complete:boolean}

/** The one goal to show prominently: the first that is not complete, or null when all are done. */
export function currentGoal(state:Pick<GameState,'objectiveProgress'|'operations'>,objectives:CampaignDefinition['objectives']):GoalView|null {
  const done=new Set(state.operations.completedObjectives),index=objectives.findIndex(objective=>!done.has(objective.id));
  if(index<0)return null;const objective=objectives[index]!;
  return {id:objective.id,index,total:objectives.length,type:objective.type,progress:Math.min(objective.target,Math.max(0,state.objectiveProgress[objective.id]??0)),target:objective.target,complete:false};
}
