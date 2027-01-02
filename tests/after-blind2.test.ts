/** What the second blind playtests (playtest/blind2) found, each as a check that fails on the old behaviour. */
import assert from 'node:assert/strict';
import test from 'node:test';
import type {GameState,Id} from '../src/domain/model.js';
import {setLanguage} from '../src/i18n/index.js';
import {RailNetwork} from '../src/rail/graph.js';
import {advise,EARNS_NOTHING_DAYS,freightChances,LOSS_WORTH_TELLING} from '../src/simulation/advisor.js';
import {industryCoverage,townCoverage} from '../src/simulation/coverage.js';
import {stationProspect} from '../src/simulation/station-prospect.js';
import {opportunityText} from '../src/ui/bank-advisor-text.js';
import {quickServicePlan,routePartner,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {prospectLines} from '../src/ui/station-prospect.js';
import {freightInstead} from '../src/ui/train-choice.js';
import {keySubmits} from '../src/ui/train-form.js';
import {forestStation} from './blind2-fixture.js';

const german=<T>(work:()=>T):T=>{setLanguage('de');try{return work();}finally{setLanguage('en');}};
const money=(amount:number)=>`${Math.round(amount/100)} NOK`,words={per:'im Monat',term:(months:number)=>`${months} Monate`};
/** Norway with three towns joined and a train on each line; built once, every test works on copies of its states. */
let shared:ReturnType<typeof forestStation>|null=null,withHalt:{before:GameState;after:GameState;haltId:Id<'station'>}|null=null;
const world=()=>shared??=forestStation();
const halt=()=>{if(!withHalt){const w=world(),before=structuredClone(w.snapshot()) as GameState,haltId=w.forestHalt();withHalt={before,after:structuredClone(w.snapshot()) as GameState,haltId};}return withHalt;};
const names=(state:Readonly<GameState>)=>({stationName:(id:Id<'station'>)=>state.towns.find(town=>town.id===state.stations.find(station=>station.id===id)?.townId)?.name??id,money});
const stationOf=(state:Readonly<GameState>,town:string)=>state.stations.find(station=>state.towns.find(item=>item.id===station.townId)?.name===town)!;

// ---- 1: freight from a station of one's own --------------------------------------------------------------------
test('the station tool says before building that the forest already loads at Granli and that the town would move',()=>german(()=>{
  const {before}=halt(),forest=before.industries.find(industry=>industry.definitionId==='forest')!,granli=stationOf(before,'Granli');
  const prospect=stationProspect(before,{x:forest.position.x-120,z:forest.position.z},'rural-halt'),works=prospect.works.find(item=>item.definitionId==='forest')!;
  assert.equal(works.servedBy,granli.id);assert.equal(prospect.nothingNew,true);
  assert.equal(works.sells[0]!.kind,'timber');assert.ok(works.sells[0]!.buyer&&'definitionId' in works.sells[0]!.buyer&&works.sells[0]!.buyer.definitionId==='sawmill');
  const town=prospect.towns.find(item=>item.name==='Granli')!;assert.equal(town.servedBy,granli.id);assert.equal(town.comesHere,true);
  const lines=prospectLines(prospect,names(before)),text=lines.map(line=>line.text).join('\n');
  assert.equal(lines[0]!.tone,'warn');assert.match(lines[0]!.text,/nichts Neues/);
  assert.match(text,/lädt schon am Bahnhof Granli/);assert.match(text,/Granli steigt dann hier ein und nicht mehr am Bahnhof Granli/);
  // Out in the country, away from everything: said plainly, not "Baubereit" alone.
  const empty=stationProspect(before,{x:6500,z:6300},'rural-halt');assert.deepEqual([empty.towns.length,empty.works.length],[0,0]);
  assert.match(prospectLines(empty,names(before))[0]!.text,/nichts in Reichweite/);
}));
test('a works no station reaches yet is promised with its buyer and a monthly figure; a town without a station is welcomed',()=>german(()=>{
  const state=structuredClone(halt().before),forest=state.industries.find(industry=>industry.definitionId==='forest')!;
  // The same forest out of every station's reach, as in a region where works lie away from the towns.
  forest.position={...forest.position,x:6500,z:6300};assert.equal(industryCoverage(state).has(forest.id),false);
  const prospect=stationProspect(state,{x:6400,z:6300},'rural-halt'),sale=prospect.works[0]!.sells[0]!;
  assert.equal(prospect.nothingNew,false);assert.equal(prospect.works[0]!.servedBy,null);assert.equal(sale.buyerStation,stationOf(state,'Sundvik').id);assert.ok(sale.monthly!==null);
  const text=prospectLines(prospect,names(state)).map(line=>line.text).join('\n');assert.match(text,/lädt hier Holz/);assert.match(text,/Bahnhof Sundvik/);
  const fresh=structuredClone(state);fresh.stations=fresh.stations.filter(station=>station.id!==stationOf(state,'Fjellhavn').id);
  const town=fresh.towns.find(item=>item.name==='Fjellhavn')!,welcome=prospectLines(stationProspect(fresh,{x:town.position.x+200,z:town.position.z},'rural-halt'),names(fresh));
  assert.equal(welcome[0]!.tone,'good');assert.match(welcome[0]!.text,/Fjellhavn \([\d.]+ Einwohner\) steigt hier ein/);
}));
test('with every town served the office recommends the wood train, with the simulation\'s own forecast; the guided ride keeps its coaches',()=>{
  const {before}=halt(),network=new RailNetwork(before.railway);
  // Player A ran trains on both lines; the through pair is still open and stays a passenger recommendation.
  const third=quickServicePlan(before,[],network) as QuickServiceOffer;assert.equal(third.kind,'ready');
  const all=structuredClone(before);
  // Nothing left to recommend for passengers: the card used to say nothing; now it offers the freight train that earns its price back.
  const plan={kind:'served'} as const;
  const pick=freightInstead(all,network,plan);assert.ok(pick,'no freight train recommended');
  const chance=freightChances(all,network).find(item=>item.from.id===pick.from&&item.to.id===pick.to)!;
  assert.equal(pick.profit,chance.forecast.profit);assert.ok(pick.profit>0);assert.deepEqual([pick.from,pick.to].sort(),[stationOf(all,'Granli').id,stationOf(all,'Sundvik').id].sort());
  assert.ok(['timber','lumber'].includes(pick.cargo));assert.equal(pick.passengerProfit,null);
  const guided=structuredClone(all);guided.learning={...(guided.learning??{}),status:'active'} as GameState['learning'];assert.equal(freightInstead(guided,network,plan),null);
});
test('a halt that serves only a works gets the freight train, not two coaches at a loss',()=>{
  const {after,haltId}=halt(),state=structuredClone(after),granli=state.towns.find(town=>town.name==='Granli')!,old=state.stations.find(station=>station.townId===granli.id&&station.id!==haltId)!;
  // Player A's halt stood away from the houses: the town kept its station and the halt had the forest alone.
  granli.position={...state.railway.nodes.find(node=>node.id===old.nodeId)!.position};
  assert.equal(townCoverage(state).get(granli.id),old.id);assert.equal(industryCoverage(state).get(state.industries.find(industry=>industry.definitionId==='forest')!.id),haltId);
  const network=new RailNetwork(state.railway),plan=quickServicePlan(state,[],network) as QuickServiceOffer;
  assert.ok([plan.from,plan.to].includes(haltId),'the open pair is the halt\'s');assert.ok(plan.seats>0);
  const pick=freightInstead(state,network,plan);assert.ok(pick,'coaches recommended for a forest');
  assert.ok([pick.from,pick.to].includes(haltId));assert.ok(pick.passengerProfit!==null&&pick.passengerProfit<pick.profit);assert.ok(pick.profit>0);
  // A train that is bought and waits is sent off first, whatever it is.
  const waiting={...plan,trainId:'train:1' as Id<'train'>,cost:0};assert.equal(freightInstead(state,network,waiting),null);
});
test('a passenger train that earns nothing for 60 days is named with the reason and the remedy',()=>german(()=>{
  const {after,haltId}=halt(),state=structuredClone(after),granli=state.towns.find(town=>town.name==='Granli')!,old=state.stations.find(station=>station.townId===granli.id&&station.id!==haltId)!;
  granli.position={...state.railway.nodes.find(node=>node.id===old.nodeId)!.position};
  const network=new RailNetwork(state.railway),partner=state.stations.find(station=>station.id!==haltId&&network.findPath(state.stations.find(item=>item.id===haltId)!.nodeId,station.nodeId))!;
  const routeId='route:9001' as Id<'route'>,trainId='train:9002' as Id<'train'>;
  state.routes.push({...state.routes[0]!,id:routeId,stops:[partner.id,haltId]});state.trains.push({...structuredClone(state.trains[0]!),id:trainId,routeId});
  const service=(ageDays:number,distanceM:number)=>{state.operations.trainServices[trainId]={...structuredClone(state.operations.trainServices[state.trains[0]!.id]!),ageDays,distanceM,revenue:0,operatingCosts:13_697_200};};
  const told=()=>advise(state,world().terrain,12).find(item=>item.id===`earns-nothing:${trainId}`);
  service(EARNS_NOTHING_DAYS-1,50_000);assert.equal(told(),undefined,'too early');
  service(400,50_000);const tip=told();assert.ok(tip,'nobody tells the player');assert.equal(tip.warning,true);
  // The forest loads there and the sawmill is on the rails: the remedy is the freight train, one click away.
  assert.equal(tip.reason.key,'advisor.earns-nothing.elsewhere.freight');assert.equal(tip.action.type,'buy-train');assert.ok(tip.action.type==='buy-train'&&tip.action.wagonId);
  const text=opportunityText(tip,money,words);assert.match(text,/hat in 400 Tagen nichts verdient/);assert.match(text,/Güterwagen/);assert.doesNotMatch(text,/\{/);
  // It never left: the train that stands in its way is named.
  service(400,10);state.trains.push({...structuredClone(state.trains[0]!),id:'train:9003' as Id<'train'>,routeId:null,phase:'idle',motion:{...structuredClone(state.trains.find(train=>train.id===trainId)!.motion),distanceM:0}});
  const stuck=told();assert.ok(stuck);assert.match(stuck.reason.key,/earns-nothing\.(blocked-idle|stuck)/);assert.doesNotMatch(opportunityText(stuck,money,words),/\{/);
}));

// ---- 2: Enter in a list buys nothing; a train without a line gets its next step ------------------------------------
test('only a button sends a form: Enter in a drop-down list, a slider or a number field does not',()=>{
  assert.equal(keySubmits('SELECT',null),false);assert.equal(keySubmits('INPUT','range'),false);assert.equal(keySubmits('INPUT','number'),false);
  assert.equal(keySubmits('BUTTON',null),true);assert.equal(keySubmits('INPUT','submit'),true);assert.equal(keySubmits('INPUT','text'),true);
});
test('a train bought without a line is offered its own start at once, before any further purchase',()=>{
  const {before}=halt(),state=structuredClone(before),sundvik=stationOf(state,'Sundvik'),fjellhavn=stationOf(state,'Fjellhavn'),granli=stationOf(state,'Granli');
  // What the form did on Enter: a third train at Sundvik, no line.
  const game=world(),idle=structuredClone(state.trains.find(train=>state.routes.find(route=>route.id===train.routeId)?.stops.includes(sundvik.id))!);
  const edge=state.railway.edges.find(item=>sundvik.layout.kind==='single-platform'&&sundvik.layout.internalEdgeIds.includes(item.id)&&(item.from===sundvik.nodeId||item.to===sundvik.nodeId))!;
  state.trains.push({...idle,id:'train:9002' as Id<'train'>,routeId:null,phase:'idle',speedMps:0,cargo:[],motion:{path:[{edgeId:edge.id,reverse:edge.to===sundvik.nodeId}],leg:0,distanceM:0,arrived:false}});
  const plan=quickServicePlan(state) as QuickServiceOffer;assert.equal(plan.kind,'ready');
  // It starts from where it stands, costs nothing, and goes where no train runs yet.
  assert.equal(plan.trainId,'train:9002');assert.equal(plan.cost,0);assert.equal(plan.from,sundvik.id);assert.equal(plan.to,fjellhavn.id);assert.equal(plan.shared,undefined);
  // With every pair from its station served it is still the waiting train that is offered, with the warning about the shared track.
  state.routes.push({...state.routes[0]!,id:'route:9001' as Id<'route'>,stops:[sundvik.id,fjellhavn.id]});state.trains.push({...structuredClone(state.trains[0]!),id:'train:9003' as Id<'train'>,routeId:'route:9001' as Id<'route'>});
  const shared=quickServicePlan(state) as QuickServiceOffer;assert.equal(shared.trainId,'train:9002');assert.equal(shared.shared,true);assert.ok([granli.id,fjellhavn.id].includes(shared.to));
  // The forms fill in the recommended partner, not the first station ever built.
  assert.equal(routePartner(before,fjellhavn.id),sundvik.id);assert.ok(game);
});
test('a few crowns of loss are no warning, and "fewer wagons" is never said beside "add a wagon" for the same line',()=>{
  const {before}=halt(),state=structuredClone(before),train=state.trains[0]!,service=state.operations.trainServices[train.id]!;
  service.ageDays=366;service.operatingCosts=50_000_000;service.revenue=50_000_000-1_300;
  assert.equal(advise(state,world().terrain,20).some(item=>item.reason.key==='advisor.losing-line'),false,'13 NOK of loss was the top tip');
  service.revenue=Math.round(service.operatingCosts*(1-LOSS_WORTH_TELLING*2));
  const list=advise(state,world().terrain,20),losing=list.filter(item=>item.reason.key==='advisor.losing-line'),stronger=new Set(list.filter(item=>item.kind==='strengthen-line').map(item=>item.action.type==='extend-train'?state.trains.find(other=>other.id===(item.action as {trainId:Id<'train'>}).trainId)?.routeId:item.id.replace('strengthen-line:train:','')));
  for(const item of losing)assert.equal(stronger.has(item.id.replace('losing-line:','') as Id<'route'>),false,'both tips for one line');
});
