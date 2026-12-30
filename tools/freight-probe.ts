/** Headless freight probe for one region: builds the beginner's suggested network (tests/first-network-fixture.ts),
 * prints where the works stand, which stations reach them and which sidings can be built, then runs each named
 * freight scenario with the real simulation for some game years and prints income, cost, tonnage and why trains idle.
 * Usage: tsx tools/freight-probe.ts <rhine|tyne|norway> [years=2] [layout|follow|none@p|flow:...|mix:...,...]
 * `follow` is the beginner who takes every freight wagon the adviser offers; `@p` adds the passenger trains first.
 * One region per process; a scenario starts from a fresh copy of the network. */
import {RailFrontierGame} from '../src/application/game.js';
import type {GameCommand} from '../src/application/ports.js';
import {sidingProposal,sidingServiceStops} from '../src/application/siding.js';
import {ENGINEERING_RULES_VERSION} from '../src/content/engineering-rules.js';
import {industryDefinition} from '../src/content/industries.js';
import {vehicleDefinition} from '../src/content/vehicles.js';
import type {GameState,Id} from '../src/domain/model.js';
import {RailNetwork} from '../src/rail/graph.js';
import {sidingStation} from '../src/rail/station-layout.js';
import {advise} from '../src/simulation/advisor.js';
import {industryCoverage,townCoverage} from '../src/simulation/coverage.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {consistFigures} from '../src/simulation/forecast.js';
import {forecastFreightService} from '../src/simulation/freight-forecast.js';
import {quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {firstNetwork,type Region} from '../tests/first-network-fixture.js';
import {beginner} from '../tests/freight-regions-fixture.js';

const region=(process.argv[2]??'tyne') as Region,years=Number(process.argv[3]??2),wanted=(process.argv[4]??'layout').split(',');
const money=(minor:number)=>Math.round(minor/100).toLocaleString('en');
const started=performance.now(),base=firstNetwork(region,'suggested',2);
console.log(`# ${region}: network in ${Math.round(performance.now()-started)} ms; lines ${base.lines.map(line=>`${line.pair} ${line.lengthKm.toFixed(1)} km ${line.ok?'ok':'FAILED'} ${money(line.price*100)}`).join(' | ')}`);
const saved=structuredClone(base.game.snapshot()) as GameState,terrain=base.game.terrain;

function world() {
  const game=new RailFrontierGame(structuredClone(saved) as GameState,terrain,{initialSpeed:0});
  const dispatch=(command:GameCommand)=>{if(fast)throw new Error('commands come before the long run');return game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command});};
  const must=(command:GameCommand)=>{const result=dispatch(command);if(!result.ok)throw new Error(`${command.type}: ${result.reason}`);return result;};
  // Long runs step the simulation systems on a copy of the state: the game publishes a frozen snapshot every tick, which costs more than the tick.
  let fast:GameState|null=null;const systems=createSimulationSystems();
  const state=():Readonly<GameState>=>fast??game.snapshot();
  const days=(count:number)=>{if(!fast){dispatch({type:'setSpeed',speed:8});fast=structuredClone(game.snapshot()) as GameState;}for(let left=count*1200;left>0;left--){fast.tick++;systems(fast);}};
  /** A few days on the game itself, while commands still follow. */
  const settle=(count:number)=>{dispatch({type:'setSpeed',speed:8});for(let left=count*1200;left>0;)left-=game.advance(37.5,6000).steps;dispatch({type:'setSpeed',speed:0});};
  const townStation=(name:string)=>state().stations.find(station=>state().towns.find(town=>town.id===station.townId)?.name===name)!.id;
  const industry=(definitionId:string)=>state().industries.find(item=>item.definitionId===definitionId)!;
  const stationOf=(definitionId:string):Id<'station'>|null=>sidingStation(state(),industry(definitionId).id)?.id??industryCoverage(state()).get(industry(definitionId).id)??null;
  const name=(id:Id<'station'>)=>{const station=state().stations.find(item=>item.id===id)!;return station.layout.kind==='works-siding'?`siding(${state().industries.find(item=>item.id===(station.layout as {industryId:string}).industryId)!.definitionId})`:state().towns.find(town=>town.id===station.townId)?.name??id;};
  /** The passenger trains the adviser asks for: one between each pair of neighbouring towns. */
  const passengers=()=>{for(const item of advise(state(),terrain,12)){if(item.kind!=='run-line'||item.action.type!=='buy-train')continue;const result=runQuickService(quickServicePlan(state(),item.action.stationIds) as QuickServiceOffer,dispatch);if(!result.ok)throw new Error(result.reason);}};
  const siding=(definitionId:string):number|string=>{const proposal=sidingProposal(state(),terrain,industry(definitionId).id);if(!proposal.ok)return proposal.reason;
    must({type:'connectSiding',industryId:industry(definitionId).id,curves:proposal.curves,from:proposal.from,quotedCost:proposal.cost,expectedRevision:state().railway.revision,rulesVersion:ENGINEERING_RULES_VERSION});return proposal.cost;};
  const train=(stops:Id<'station'>[],wagons:string[]):Id<'train'>=>{
    const engine=region==='rhine'?'rhine-g3':region==='tyne'?'tyne-j21':'nord-2-6-0',bought=must({type:'purchaseTrain',locomotiveId:engine,vehicleIds:wagons,stationId:stops[0]!});
    const existing=state().routes.find(route=>route.stops.length===stops.length&&route.stops.every((id,index)=>id===stops[index])),routeId=existing?.id??must({type:'createRoute',stops,mode:'shuttle'}).createdIds[0] as Id<'route'>;
    must({type:'assignRoute',trainId:bought.createdIds[0] as Id<'train'>,routeId});return bought.createdIds[0] as Id<'train'>;};
  return {game,state,dispatch,must,days,settle,townStation,industry,stationOf,name,passengers,siding,train};
}
type World=ReturnType<typeof world>;
const wagon=(kind:string)=>`${region}-${kind}`;
const lengthBetween=(state:Readonly<GameState>,a:Id<'station'>,b:Id<'station'>):number|null=>{const network=new RailNetwork(state.railway),path=network.findPath(state.stations.find(item=>item.id===a)!.nodeId,state.stations.find(item=>item.id===b)!.nodeId);return path?path.reduce((sum,leg)=>sum+network.geometry.get(leg.edgeId)!.lengthM,0):null;};

