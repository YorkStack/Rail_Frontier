/** Fix round three: what the third pair of blind players ran into (playtest/blind3, players E and F). */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {trackClasses} from '../src/content/track-classes.js';
import {languages} from '../src/i18n/index.js';
import {fitToGround} from '../src/rail/draft-ground.js';
import {adviceKey,fitVerdict,FIT_WORTH_SAVING,FIT_WORTH_SHARE} from '../src/ui/draw-aid.js';
import {defaultOption} from '../src/ui/sketch-plan.js';
import {RailFrontierGame} from '../src/application/game.js';
import type {GameCommand} from '../src/application/ports.js';
import type {GameState} from '../src/domain/model.js';
import {setLanguage} from '../src/i18n/index.js';
import {RailNetwork} from '../src/rail/graph.js';
import {advise,freightChances,FREIGHT_START_DAYS} from '../src/simulation/advisor.js';
import {lineDelay} from '../src/simulation/dispatch-stats.js';
import {forecastFreightService} from '../src/simulation/freight-forecast.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {resultLine,starvedLine} from '../src/ui/freight-outlook.js';
import {BRANCH_REACH_M,JOIN_REACH_M,joinSketches} from '../src/ui/branch-suggest.js';
import {nearestLinePoint} from '../src/rail/turnout.js';
import {stationProspect} from '../src/simulation/station-prospect.js';
import {prospectLines} from '../src/ui/station-prospect.js';
import {stationPlace} from '../src/simulation/station-name.js';
import {nextStep} from '../src/ui/next-step.js';
import {opportunityText} from '../src/ui/bank-advisor-text.js';
import {quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import * as expandQuote from '../src/application/stations.js';
import {planFigures} from '../src/application/bank-plan.js';
import {ENGINEERING_RULES_VERSION} from '../src/content/engineering-rules.js';
import {firstNetwork} from './first-network-fixture.js';
import {tyneByHand} from './blind3-fixture.js';

const both=[languages.en,languages.de];
const hasKeys=(keys:readonly string[])=>{for(const pack of both)for(const key of keys)assert.ok(Object.hasOwn(pack.messages,key),`${pack.code}: ${key}`);};

test('1: "adapt to the ground" names the planner\'s own price, the build charges exactly that, and a dearer adapted line is not offered',()=>{
  const world=tyneByHand(),coal=world.works('coal-mine'),steel=world.works('steelworks'),local=trackClasses.local.constraints;
  const a=world.stationNear(coal.position,steel.position),b=world.stationAt({x:steel.position.x-200,z:steel.position.z-1250},coal.position);
  const from=world.portFacing(a,steel.position),to=world.portFacing(b,coal.position),host=world.planHost(),start=host.outward(from)!,end=host.outward(to)!;
  const adapted=(middle:{x:number;z:number})=>{
    const drawn=[from,world.ground(middle.x,middle.z),to],draft=world.plan(drawn),fit=fitToGround({points:drawn,terrain:world.terrain,maxGrade:local.maxGrade,minRadiusM:local.minRadiusM,startDirection:start,endDirection:{x:-end.x,z:-end.z}});
    assert.ok(draft&&fit);const quoted=world.plan(fit.points,fit.drivable);assert.ok(quoted);
    return {draft,fit,quoted,verdict:fitVerdict(draft.chosen.cost,quoted.chosen.cost)};
  };
  // Player E's second case (shot 077): the forecast of the ground called the adapted line cheap, the planner prices it above the draft.
  const dear=adapted({x:22_500,z:13_500});
  assert.ok(dear.fit.after.cost<=dear.fit.before.cost*FIT_WORTH_SHARE,'the forecast still finds the adapted line worth a look');
  assert.ok(dear.fit.before.cost>dear.draft.chosen.cost*3,'the forecast of a three-point drawing is far above what the planner makes of it: it cannot be the figure shown');
  assert.ok(dear.quoted.chosen.cost>dear.draft.chosen.cost,'the planner prices the adapted line above the draft here');
  assert.equal(dear.verdict,'dearer');
  assert.equal(adviceKey(3,1,'dearer'),'route.why.fit-dearer');assert.equal(adviceKey(3,2,'dearer'),'route.why.fit-dearer');
  // Where the adapted line is cheaper, its price is the planner's, and building it costs that and nothing else.
  const cheap=adapted({x:21_000,z:13_500});
  assert.ok(cheap.quoted.chosen.cost<cheap.draft.chosen.cost);assert.notEqual(cheap.verdict,'dearer');
  assert.equal(cheap.quoted.chosen,defaultOption(cheap.quoted.alternatives),'the price named is that of the option the planner shows first');
  const before=world.snapshot().company.cash,built=world.build(cheap.quoted.chosen);assert.ok(built.ok,JSON.stringify(built));
  assert.equal(before-world.snapshot().company.cash,cheap.quoted.chosen.cost,'charged what was named');
});
test('1: the adapted line is the highlighted choice only when it saves a fifth and a real sum; without a button the advice does not point at one',()=>{
  assert.equal(fitVerdict(4_269_210_00,3_090_751_00),'offer');assert.equal(fitVerdict(669_085_00,696_000_00),'dearer');assert.equal(fitVerdict(1_000_000_00,1_000_000_00),'dearer');
  assert.equal(fitVerdict(1_000_000_00,900_000_00),'cheaper');assert.equal(fitVerdict(FIT_WORTH_SAVING,1),'cheaper','a fifth off a trifle is no highlight');
  assert.equal(adviceKey(5,1),'route.why.more-points.fit');assert.equal(adviceKey(5,1,'none'),'route.why.more-points');assert.equal(adviceKey(12,1,'none'),'route.why.move-points');
  assert.equal(adviceKey(9,2),'route.why.again');assert.equal(adviceKey(9,2,'none'),'route.why.again.plain');
  hasKeys(['route.why.fit-dearer','route.why.again.plain','route.why.more-points','route.why.move-points','draw.fit.offer']);
  for(const pack of both){assert.doesNotMatch(pack.messages['draw.fit.offer']!,/grob|roughly/);assert.match(pack.messages['draw.fit.offer']!,/\{after\}/);assert.doesNotMatch(pack.messages['route.why.again.plain']!,/anpassen|Adapt/);}
});

const german=<T>(work:()=>T):T=>{setLanguage('de');try{return work();}finally{setLanguage('en');}};
const pounds=(amount:number)=>`${Math.round(amount/100)} £`;
/** Steps the simulation on a plain copy: the game publishes a frozen snapshot every tick. */
const runDays=(state:GameState,days:number):void=>{const systems=createSimulationSystems();for(let left=days*1200;left>0;left--){state.tick++;systems(state);}};

test('2: the goods train the office recommends earns what its card says, brings coal and ore in the works\' ratio, and the adviser does not call it a loss meanwhile',()=>{
  const world=tyneByHand(),coal=world.works('coal-mine'),steel=world.works('steelworks');
  const a=world.stationNear(coal.position,steel.position),b=world.stationAt({x:steel.position.x-200,z:steel.position.z-1250},coal.position);
  const plan=world.plan([world.portFacing(a,steel.position),world.ground(21_000,13_500),world.portFacing(b,coal.position)]);assert.ok(plan);
  // The track tool judges the line with the train that belongs on it: a goods line is not priced as a failed passenger line.
  const option=plan.chosen,figures=planFigures(world.snapshot(),{build:{type:'buildAlignment',curves:option.curves,from:{position:option.curves[0]!.p0},to:{position:option.curves.at(-1)!.p3},quotedCost:option.cost,expectedRevision:world.snapshot().railway.revision,trackClassId:'local',rulesVersion:ENGINEERING_RULES_VERSION},train:null},{terrain:world.terrain,speed:0});
  assert.ok(figures.goods,'a line between the mines and the steelworks is a goods line');assert.equal(figures.forecast,null);assert.equal(figures.monthlyProfit,figures.goods.profit);
  assert.ok(world.build(plan.chosen).ok);
  const network=()=>new RailNetwork(world.snapshot().railway),best=[...freightChances(world.snapshot(),network())].sort((x,y)=>y.forecast.profit-x.forecast.profit)[0]!;
  assert.ok(best&&best.forecast.profit>0,'the office has a goods train to recommend');
  assert.equal(figures.goods.wagons,best.consist.vehicleIds.length);assert.ok(figures.goods.profit<best.forecast.profit&&figures.goods.profit>best.forecast.profit-best.forecast.trackUpkeep*2,'the line\'s figure is the train\'s, less the upkeep of the new track and stations');
  // The card: what it carries, what it earns, and that the track costs more to keep than this one train brings.
  const card=german(()=>resultLine(best.forecast,pounds));
  assert.ok(best.forecast.trackUpkeep>0,'the upkeep of the track it runs on is known');
  assert.match(card,/nach den Kosten des Zugs/);assert.doesNotMatch(card,/nach allen Kosten/);assert.equal(/trägt die Strecke nicht/.test(card),best.forecast.trackUpkeep>best.forecast.profit);
  assert.match(german(()=>resultLine({...best.forecast,trackUpkeep:best.forecast.profit+100},pounds)),/kostet dazu etwa \d+ £ Unterhalt im Monat.*Dieser Zug allein trägt die Strecke nicht/);
  assert.equal(starvedLine(world.snapshot(),best.forecast),null,'coal and ore both come from this station: nothing to warn about');
  // Ten days in, so that the mines have stock, as in the player's game; then the train as recommended.
  const state=structuredClone(world.snapshot()) as GameState;runDays(state,10);
  const game=new RailFrontierGame(state,world.terrain,{initialSpeed:0}),dispatch=(command:GameCommand)=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command});
  const bought=dispatch({type:'purchaseTrain',locomotiveId:best.consist.locomotiveId,vehicleIds:best.consist.vehicleIds,stationId:a});assert.ok(bought.ok);
  assert.ok(dispatch({type:'createRoute',stops:[a,b],mode:'shuttle'}).ok);const trainId=game.snapshot().trains[0]!.id;assert.ok(dispatch({type:'assignRoute',trainId,routeId:game.snapshot().routes[0]!.id}).ok);
  const running=structuredClone(game.snapshot()) as GameState,forecast=forecastFreightService(running,new RailNetwork(running.railway),{stops:[a,b],consist:running.trains[0]!},trainId)!;
  assert.equal(forecast.profit,best.forecast.profit,'the forecast of the running train is the one the card quoted');
  for(let month=1;month<=6;month++){
    runDays(running,30);
    const warned=advise(running,world.terrain,12).find(item=>item.kind==='losing-line');
    assert.equal(warned,undefined,`month ${month}: the train the office recommended is called a loss (${warned?.reason.key})`);
    if(month===2){const works=running.industries.find(industry=>industry.definitionId==='steelworks')!;assert.ok((running.operations.delivered.coal??0)>0&&(running.operations.delivered.ore??0)>0,'the first deliveries bring both inputs');assert.ok((works.inventory.steel??0)>0,'the steelworks makes steel from the first deliveries on');}
  }
  assert.ok(FREIGHT_START_DAYS>=180);
  const service=running.operations.trainServices[trainId]!,monthly=(service.revenue-service.operatingCosts)/6,coalT=running.operations.delivered.coal??0,oreT=running.operations.delivered.ore??0;
  assert.ok(monthly>forecast.profit*.6&&monthly<forecast.profit*1.6,`result ${Math.round(monthly/100)} a month against a forecast of ${Math.round(forecast.profit/100)}`);
  // The steelworks takes 10 coal for 15 ore: ore is no longer what is left over after the coal.
  assert.ok(oreT>=coalT,`ore to coal ${oreT}:${coalT}`);
});
test('2: a works that will be starved of its second input is named before the purchase',()=>{
  const world=tyneByHand(),coal=world.works('coal-mine'),steel=world.works('steelworks');
  const a=world.stationNear(coal.position,steel.position),b=world.stationAt({x:steel.position.x-200,z:steel.position.z-1250},coal.position);
  const plan=world.plan([world.portFacing(a,steel.position),world.ground(21_000,13_500),world.portFacing(b,coal.position)]);assert.ok(plan&&world.build(plan.chosen).ok);
  // The same railway on a map without the ore mine: coal alone reaches the steelworks.
  const state=structuredClone(world.snapshot()) as GameState;state.industries=state.industries.filter(industry=>industry.definitionId!=='iron-mine');
  const forecast=forecastFreightService(state,new RailNetwork(state.railway),{stops:[a,b],consist:{locomotiveId:'tyne-j21',vehicleIds:['tyne-coal','tyne-coal']}});assert.ok(forecast);
  assert.equal(forecast.flows.find(flow=>flow.kind==='coal')?.buyerLacks,'ore');
  const warning=german(()=>starvedLine(state,forecast));assert.ok(warning);assert.match(warning,/Stahlwerk braucht außer Kohle auch Erz/);assert.match(warning,/nimmt Kohle nicht mehr ab/);
  for(const pack of both)for(const key of ['flow.quick.freight.lacks','flow.quick.freight.upkeep'])assert.ok(Object.hasOwn(pack.messages,key),`${pack.code}: ${key}`);
});
test('2 and 8: for the same timber the adviser offers the wagon or the train of its own, whichever pays back sooner, with one figure; a second platform track starts the wait count anew',()=>{
  const {game}=firstNetwork('norway','suggested',1,'one-by-one'),dispatch=(command:GameCommand)=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command});
  const offer=quickServicePlan(game.snapshot()) as QuickServiceOffer;assert.equal(offer.kind,'ready');assert.ok(runQuickService(offer,dispatch).ok);
  const state=structuredClone(game.snapshot()) as GameState;runDays(state,36);
  const tips=advise(state,game.terrain,12),wagon=tips.find(item=>item.action.type==='extend-train'&&item.kind!=='strengthen-line'),own=tips.find(item=>item.action.type==='buy-train'&&item.action.wagonId);
  assert.ok(wagon,'the wagon on the train that passes the forest anyway is offered');assert.equal(own,undefined,'and no train of its own for the same timber beside it');
  // Its figure is the forecast of the train's own line with and without the wagon.
  const train=state.trains[0]!,route=state.routes[0]!,network=new RailNetwork(state.railway),vehicleId=wagon.action.type==='extend-train'?wagon.action.vehicleId:'';
  const base=forecastFreightService(state,network,{stops:route.stops,consist:train},train.id)!,longer=forecastFreightService(state,network,{stops:route.stops,consist:{locomotiveId:train.locomotiveId,vehicleIds:[...train.vehicleIds,vehicleId]}},train.id)!;
  assert.equal(wagon.monthlyProfit,longer.profit-base.profit);
  // Item 8: two trains on the single line wait for each other; the second platform track is bought; the count starts again.
  const busy=new RailFrontierGame(structuredClone(state),game.terrain,{initialSpeed:0}),order=(command:GameCommand)=>busy.dispatch({sequence:busy.snapshot().operations.lastCommandSequence+1,command});
  assert.ok(order({type:'purchaseTrain',locomotiveId:train.locomotiveId,vehicleIds:[...train.vehicleIds],stationId:route.stops[0]!}).ok);assert.ok(order({type:'assignRoute',trainId:busy.snapshot().trains[1]!.id,routeId:route.id}).ok);
  const waiting=structuredClone(busy.snapshot()) as GameState;runDays(waiting,30);
  const before=lineDelay(waiting).find(item=>item.routeId===route.id)!;assert.ok(before.heldTrainHours30d>12,`two trains on one track wait: ${before.heldTrainHours30d} h`);
  const loop=advise(waiting,game.terrain,12).find(item=>item.kind==='build-loop');
  if(loop){assert.equal(loop.reason.params.trains,2);const share=Number(loop.reason.params.waitShare);assert.ok(share>0&&share<=100);assert.equal(share,Math.min(100,Math.round(before.heldTrainHours30d/(2*24*30)*100)));}
  const expanded=new RailFrontierGame(waiting,game.terrain,{initialSpeed:0}),{quoteStationExpansion}=expandQuote;
  const offers=route.stops.map(station=>({station,quote:quoteStationExpansion(expanded.snapshot() as GameState,expanded.terrain,station,'track')})),{station,quote}=offers.find(item=>item.quote.ok)??offers[0]!;assert.ok(quote.ok,JSON.stringify(offers.map(item=>item.quote)));
  const built=expanded.dispatch({sequence:expanded.snapshot().operations.lastCommandSequence+1,command:{type:'expandStation',stationId:station,option:'track',quotedCost:quote.cost,expectedRevision:expanded.snapshot().railway.revision}});assert.ok(built.ok,JSON.stringify(built));
  const after=lineDelay(expanded.snapshot()).find(item=>item.routeId===route.id)!;assert.equal(after.heldTrainHours30d,0,'a fresh purchase is not greeted by the waiting of the old layout');
  assert.equal(advise(expanded.snapshot(),game.terrain,12).find(item=>item.kind==='build-loop'&&Number(item.reason.params.hours)>0),undefined);
  for(const pack of both)assert.match(pack.messages['advisor.build-loop']!,/\{trains\}.*\{waitShare\}/);
  assert.doesNotMatch(languages.de.messages['net.loop.trend']!,/^Ihre/);
});

