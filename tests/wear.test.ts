/** Wear and condition, overhaul and renewal, and the railway works (`docs/studio/events/machines.md` A and B). */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventCommandHandlers} from '../src/application/events.js';
import {OVERHAUL,RENEWAL,UPKEEP,WORKS} from '../src/content/wear.js';
import type {GameState,Id} from '../src/domain/model.js';
import {RailNetwork} from '../src/rail/graph.js';
import {forecastShuttle} from '../src/simulation/forecast.js';
import {closedEdges} from '../src/simulation/modifiers.js';
import {bandOf,groundCost,renewalQuote,sectionOf,speedCaps,trainLimits,updateEdgeWear,wearCostThisMonth,worksInReach} from '../src/simulation/wear.js';
import {worksVisit} from '../src/simulation/works.js';
import {vehicleDefinition} from '../src/content/vehicles.js';
import {deserialize,serialize,validateState} from '../src/persistence/save.js';
import {DAY,runDays} from './bank-fixture.js';
import {builtOpening} from './net-fixture.js';

const world=builtOpening('norway');world.startTrain();
const base=world.snapshot() as GameState,copy=(difficulty:GameState['operations']['events']['difficulty']='normal'):GameState=>{const state=structuredClone(base) as GameState;state.operations.events.difficulty=difficulty;return state;};
const trainOf=(state:GameState)=>state.trains[0]!,serviceOf=(state:GameState)=>state.operations.trainServices[trainOf(state).id]!;
const openEdges=(state:GameState)=>state.railway.edges.filter(edge=>!state.operations.infrastructure[edge.id]!.spans.every(span=>span.kind==='station'));
const revenue=(state:GameState)=>serviceOf(state).revenue;