function layout() {
  const w=world(),state=w.state(),towns=townCoverage(state),works=industryCoverage(state);
  for(const station of state.stations)console.log(`station ${w.name(station.id)} ${station.classId} serves town ${[...towns].filter(([,id])=>id===station.id).map(([id])=>id).join(',')||'-'} works ${[...works].filter(([,id])=>id===station.id).map(([id])=>state.industries.find(item=>item.id===id)!.definitionId).join(',')||'-'}`);
  for(const a of state.stations)for(const b of state.stations)if(a.id<b.id)console.log(`track ${w.name(a.id)}–${w.name(b.id)}: ${lengthBetween(state,a.id,b.id)===null?'none':(lengthBetween(state,a.id,b.id)!/1000).toFixed(2)+' km'}`);
  for(const industry of state.industries) {
    const nearest=state.stations.map(station=>{const node=state.railway.nodes.find(item=>item.id===station.nodeId)!;return {name:w.name(station.id),distance:Math.hypot(node.position.x-industry.position.x,node.position.z-industry.position.z)};}).sort((a,b)=>a.distance-b.distance)[0]!;
    const begun=performance.now(),proposal=sidingProposal(state,terrain,industry.id);
    console.log(`works ${industry.definitionId}: station ${works.get(industry.id)?w.name(works.get(industry.id)!):'NONE'} (nearest ${nearest.name} ${Math.round(nearest.distance)} m); siding ${proposal.ok?`${money(proposal.cost)} ${Math.round(proposal.lengthM)} m reaches ${proposal.reaches.map(w.name).join(',')||'nothing'}`:`refused: ${proposal.reason}`} (${Math.round(performance.now()-begun)} ms)`);
  }
  console.log('adviser at start:');for(const item of advise(state,terrain,12))console.log(`  ${item.kind} ${item.id} profit ${item.monthlyProfit===null?'-':money(item.monthlyProfit)} cost ${money(item.cost)} payback ${item.paybackMonths??'-'} ${JSON.stringify(item.action)}`);
}

