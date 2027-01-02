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
import {freightServicePlan,quickServicePlan,routePartner,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {RailFrontierGame} from '../src/application/game.js';
import {prospectLines} from '../src/ui/station-prospect.js';
import {freightInstead} from '../src/ui/train-choice.js';
import {keySubmits} from '../src/ui/train-form.js';
import {forestStation} from './blind2-fixture.js';
import {trackClasses} from '../src/content/track-classes.js';
import {stationDefinition} from '../src/content/stations.js';
import type {Vec3} from '../src/domain/model.js';
import {draftEstimate,draftPieces,fitToGround,FIT_REACH_M} from '../src/rail/draft-ground.js';
import {siteCostField,siteCostShade,siteInWater} from '../src/rail/station-siting.js';
import {surveyStationSite} from '../src/rail/station-layout.js';
import {adviceKey,estimateLine,lineSignature} from '../src/ui/draw-aid.js';
import {languages} from '../src/i18n/index.js';
import {openingWorld,planLikeInterface} from './opening-fixture.js';
import {regionOfferKey} from '../src/ui/company-events.js';
import {kindSite,KIND_SITE_REACH_M} from '../src/ui/kind-site.js';
import {crossingConcerns} from '../src/ui/station-growth.js';
import {emptyEnd,passengerProfit} from '../src/ui/train-choice.js';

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

// ---- 3: drawing one's own track ---------------------------------------------------------------------------------
/** Player B's line: from one Rhine town to the next with three points straight down the valley, over water and spurs. */
const rhineDrawing=()=>{const world=openingWorld('rhine'),terrain=world.game.terrain,a=world.from,b=world.to;
  const drawn:Vec3[]=[a,...[.25,.5,.75].map(f=>{const x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f;return {x,y:terrain.sample(x,z).elevationM,z};}),b];return {world,terrain,drawn};};
test('while drawing, each stretch is known as ground, bridge or tunnel, and the running price is near the later quote',()=>german(()=>{
  const {world,terrain,drawn}=rhineDrawing(),pieces=draftPieces(drawn,terrain,{start:drawn[0]!.y,end:drawn.at(-1)!.y}),estimate=draftEstimate(pieces);
  assert.ok(pieces.length>3);assert.ok(pieces.some(piece=>piece.kind==='bridge'));assert.ok(pieces.some(piece=>piece.kind==='tunnel'));
  // Pieces follow each other without a gap and add up to the drawn length.
  for(let index=1;index<pieces.length;index++){const end=pieces[index-1]!.points.at(-1)!,start=pieces[index]!.points[0]!;assert.ok(Math.hypot(end.x-start.x,end.z-start.z)<1e-6);assert.notEqual(pieces[index]!.kind,pieces[index-1]!.kind);}
  let length=0;for(let index=1;index<drawn.length;index++)length+=Math.hypot(drawn[index]!.x-drawn[index-1]!.x,drawn[index]!.z-drawn[index-1]!.z);
  assert.ok(Math.abs(estimate.groundM+estimate.bridgeM+estimate.tunnelM-length)<1);assert.ok(estimate.bridgeM+estimate.tunnelM>3000,'the valley line is mostly structures');
  // The first point alone already tells: a stretch into the river is a bridge before the second click.
  const first=draftPieces(drawn.slice(0,2),terrain,{start:drawn[0]!.y});assert.ok(first.length>=1);
  const quote=planLikeInterface(world,drawn).chosen!;assert.ok(quote,'the planner prices the drawn line');
  assert.ok(estimate.cost>quote.cost*.6&&estimate.cost<quote.cost*1.5,`estimate ${estimate.cost/100} against quote ${quote.cost/100}`);
  const line=estimateLine(estimate,money);assert.match(line,/^Bisher grob [\d.]+ NOK: .* am Boden · .* Brücke · .* Tunnel$/);
}));
test('"adapt to the ground" keeps to the drawn line and costs a fraction; the planner builds it',()=>{
  const {world,terrain,drawn}=rhineDrawing(),local=trackClasses.local.constraints;
  const fit=fitToGround({points:drawn,terrain,maxGrade:local.maxGrade,minRadiusM:local.minRadiusM,startDirection:world.tangents.start,endDirection:world.tangents.end});assert.ok(fit,'no adapted line');
  assert.ok(fit.after.cost<fit.before.cost*.5,`${fit.after.cost} against ${fit.before.cost}`);
  // The same ends, and no farther from the drawing than the valley is wide.
  assert.deepEqual([fit.points[0],fit.points.at(-1)],[drawn[0],drawn.at(-1)]);assert.ok(fit.offM<FIT_REACH_M*4,`${fit.offM} m off`);assert.ok(fit.points.length<=64);
  const before=planLikeInterface(world,drawn).chosen!,after=planLikeInterface(world,fit.points).chosen??planLikeInterface(world,fit.drivable()).chosen;
  assert.ok(after,'the adapted line cannot be built');assert.ok(after.cost<before.cost*.5,`${after.cost/100} against ${before.cost/100}`);
  // Nothing to adapt on two points a stone's throw apart.
  assert.equal(fitToGround({points:[drawn[0]!,{...drawn[0]!,x:drawn[0]!.x+100}],terrain,maxGrade:local.maxGrade,minRadiusM:local.minRadiusM}),null);
});
test('the advice for a dear draft changes when the first advice did not help, in both languages',()=>{
  assert.equal(adviceKey(5,1),'route.why.more-points.fit');assert.equal(adviceKey(12,1),'route.why.move-points.fit');assert.equal(adviceKey(9,2),'route.why.again');assert.equal(adviceKey(5,3),'route.why.again');
  for(const pack of [languages.en,languages.de])for(const key of ['route.why.more-points.fit','route.why.move-points.fit','route.why.again','draw.fit.action','draw.fit.offer','draw.fit.done','draw.aid.warn'])assert.ok(Object.hasOwn(pack.messages,key),key);
  assert.notEqual(languages.de.messages['route.why.again'],languages.de.messages['route.why.more-points.fit']);
  // A two-point sketch gets a midpoint from the planner: it is still the same line.
  const a={x:0,y:0,z:0},b={x:1000,y:0,z:0};assert.equal(lineSignature([a,b]),lineSignature([a,{x:500,y:3,z:0},b]));assert.notEqual(lineSignature([a,b]),lineSignature([a,{x:500,y:0,z:400},b]));
});

// ---- 4: station siting ----------------------------------------------------------------------------------------------
test('a bank level with the river is land; the ground tint is the build command\'s own survey',()=>{
  const flat=(elevationM:number,waterLevelM:number|null)=>({sample:()=>({elevationM,waterLevelM})}) as unknown as Parameters<typeof siteInWater>[0],site={center:{x:0,y:0,z:0},portA:{x:-60,y:0,z:0},portB:{x:60,y:0,z:0}};
  assert.equal(siteInWater(flat(65,65),site),false,'a shore at water level counted as water');assert.equal(siteInWater(flat(64.95,65),site),false);assert.equal(siteInWater(flat(63,65),site),true);assert.equal(siteInWater(flat(70,null),site),false);
  const {terrain,snapshot}=world(),halt=stationDefinition('rural-halt')!,town=snapshot().towns[1]!,field=siteCostField(terrain,town.position,.6,halt.platformLengthM,60,4);
  assert.ok(field.cells.length>40);assert.ok(field.cheapest!==null&&field.dearest!==null&&field.dearest>field.cheapest);
  for(const cell of field.cells.filter(item=>item.earthworkCost!==null).slice(0,12))assert.equal(cell.earthworkCost,surveyStationSite(terrain,cell,.6,halt.platformLengthM).earthworkCost);
  assert.equal(siteCostShade(halt.purchaseCost,halt.purchaseCost),0);assert.equal(siteCostShade(halt.purchaseCost*10,halt.purchaseCost),1);assert.ok(siteCostShade(halt.purchaseCost*4,halt.purchaseCost)>0);
});

// ---- 5: contradictions ------------------------------------------------------------------------------------------
test('the freight train recommended at the player\'s own halt is one click, is named by the forest, and earns in the simulation',{timeout:180_000},()=>{
  const {after,haltId}=halt(),state=structuredClone(after),granli=state.towns.find(town=>town.name==='Granli')!,old=state.stations.find(station=>station.townId===granli.id&&station.id!==haltId)!;
  granli.position={...state.railway.nodes.find(node=>node.id===old.nodeId)!.position};
  const network=new RailNetwork(state.railway),pick=freightInstead(state,network,quickServicePlan(state,[],network))!;
  // Timber out and boards back are one train: it is named by the larger load, the forest the halt was built at.
  assert.equal(pick.works,'forest');assert.equal(pick.cargo,'timber');assert.equal(pick.from,haltId);
  // The card's button: buy, give the line, send off. Player A's train at this halt cost 136,972 NOK in a year and earned nothing.
  const game=new RailFrontierGame(state,world().terrain,{initialSpeed:8}),offer=freightServicePlan(game.snapshot(),pick.from,pick.to,pick.wagonId,null,pick.wagons)!;
  assert.equal(offer.kind,'ready');assert.equal(offer.seats,0);
  const started=runQuickService(offer,command=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command}));assert.ok(started.ok,JSON.stringify(started));
  assert.deepEqual(started.steps,['purchase','route','assign']);
  for(let frame=0;frame<225;frame++)game.advance(30,240);
  const end=game.snapshot(),service=end.operations.trainServices[started.trainId!]!,route=end.routes.find(item=>item.id===started.routeId)!;
  assert.ok(route.stops.includes(haltId));assert.ok(service.ageDays>=44,`ran ${service.ageDays} days`);
  assert.ok(service.revenue>0,'the wood train earned nothing');assert.ok(service.revenue>service.operatingCosts,`earned ${service.revenue}, cost ${service.operatingCosts}`);
});
test('coaches to a halt that serves nobody are not recommended: the freight elsewhere on the rails is, and the empty end is named',()=>{
  // The halt stands where Granli's own station is nearer to town and forest alike: it serves nothing at all.
  const {after,haltId}=halt(),state=structuredClone(after),granli=state.towns.find(town=>town.name==='Granli')!,old=state.stations.find(station=>station.townId===granli.id&&station.id!==haltId)!,at=state.railway.nodes.find(node=>node.id===old.nodeId)!.position;
  granli.position={...at};state.industries.find(industry=>industry.definitionId==='forest')!.position={...at,x:at.x+40};
  assert.equal(townCoverage(state).get(granli.id),old.id);assert.equal(industryCoverage(state).get(state.industries.find(industry=>industry.definitionId==='forest')!.id),old.id);
  const network=new RailNetwork(state.railway),plan=quickServicePlan(state,[],network) as QuickServiceOffer;assert.ok([plan.from,plan.to].includes(haltId));
  const coaches=passengerProfit(state,network,plan);assert.ok(coaches!==null&&coaches<=0,`coaches earn ${coaches}`);assert.equal(emptyEnd(state,plan),haltId);
  const pick=freightInstead(state,network,plan);
  // The wood still has its buyer on the rails, from Granli's station: that train is offered, marked as being elsewhere.
  assert.ok(pick?.elsewhere,'no freight offered in place of coaches at a loss');assert.equal([pick.from,pick.to].includes(haltId),false);assert.ok(pick.profit>0);
});
test('the region offer never names the region the player is in; in both languages',()=>{
  const key=(biomeId:string)=>regionOfferKey({world:{biomeId}} as unknown as GameState);
  assert.deepEqual([key('rhine'),key('tyne'),key('norway-fjord')],['event.offer.region.rhine','event.offer.region.tyne','event.offer.region.norway']);
  assert.doesNotMatch(languages.de.messages['event.offer.region.rhine']!,/Mittelrhein/);assert.doesNotMatch(languages.de.messages['event.offer.region.tyne']!,/Tyne/);assert.doesNotMatch(languages.en.messages['event.offer.region.rhine']!,/Rhine/);
  for(const pack of [languages.en,languages.de])for(const name of ['siding.none.served','bank.forecast.full','flow.quick.eyebrow.poor','flow.quick.poor.why.empty','flow.quick.pick.why.elsewhere','net.station.card.track.young','station.prospect.works.taken'])assert.ok(Object.hasOwn(pack.messages,name),name);
});
test('"the railway cuts the town in two" is not said of a town without a station that has track',()=>{
  const {before}=halt(),granli=before.towns.find(town=>town.name==='Granli')!;assert.equal(crossingConcerns(before,granli.id),true);
  const bare=structuredClone(before);bare.stations=[];assert.equal(crossingConcerns(bare,granli.id),false);
  // A station without any track to the outside cuts nobody off either.
  const fresh=world().game.snapshot().stations.length;assert.ok(fresh>=3);
});
test('a place the guided ride proposes is moved off the houses, the shortest way, and stays when there is no free ground near',()=>{
  // Houses stand within 100 m of the origin; beyond, the ground is free and a little dearer.
  const look=(place:{x:number;z:number})=>({houses:Math.hypot(place.x,place.z)<100?3:0,cost:1_000_000+Math.abs(place.x)*1000});
  const moved=kindSite({x:0,z:0},look);assert.equal(look(moved).houses,0);assert.ok(Math.hypot(moved.x,moved.z)<=120+1e-6,'not the nearest free ground');
  assert.deepEqual(kindSite({x:500,z:0},look),{x:500,z:0},'a free place is left alone');
  assert.deepEqual(kindSite({x:0,z:0},()=>({houses:2,cost:0})),{x:0,z:0});
  // Free ground that costs many times more is no kindness.
  const dear=kindSite({x:0,z:0},place=>({houses:Math.hypot(place.x,place.z)<100?3:0,cost:Math.hypot(place.x,place.z)<100?1_000_000:900_000_000}));assert.deepEqual(dear,{x:0,z:0});assert.ok(KIND_SITE_REACH_M>=200);
});

