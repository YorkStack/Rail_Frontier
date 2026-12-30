/** A beginner in Rhine or Tyne who does what the adviser says: the suggested network, the passenger trains the
 * adviser asks for, and then every freight offer it makes. Long runs step the simulation systems on a plain copy
 * of the state, because the game publishes a frozen snapshot every tick; commands go through a game made from it. */
import {RailFrontierGame} from '../src/application/game.js';
import type {GameCommand} from '../src/application/ports.js';
import {vehicleDefinition} from '../src/content/vehicles.js';
import type {GameState,Id,Money} from '../src/domain/model.js';
import {advise,type Opportunity} from '../src/simulation/advisor.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {freightKinds} from '../src/simulation/transfer.js';
import {quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {firstNetwork,type Region} from './first-network-fixture.js';

export interface FollowedOffer {day:number;item:Opportunity}
const isFreightWagon=(id:string)=>{const capacity=vehicleDefinition(id)?.capacity??{};return (capacity.passengers??0)===0&&freightKinds.some(kind=>(capacity[kind]??0)>0);};

export function beginner(region:Region) {
  const {game:first}=firstNetwork(region,'suggested',2),terrain=first.terrain,systems=createSimulationSystems();
  let state=structuredClone(first.snapshot()) as GameState;
  /** Runs commands on the state as it stands and takes the result back. */
  const command=(commands:(dispatch:(command:GameCommand)=>ReturnType<RailFrontierGame['dispatch']>)=>void):void=>{
    const game=new RailFrontierGame(state,terrain,{initialSpeed:0});
    commands(next=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command:next}));
    state=structuredClone(game.snapshot()) as GameState;
  };
  const days=(count:number):void=>{for(let left=count*1200;left>0;left--){state.tick++;systems(state);}};
  const day=()=>Math.floor(state.tick/1200);
  /** The passenger trains the adviser asks for on a new network. */
  const passengerTrains=():void=>command(dispatch=>{for(const item of advise(state,terrain,12)){if(item.kind!=='run-line'||item.action.type!=='buy-train')continue;const result=runQuickService(quickServicePlan(state,item.action.stationIds) as QuickServiceOffer,dispatch);if(!result.ok)throw new Error(result.reason);}dispatch({type:'setSpeed',speed:8});});
  const freightOffers=():Opportunity[]=>advise(state,terrain,12).filter(item=>item.kind==='run-freight'||item.kind==='supply-town');
  const followed:FollowedOffer[]=[];
  /** Takes every freight wagon the adviser offers today; the wagon is coupled at the train's next stop. */
  const follow=():Opportunity[]=>{
    const offers=freightOffers().filter(item=>item.action.type==='extend-train'),taken:Opportunity[]=[];
    command(dispatch=>{for(const item of offers){if(item.action.type!=='extend-train')continue;const result=dispatch({type:'orderWagon',trainId:item.action.trainId,vehicleId:item.action.vehicleId});if(result.ok){taken.push(item);followed.push({day:day(),item});}}});
    return taken;
  };
  /** Money the railway took for freight so far. */
  const freightIncome=():Money=>state.company.ledger.reduce((sum,entry)=>sum+(entry.category==='freight'?entry.amount:0),0);
  /** What the freight wagons cost to keep and to pull over `days` days, with the trains running `km` in that time. */
  const wagonCost=(span:number,kmByTrain:ReadonlyMap<Id<'train'>,number>):Money=>state.trains.reduce((sum,train)=>sum+train.vehicleIds.filter(isFreightWagon).reduce((part,id)=>part+span*vehicleDefinition(id)!.maintenancePerDay+Math.round((kmByTrain.get(train.id)??0)*vehicleDefinition(id)!.runningCostPerKm),0),0);
  const distances=():Map<Id<'train'>,number>=>new Map(state.trains.map(train=>[train.id,(state.operations.trainServices[train.id]?.distanceM??0)/1000]));
  const freightWagons=():string[]=>state.trains.flatMap(train=>train.vehicleIds.filter(isFreightWagon));
  return {terrain,state:()=>state as Readonly<GameState>,command,days,day,passengerTrains,freightOffers,follow,followed,freightIncome,wagonCost,distances,freightWagons};
}
