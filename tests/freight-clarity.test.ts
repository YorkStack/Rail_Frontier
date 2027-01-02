import {test} from 'node:test';
import assert from 'node:assert/strict';
import {firstNetwork} from './first-network-fixture.js';
import {AutosavePolicy,builtSignature} from '../src/application/autosave.js';
import {dailyMaterialUse,MATERIAL_STORE,MATERIAL_USE_RESERVE} from '../src/content/town-growth.js';
import {lineName,lineNumber,stationNearTown,trainNumber} from '../src/domain/names.js';
import type {GameState,Id} from '../src/domain/model.js';
import {languages,setLanguage} from '../src/i18n/index.js';
import {RailNetwork} from '../src/rail/graph.js';
import {advise,FREIGHT_MAX_PAYBACK_MONTHS,FREIGHT_START_DAYS,type Opportunity} from '../src/simulation/advisor.js';
import {lineDelay} from '../src/simulation/dispatch-stats.js';
import {consistFigures,FORECAST_DAYS,paybackMonths} from '../src/simulation/forecast.js';
import {forecastFreightService,freightOutlets,freightTrouble,townMaterialPerDay} from '../src/simulation/freight-forecast.js';
import {advanceTownDevelopment} from '../src/simulation/town-development.js';
import {opportunityText} from '../src/ui/bank-advisor-text.js';
import {ledgerDate} from '../src/ui/ledger-rows.js';
import {firstPassengersNote,FIRST_PASSENGERS_NOTE_DAYS} from '../src/ui/milestone-note.js';
import {freightServicePlan,quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {labelInside,namedConnections,railConnectionNodes} from '../src/ui/rail-connections.js';

const WAGON='fjord-freight-wagon',FREIGHT={locomotiveId:'nord-2-6-0',vehicleIds:[WAGON,WAGON]};
/** The beginner's Norway: three halts, Sundvik–Granli and Granli–Fjellhavn, forest at Granli, sawmill at Sundvik. */
function norway(){
  const {game}=firstNetwork('norway','suggested',2),state=()=>game.snapshot();
  const dispatch=(command:Parameters<typeof game.dispatch>[0]['command'])=>game.dispatch({sequence:state().operations.lastCommandSequence+1,command});
  const station=(town:string)=>state().stations.find(item=>state().towns.find(candidate=>candidate.id===item.townId)?.name===town)!.id;
  const days=(count:number)=>{dispatch({type:'setSpeed',speed:8});for(let done=0;done<count*1200;)done+=game.advance(1,2400).steps;};
  const net=(id:Id<'train'>)=>{const service=state().operations.trainServices[id]!;return service.revenue-service.operatingCosts;};
  const passenger=(a:string,b:string)=>{const result=runQuickService(quickServicePlan(state(),[station(a),station(b)]) as QuickServiceOffer,dispatch);assert.ok(result.ok);return result;};
  const freight=(a:string,b:string)=>{const result=runQuickService(freightServicePlan(state(),station(a),station(b),WAGON)!,dispatch);assert.ok(result.ok);return result;};
  return {game,state,station,days,net,passenger,freight,forecast:(a:string,b:string,except:Id<'train'>|null=null)=>forecastFreightService(state(),new RailNetwork(state().railway),{stops:[station(a),station(b)],consist:FREIGHT},except)!};
}
const german=(item:Opportunity)=>{setLanguage('de');try{return opportunityText(item,amount=>`${Math.round(amount/100)} NOK`,{per:'im Monat',term:months=>`${months} Monaten`});}finally{setLanguage('en');}};
const freightOffers=(list:readonly Opportunity[])=>list.filter(item=>item.action.type==='buy-train'&&item.action.wagonId!==null);

test('a freight train between forest and sawmill is forecast on the simulation\'s own rules, earns a modest profit, and the forecast stays below what it then earns',()=>{
  const world=norway(),before=world.forecast('Granli','Sundvik');
  assert.equal(before.problem,null);assert.deepEqual(before.flows.map(flow=>[flow.kind,flow.sourceDefinitionId,'townId' in flow.buyer?'town':flow.buyer.definitionId]),[['timber','forest','sawmill'],['lumber','sawmill','town']]);
  assert.ok(before.flows[0]!.unitsPerDay>8&&before.flows[0]!.limit==='train','the train, not the forest, limits the timber');
  assert.ok(before.profit>0,'a producer and a buyer on one line pay');
  // The adviser offers exactly this train, with exactly this figure.
  const offer=freightOffers(advise(world.state(),world.game.terrain,8))[0]!;
  assert.deepEqual(offer.action,{type:'buy-train',stationIds:[world.station('Granli'),world.station('Sundvik')],wagonId:WAGON});assert.equal(offer.monthlyProfit,before.profit);assert.equal(offer.cost,consistFigures(FREIGHT).purchaseCost);
  assert.match(german(offer),/Güterzug Forst Granli → Sägewerk Sundvik: etwa \d+ t Holz im Monat/);
  const train=world.freight('Granli','Sundvik').trainId;world.days(30);const start=world.net(train);world.days(60);
  const monthly=(world.net(train)-start)/2;
  assert.ok(monthly>0,`a beginner's freight train earns: ${monthly/100} a month`);assert.ok(before.profit<=monthly*1.15,`forecast ${before.profit/100} is cautious against ${monthly/100}`);
  // Once it runs, a second train for the same goods is judged on what is left over, and is not offered.
  assert.ok(world.forecast('Granli','Sundvik').profit<before.profit/2);assert.deepEqual(freightOffers(advise(world.state(),world.game.terrain,8)).filter(item=>item.id.includes('timber')),[]);
});

test('the adviser never offers a freight train that its forecast says will lose: the lumber train to Fjellhavn that lost money in the playtest is gone',()=>{
  const world=norway();world.passenger('Sundvik','Granli');world.days(4);world.freight('Granli','Sundvik');world.days(30);world.passenger('Granli','Fjellhavn');world.days(60);
  const state=world.state(),lumber=world.forecast('Sundvik','Fjellhavn');
  assert.ok(state.operations.townDevelopment['town:4']!.sites.length>0,'Fjellhavn is building');
  assert.ok(lumber.profit<0,`a train of its own on a shared track, for what the sawmill has left, loses ${-lumber.profit/100} a month`);assert.equal(lumber.sharedWith,3);
  const offers=freightOffers(advise(state,world.game.terrain,12));
  assert.deepEqual(offers.filter(item=>item.action.type==='buy-train'&&item.action.stationIds.includes(world.station('Fjellhavn'))),[]);
  for(const item of offers){assert.ok(item.monthlyProfit!==null&&item.monthlyProfit>0,item.id);assert.ok(paybackMonths(item.cost,item.monthlyProfit)!<=FREIGHT_MAX_PAYBACK_MONTHS,item.id);}
});

test('a town keeps buying building material when it has finished building, so the sawmill and the timber train behind it never clog',()=>{
  const world=norway(),state=structuredClone(world.state()) as GameState,granli=state.towns.find(town=>town.name==='Granli')!,sundvik=state.towns.find(town=>town.name==='Sundvik')!;
  for(const town of [granli,sundvik]){state.operations.townDevelopment[town.id]!.materialStock=MATERIAL_STORE;state.operations.townDevelopment[town.id]!.sites=[];}
  state.industries.find(industry=>industry.definitionId==='sawmill')!.inventory={};
  advanceTownDevelopment(state,new Set());
  assert.equal(state.operations.townDevelopment[granli.id]!.materialStock,MATERIAL_STORE-dailyMaterialUse(granli.population));assert.equal(state.operations.townEconomy[granli.id]!.lumberDemand,dailyMaterialUse(granli.population),'the town orders again what it used');
  assert.equal(state.operations.townDevelopment[sundvik.id]!.materialStock,MATERIAL_STORE,'a town with the sawmill at its own station is supplied by cart, as before');
  for(let day=0;day<200;day++)advanceTownDevelopment(state,new Set());
  assert.equal(state.operations.townDevelopment[granli.id]!.materialStock,MATERIAL_USE_RESERVE,'daily use leaves a building\'s worth for the sites');
  assert.equal(townMaterialPerDay(state,sundvik.id),0);assert.ok(townMaterialPerDay(state,granli.id)>=dailyMaterialUse(granli.population));
});

test('a losing freight line is told its freight reason, in both languages, and never the passenger advice',()=>{
  const world=norway(),train=world.freight('Granli','Sundvik').trainId,route=world.state().routes[0]!,network=()=>new RailNetwork(state.railway);
  let state=structuredClone(world.state()) as GameState;
  const losing=(change:(state:GameState)=>void)=>{state=structuredClone(world.state()) as GameState;change(state);const service=state.operations.trainServices[train]!;service.ageDays=90;service.operatingCosts=service.revenue+900_000;
    const item=advise(state,world.game.terrain,8).find(entry=>entry.kind==='losing-line')!;assert.ok(item,'the loss is a warning');assert.equal(item.warning,true);
    for(const pack of [languages.en,languages.de])assert.ok(Object.hasOwn(pack.messages,item.reason.key),item.reason.key);
    const text=german(item);assert.doesNotMatch(text,/größerer Ort|\{/);assert.match(text,/^Güterzug Granli–Sundvik fährt Verlust: etwa 3000 NOK im Monat/);return {item,text};};
  // The sawmill's store is full while the train stands there with timber.
  const full=losing(next=>{next.industries.find(industry=>industry.definitionId==='sawmill')!.inventory={lumber:500};next.trains[0]!.cargo=[{kind:'timber',quantity:80,destinationId:route.stops[1]!,originId:route.stops[0]!,loadedTick:0,distanceM:10}];});
  assert.equal(full.item.reason.key,'advisor.losing-freight.buyer-full');assert.match(full.text,/Sägewerk Sundvik nimmt Holz nicht mehr an: Das Lager dort ist voll/);
  // No works at any stop.
  assert.equal(losing(next=>{next.industries=[];next.operations.industryCycleTicks={};}).item.reason.key,'advisor.losing-freight.no-works');
  // Wagons that cannot carry what the works ship.
  const wrong=forecastFreightService(world.state(),new RailNetwork(world.state().railway),{stops:route.stops,consist:{locomotiveId:'nord-2-6-0',vehicleIds:['tyne-tank']}})!;assert.equal(wrong.problem,'wrong-wagon');assert.deepEqual([...wrong.offered].sort(),['lumber','timber']);assert.equal(wrong.flows.length,0);
  // Nobody buys at the other end: timber from Granli has no buyer in Fjellhavn, and Fjellhavn makes nothing.
  const fjellhavn=world.state().stations.find(station=>station.townId==='town:4')!.id,granli=route.stops[0]!;
  assert.equal(forecastFreightService(world.state(),new RailNetwork(world.state().railway),{stops:[granli,fjellhavn],consist:FREIGHT})!.problem,'no-buyer');
  // The works stands still for want of its own supply: a sawmill nobody brings timber to.
  const idle=losing(next=>{next.industries=next.industries.filter(industry=>industry.definitionId==='sawmill');});
  assert.equal(idle.item.reason.key,'advisor.losing-freight.source-idle');assert.match(idle.text,/Sägewerk Sundvik steht still und hat nichts zu verladen/);
  // Everything works, the stores are empty and the forest makes less than the train could take: a plain running train names what limits it.
  // Fix round 3: while the forecast of the card still calls the young train profitable, its thin start is not called a loss; after half a year it is.
  {state=structuredClone(world.state()) as GameState;const service=state.operations.trainServices[train]!;service.ageDays=90;service.operatingCosts=service.revenue+900_000;
    const outlook=forecastFreightService(state,network(),{stops:route.stops,consist:state.trains[0]!},train)!,early=advise(state,world.game.terrain,8).find(entry=>entry.kind==='losing-line');
    if(outlook.profit>0)assert.equal(early,undefined,'a forecast in the black and a warning of loss do not go together');else assert.match(early!.reason.key,/^advisor\.losing-freight\.(thin|store-empty)$/);
    service.ageDays=FREIGHT_START_DAYS+20;service.operatingCosts=service.revenue+900_000*(FREIGHT_START_DAYS+20)/90;
    assert.match(advise(state,world.game.terrain,8).find(entry=>entry.kind==='losing-line')!.reason.key,/^advisor\.losing-freight\.(thin|store-empty)$/);}
  // A passenger line keeps the passenger advice.
  assert.ok(freightTrouble(state,network(),route,state.trains[0]!));
  const mixed=norway(),coaches=mixed.passenger('Sundvik','Granli').trainId,copy=structuredClone(mixed.state()) as GameState;copy.operations.trainServices[coaches]!.ageDays=90;copy.operations.trainServices[coaches]!.operatingCosts=900_000;copy.operations.trainServices[coaches]!.revenue=300_000;// some fares: a train without a single one gets the "earns nothing" warning with its own reason (after-blind2)
  assert.equal(advise(copy,mixed.game.terrain,8).find(entry=>entry.kind==='losing-line')!.reason.key,'advisor.losing-line');
});

test('a works card can say who buys its goods and what a unit earns on the track that is there',()=>{
  const world=norway(),state=world.state(),network=new RailNetwork(state.railway),forest=state.industries.find(industry=>industry.definitionId==='forest')!,sawmill=state.industries.find(industry=>industry.definitionId==='sawmill')!;
  const timber=freightOutlets(state,network,forest.id);assert.equal(timber.length,1);assert.deepEqual(timber[0]!.buyer,{industryId:sawmill.id,definitionId:'sawmill'});assert.ok(timber[0]!.lengthM!>2_500&&timber[0]!.farePerUnit!>3_000);
  const lumber=freightOutlets(state,network,sawmill.id);assert.deepEqual(lumber.map(outlet=>'townId' in outlet.buyer?outlet.buyer.townId:''),['town:3','town:4'],'Granli is nearer than Fjellhavn; Sundvik is supplied by cart');
  assert.ok(lumber[0]!.farePerUnit!<lumber[1]!.farePerUnit!,'a longer haul earns more per unit');
});

test('trains and lines are called by running numbers and place names, never by entity ids',()=>{
  const state={trains:[{id:'train:1084'},{id:'train:42'},{id:'train:70970'}],routes:[{id:'route:72088',stops:['station:7','station:21']},{id:'route:44',stops:['station:7','station:14']},{id:'route:90000',stops:['station:7','station:14']}]} as unknown as GameState;
  assert.deepEqual(state.trains.map(train=>trainNumber(state,train.id)),[2,1,3]);assert.deepEqual(state.routes.map(route=>lineNumber(state,route.id)),[2,1,3]);
  const name=(id:string)=>({'station:7':'Sundvik','station:14':'Granli','station:21':'Fjellhavn'})[id]!;
  assert.deepEqual(state.routes.map(route=>lineName(state,route.id,name)),['Sundvik–Fjellhavn','Sundvik–Granli','Sundvik–Granli (2)']);
  // A station that serves no town is called by the nearest one, numbered from the second on.
  const places={towns:[{id:'town:2',name:'Sunderland',position:{x:0,y:0,z:0}},{id:'town:3',name:'Newcastle',position:{x:9000,y:0,z:0}}],railway:{nodes:[{id:'node:1',position:{x:500,y:0,z:0}},{id:'node:2',position:{x:900,y:0,z:0}},{id:'node:3',position:{x:10,y:0,z:0}}]},
    stations:[{id:'station:5895',nodeId:'node:1',townId:null,layout:{kind:'single-platform'}},{id:'station:6000',nodeId:'node:2',townId:null,layout:{kind:'single-platform'}},{id:'station:7',nodeId:'node:3',townId:'town:2',layout:{kind:'single-platform'}}]} as unknown as GameState;
  assert.deepEqual(stationNearTown(places,'station:5895'),{townName:'Sunderland',ordinal:1});assert.deepEqual(stationNearTown(places,'station:6000'),{townName:'Sunderland',ordinal:2});assert.equal(stationNearTown(places,'station:7'),null);
  for(const text of [...state.trains.map(train=>String(trainNumber(state,train.id))),...state.routes.map(route=>lineName(state,route.id,name))])assert.doesNotMatch(text,/\d{3,}|:/);
});

test('a ledger row is dated like the clock: day of the year and year, in either calendar',()=>{
  assert.deepEqual(ledgerDate({startingYear:1900,daysPerYear:360},731),{day:11,year:1902});assert.deepEqual(ledgerDate({startingYear:1900,daysPerYear:360},1),{day:1,year:1900});
  assert.deepEqual(ledgerDate({startingYear:1900,daysPerYear:360},360),{day:360,year:1900});assert.deepEqual(ledgerDate({startingYear:1900,daysPerYear:60},61),{day:1,year:1901});
});

test('the autosave is due after the first building action, once every game day, and when the page is left with anything unsaved',()=>{
  const world=norway(),fresh=structuredClone(world.state()) as GameState,policy=new AutosavePolicy(fresh);
  assert.equal(policy.due(fresh),null,'a company just started or loaded is not written again');assert.equal(policy.leaving(fresh),null);
  // Buying a train is a building action; so are track, a station, a line and a loan.
  world.freight('Granli','Sundvik');const built=world.state();assert.notEqual(builtSignature(built),builtSignature(fresh));assert.equal(policy.due(built),'built');assert.equal(policy.leaving(built),'leaving');
  policy.saved(built);assert.equal(policy.due(built),null);assert.equal(policy.leaving(built),null);
  const railway=structuredClone(built) as GameState;railway.railway.revision++;assert.equal(policy.due(railway),'built');
  const station=structuredClone(built) as GameState;station.stations.pop();assert.equal(policy.due(station),'built');
  // The clock: nothing within the day, a save when the next day begins, and a save on leaving in between.
  const later=structuredClone(built) as GameState;later.tick+=1199-later.tick%1200;assert.equal(policy.due(later),null);assert.equal(policy.leaving(later),'leaving');
  later.tick++;assert.equal(policy.due(later),'day');policy.saved(later);assert.equal(policy.due(later),null);
  // Changing only the speed is no building, but it is saved when the page is left.
  const speed=structuredClone(later) as GameState;speed.operations.lastCommandSequence++;assert.equal(policy.due(speed),null);assert.equal(policy.leaving(speed),'leaving');
});

test('the planner names every place where track can start, and a passing loop is one place',()=>{
  const world=norway(),state=structuredClone(world.state()) as GameState,nodes=state.railway.nodes,free=nodes.filter(node=>!state.stations.some(station=>station.nodeId===node.id)).slice(0,4);
  state.operations.network.loops=[{key:'loop:a',nodeA:free[0]!.id,nodeB:free[1]!.id,usableLengthM:110,clearM:4.5,townId:'town:2',direction:'se'},{key:'loop:b',nodeA:free[2]!.id,nodeB:free[3]!.id,usableLengthM:110,clearM:4.5,townId:'town:2',direction:'se'}];
  const named=namedConnections(state,free);
  assert.deepEqual(named.map(item=>[item.kind,item.loopKey,item.ordinal]),[['loop','loop:a',1],['loop','loop:b',2]],'two turnouts of one loop are one entry, and two loops of one name are numbered');
  assert.deepEqual(namedConnections(world.state(),railConnectionNodes(world.state())).filter(item=>item.kind==='loop'),[]);
});

test('a map sign near the window edge is moved inside as a whole',()=>{
  assert.equal(labelInside(1428,120,1440),1440-60-8);assert.equal(labelInside(10,120,1440),68);assert.equal(labelInside(700,120,1440),700);assert.equal(labelInside(50,400,300),150);
});

test('the note about the first passengers goes when it is old news',()=>{
  const state=(tick:number,trains:number,passengers:number)=>({tick,trains:Array.from({length:trains},()=>({})),operations:{delivered:{passengers}}}) as unknown as GameState;
  assert.equal(firstPassengersNote(state(1200*5,1,40),false),true);assert.equal(firstPassengersNote(state(1200*5,1,0),false),false);
  assert.equal(firstPassengersNote(state(1200*5,1,40),true),false,'the tools it points to were opened');assert.equal(firstPassengersNote(state(1200*5,2,40),false),false,'a second train');
  assert.equal(firstPassengersNote(state(1200*FIRST_PASSENGERS_NOTE_DAYS,1,40),false),false);assert.equal(firstPassengersNote(state(1200*360*4,1,40),false),false,'year four');
});

test('waiting on a line is counted for the last ten days and the ten before, so advice can tell falling from rising',()=>{
  const world=norway(),first=world.passenger('Sundvik','Granli');world.passenger('Sundvik','Granli');
  const state=structuredClone(world.state()) as GameState,today=Math.floor(state.tick/1200),hours=(count:number)=>count*50;
  state.operations.lineStats[first.routeId]={day:today,heldTicks:Array.from({length:30},(_,index)=>index<10?hours(2):index<20?hours(6):0)};
  const delay=lineDelay(state).find(item=>item.routeId===first.routeId)!;
  assert.equal(delay.recentHours10d,20);assert.equal(delay.earlierHours10d,60);assert.equal(delay.heldTrainHours30d,80);assert.equal(delay.loops,0);
  // Days without waiting since the last entry count as zero.
  state.tick+=1200*10;const later=lineDelay(state).find(item=>item.routeId===first.routeId)!;assert.equal(later.recentHours10d,0);assert.equal(later.earlierHours10d,20);assert.equal(later.heldTrainHours30d,80);
  assert.equal(FORECAST_DAYS,30);
});
