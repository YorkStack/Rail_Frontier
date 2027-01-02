import { norway } from '../content/norway.js';
import {europeCampaigns} from '../content/europe.js';
import type { CampaignDefinition, GameState, Id } from '../domain/model.js';
import { townPhaseFor } from '../domain/operations.js';
import { townCoverage } from './coverage.js';
import { completedBuildings } from './town-development.js';

const fjordStudy:CampaignDefinition={...norway,id:'fjord-study',title:'The Northern Line'};
const registry=new Map<string,CampaignDefinition>([norway,fjordStudy,europeCampaigns.rhine,europeCampaigns.tyne].map(campaign=>[`${campaign.id}@${campaign.version}`,campaign]));

/** The campaign a company plays, or undefined for content this build does not know. */
export const campaignOf=(state:Pick<GameState,'campaignId'|'campaignVersion'>):CampaignDefinition|undefined=>registry.get(`${state.campaignId}@${state.campaignVersion}`);
/** Towns with a station in the largest connected part of the railway. */
export function connectedCoveredTowns(state:Pick<GameState,'towns'|'stations'|'railway'>):number {
  const coverage=townCoverage(state),stationById=new Map(state.stations.map(station=>[station.id,station])),adjacency=new Map<Id<'node'>,Id<'node'>[]>();
  for(const node of state.railway.nodes)adjacency.set(node.id,[]);
  for(const edge of state.railway.edges){adjacency.get(edge.from)?.push(edge.to);adjacency.get(edge.to)?.push(edge.from);}
  const nodes=[...coverage.values()].map(id=>stationById.get(id)!.nodeId);let largest=0;
  for(const origin of new Set(nodes)) {
    const visited=new Set<Id<'node'>>(),stack=[origin];while(stack.length){const node=stack.pop()!;if(visited.has(node))continue;visited.add(node);stack.push(...(adjacency.get(node)??[]));}
    largest=Math.max(largest,nodes.filter(node=>visited.has(node)).length);
  }
  return largest;
}

export function evaluateObjectives(state:GameState):void {
  const campaign=registry.get(`${state.campaignId}@${state.campaignVersion}`);if(!campaign)return;
  const revenue=state.operations.monthlyAccounts.reduce((sum,account)=>sum+account.revenue,0),operating=state.operations.monthlyAccounts.reduce((sum,account)=>sum+account.operatingCost,0);
  const towns=state.towns.filter(town=>state.operations.townDevelopment[town.id]);
  for(const objective of campaign.objectives) {
    const progress=objective.type==='connectTowns'?connectedCoveredTowns(state):objective.type==='deliverPassengers'?state.operations.delivered.passengers:objective.type==='deliverFreight'?(['timber','lumber','coal','ore','steel','oil','materials'] as const).reduce((sum,kind)=>sum+(state.operations.delivered[kind]??0),0):objective.type==='completeBuildings'?towns.reduce((sum,town)=>sum+completedBuildings(state,state.operations.townDevelopment[town.id]!),0):objective.type==='townPhase'?towns.reduce((sum,town)=>sum+Math.max(0,state.operations.townDevelopment[town.id]!.phase-townPhaseFor(campaign.towns.find(item=>item.id===town.id)?.population??town.population)),0):Math.max(0,revenue-operating);
    state.objectiveProgress[objective.id]=progress;
    if(progress>=objective.target&&!state.operations.completedObjectives.includes(objective.id))state.operations.completedObjectives.push(objective.id);
  }
}