/** A scenario buys things and returns the freight trains to watch and what it spent on freight. */
type Scenario=(w:World)=>{trains:Id<'train'>[];invested:number;note?:string};
const count=(id:string,times:number)=>Array<string>(times).fill(id);
const scenarios:Record<string,Scenario>={none:w=>({trains:w.state().trains.map(train=>train.id),invested:0})};
/** `none` runs the passenger trains alone. `mix:` puts the wagons on the passenger train of those stops. `flow:<from>><to>[><to>]:<wagon>x<n>[+<wagon>x<n>][:siding=<works>,<works>]`: from/to are town names or works ids. */
function flowScenario(spec:string):Scenario {
  const [mode,path,consist,option]=spec.split(':'),places=path!.split('>'),sidings=option?.startsWith('siding=')?option.slice(7).split(','):[];
  return w=>{
    let invested=0;const notes:string[]=[];
    for(const works of sidings){const cost=w.siding(works);if(typeof cost==='string')notes.push(`siding ${works} refused: ${cost}`);else invested+=cost;}
    const stop=(place:string):Id<'station'>=>{const town=w.state().towns.find(item=>item.name===place);if(town)return w.townStation(place);const id=w.stationOf(place);if(!id)throw new Error(`${place} has no station`);return id;};
    let stops=places.map(stop);
    const siding=stops.length===2&&w.state().stations.find(item=>item.id===stops[0])!.layout.kind==='works-siding'?sidingServiceStops(w.state(),stops[0]!):null;if(siding&&siding.at(-1)===stops[1])stops=siding;
    const wagons=consist!.split('+').flatMap(part=>{const [kind,times]=part.split('x');return count(wagon(kind!),Number(times));});
    const hostTrain=mode==='mix'?w.state().trains.find(train=>{const route=w.state().routes.find(item=>item.id===train.routeId);return route!==undefined&&stops.every(id=>route.stops.includes(id));}):undefined;
    const forecast=forecastFreightService(w.state(),new RailNetwork(w.state().railway),{stops,consist:{locomotiveId:region==='rhine'?'rhine-g3':'tyne-j21',vehicleIds:[...(hostTrain?.vehicleIds??[]),...wagons]}},hostTrain?.id??null);
    notes.push(`stops ${stops.map(w.name).join('>')} ${((forecast?.lengthM??0)/1000).toFixed(2)} km; forecast ${forecast?`${money(forecast.profit)}/month (income ${money(forecast.income)}, cost ${money(forecast.cost)}, shared ${forecast.sharedWith}, problem ${forecast.problem}) ${forecast.flows.map(flow=>`${flow.kind} ${flow.unitsPerDay.toFixed(1)}/d limit ${flow.limit} fare ${money(flow.farePerUnit)}${flow.buyerLacks?' buyer lacks '+flow.buyerLacks:''}`).join('; ')}`:'none'}`);
    if(mode==='mix') {
      // The wagons go on the passenger train that already calls at these stops.
      const host=w.state().trains.find(train=>{const route=w.state().routes.find(item=>item.id===train.routeId);return route!==undefined&&stops.every(id=>route.stops.includes(id));});if(!host)throw new Error('no passenger train on these stops');
      for(const vehicleId of wagons){const before=w.state().trains.find(train=>train.id===host.id)!.vehicleIds.length;w.must({type:'orderWagon',trainId:host.id,vehicleId});for(let waited=0;waited<60&&w.state().trains.find(train=>train.id===host.id)!.vehicleIds.length===before;waited+=2)w.settle(2);}invested+=wagons.reduce((sum,id)=>sum+vehicleDefinition(id)!.purchaseCost,0);
      return {trains:[host.id],invested,note:notes.join(' | ')+' | figures are the whole mixed train; compare with the passenger-only baseline'};
    }
    const id=w.train(stops,wagons);invested+=consistFigures({locomotiveId:w.state().trains.find(item=>item.id===id)!.locomotiveId,vehicleIds:wagons}).purchaseCost;
    return {trains:[id],invested,note:notes.join(' | ')};
  };
}

