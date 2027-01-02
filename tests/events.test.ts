/** The eight wave-1 events in the running simulation: warning, onset, response, ending, and what trains do meanwhile. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EVENT_RULES} from '../src/content/events.js';
import {BOILER_EXTENSION_SHARE} from '../src/content/wear.js';
import {vehicleDefinition} from '../src/content/vehicles.js';
import type {EventTypeId} from '../src/domain/events.js';
import type {GameState,Id} from '../src/domain/model.js';
import {dailyPassengerAllocations} from '../src/simulation/demand.js';
import type {Commitment} from '../src/simulation/director.js';
import {answerEvent,commitIncident,eventCourses,prepareEvent,riskBadges,riskInput,weatherKey} from '../src/simulation/events.js';
import {closedEdges,spanState,townDemandFactor} from '../src/simulation/modifiers.js';
import {speedCaps} from '../src/simulation/wear.js';
import {weatherAt} from '../src/simulation/weather.js';
import {deserialize,serialize,validateState} from '../src/persistence/save.js';
import {DAY,runDays} from './bank-fixture.js';
import {builtOpening} from './net-fixture.js';

const world=builtOpening('norway');world.startTrain();
const base=runDays(structuredClone(world.snapshot()) as GameState,3);
const copy=(difficulty:GameState['operations']['events']['difficulty']='normal'):GameState=>{const state=structuredClone(base) as GameState;state.operations.events.difficulty=difficulty;return state;};
const dayOf=(state:GameState)=>Math.floor(state.tick/DAY),trainOf=(state:GameState)=>state.trains[0]!,serviceOf=(state:GameState)=>state.operations.trainServices[trainOf(state).id]!;
const forestEdge=(state:GameState)=>riskInput(state).edges.filter(edge=>edge.exposure.forest>=.5).sort((a,b)=>b.exposure.forest-a.exposure.forest)[0]!.siteId as Id<'edge'>;
/** Place an incident by hand, as the director would commit it. `strikeU` 0 strikes, 0.99 does not. */
const place=(state:GameState,type:EventTypeId,siteId:string,over:Partial<Commitment>={})=>commitIncident(state,{type,category:type==='failed'||type==='brokenrail'?'machine':'nature',class:type==='flood'||type==='failed'?2:1,siteId,lineId:state.routes[0]!.id,warnedDay:dayOf(state),onsetDay:dayOf(state)+2,band:'likely',strikeU:0,magnitudeU:.5,riskU:.99,impact:type==='flood'||type==='failed'?.2:.07,closure:true,first:false,...over});
const incidents=(state:GameState)=>state.company.ledger.filter(entry=>entry.category==='incident').reduce((sum,entry)=>sum-entry.amount,0);

