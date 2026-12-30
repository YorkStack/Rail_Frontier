import {test} from 'node:test';
import assert from 'node:assert/strict';
import {europeCampaigns} from '../src/content/europe.js';
import {industryDefinition} from '../src/content/industries.js';
import {createInitialState} from '../src/content/norway.js';
import {FREIGHT_PER_STOP} from '../src/content/station-modules.js';
import {WORKS_REACH_M,stationDefinition} from '../src/content/stations.js';
import {vehicleDefinition} from '../src/content/vehicles.js';
import type {GameState} from '../src/domain/model.js';
import {straightCurve} from '../src/rail/station-layout.js';
import {RailNetwork} from '../src/rail/graph.js';
import {MAX_FREIGHT_WAGONS} from '../src/simulation/advisor.js';
import {industryCoverage} from '../src/simulation/coverage.js';
import {forecastFreightService,freightSupply} from '../src/simulation/freight-forecast.js';
import {advanceIndustries,industryBlocker,inputRoom,isSink} from '../src/simulation/industry.js';
import {serviceFreight} from '../src/simulation/transfer.js';
import {industryStatus} from '../src/ui/industry-status.js';
import {sidingFreightPlan} from '../src/ui/siding.js';
import {tyneSteel} from './siding-fixture.js';

/** Two halts 9 km apart on the Tyne: coal and ore at the first, the steelworks at the second, the harbour back at the first. */
function chain(wagons:string[]):GameState {
  const state=createInitialState(europeCampaigns.tyne),a={x:100,y:20,z:100},b={x:9100,y:20,z:100};
  state.railway={revision:1,nodes:[{id:'node:5',position:a},{id:'node:6',position:b}],edges:[{id:'edge:7',from:'node:5',to:'node:6',curve:straightCurve(a,b),speedLimitMps:18,ownerId:'company:1'}]};
  const halt=(id:'station:8'|'station:9',nodeId:'node:5'|'node:6')=>({id,nodeId,townId:null,classId:'rural-halt',storage:[],layout:{kind:'legacy-node' as const,version:1 as const},constructionCost:2_500_000});
  state.stations=[halt('station:8','node:5'),halt('station:9','node:6')];state.routes=[{id:'route:10',stops:['station:8','station:9'],mode:'shuttle'}];
  state.trains=[{id:'train:11',routeId:'route:10',locomotiveId:'tyne-j21',vehicleIds:wagons,motion:{path:[{edgeId:'edge:7',reverse:false}],leg:0,distanceM:0,arrived:false},speedMps:0,phase:'running',dwellTicks:0,cargo:[]}];
  state.industries=[{id:'industry:12',definitionId:'coal-mine',position:a,inventory:{coal:600}},{id:'industry:13',definitionId:'iron-mine',position:{...a,z:150},inventory:{ore:600}},{id:'industry:14',definitionId:'steelworks',position:b,inventory:{}},{id:'industry:15',definitionId:'freight-port',position:{...a,z:200},inventory:{}}];state.nextEntityId=16;
  state.operations.trainServices['train:11']={nextStopIndex:1,direction:1,ageDays:0,condition:1,distanceM:0,revenue:0,operatingCosts:0,costRemainder:0};state.operations.industryCycleTicks={'industry:12':0,'industry:13':0,'industry:14':0,'industry:15':0};
  return state;
}
const MINERAL='tyne-coal',VAN='tyne-goods';

test('an export harbour ships each cargo on its own: steel does not wait for oil',()=>{
  const recipe=industryDefinition('freight-port')!;assert.ok(isSink(recipe));assert.ok(!isSink(industryDefinition('steelworks')!));assert.ok(!isSink(industryDefinition('coal-mine')!));
  const state=chain([]),port=state.industries[3]!;assert.equal(industryBlocker(port,recipe),'inputs');
  port.inventory={steel:20};assert.equal(industryBlocker(port,recipe),null);
  for(let tick=0;tick<recipe.cycleTicks*3;tick++)advanceIndustries(state);assert.deepEqual(port.inventory,{},'8, 8 and the last 4');
  // The card says what it is: no "→ empty".
  assert.doesNotMatch(industryStatus(port,0).line,/→/);
});

test('a works takes each input up to its share of the store, and a train loads no more than the works has room for',()=>{
  const recipe=industryDefinition('steelworks')!,state=chain([MINERAL,MINERAL,MINERAL]),steelworks=state.industries[2]!,train=state.trains[0]!;
  assert.equal(inputRoom(steelworks,recipe,'coal'),240);assert.equal(inputRoom(steelworks,recipe,'ore'),360);assert.equal(inputRoom(steelworks,recipe,'steel'),0);
  // A works with one input has the whole store for it, as before.
  assert.equal(inputRoom({id:'industry:1',definitionId:'sawmill',position:{x:0,y:0,z:0},inventory:{lumber:100}},industryDefinition('sawmill')!,'timber'),400);
  // Coal is first in the loading order. With the store's coal share nearly full it takes 10 t of the 75; the ore gets the rest.
  steelworks.inventory={coal:230};serviceFreight(state,train,'station:8');
  assert.deepEqual(train.cargo.map(lot=>[lot.kind,lot.quantity]),[['coal',10],['ore',65]]);
  for(const lot of train.cargo)lot.distanceM=9_000;serviceFreight(state,train,'station:9');
  assert.deepEqual(steelworks.inventory,{coal:240,ore:65});assert.deepEqual(train.cargo,[],'nothing rides back');
  // Coal alone can never lock the ore out: with the coal share full the train loads ore only.
  train.cargo=[];serviceFreight(state,train,'station:8');assert.deepEqual(train.cargo.map(lot=>[lot.kind,lot.quantity]),[['ore',75]]);
});