function run(label:string,scenario:Scenario,withPassengers:boolean) {
  const w=world(),begun=performance.now();if(withPassengers){w.passengers();w.settle(10);}
  const cashBefore=w.state().company.cash,passengerTrains=w.state().trains.map(train=>train.id);
  let setup:ReturnType<Scenario>;try{setup=scenario(w);}catch(error){console.log(`## ${label}: FAILED ${(error as Error).message}`);return;}
  const delivered0={...w.state().operations.delivered},rows:string[]=[];
  for(let year=1;year<=Math.max(1,years);year++) {
    const before=setup.trains.map(id=>({...w.state().operations.trainServices[id]!})),pass0=passengerTrains.reduce((sum,id)=>sum+w.state().operations.trainServices[id]!.revenue-w.state().operations.trainServices[id]!.operatingCosts,0);
    w.days(Math.round(360*Math.min(1,years)));
    const after=setup.trains.map(id=>w.state().operations.trainServices[id]!),revenue=after.reduce((sum,service,index)=>sum+service.revenue-before[index]!.revenue,0),cost=after.reduce((sum,service,index)=>sum+service.operatingCosts-before[index]!.operatingCosts,0);
    const pass1=passengerTrains.reduce((sum,id)=>sum+w.state().operations.trainServices[id]!.revenue-w.state().operations.trainServices[id]!.operatingCosts,0);
    rows.push(`year ${year}: freight revenue ${money(revenue)} cost ${money(cost)} net ${money(revenue-cost)} (${money((revenue-cost)/12)}/month); passenger trains net ${money(pass1-pass0)}`);
  }
  const state=w.state(),delivered=Object.entries(state.operations.delivered).filter(([kind,units])=>kind!=='passengers'&&kind!=='mail'&&(units??0)-((delivered0 as Record<string,number>)[kind]??0)>0).map(([kind,units])=>`${kind} ${(units??0)-((delivered0 as Record<string,number>)[kind]??0)}`).join(', ');
  const total=setup.trains.reduce((sum,id)=>sum+state.operations.trainServices[id]!.revenue-state.operations.trainServices[id]!.operatingCosts,0);
  console.log(`## ${label}${withPassengers?' (with passenger trains)':''}: invested ${money(setup.invested)}; ${years} years net ${money(total)}; payback ${total>0?(setup.invested/(total/years)).toFixed(1)+' years':'never'}; cash ${money(cashBefore)} -> ${money(state.company.cash)} (${Math.round((performance.now()-begun)/1000)} s)`);
  if(setup.note)console.log(`   ${setup.note}`);for(const row of rows)console.log(`   ${row}`);
  console.log(`   delivered: ${delivered||'nothing'}; stores: ${state.industries.map(industry=>`${industry.definitionId} ${JSON.stringify(industry.inventory)}`).join(' ')}`);
  console.log(`   trains: ${setup.trains.map(id=>{const train=state.trains.find(item=>item.id===id)!;return `${train.vehicleIds.length} wagons, ${Math.round(state.operations.trainServices[id]!.distanceM/1000)} km run, phase ${train.phase}, cargo ${JSON.stringify(train.cargo.map(lot=>[lot.kind,lot.quantity]))}`;}).join(' | ')}`);
  const freight=advise(state,terrain,12).filter(item=>/freight|supply|siding|industry|losing/.test(item.kind));
  for(const item of freight)console.log(`   adviser: ${item.kind} ${item.reason.key} profit ${item.monthlyProfit===null?'-':money(item.monthlyProfit)} cost ${money(item.cost)} ${JSON.stringify(item.reason.params)}`);
}