test('four bands, one set of thresholds for everything that wears',()=>{
  assert.deepEqual([1,.7,.69,.5,.49,.3,.29,0].map(bandOf),['good','good','worn','worn','poor','poor','bad','bad']);
});
test('a train and its track wear by what they run and carry; with difficulty "off" nothing wears and not one cent moves',()=>{
  const on=runDays(copy('normal'),20),off=runDays(copy('off'),20);
  assert.ok(serviceOf(on).condition<1&&serviceOf(on).condition>.98);assert.ok((serviceOf(on).stockCondition??1)<1);
  const worn=openEdges(on).map(edge=>on.operations.wear.edges[edge.id]!);assert.ok(worn.every(item=>item.condition<1&&item.condition>.99));assert.ok(worn.some(item=>item.tonnes>100));
  assert.equal(serviceOf(off).condition,1);assert.equal(serviceOf(off).stockCondition,undefined);assert.ok(Object.values(off.operations.wear.edges).every(item=>item.condition===1&&item.tonnes===0));
  // In the good band wear costs nothing yet, so the two companies have the same cash to the cent and the same ledger.
  assert.equal(on.company.cash,off.company.cash);assert.equal(on.company.ledger.length,off.company.ledger.length);assert.equal(revenue(on),revenue(off));
  assert.deepEqual(on.operations.events.modifiers,[]);assert.equal(closedEdges(on).size,0);
  // Station tracks are kept up with the station and do not wear.
  for(const edge of on.railway.edges)if(on.operations.infrastructure[edge.id]!.spans.every(span=>span.kind==='station'))assert.equal(on.operations.wear.edges[edge.id]!.condition,1);
  validateState(on);assert.deepEqual(deserialize(serialize(on)),on);
});
test('worn stock runs dearer and slower, worn track slower, and the forecast of adviser and bank says so',()=>{
  const state=copy(),train=trainOf(state),network=new RailNetwork(state.railway),route=state.routes[0]!,input={from:route.stops[0]!,to:route.stops[1]!,consist:train,upkeepPerDay:0};
  const fresh=forecastShuttle(state,network,input,train.id)!;
  serviceOf(state).condition=.6;assert.deepEqual(trainLimits(state,train.id),{cost:1.1,speed:1,force:1,speedCapMps:Infinity});
  serviceOf(state).condition=.45;assert.deepEqual([trainLimits(state,train.id).cost,trainLimits(state,train.id).speed],[1.25,.9]);
  const poor=forecastShuttle(state,network,input,train.id)!;assert.ok(poor.runSeconds>fresh.runSeconds);assert.ok(poor.runningCost>fresh.runningCost*1.1);assert.ok(poor.profit<fresh.profit);
  serviceOf(state).condition=.2;assert.deepEqual([trainLimits(state,train.id).cost,trainLimits(state,train.id).speed],[1.5,.75]);
  // The wagons count too: the band follows the worse of engine and wagons for cost.
  serviceOf(state).condition=1;serviceOf(state).stockCondition=.4;assert.equal(trainLimits(state,train.id).cost,1.25);assert.equal(trainLimits(state,train.id).speed,1);
  serviceOf(state).stockCondition=1;assert.equal(speedCaps(state).size,0);
  const edge=openEdges(state)[2]!;updateEdgeWear(state,edge.id,{condition:.4});assert.equal(speedCaps(state).get(edge.id),edge.speedLimitMps*.75);
  updateEdgeWear(state,edge.id,{condition:.2});assert.equal(speedCaps(state).get(edge.id),edge.speedLimitMps*.5);
  updateEdgeWear(state,edge.id,{condition:.1});assert.equal(speedCaps(state).get(edge.id),10);
  for(const other of openEdges(state))updateEdgeWear(state,other.id,{condition:.4});
  const slow=forecastShuttle(state,network,input,train.id)!;assert.ok(slow.runSeconds>fresh.runSeconds*1.15);assert.ok(slow.tripsPerMonth<fresh.tripsPerMonth);
});
test('neglect never closes anything: a railway worn to the bottom is slow and dear, and still runs and earns',()=>{
  const state=copy();serviceOf(state).condition=.02;serviceOf(state).stockCondition=.02;for(const edge of openEdges(state))updateEdgeWear(state,edge.id,{condition:.01,structures:state.operations.wear.edges[edge.id]!.structures.map(()=>.01)});
  const fresh=runDays(copy(),30);runDays(state,30);
  assert.ok(revenue(state)>0);assert.ok(revenue(state)<revenue(fresh));assert.equal(closedEdges(state).size,0);assert.equal(serviceOf(state).status,undefined);assert.deepEqual(state.operations.events.modifiers,[]);
  assert.ok(wearCostThisMonth(state)>0||state.operations.wear.surcharge.some(item=>item.amount>0));assert.equal(wearCostThisMonth(fresh),0);
  assert.ok(serviceOf(state).operatingCosts/Math.max(1,serviceOf(state).distanceM)>serviceOf(fresh).operatingCosts/Math.max(1,serviceOf(fresh).distanceM));
});
test('upkeep level of a section: sparse costs less and wears faster, thorough the other way, standard is what it was',()=>{
  const charge=(state:GameState)=>{const before=state.company.ledger.length;runDays(state,1);return state.company.ledger.slice(before).filter(entry=>entry.description==='Track daily maintenance').reduce((sum,entry)=>sum-entry.amount,0);};
  const standard=charge(copy());
  const edge=openEdges(base)[3]!,section=sectionOf(base,edge.id);assert.equal(section.length,openEdges(base).length,'one line between two stations is one section');
  for(const level of ['sparse','thorough'] as const) {
    const state=copy();eventCommandHandlers.setUpkeepLevel!(state,{type:'setUpkeepLevel',edgeId:edge.id,level},{terrain:world.game.terrain,speed:0});
    assert.ok(section.every(id=>state.operations.wear.edges[id]!.upkeep===level));
    const expected=section.reduce((sum,id)=>sum+Math.round(state.operations.infrastructure[id]!.maintenancePerDay*UPKEEP[level].cost),0);assert.equal(charge(state),expected);
    assert.ok(level==='sparse'?expected<standard:expected>standard);
    const plain=runDays(copy(),10);runDays(state,9);
    const loss=(run:GameState)=>1-run.operations.wear.edges[edge.id]!.condition;assert.ok(Math.abs(loss(state)/loss(plain)-UPKEEP[level].wear)<.05,`${level}: ${loss(state)/loss(plain)}`);
  }
  assert.equal(world.dispatch({type:'setUpkeepLevel',edgeId:edge.id,level:'thorough'}).ok,true);assert.equal(world.snapshot().operations.wear.edges[edge.id]!.upkeep,'thorough');
  assert.equal(world.dispatch({type:'setUpkeepLevel',edgeId:edge.id,level:'standard'}).ok,true);
});
test('overhaul by contract: ordered, the train goes in at its next stop, is gone for 14 days at 14 % of its price, and comes back as new',()=>{
  const state=copy(),train=trainOf(state),context={terrain:world.game.terrain,speed:0 as const},visit=worksVisit(state,train);
  const price=[train.locomotiveId,...train.vehicleIds].reduce((sum,id)=>sum+vehicleDefinition(id)!.purchaseCost,0);
  assert.deepEqual(visit,{by:'contract',worksId:null,cost:Math.round(price*OVERHAUL.contract.share),days:OVERHAUL.contract.days,boiler:false,stallsFull:false});
  serviceOf(state).condition=.55;serviceOf(state).stockCondition=.6;
  assert.throws(()=>eventCommandHandlers.overhaulTrain!(state,{type:'overhaulTrain',trainId:train.id,by:'contract',expectedCost:visit.cost+1},context),/price/);
  assert.throws(()=>eventCommandHandlers.overhaulTrain!(state,{type:'overhaulTrain',trainId:train.id,by:'works',expectedCost:0},context),/works/);
  eventCommandHandlers.overhaulTrain!(state,{type:'overhaulTrain',trainId:train.id,by:'contract',expectedCost:visit.cost},context);assert.equal(serviceOf(state).overhaulOrdered,'contract');
  const cash=state.company.cash;let wentIn=-1;
  runDays(state,12,undefined,current=>{if(wentIn<0&&serviceOf(current).status==='overhaul')wentIn=Math.floor(current.tick/DAY);});
  assert.ok(wentIn>=0,'the train reached a stop and went in');assert.equal(serviceOf(state).status,'overhaul');assert.equal(serviceOf(state).outUntilDay,wentIn+OVERHAUL.contract.days);
  assert.deepEqual(state.company.ledger.filter(entry=>entry.category==='overhaul').map(entry=>entry.amount),[-visit.cost]);assert.ok(cash-state.company.cash>=visit.cost);
  // In the works it stands on no track: nothing is reserved for it.
  assert.ok(!state.operations.reservations.some(item=>item.trainId===train.id));validateState(state);
  const earned=revenue(state);runDays(state,OVERHAUL.contract.days+4);
  assert.equal(serviceOf(state).status,undefined);assert.ok(serviceOf(state).condition>.98);assert.ok(serviceOf(state).stockCondition!>.98);assert.ok(revenue(state)>earned,'it runs and earns again');
  // The company rule orders it by itself once the band is reached.
  const ruled=copy();eventCommandHandlers.setOverhaulPolicy!(ruled,{type:'setOverhaulPolicy',overhaulAt:'worn'},context);serviceOf(ruled).condition=.69;runDays(ruled,1);assert.equal(serviceOf(ruled).overhaulOrdered,'contract');
});
test('the railway works: price and upkeep, home trains wear at 60 %, overhaul at 8 % in 5 days, two stalls, a gang with reach',()=>{
  const context={terrain:world.game.terrain,speed:0 as const},state=copy(),station=state.stations.find(item=>item.id===state.routes[0]!.stops[0])!,train=trainOf(state),cash=state.company.cash;
  assert.throws(()=>eventCommandHandlers.buildWorks!(state,{type:'buildWorks',stationId:station.id,quotedCost:1},context),/price/);
  assert.equal(worksInReach(state,openEdges(state)[0]!.id),null);
  eventCommandHandlers.buildWorks!(state,{type:'buildWorks',stationId:station.id,quotedCost:WORKS.price},context);
  assert.equal(cash-state.company.cash,WORKS.price);assert.deepEqual(state.operations.wear.works[station.id],{level:1,builtDay:0,constructionCost:WORKS.price,stalls:[],reliefTrainId:null,gangBusyUntilDay:null});
  assert.throws(()=>eventCommandHandlers.buildWorks!(state,{type:'buildWorks',stationId:station.id,quotedCost:WORKS.price},context),/already/);validateState(state);
  // Every edge of a 3 km line is inside the 12 km reach; the renewal is quicker with the works' own gang.
  for(const edge of openEdges(state))assert.ok(worksInReach(state,edge.id)!.distanceM<=WORKS.reachM);
  assert.equal(renewalQuote(state,openEdges(state)[0]!.id,'closed').byWorks,true);assert.ok(renewalQuote(state,openEdges(state)[0]!.id,'closed').days<renewalQuote(copy(),openEdges(state)[0]!.id,'closed').days);
  const visit=worksVisit(state,train);assert.equal(visit.by,'works');assert.equal(visit.worksId,station.id);assert.equal(visit.days,OVERHAUL.works.days);assert.equal(visit.cost,Math.round(worksVisit(copy(),train).cost*OVERHAUL.works.share/OVERHAUL.contract.share));
  state.operations.wear.works[station.id]!.stalls=['train:901' as Id<'train'>,'train:902' as Id<'train'>];assert.equal(worksVisit(state,train).by,'contract');assert.equal(worksVisit(state,train).stallsFull,true);state.operations.wear.works[station.id]!.stalls=[];
  const upkeep=(run:GameState)=>{const before=run.company.ledger.length;runDays(run,1);return run.company.ledger.slice(before).filter(entry=>entry.description==='Station daily maintenance'&&entry.entityId===station.id).reduce((sum,entry)=>sum-entry.amount,0);};
  assert.equal(upkeep(state)-upkeep(copy()),WORKS.maintenancePerDay);
  const home=runDays(state,14),away=runDays(copy(),15);assert.ok(Math.abs((1-serviceOf(home).condition)/(1-serviceOf(away).condition)-WORKS.homeWearFactor)<.05);
  // Overhaul at the works: the train goes in at the works station, takes a stall, and is back after five days.
  eventCommandHandlers.overhaulTrain!(home,{type:'overhaulTrain',trainId:train.id,by:'works',expectedCost:visit.cost},context);
  let wentIn=-1;runDays(home,12,undefined,current=>{if(wentIn<0&&serviceOf(current).status==='overhaul'){wentIn=Math.floor(current.tick/DAY);assert.deepEqual(current.operations.wear.works[station.id]!.stalls,[train.id]);}});
  assert.ok(wentIn>=0);assert.equal(serviceOf(home).status,undefined,'back within twelve days');assert.deepEqual(home.operations.wear.works[station.id]!.stalls,[]);
  assert.deepEqual(home.company.ledger.filter(entry=>entry.category==='overhaul').map(entry=>entry.amount),[-visit.cost]);
});
test('a relief engine is held in reserve at the works: it stands on no track, costs half its upkeep, does not wear, and can be released',()=>{
  const context={terrain:world.game.terrain,speed:0 as const},state=copy(),station=state.stations.find(item=>item.id===state.routes[0]!.stops[0])!,train=trainOf(state);
  eventCommandHandlers.buildWorks!(state,{type:'buildWorks',stationId:station.id,quotedCost:WORKS.price},context);
  let assigned=false;
  runDays(state,10,undefined,current=>{
    if(assigned)return;
    try{eventCommandHandlers.assignReliefEngine!(current,{type:'assignReliefEngine',stationId:station.id,trainId:train.id},context);assigned=true;}catch(error){assert.match(String(error),/must stand at the works station/);}
  });
  assert.ok(assigned,'the train stood at the works station within ten days');assert.equal(serviceOf(state).status,'reserve');assert.equal(state.operations.wear.works[station.id]!.reliefTrainId,train.id);validateState(state);
  const condition=serviceOf(state).condition,before=state.company.ledger.length;runDays(state,2);
  assert.equal(serviceOf(state).condition,condition);assert.ok(!state.operations.reservations.some(item=>item.trainId===train.id));
  const charged=state.company.ledger.slice(before).filter(entry=>entry.description==='Train daily maintenance').map(entry=>-entry.amount),full=[train.locomotiveId,...train.vehicleIds].reduce((sum,id)=>sum+vehicleDefinition(id)!.maintenancePerDay,0);
  assert.deepEqual(charged,[Math.round(full*WORKS.reserveUpkeep),Math.round(full*WORKS.reserveUpkeep)]);
  eventCommandHandlers.assignReliefEngine!(state,{type:'assignReliefEngine',stationId:station.id,trainId:null},context);assert.equal(serviceOf(state).status,undefined);assert.equal(state.operations.wear.works[station.id]!.reliefTrainId,null);
  const earned=revenue(state);runDays(state,10);assert.ok(revenue(state)>earned);
});
test('renewal of a section: 15 % of what its ground cost, shut while the gang works or slowed under traffic, and the rails are new',()=>{
  const context={terrain:world.game.terrain,speed:0 as const},edge=openEdges(base)[4]!;
  const closed=renewalQuote(base,edge.id,'closed'),traffic=renewalQuote(base,edge.id,'traffic'),ground=closed.edgeIds.reduce((sum,id)=>sum+groundCost(base,id),0);
  assert.equal(closed.cost,Math.round(ground*RENEWAL.share));assert.equal(traffic.cost,Math.round(ground*RENEWAL.share*RENEWAL.underTraffic.cost));assert.equal(closed.days,Math.ceil(closed.lengthM/1000*RENEWAL.daysPerKmContract));assert.equal(traffic.days,closed.days*2);
  for(const mode of ['closed','traffic'] as const) {
    const state=copy(),quote=mode==='closed'?closed:traffic;for(const id of quote.edgeIds)updateEdgeWear(state,id,{condition:.35,tonnes:50_000});
    assert.throws(()=>eventCommandHandlers.renewSection!(state,{type:'renewSection',edgeId:edge.id,mode,expectedCost:quote.cost-1},context),/price/);
    const cash=state.company.cash;eventCommandHandlers.renewSection!(state,{type:'renewSection',edgeId:edge.id,mode,expectedCost:quote.cost},context);
    assert.equal(cash-state.company.cash,quote.cost);assert.equal(state.company.ledger.at(-1)!.category,'renewal');assert.ok(quote.edgeIds.every(id=>state.operations.wear.edges[id]!.condition===1&&state.operations.wear.edges[id]!.tonnes===0));validateState(state);
    let held=false,earned=revenue(state);
    if(mode==='closed') {
      assert.deepEqual([...closedEdges(state)].sort(),[...quote.edgeIds].sort());
      runDays(state,quote.days-1,undefined,current=>{if(serviceOf(current).hold?.reason==='closure')held=true;});
      assert.ok(held,'the train waits in front of the shut section with the reason named');
      const during=revenue(state);runDays(state,2);assert.equal(revenue(state),during,'nothing crosses while it is shut');assert.equal(closedEdges(state).size>0||revenue(state)===during,true);
      runDays(state,12);assert.equal(closedEdges(state).size,0);assert.ok(revenue(state)>during,'the line runs again');assert.deepEqual(state.operations.events.modifiers,[]);
    } else {
      assert.equal(closedEdges(state).size,0);assert.equal(speedCaps(state).get(edge.id),edge.speedLimitMps*RENEWAL.underTraffic.speed);
      runDays(state,5);assert.ok(revenue(state)>earned,'trains keep running under traffic');runDays(state,quote.days);assert.equal(speedCaps(state).size,0);
    }
  }
});