test('the forecast of a train that brings a works both inputs counts each as far as the other allows, and a van\'s steel does not count against the mineral wagons',()=>{
  const state=chain([MINERAL,MINERAL,MINERAL,VAN,VAN]),network=new RailNetwork(state.railway),forecast=forecastFreightService(state,network,{stops:['station:8','station:9'],consist:state.trains[0]!},'train:11')!;
  const flow=(kind:string)=>forecast.flows.find(item=>item.kind===kind)!;
  assert.equal(forecast.problem,null);assert.equal(flow('coal').buyerLacks,null);assert.equal(flow('ore').buyerLacks,null);
  assert.ok(flow('coal').unitsPerDay>0&&flow('ore').unitsPerDay>0&&flow('steel').unitsPerDay>0,JSON.stringify(forecast.flows.map(item=>[item.kind,item.unitsPerDay])));
  // 10 coal to 15 ore, as the recipe uses them, and 12 steel from each such batch.
  assert.ok(Math.abs(flow('coal').unitsPerDay/flow('ore').unitsPerDay-10/15)<.05);assert.ok(Math.abs(flow('steel').unitsPerDay/flow('ore').unitsPerDay-12/15)<.05);
  // The same three mineral wagons alone bring the same coal and ore: the vans took none of their room.
  const minerals=forecastFreightService(state,network,{stops:['station:8','station:9'],consist:{locomotiveId:'tyne-j21',vehicleIds:[MINERAL,MINERAL,MINERAL]}},'train:11')!;
  assert.ok(Math.abs(minerals.flows.find(item=>item.kind==='ore')!.unitsPerDay-flow('ore').unitsPerDay)<.01);
  // One input alone is still told as what it is: the steelworks lacks the other.
  state.industries=state.industries.filter(industry=>industry.definitionId!=='coal-mine');
  assert.equal(forecastFreightService(state,network,{stops:['station:8','station:9'],consist:state.trains[0]!},'train:11')!.flows.find(item=>item.kind==='ore')!.buyerLacks,'coal');
  assert.deepEqual(freightSupply(state,'industry:14').map(item=>[item.kind,item.sourceDefinitionId,item.carried]),[['coal',null,false],['ore','iron-mine',true]]);
});

test('a station serves works within 1,500 m, towns within its own catchment as before',()=>{
  const state=chain([]),halt=stationDefinition('rural-halt')!;assert.ok(halt.coverageRadiusM<WORKS_REACH_M);
  state.industries[3]!.position={x:100,y:20,z:100+WORKS_REACH_M-10};assert.equal(industryCoverage(state).get('industry:15'),'station:8');
  state.industries[3]!.position={x:100,y:20,z:100+WORKS_REACH_M+10};assert.equal(industryCoverage(state).get('industry:15'),undefined);
});

test('the train a works card offers at a siding is sized by the forecast, not fixed at two wagons',()=>{
  const steel=tyneSteel(),built=steel.connect(),state=steel.snapshot(),plan=sidingFreightPlan(state,built.stationId)!;assert.ok(plan);
  const network=new RailNetwork(state.railway),profit=(ids:string[])=>forecastFreightService(state,network,{stops:plan.stops,consist:{locomotiveId:plan.locomotiveId,vehicleIds:ids}})!.profit;
  assert.ok(plan.vehicleIds.length>=1&&plan.vehicleIds.length<=MAX_FREIGHT_WAGONS);
  // No wagon of the train's kinds would add to the result, and none is carried for nothing.
  for(const id of new Set(plan.vehicleIds)){assert.ok(profit([...plan.vehicleIds,id])<=profit(plan.vehicleIds),`one more ${id}`);const fewer=[...plan.vehicleIds];fewer.splice(fewer.indexOf(id),1);if(fewer.length)assert.ok(profit(fewer)<profit(plan.vehicleIds),`one ${id} fewer`);}
  // A stop at the siding loads 240: the train is never offered longer than that for one cargo.
  for(const kind of ['steel','coal','ore'] as const)assert.ok(plan.vehicleIds.reduce((sum,id)=>sum+(vehicleDefinition(id)!.capacity[kind]??0),0)<=FREIGHT_PER_STOP.siding+45);
});