/** The beginner who follows the adviser: passenger trains, then every freight wagon it offers, month by month. */
function follow() {
  const b=beginner(region),begun=performance.now(),text=(item:{reason:{key:string;params:Record<string,string|number>};monthlyProfit:number|null;cost:number;action:unknown})=>`${item.reason.key} ${JSON.stringify(item.reason.params)} +${money(item.monthlyProfit??0)}/month cost ${money(item.cost)} ${JSON.stringify(item.action)}`;
  b.passengerTrains();
  for(let month=1;month<=12*years;month++) {
    b.days(30);
    if(month<=FOLLOW_MONTHS)for(const item of b.follow())console.log(`   day ${b.day()}: takes ${text(item)}`);
    if(month===1)for(const item of b.freightOffers())console.log(`   day ${b.day()} offer: ${text(item)}`);
    if(month===FOLLOW_MONTHS){mark={income:b.freightIncome(),km:b.distances(),day:b.day()};}
  }
  const state=b.state(),span=b.day()-mark.day,km=new Map([...b.distances()].map(([id,value])=>[id,value-(mark.km.get(id)??0)])),income=b.freightIncome()-mark.income,cost=b.wagonCost(span,km),forecast=b.followed.reduce((sum,entry)=>sum+(entry.item.monthlyProfit??0),0),invested=b.followed.reduce((sum,entry)=>sum+entry.item.cost,0);
  console.log(`## follow: ${b.followed.length} wagons for ${money(invested)}: ${b.freightWagons().join(',')}; after month ${FOLLOW_MONTHS}, per month: freight income ${money(income/span*30)}, wagon cost ${money(cost/span*30)}, net ${money((income-cost)/span*30)}; adviser promised ${money(forecast)}; payback ${(invested/((income-cost)/span*360)).toFixed(1)} years (${Math.round((performance.now()-begun)/1000)} s)`);
  console.log(`   delivered ${JSON.stringify(state.operations.delivered)}; stores ${state.industries.map(industry=>`${industry.definitionId} ${JSON.stringify(industry.inventory)}`).join(' ')}`);
  console.log(`   trains ${state.trains.map(train=>{const service=state.operations.trainServices[train.id]!;return `${train.vehicleIds.join('+')} net ${money(service.revenue-service.operatingCosts)}`;}).join(' | ')}; cash ${money(state.company.cash)}`);
  for(const item of b.freightOffers())console.log(`   still offered: ${text(item)}`);
}
const FOLLOW_MONTHS=8;let mark={income:0,km:new Map<Id<'train'>,number>(),day:0};
for(const name of wanted) {
  if(name==='layout'){layout();continue;}
  if(name==='follow'){follow();continue;}
  // `a&b` does one after the other in the same company.
  const passengersToo=name.endsWith('@p'),spec=passengersToo?name.slice(0,-2):name,parts=spec.split('&').map(part=>part.startsWith('flow:')||part.startsWith('mix:')?flowScenario(part):scenarios[part]);
  const scenario:Scenario|undefined=parts.some(part=>!part)?undefined:w=>{const done=parts.map(part=>part!(w));return {trains:[...new Set(done.flatMap(item=>item.trains))],invested:done.reduce((sum,item)=>sum+item.invested,0),note:done.map(item=>item.note??'').join('\n   ')};};
  if(!scenario){console.log(`unknown scenario ${spec}`);continue;}
  run(spec,scenario,passengersToo);
}
void industryDefinition;