test('3: siting a station near a works that a station already serves says how far the old one is and what to do instead',()=>{
  const world=tyneByHand(),coal=world.works('coal-mine'),steel=world.works('steelworks');
  const first=world.stationNear(coal.position,steel.position),held=world.stationAt({x:steel.position.x-200,z:steel.position.z-1250},coal.position);
  const line=world.plan([world.portFacing(first,steel.position),world.ground(21_000,13_500),world.portFacing(held,coal.position)]);assert.ok(line&&world.build(line.chosen).ok);
  const state=world.snapshot(),heldAt=state.railway.nodes.find(node=>node.id===state.stations.find(station=>station.id===held)!.nodeId)!.position,heldM=Math.hypot(heldAt.x-steel.position.x,heldAt.z-steel.position.z);
  // Player E's second try (shot 109): west of Sunderland, still nearer to the steelworks than his station at the ring's edge.
  const near=stationProspect(state,{x:steel.position.x-900,z:steel.position.z},'rural-halt'),works=near.works.find(item=>item.definitionId==='steelworks')!;
  assert.equal(works.comesHere,true);assert.ok(Math.abs(works.heldAtM!-heldM)<1);
  const warning=german(()=>prospectLines(near,{stationName:()=>'Stahlwerk',money:pounds})).find(line=>line.tone==='warn'&&/übernimmt das Werk/.test(line.text));
  assert.ok(warning);assert.ok(warning.text.includes(`${(Math.ceil(heldM/10)*10).toLocaleString('de-DE')} m vom Werk`),warning.text);assert.match(warning.text,/Zwei Auswege: Lass deine Güterzüge künftig hier halten\. Oder setze den Bahnhof weiter als [\d.]+ m vom Werk weg/);assert.match(warning.text,/weißen Ringe/);
  // Farther from the works than the old station: the works stays where it is.
  const far=stationProspect(state,{x:steel.position.x+heldM+150,z:steel.position.z},'rural-halt').works.find(item=>item.definitionId==='steelworks');
  assert.ok(far&&!far.comesHere,'beyond the old station\'s distance the works is not taken');
  hasKeys(['station.rings.own','station.own.serves','station.own.idle']);
});
test('5: a new station some way off existing track is offered the junction first, and the planner prices it with its turnout',()=>{
  const world=tyneByHand(),coal=world.works('coal-mine'),steel=world.works('steelworks'),local=trackClasses.local;
  const a=world.stationNear(coal.position,steel.position),b=world.stationAt({x:steel.position.x-200,z:steel.position.z-1250},coal.position);
  const main=world.plan([world.portFacing(a,steel.position),world.ground(21_000,13_500),world.portFacing(b,coal.position)]);assert.ok(main&&world.build(main.chosen).ok);
  // A third station farther from the line than the short branch reaches, as the player's harbour station was.
  const state=world.snapshot(),geometry=new RailNetwork(state.railway).geometry,edge=state.railway.edges.find(item=>state.operations.infrastructure[item.id]&&geometry.get(item.id)!.lengthM>150&&Math.hypot(item.curve.p0.x-21_000,item.curve.p0.z-13_500)<1500)!;
  const onLine=edge.curve.p0,third=world.stationNear({x:onLine.x-1300,z:onLine.z},onLine,[0,150,300]);
  const after=world.snapshot(),host=world.planHost(),surface=(x:number,z:number)=>world.terrain.sample(x,z).elevationM,options={trackClassId:'local',minRadiusM:local.constraints.minRadiusM};
  assert.equal(nearestLinePoint(after,host.geometry,after.stations.find(station=>station.id===third)!.layout.kind==='single-platform'?world.ports(third)[0]!.position:onLine,BRANCH_REACH_M),null,'too far for the short branch');
  const joins=joinSketches(after,host.geometry,surface,third,options);assert.ok(joins.length>0,'the junction is on offer from the station that stands alone');
  for(const join of joins){assert.ok(join.lengthM<JOIN_REACH_M*2);assert.ok(nearestLinePoint(after,host.geometry,join.points.at(-1)!,1),'the sketch ends on the open line');}
  const joined=joins.map(join=>world.plan(join.points)).find(plan=>plan!==null);assert.ok(joined,'the planner finds a way onto the line along one of the sketches');
  assert.equal(joined.chosen.turnouts,1);assert.ok((joined.chosen.turnoutCost??0)>0);
  const before=after.company.cash,built=world.build(joined.chosen);assert.ok(built.ok,JSON.stringify(built));assert.equal(before-world.snapshot().company.cash,joined.chosen.cost);
  // A station that has track is not offered a way onto the line.
  assert.deepEqual(joinSketches(world.snapshot(),world.planHost().geometry,surface,third,options),[]);
  assert.deepEqual(joinSketches(after,host.geometry,surface,a,options),[]);
  hasKeys(['net.branch.join.offer']);
});