// ---- second look: what the judge of the pictures after the fixes still called contradictory -------------------------
test('a place that serves nothing new is not called ready; loans, stores and rings are worded plainly, in both languages',()=>{
  for(const id of Object.keys(languages) as (keyof typeof languages)[]){const text=(key:string)=>{const value=(languages[id].messages as Record<string,string>)[key];assert.ok(value,`${id}: ${key} missing`);return value;};
    assert.doesNotMatch(text('station.ready.pointless'),/✓/);assert.match(text('station.ready.pointless'),/\{cost\}/);assert.match(text('station.ready'),/^✓/);
    assert.ok(text('station.build.anyway')!==text('ui.buildStation'));
    // "No loans." read as "no loans to be had", beside a button that offers one.
    assert.doesNotMatch(text('bank.office.none'),/^(Keine Kredite|No loans)\./);
    for(const key of ['station.rings','station.rings.one'])assert.match(text(key),/\{town\}/);assert.match(text('station.rings'),/\{works\}/);
    // A train that was the player's already is sent off, not bought.
    assert.doesNotMatch(text('flow.quick.sent.eyebrow'),/GEKAUFT|BOUGHT/);
    text('Adapted to the ground ·');text('Every train has its line. For another train, choose its station, locomotive and wagons below and buy it.');}
  // Logs and coal are no "finished goods"; and "choose a cheaper variant" is not said where there may be none.
  assert.doesNotMatch(languages.de.messages['Storage full · collect outgoing goods'],/Fertigwaren/);assert.doesNotMatch(languages.de.messages['Insufficient funds · {p0} more required'],/Variante/);
});
