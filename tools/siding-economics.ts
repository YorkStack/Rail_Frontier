/** Measures what a private siding is worth on the Tyne steel line of tests/siding-fixture.ts, with the real simulation.
 * One freight train of six stake wagons carries steel from the steelworks to the export harbour for 360 days:
 *   without siding: Harbour halt – Sunderland halt, which covers the works (80 units per stop)
 *   with siding:    Harbour halt – East halt – loading point at the works (240 units per stop; the train turns at East)
 * Coal and ore for the furnace and oil for the harbour are topped up every day in both runs, as if other trains
 * supplied them: the works makes 16 units of steel a day and the harbour ships as much.
 * Usage: tsx tools/siding-economics.ts [days]
 */
import type {GameCommand} from '../src/application/ports.js';
import type {GameState,Id} from '../src/domain/model.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {DAY} from '../tests/bank-fixture.js';
import {tyneSteel} from '../tests/siding-fixture.js';

const days=Number(process.argv[2]??360),consist=Array<string>(6).fill('tyne-flat');
function run(withSiding:boolean){
  const world=tyneSteel(),must=(command:GameCommand)=>{const result=world.dispatch(command);if(!result.ok)throw new Error(result.reason);return result.createdIds;};
  let sidingCost=0,loadingPoint:Id<'station'>|null=null;
  if(withSiding){const built=world.connect();sidingCost=built.proposal.cost;loadingPoint=built.stationId;}
  const stops=withSiding?[world.harbour,world.east,loadingPoint!]:[world.harbour,world.sunderland];
  const trainId=must({type:'purchaseTrain',locomotiveId:'tyne-j21',vehicleIds:consist,stationId:world.harbour})[0] as Id<'train'>,routeId=must({type:'createRoute',stops,mode:'shuttle'})[0] as Id<'route'>;must({type:'assignRoute',trainId,routeId});
  const state=structuredClone(world.snapshot()) as GameState,step=createSimulationSystems(),works=state.industries.find(industry=>industry.id===world.worksId)!,port=state.industries.find(industry=>industry.definitionId==='freight-port')!,ledgerStart=state.company.ledger.length,loadStop=withSiding?loadingPoint!:world.sunderland;
  let calls=0,largest=0,before=0;
  for(let tick=0;tick<days*DAY;tick++){
    if(tick%DAY===0){works.inventory.coal=Math.max(works.inventory.coal??0,40);works.inventory.ore=Math.max(works.inventory.ore??0,60);port.inventory.oil=Math.max(port.inventory.oil??0,24);}
    const train=state.trains[0]!,carried=train.cargo.filter(lot=>lot.kind==='steel'&&lot.originId===loadStop&&lot.distanceM===0).reduce((sum,lot)=>sum+lot.quantity,0);
    if(carried>before){calls++;largest=Math.max(largest,carried);}before=carried;
    state.tick++;step(state);
  }
  const entries=state.company.ledger.slice(ledgerStart),sum=(category:string)=>entries.filter(entry=>entry.category===category).reduce((total,entry)=>total+entry.amount,0),service=state.operations.trainServices[trainId]!;
  return {withSiding,sidingCost:sidingCost/100,stops:stops.length,steelDelivered:state.operations.delivered.steel??0,calls,largestLoad:largest,steelInStore:works.inventory.steel??0,freightRevenue:sum('freight')/100,maintenance:sum('maintenance')/100,trainRunningCost:service.operatingCosts/100,operatingProfit:(sum('freight')+sum('maintenance'))/100,distanceKm:Math.round(service.distanceM/1000)};
}
const without=run(false),siding=run(true);
console.log(JSON.stringify({days,without,siding,revenueFactor:+(siding.freightRevenue/Math.max(1,without.freightRevenue)).toFixed(2),profitGain:Math.round(siding.operatingProfit-without.operatingProfit),paybackDays:siding.operatingProfit>without.operatingProfit?Math.round(siding.sidingCost/((siding.operatingProfit-without.operatingProfit)/days)):null},null,1));