test('the risk the director reads is the risk the interface can show: forest and burning banks on the first Norwegian line',()=>{
  const state=copy(),input=riskInput(state),badges=riskBadges(state);
  assert.equal(input.trains.length,1);assert.ok(input.edges.length>=10);assert.ok(input.edges.every(edge=>edge.share===1&&edge.lineId===state.routes[0]!.id&&edge.sparks));
  assert.ok(input.edges.some(edge=>edge.exposure.forest>=.5));assert.ok(badges.edges.size>0);assert.ok(badges.risk>0);
  for(const [edgeId,list] of badges.edges)for(const badge of list)assert.equal(badge.level,input.edges.find(edge=>edge.siteId===edgeId)!.exposure[badge.kind]>=1.5?'high':'raised');
});
test('tree on the line, timetable kept: warned, committed, the section shuts for a day, the fee on the card is the fee in the ledger',()=>{
  const state=copy(),edgeId=forestEdge(state),record=place(state,'tree',edgeId),keep=eventCourses(state,record).find(course=>course.id==='keep')!;
  assert.equal(record.state,'pending');assert.equal(record.onsetDay-record.warnedDay,2);assert.deepEqual(eventCourses(state,record).map(course=>course.id),['keep','caution']);assert.equal(keep.closedDays,1);assert.ok(keep.risk&&keep.risk.chance===EVENT_RULES.tree.hitChance);
  validateState(state);assert.deepEqual(deserialize(serialize(state)),state);
  runDays(state,1);assert.equal(closedEdges(state).size,0,'nothing happens before the onset');
  let held=false;runDays(state,1,undefined,current=>{if(serviceOf(current).hold?.reason==='closure')held=true;});
  const active=state.operations.events.records[0]!;assert.equal(active.state,'active');assert.equal(active.defaultUsed,true);assert.deepEqual(active.prepared,['keep']);assert.ok(closedEdges(state).has(edgeId));assert.equal(active.needsDecision,false);
  assert.equal(active.costBooked,keep.cost);assert.equal(incidents(state),keep.cost);
  runDays(state,2,undefined,current=>{if(serviceOf(current).hold?.reason==='closure')held=true;});
  assert.ok(held,'the train stood in front of the tree with the reason named');assert.equal(closedEdges(state).size,0);assert.deepEqual(state.operations.events.records,[]);assert.deepEqual(state.operations.events.modifiers,[]);
  const entry=state.operations.events.chronicle[0]!;assert.equal(entry.struck,true);assert.equal(entry.choice,'keep');assert.equal(entry.costBooked,keep.cost);assert.equal(entry.siteName,'Sundvik–Granli');assert.ok(entry.position);assert.equal(entry.titleKey,'chronicle.tree.title');assert.equal(entry.alternativeEstimate,null);assert.equal(entry.revenueLost,0);assert.equal('lost' in entry.params,false,'the chronicle gives cost and days, and no revenue');
  const earned=serviceOf(state).revenue;runDays(state,6);assert.ok(serviceOf(state).revenue>earned,'the line runs again');validateState(state);
});
test('tree on the line under caution: a speed order in every forest section until the gale is over, no closure, and the crew clears it',()=>{
  const state=copy(),edgeId=forestEdge(state),record=place(state,'tree',edgeId),caution=eventCourses(state,record).find(course=>course.id==='caution')!;
  prepareEvent(state,record.id,'caution');assert.throws(()=>prepareEvent(state,record.id,'keep'),/answered/);
  const forest=riskInput(state).edges.filter(edge=>edge.exposure.forest>=.5).map(edge=>edge.siteId);assert.ok(forest.length>1);for(const id of forest)assert.equal(speedCaps(state).get(id as Id<'edge'>),EVENT_RULES.caution.speedMps);
  runDays(state,2);assert.equal(closedEdges(state).size,0);assert.equal(spanState(state.operations.events,edgeId,dayOf(state)).kind,'slowed');assert.equal(state.operations.events.records[0]!.costBooked,caution.cost);
  runDays(state,2);assert.equal(state.operations.events.chronicle[0]!.choice,'caution');assert.deepEqual(state.operations.events.chronicle[0]!.mitigations,['caution']);assert.equal(speedCaps(state).size,0);
});
test('the stated risk is drawn at commitment: with the draw below the chance the train meets the tree and goes to the works',()=>{
  const state=copy(),record=place(state,'tree',forestEdge(state),{riskU:.01}),keep=eventCourses(state,record).find(course=>course.id==='keep')!;
  runDays(state,2);assert.equal(serviceOf(state).status,'overhaul');assert.equal(serviceOf(state).outUntilDay,record.onsetDay+keep.risk!.trainOutDays);assert.ok(serviceOf(state).condition<.95);
  runDays(state,keep.risk!.trainOutDays+2);assert.equal(serviceOf(state).status,undefined);
});
test('a warning that does not strike ends in one line of the chronicle and costs nothing',()=>{
  const state=copy(),record=place(state,'tree',forestEdge(state),{strikeU:.99});runDays(state,3);
  assert.deepEqual(state.operations.events.records,[]);assert.equal(incidents(state),0);assert.equal(closedEdges(state).size,0);
  const entry=state.operations.events.chronicle[0]!;assert.equal(entry.id,record.id);assert.equal(entry.struck,false);assert.equal(entry.textKey,'chronicle.tree.spared');assert.equal(entry.costBooked,0);
  assert.equal(state.operations.events.director.onsets.length,0,'a false alarm frees its place in the director\'s limits');
});
test('line under water: shut until the card is answered, then passengers are taken round the gap for two thirds of the fare and a fee',()=>{
  const state=copy(),edgeId=forestEdge(state),record=place(state,'flood',edgeId,{onsetDay:dayOf(state)+5});
  runDays(state,5);
  const active=state.operations.events.records[0]!,courses=eventCourses(state,active),transfer=courses.find(course=>course.id==='transfer')!;
  assert.equal(active.needsDecision,true);assert.equal(active.decideByDay,record.onsetDay+1);assert.ok(closedEdges(state).has(edgeId));
  assert.deepEqual(courses.map(course=>`${course.id}:${course.available}`),['transfer:true','ballast:true','suspend:false','raise:true'],'on the only line suspending is not offered');
  assert.equal(transfer.provisional!.fareShare,2/3);assert.ok(transfer.provisional!.days>=3&&transfer.provisional!.days<=8);
  assert.throws(()=>answerEvent(state,active.id,'suspend'),/unavailable/);
  answerEvent(state,active.id,'transfer');
  assert.equal(closedEdges(state).size,0);const span=spanState(state.operations.events,edgeId,dayOf(state));assert.equal(span.kind,'provisional');assert.equal(span.fareShare,2/3);assert.equal(span.speedMps,EVENT_RULES.flood.walkMps);
  assert.equal(active.costBooked,transfer.cost+transfer.provisional!.days*transfer.provisional!.feePerDay);assert.equal(incidents(state),active.costBooked);validateState(state);
  let shared=false;const earned=serviceOf(state).revenue;runDays(state,transfer.provisional!.days,undefined,current=>{if(serviceOf(current).fareShare!==undefined)shared=true;});
  assert.ok(shared,'a train that crossed the gap is marked, and its fares are cut to the share');assert.ok(serviceOf(state).revenue>earned,'service continues round the gap');
  assert.equal(spanState(state.operations.events,edgeId,dayOf(state)).kind,'slowed');assert.equal(speedCaps(state).get(edgeId),EVENT_RULES.flood.afterMps);
  runDays(state,EVENT_RULES.flood.slowDays+1);assert.equal(speedCaps(state).size,0);assert.equal(state.operations.events.chronicle[0]!.choice,'transfer');assert.deepEqual(state.operations.events.modifiers,[]);
});
test('a card nobody answers takes its default at the deadline; raising the stretch ends the flood risk there for good',()=>{
  const absent=copy(),edgeId=forestEdge(absent);place(absent,'flood',edgeId,{onsetDay:dayOf(absent)+5});runDays(absent,6);
  const record=absent.operations.events.records[0]!;assert.equal(record.choice,'transfer');assert.equal(record.defaultUsed,true);assert.equal(record.needsDecision,false);assert.equal(closedEdges(absent).size,0);
  const state=copy();place(state,'flood',edgeId,{onsetDay:dayOf(state)+5});runDays(state,5);
  const raise=eventCourses(state,state.operations.events.records[0]!).find(course=>course.id==='raise')!;assert.ok(raise.capital>0);
  answerEvent(state,state.operations.events.records[0]!.id,'raise');assert.equal(state.operations.wear.edges[edgeId]!.raised,true);assert.equal(state.company.ledger.some(entry=>entry.category==='renewal'&&entry.amount===-raise.capital),true);
  assert.equal(riskInput(state).edges.find(edge=>edge.siteId===edgeId)!.exposure.flood,0);
});
test('failed in section: the train stands and holds its block, a hired engine clears it in three days, it is mended and comes back',()=>{
  const state=copy(),train=trainOf(state);serviceOf(state).condition=.35;
  const record=place(state,'failed',train.id,{onsetDay:dayOf(state)+3});assert.equal(record.siteKind,'train');
  assert.deepEqual(eventCourses(state,record).filter(course=>course.stage==='warning').map(course=>course.id),['keep','repair','overhaul']);
  runDays(state,3);assert.equal(serviceOf(state).status,'failed');const active=state.operations.events.records[0]!;assert.equal(active.needsDecision,true);
  const courses=eventCourses(state,active),hire=courses.find(course=>course.id==='hire')!;
  assert.deepEqual(courses.filter(course=>course.stage==='onset').map(course=>`${course.id}:${course.available}`),['relief:false','fetch:false','hire:true','wait:false'],'one train, one line: only the hired engine is there');
  const position=JSON.stringify(train.motion),earned=serviceOf(state).revenue;runDays(state,1);
  assert.equal(active.choice,'hire');assert.equal(active.defaultUsed,true);assert.equal(JSON.stringify(trainOf(state).motion),position,'a failed train does not move');assert.equal(active.costBooked,hire.cost);
  runDays(state,hire.closedDays);assert.equal(serviceOf(state).status,'overhaul','cleared from the section and in for repair');
  runDays(state,hire.trainOutDays-hire.closedDays+1);assert.equal(serviceOf(state).status,undefined);assert.ok(serviceOf(state).condition>=EVENT_RULES.failed.repairCondition-.01);
  runDays(state,8);assert.ok(serviceOf(state).revenue>earned);assert.equal(state.operations.events.chronicle[0]!.type,'failed');validateState(state);
  // A running repair on the warning card is paid at once and lowers the chance from likely to possible.
  const careful=copy();serviceOf(careful).condition=.35;const warned=place(careful,'failed',trainOf(careful).id,{onsetDay:dayOf(careful)+3,strikeU:.5});
  const repair=eventCourses(careful,warned).find(course=>course.id==='repair')!;prepareEvent(careful,warned.id,'repair');assert.equal(incidents(careful),repair.cost);
  runDays(careful,4);assert.equal(careful.operations.events.chronicle[0]!.struck,false,'0.5 is above the lowered chance of 0.3');
  const careless=copy();serviceOf(careless).condition=.35;place(careless,'failed',trainOf(careless).id,{onsetDay:dayOf(careless)+3,strikeU:.5});runDays(careless,3);assert.equal(serviceOf(careless).status,'failed','and below the 0.7 of doing nothing');
});
test('broken rail: found by the gang it is a slow spot, plated for 60 days or re-railed as new',()=>{
  const state=copy(),edgeId=forestEdge(state);state.operations.wear.edges={...state.operations.wear.edges,[edgeId]:{...state.operations.wear.edges[edgeId]!,condition:.2}};
  place(state,'brokenrail',edgeId,{onsetDay:dayOf(state)+1});runDays(state,1);
  const active=state.operations.events.records[0]!,courses=eventCourses(state,active);assert.equal(closedEdges(state).size,0,'standard upkeep: the ganger finds it first');assert.equal(speedCaps(state).get(edgeId),EVENT_RULES.brokenrail.spotMps);
  assert.deepEqual(courses.map(course=>course.id),['plate','re-rail']);
  const plated=structuredClone(state) as GameState;answerEvent(plated,active.id,'plate');runDays(plated,3);assert.equal(plated.operations.events.records.length,0);assert.equal(speedCaps(plated).get(edgeId),EVENT_RULES.brokenrail.spotMps,'the spot outlasts the event');
  runDays(plated,EVENT_RULES.brokenrail.spotDays);assert.ok((speedCaps(plated).get(edgeId)??99)>EVENT_RULES.brokenrail.spotMps);
  answerEvent(state,active.id,'re-rail');assert.equal(state.operations.wear.edges[edgeId]!.condition,1);assert.equal(state.company.ledger.at(-1)!.category,'renewal');
});
test('saving and loading in the middle of a warning changes nothing: the outcome was committed with the warning',()=>{
  for(const strikeU of [0,.99]) {
    const state=copy();place(state,'tree',forestEdge(state),{strikeU});place(state,'flood',riskInput(state).edges.at(-1)!.siteId,{onsetDay:dayOf(state)+70,strikeU});runDays(state,1);
    const loaded=deserialize(serialize(state));assert.deepEqual(loaded,state);
    runDays(state,6);runDays(loaded,6);assert.deepEqual(loaded,state);assert.equal(state.operations.events.chronicle.length,1);
    // Loading again later, and once more, still gives the same railway.
    const again=deserialize(serialize(deserialize(serialize(state))));runDays(state,3);runDays(again,3);assert.deepEqual(again,state);
  }
});
test('boiler certificate: on the calendar, a card 90 days ahead, one decision per engine, and the extension as the default on the day',()=>{
  const state=copy(),train=trainOf(state),today=dayOf(state);serviceOf(state).certifiedUntilDay=today+20;runDays(state,1);
  const record=state.operations.events.records.find(item=>item.type==='boiler')!;assert.equal(record.kind,'duty');assert.deepEqual(record.siteIds,[train.id]);assert.equal(record.needsDecision,true);assert.equal(record.decideByDay,today+20);
  assert.deepEqual(state.operations.events.calendar,[{day:today+20,kind:'boiler',refId:train.id,eventId:record.id}]);validateState(state);
  const chosen=structuredClone(state) as GameState;answerEvent(chosen,record.id,'overhaul',train.id);assert.equal(serviceOf(chosen).overhaulOrdered,'contract');assert.equal(serviceOf(chosen).boilerOverhaul,true);
  runDays(chosen,12);assert.equal(serviceOf(chosen).status,'overhaul');assert.ok(serviceOf(chosen).certifiedUntilDay!>today+8*360);assert.equal(chosen.company.ledger.filter(entry=>entry.category==='overhaul').reduce((sum,entry)=>sum-entry.amount,0),Math.round(vehicleDefinition(train.locomotiveId)!.purchaseCost*.25));
  assert.equal(chosen.operations.events.chronicle.at(-1)!.type,'boiler');
  runDays(state,20);assert.equal(serviceOf(state).boilerExtended,true);assert.equal(serviceOf(state).certifiedUntilDay,today+20+2*360);assert.equal(incidents(state),Math.round(vehicleDefinition(train.locomotiveId)!.purchaseCost*BOILER_EXTENSION_SHARE));
  const entry=state.operations.events.chronicle.at(-1)!;assert.equal(entry.type,'boiler');assert.equal(entry.defaultUsed,true);assert.equal(serviceOf(state).status,undefined,'the engine was never stopped');
});
test('regional exhibition: the first card of a career, announced in full for a summer, three times the travellers, and the town remembers',()=>{
  const state=copy();state.tick=95*DAY;runDays(state,1);
  const record=state.operations.events.records.find(item=>item.type==='exhibition')!,granli=state.towns.find(town=>town.name==='Granli')!;
  assert.equal(record.kind,'good');assert.deepEqual(record.siteIds,[granli.id],'the second largest town a train calls at');assert.equal(record.state,'pending');assert.ok(record.onsetDay-record.warnedDay>=300);
  assert.ok([5,6,7].includes(Math.floor((record.onsetDay%360)/30)),'it opens in summer');assert.equal(state.operations.events.calendar.some(entry=>entry.kind==='exhibition'&&entry.day===record.onsetDay),true);
  const contract=state.operations.events.contracts[0]!;assert.equal(contract.cargo,'passengers');assert.equal(contract.quantity,record.data.visitors);validateState(state);assert.deepEqual(deserialize(serialize(state)),state);
  // Move the opening to tomorrow and watch it.
  record.onsetDay=dayOf(state)+1;contract.startDay=record.onsetDay;contract.deadlineDay=record.onsetDay+EVENT_RULES.exhibition.days;runDays(state,1);
  assert.equal(record.state,'active');assert.equal(townDemandFactor(state,granli.id),EVENT_RULES.exhibition.factor);assert.equal(state.operations.events.gaveUp[granli.id],0);
  const normal=dailyPassengerAllocations(state.towns.find(town=>town.name==='Sundvik')!,state.towns).get(granli.id)!;runDays(state,1);
  const today=state.operations.demand.filter(item=>item.destinationTownId===granli.id&&Math.floor(item.generatedTick/DAY)===dayOf(state));assert.ok(today.some(item=>item.quantity>=normal*2));
  runDays(state,6);assert.ok(state.operations.events.contracts[0]!.progress>0,'visitors carried are counted');
  record.endDay=dayOf(state)+1;runDays(state,1);
  const entry=state.operations.events.chronicle.at(-1)!;assert.equal(entry.type,'exhibition');assert.ok(['carried','left-behind'].includes(entry.choice!));assert.ok(Number(entry.params.carried)>0);
  assert.equal(townDemandFactor(state,granli.id),entry.choice==='carried'?1.05:.95);assert.deepEqual(state.operations.events.contracts,[]);assert.deepEqual(state.operations.events.gaveUp,{});validateState(state);
});
test('with difficulty "off" nothing begins, and a company with one train stays in its grace period on any setting',()=>{
  const off=structuredClone(world.snapshot()) as GameState;off.operations.events.difficulty='off';off.tick=400*DAY;runDays(off,30);
  assert.deepEqual(off.operations.events.records,[]);assert.deepEqual(off.operations.events.chronicle,[]);assert.deepEqual(off.operations.events.modifiers,[]);assert.deepEqual(off.operations.events.calendar,[]);assert.equal(off.operations.events.director.counters.rolls,0);assert.equal(serviceOf(off).certifiedUntilDay,undefined);
  const harsh=copy('harsh');harsh.tick=400*DAY;runDays(harsh,40);
  assert.equal(harsh.operations.events.director.graceEndedDay,null,'fewer than two earning trains');assert.equal(harsh.operations.events.records.filter(record=>record.kind==='negative').length,0);assert.equal(harsh.operations.events.director.counters.rolls,0);
  // The weather the events read is the world's, whatever the company does.
  assert.deepEqual(weatherAt(weatherKey(off),500),weatherAt(weatherKey(harsh),500));
});
test('difficulty is set at the founding or changes with the new year; a command cannot answer a card twice',()=>{
  const fresh=builtOpening('norway');assert.equal(fresh.snapshot().operations.events.difficulty,'gentle','a new company starts on gentle');
  assert.equal(fresh.dispatch({type:'setDifficulty',difficulty:'harsh'}).ok,true);assert.equal(fresh.snapshot().operations.events.difficulty,'harsh');
  const state=copy('gentle');state.tick=350*DAY;
  state.operations.events.nextDifficulty='normal';runDays(state,9);assert.equal(state.operations.events.difficulty,'gentle');runDays(state,2);assert.equal(state.operations.events.difficulty,'normal');assert.equal(state.operations.events.nextDifficulty,null);
  assert.equal(world.dispatch({type:'answerEvent',eventId:'event:99',choiceId:'x'}).ok,false);assert.equal(world.dispatch({type:'prepareEvent',eventId:'event:99',actionId:'x'}).ok,false);
});