test('9: a station is called after its town, else after the works it stands at; the adviser never prints a raw id, and a coal train is not told to wait for passengers',()=>{
  const world=tyneByHand(),coal=world.works('coal-mine'),steel=world.works('steelworks');
  const a=world.stationNear(coal.position,steel.position),b=world.stationAt({x:steel.position.x-200,z:steel.position.z-1250},coal.position);
  const state=world.snapshot(),first=stationPlace(state,a),second=stationPlace(state,b);
  assert.ok(first&&first.kind!=='near','the colliery station is called after the town it stands in or after a works');assert.deepEqual(second,{kind:'works',definitionId:'steelworks',ordinal:1});
  // A second station at the same works is told apart by a number; a town's station keeps the town's name.
  const twin=world.stationAt({x:steel.position.x+250,z:steel.position.z+1200},coal.position);assert.deepEqual(stationPlace(world.snapshot(),twin),{kind:'works',definitionId:'steelworks',ordinal:2});
  const newcastle=world.snapshot().towns.find(town=>town.name==='Newcastle')!,town=world.stationNear(newcastle.position,coal.position,[0,150,300]);
  const placed=world.snapshot().stations.find(station=>station.id===town)!;if(placed.townId)assert.deepEqual(stationPlace(world.snapshot(),town),{kind:'town',name:'Newcastle',ordinal:1});
  // The adviser's sentence about a wagon for the goods train between the two works names both ends.
  const plan=world.plan([world.portFacing(a,steel.position),world.ground(21_000,13_500),world.portFacing(b,coal.position)]);assert.ok(plan&&world.build(plan.chosen).ok);
  assert.ok(world.dispatch({type:'purchaseTrain',locomotiveId:'tyne-j21',vehicleIds:['tyne-coal','tyne-coal','tyne-coal'],stationId:a}).ok);assert.ok(world.dispatch({type:'createRoute',stops:[a,b],mode:'shuttle'}).ok);
  assert.ok(world.dispatch({type:'assignRoute',trainId:world.snapshot().trains[0]!.id,routeId:world.snapshot().routes[0]!.id}).ok);
  assert.equal(nextStep(world.snapshot())?.key,'next.watch.freight');for(const pack of both)assert.doesNotMatch(pack.messages['next.watch.freight']!,/Fahrgäste|passengers/);
  const running=structuredClone(world.snapshot()) as GameState;runDays(running,60);
  const tips=advise(running,world.terrain,12),said=german(()=>tips.map(item=>opportunityText(item,pounds,{per:'im Monat',term:months=>`${months} Monaten`})));
  for(const text of said)assert.doesNotMatch(text,/town:\d|station:\d|\{[a-zA-Z]/,text);
  const wagon=tips.find(item=>item.id.startsWith('freight-wagon:'));
  if(wagon){assert.equal(wagon.reason.params.toAt,'steelworks');assert.match(german(()=>opportunityText(wagon,pounds,{per:'im Monat',term:months=>`${months} Monaten`})),/Güterwagen an Zug 1 \(.+–Stahlwerk\)/);}
  hasKeys(['context.town.build','form.cars.one','form.cars.other','form.cars.too-long','next.watch.freight']);
  for(const pack of both)assert.doesNotMatch(pack.messages['net.crossing.planned.one']!,/kommt zum Preis der Strecke hinzu|on top of the price of the line/);
});
