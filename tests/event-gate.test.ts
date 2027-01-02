/** The gate list of `docs/studio/events/CORE_REVIEW.md` 4, one test per item that a unit test can hold. Items 2 and 8 are
 * measured on careers: `tests/event-director.test.ts` and `tools/event-layer-b.ts`. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RailFrontierGame} from '../src/application/game.js';
import {eventCommandHandlers} from '../src/application/events.js';
import {CLASS_LIMITS,COOLDOWN,QUIET} from '../src/content/director.js';
import {EVENT_RULES} from '../src/content/events.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {emptyDirector,type DirectorState} from '../src/domain/events.js';
import type {GameState,Id} from '../src/domain/model.js';
import {quietGate,rememberCommitment,stepDirector,type Commitment,type RiskCandidate,type RiskSnapshot} from '../src/simulation/director.js';
import {courses,eventImpact,fitted,type EventContext} from '../src/simulation/event-plans.js';
import {acknowledgeEvent,commitIncident,committedWeather,eventCourses,prepareEvent,riskBadges,riskInput,riskSnapshot,waitingCards} from '../src/simulation/events.js';
import {riskCandidates,type EdgeSite,type RiskInput} from '../src/simulation/risk.js';
import {speedCaps,updateEdgeWear} from '../src/simulation/wear.js';
import {takeOut} from '../src/simulation/works.js';
import {deserialize,serialize} from '../src/persistence/save.js';
import {DAY,runDays} from './bank-fixture.js';
import {withoutSchema19} from './legacy-save.js';
import {builtOpening} from './net-fixture.js';

const context=(over:Partial<EventContext>={}):EventContext=>({type:'tree',difficulty:'normal',class:1,p30:7_000_000,liquid:40_000_000,dayRevenue:350_000,magnitudeU:.5,share:1,siteCost:7_000_000,enginePrice:12_000_000,gang:{days:8,byWorks:false,costFactor:1.5},reliefDays:null,trains:2,sparse:false,strikeChance:.3,fetchDays:3,passengerShare:1,orderLoss:.2,...over});
const site=(over:Partial<EdgeSite>={}):EdgeSite=>({siteId:'edge:5',lineId:'route:1',lengthM:400,exposure:{forest:1.2,drift:0,flood:0,fire:0},measure:{forest:1,drift:1,flood:1,fire:1},standingDays:400,condition:1,sparse:false,share:1,sparks:true,siteCost:7_000_000,enginePrice:12_000_000,gang:{days:8,byWorks:false,costFactor:1.5},passengerShare:1,orderLoss:{forest:.2,fire:.05},...over});
/** A day on which a gale is forecast within the horizon in the Norwegian weather of this seed. */
const input=(over:Partial<RiskInput>={}):RiskInput=>({day:400,difficulty:'normal',first:false,weather:{seed:140919,campaignId:'norwegian-fjords',daysPerYear:360},edges:[site()],trains:[],seed:77,p30:7_000_000,liquid:40_000_000,dayRevenue:350_000,...over});
const galeDay=(make:(day:number)=>RiskInput):number=>{for(let day=300;day<1500;day++)if(riskCandidates(make(day)).some(item=>item.type==='tree'))return day;throw new Error('no gale');};

test('gate 1: a fee comes from an asset price, so clearing a tree costs a large company what it costs a small one',()=>{
  const small=courses(context()),large=courses(context({p30:150_000_000,liquid:900_000_000,dayRevenue:7_500_000,share:.1,trains:30}));
  for(const id of ['keep','caution'])assert.equal(large.find(course=>course.id===id)!.cost,small.find(course=>course.id===id)!.cost,id);
  assert.ok(small[0]!.cost>100_000&&small[0]!.cost<500_000,'a contractor\'s gang day: a few thousand, as the machines paper priced it');
  // With a works in reach the same gang costs two thirds of the contractor's, whatever the company earns.
  assert.equal(courses(context({gang:{days:3,byWorks:true,costFactor:1}}))[0]!.cost,Math.round(small[0]!.cost/1.5));
  for(const type of ['snowdrift','flood','grassfire','failed','brokenrail'] as const){const a=courses(context({type,class:type==='flood'||type==='failed'?2:1})),b=courses(context({type,class:type==='flood'||type==='failed'?2:1,p30:70_000_000,liquid:400_000_000}));assert.deepEqual(b.map(course=>[course.id,course.cost,course.capital]),a.map(course=>[course.id,course.cost,course.capital]),type);}
});
test('gate 1: what an event costs is a result of the place, and the director admits it only where that is an event',()=>{
  // The same tree: a real loss on a small company's only line, upkeep on a branch of a large one.
  assert.ok(eventImpact(context())>.03);assert.ok(eventImpact(context({p30:150_000_000,liquid:900_000_000,dayRevenue:7_500_000,share:.1,trains:30}))<.03);
  const day=galeDay(at=>input({day:at})),small=riskCandidates(input({day})).filter(item=>item.type==='tree'),crowd=Array.from({length:30},(_,index)=>({siteId:`train:${index+1}`,lineId:'route:1',condition:1,share:.1,enginePrice:12_000_000,gang:site().gang,reliefDays:null,fetchDays:3,passengerShare:1})),large=riskCandidates(input({day,p30:150_000_000,liquid:900_000_000,dayRevenue:7_500_000,edges:[site({share:.1})],trains:crowd})).filter(item=>item.type==='tree');
  assert.equal(small.length,1);assert.equal(large.length,0);
  assert.ok(small[0]!.impactMin>=.03&&small[0]!.impactMin<=.1);assert.equal(small[0]!.impactMin,eventImpact(small[0]!.context!));
  // Where the event as designed is above its class it is made milder, never dearer than the class; below the floor it is dropped.
  const heavy=context({gang:{days:8,byWorks:false,costFactor:1.5},magnitudeU:1}),fit=fitted(heavy,.03,.1);
  assert.ok(eventImpact(heavy)>.1);assert.ok(fit&&fit.impact<=.1&&(fit.context.mild??0)>0);assert.equal(fitted(context({p30:150_000_000,dayRevenue:7_500_000,share:.05,trains:30}),.03,.1),null);
  // A busier line loses more to the same closure.
  const loss=(share:number)=>courses(context({share})).find(course=>course.id==='keep')!.estimateStruck;assert.ok(loss(1)>loss(.3));
});
test('gate 2: the right answer depends on the gale and the line, not on the company',()=>{
  const best=(over:Partial<EventContext>)=>[...courses(context(over))].filter(course=>course.available).sort((a,b)=>a.estimate-b.estimate)[0]!.id;
  // One company, one line, no works: with a likely gale the speed order pays; with a merely possible one on a line that is
  // mostly forest, two days of creeping cost more than the tree would.
  assert.equal(best({share:1,strikeChance:.7,orderLoss:.43}),'caution');assert.equal(best({share:1,strikeChance:.3,orderLoss:.43}),'keep');assert.equal(best({share:1,strikeChance:.3,orderLoss:.1}),'caution');
  const flood=(over:Partial<EventContext>)=>[...courses(context({type:'flood',class:2,...over}))].filter(course=>course.available&&course.stage==='onset').sort((a,b)=>a.estimate-b.estimate)[0]!.id;
  assert.notEqual(flood({siteCost:2_500_000}),flood({siteCost:20_000_000}));
});
test('gate 3: a speed order from a warning starts two days before the onset, and the weather strip gets every committed day',()=>{
  const world=builtOpening('norway');world.startTrain();const state=runDays(structuredClone(world.snapshot()) as GameState,3);state.operations.events.difficulty='normal';
  const today=Math.floor(state.tick/DAY),edgeId=riskInput(state).edges.filter(edge=>edge.exposure.forest>=.5)[0]!.siteId;
  const record=commitIncident(state,{type:'tree',category:'nature',class:1,siteId:edgeId,lineId:state.routes[0]!.id,warnedDay:today,onsetDay:today+9,band:'possible',strikeU:0,magnitudeU:.5,riskU:.99,impact:.05,closure:true,first:false});
  assert.deepEqual(committedWeather(state),[{day:today+9,eventId:record.id,type:'tree',weather:record.weather??'dry',card:false,band:'possible',siteIds:[edgeId]}]);
  prepareEvent(state,record.id,'caution');
  const orders=state.operations.events.modifiers.filter(modifier=>modifier.kind==='edge-speed');assert.ok(orders.length>0);assert.ok(orders.every(modifier=>modifier.fromDay===today+9-EVENT_RULES.orderDays&&modifier.untilDay===today+9));
  assert.equal(speedCaps(state).size,0,'nothing is slowed on the day of the click');runDays(state,7);assert.ok(speedCaps(state).size>0,'two days before the gale the order is in force');
  runDays(state,3);assert.deepEqual(committedWeather(state),[]);
});
test('gate 4: every decision card holds the game, whatever its class; with pausing off its default waits three days',()=>{
  const world=builtOpening('norway');world.startTrain();const state=runDays(structuredClone(world.snapshot()) as GameState,3);state.operations.events.difficulty='normal';
  const today=Math.floor(state.tick/DAY),edgeId=riskInput(state).edges[0]!.siteId,place=(target:GameState)=>commitIncident(target,{type:'grassfire',category:'nature',class:1,siteId:edgeId,lineId:target.routes[0]!.id,warnedDay:today,onsetDay:today+2,band:'likely',strikeU:0,magnitudeU:.5,riskU:.99,impact:.05,closure:true,first:false});
  const record=place(state),game=new RailFrontierGame(state,campaignContentRegistry.resolve(state).worldGenerator.generate(state.world),{initialSpeed:8});
  const send=(command:Parameters<typeof game.dispatch>[0]['command'])=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command});
  assert.deepEqual(waitingCards(game.snapshot()).map(item=>item.id),[record.id]);assert.equal(game.awaitingCard,true);
  const tick=game.snapshot().tick;assert.equal(game.advance(5).steps,0);assert.equal(game.snapshot().tick,tick,'a warning with actions stops the clock');
  assert.equal(send({type:'acknowledgeEvent',eventId:record.id}).ok,true);assert.equal(game.awaitingCard,false);
  for(let index=0;index<400&&!game.awaitingCard;index++)game.advance(1);
  const struck=game.snapshot().operations.events.records[0]!;assert.equal(struck.class,1);assert.equal(struck.needsDecision,true,'the onset card of a minor event holds the game as well');assert.equal(struck.decideByDay,struck.onsetDay+1);
  const held=game.snapshot().tick;game.advance(5);assert.equal(game.snapshot().tick,held);
  assert.equal(send({type:'answerEvent',eventId:record.id,choiceId:'gang'}).ok,true);assert.equal(game.awaitingCard,false);assert.ok(game.advance(1).steps>0);
  // With pausing switched off the game runs on and the default waits three days.
  const free=structuredClone(state) as GameState;eventCommandHandlers.setEventPause!(free,{type:'setEventPause',pause:false},{terrain:world.game.terrain,speed:1});acknowledgeEvent(free,record.id);runDays(free,2);
  assert.equal(free.operations.events.records[0]!.decideByDay,free.operations.events.records[0]!.onsetDay+3);runDays(free,2);assert.equal(free.operations.events.records[0]!.needsDecision,true);runDays(free,1);assert.equal(free.operations.events.records[0]?.needsDecision??false,false);
});
test('gate 5: an older save opens with wear and events off and an offer; switching them on gives a fresh grace period and fresh badge days',()=>{
  const world=builtOpening('norway');world.startTrain();const old=runDays(structuredClone(world.snapshot()) as GameState,400);
  const document=withoutSchema19(JSON.parse(serialize(old)));document.schemaVersion=18;document.gameVersion='0.18.0';
  const loaded=deserialize(JSON.stringify(document)),today=Math.floor(loaded.tick/DAY),context={terrain:world.game.terrain,speed:0 as const};
  assert.equal(loaded.operations.events.difficulty,'off');assert.equal(loaded.operations.events.offer,true);assert.ok(Object.values(loaded.operations.wear.edges).every(edge=>edge.builtDay===today&&edge.condition===1));
  const game=new RailFrontierGame(loaded,campaignContentRegistry.resolve(loaded).worldGenerator.generate(loaded.world),{initialSpeed:0}),surveyed=structuredClone(game.snapshot()) as GameState;
  assert.ok(Object.keys(surveyed.operations.wear.hazards).length>0,'the game surveys the old track when it is given the save');
  const before=Object.values(surveyed.operations.trainServices).map(service=>service.condition);runDays(surveyed,30);assert.deepEqual(surveyed.operations.events.records,[]);assert.equal(surveyed.operations.events.director.graceEndedDay,null);assert.deepEqual(Object.values(surveyed.operations.trainServices).map(service=>service.condition),before,'nothing wears until the player has answered');
  eventCommandHandlers.setDifficulty!(surveyed,{type:'setDifficulty',difficulty:'gentle'},context);
  const on=Math.floor(surveyed.tick/DAY);assert.equal(surveyed.operations.events.difficulty,'gentle');assert.equal(surveyed.operations.events.offer,undefined);assert.equal(surveyed.operations.events.enabledDay,on);
  assert.equal(riskSnapshot(surveyed).graceFromDay,on);assert.ok(riskInput(surveyed).edges.every(edge=>edge.standingDays<=30),'badges count from the day the player could see them');
  // The answer "no" removes the offer and changes nothing else.
  const declined=structuredClone(game.snapshot()) as GameState;eventCommandHandlers.setDifficulty!(declined,{type:'setDifficulty',difficulty:'off'},context);assert.equal(declined.operations.events.offer,undefined);assert.equal(declined.operations.events.enabledDay,undefined);
});
test('gate 5: the grace period counts from the day events were switched on',()=>{
  const snapshot=(day:number,graceFromDay?:number):RiskSnapshot=>({day,difficulty:'normal',seed:1,lines:1,trains:2,earningTrains:2,profitPositive:true,tutorialDone:true,rescuePlan:false,missedTwo:false,p30:1,risk:1,cardOpen:false,hasWorks:false,candidates:()=>[],tracked:[],active:[],duties:[],goodCandidates:[],...(graceFromDay===undefined?{}:{graceFromDay})});
  const young=emptyDirector();stepDirector(young,snapshot(179));assert.equal(young.graceEndedDay,null);stepDirector(young,snapshot(180));assert.equal(young.graceEndedDay,180);
  const old=emptyDirector();stepDirector(old,snapshot(1_100,1_000));assert.equal(old.graceEndedDay,null);stepDirector(old,snapshot(1_179,1_000));assert.equal(old.graceEndedDay,null);stepDirector(old,snapshot(1_180,1_000));assert.equal(old.graceEndedDay,1_180);
});
test('gate 6: a measure counts once: it halves the weight of its site and leaves the badge and the chance alone',()=>{
  const day=galeDay(at=>input({day:at})),plain=riskCandidates(input({day})).find(item=>item.type==='tree')!,felled=riskCandidates(input({day,edges:[site({measure:{forest:.5,drift:1,flood:1,fire:1}})]})).find(item=>item.type==='tree')!;
  assert.equal(felled.measure,.5);assert.equal(plain.measure,1);assert.equal(felled.hazard,plain.hazard);assert.equal(felled.badge,plain.badge);
  // A weakly exposed stretch with a strip keeps its badge and can still lose a tree.
  const weak=riskCandidates(input({day,edges:[site({exposure:{forest:.9,drift:0,flood:0,fire:0},measure:{forest:.5,drift:1,flood:1,fire:1}})]})).find(item=>item.type==='tree')!;assert.equal(weak.badge,true);assert.ok(weak.hazard>0);
  // In the game: a felled strip halves the measure, and the badge stays where the ground put it.
  const world=builtOpening('norway');world.startTrain();const state=runDays(structuredClone(world.snapshot()) as GameState,2),edge=riskInput(state).edges.filter(item=>item.exposure.forest>=.5)[0]!,badge=riskBadges(state).edges.get(edge.siteId as Id<'edge'>)!.find(item=>item.kind==='forest')!;
  updateEdgeWear(state,edge.siteId as Id<'edge'>,{felledDay:Math.floor(state.tick/DAY)});
  const after=riskInput(state).edges.find(item=>item.siteId===edge.siteId)!,badgeAfter=riskBadges(state).edges.get(edge.siteId as Id<'edge'>)!.find(item=>item.kind==='forest')!;
  assert.equal(after.measure.forest,.5);assert.equal(after.exposure.forest,edge.exposure.forest);assert.equal(badgeAfter.level,badge.level);assert.equal(badgeAfter.measure,.5);
});
const commitment=(over:Partial<Commitment>={}):Commitment=>({type:'tree',category:'nature',class:1,siteId:'edge:5',lineId:'route:1',warnedDay:500,onsetDay:502,band:'likely',strikeU:0,magnitudeU:.5,riskU:.5,impact:.05,closure:true,first:false,...over});
const candidate=(over:Partial<RiskCandidate>={}):RiskCandidate=>({type:'tree',category:'nature',class:1,siteId:'edge:5',lineId:'route:1',hazard:5,measure:1,badge:true,badgeDays:400,leadDays:2,impactMin:.05,impactMax:.05,band:'likely',closure:true,...over});
const openDirector=():DirectorState=>{const director=emptyDirector();director.graceEndedDay=200;director.budget=1;director.firstNegativeSeen=true;director.firstS1Day=300;return director;};
const roll=(director:DirectorState,candidates:RiskCandidate[],from:number,days:number,over:Partial<RiskSnapshot>={}):Commitment[]=>{const found:Commitment[]=[];for(let day=from;day<from+days;day++){const output=stepDirector(director,{day,difficulty:'normal',seed:5,lines:2,trains:4,earningTrains:4,profitPositive:true,tutorialDone:true,rescuePlan:false,missedTwo:false,p30:1,risk:3,cardOpen:false,hasWorks:true,candidates:()=>candidates,tracked:[],active:[],duties:[],goodCandidates:[],...over});if(output.commitment){found.push(output.commitment);rememberCommitment(director,`event:${found.length+day*10}`,output.commitment);}}return found;};
test('gate 7: a warning counts as the last type, struck or not; a false alarm rests its places; every place of a storm rests',()=>{
  const director=openDirector();let first:Commitment|undefined;for(let day=600;day<1_400&&!first;day++)first=roll(director,[candidate()],day,1)[0];assert.ok(first);
  assert.equal(director.lastType,'tree');assert.equal(director.typeDay.tree,first.warnedDay,'the warning, not only the strike, starts the type\'s cooldown');
  // The false alarm: its place rests for 60 days and is then open again.
  const id=director.onsets[0]!.id;stepDirector(director,{day:first.onsetDay,difficulty:'off',seed:5,lines:2,trains:4,earningTrains:4,profitPositive:true,tutorialDone:true,rescuePlan:false,missedTwo:false,p30:1,risk:1,cardOpen:false,hasWorks:true,candidates:()=>[],tracked:[],active:[],duties:[],goodCandidates:[]},[{id,struck:false}]);
  assert.equal(director.siteDay['edge:5'],first.onsetDay-COOLDOWN.siteDays+COOLDOWN.falseAlarmSiteDays);assert.equal(director.lastType,'tree');
  // A storm at three places marks all three for the full 180 days.
  const storm=openDirector();rememberCommitment(storm,'event:9',commitment(),['edge:5','edge:6','edge:7']);stepDirector(storm,{day:502,difficulty:'off',seed:5,lines:2,trains:4,earningTrains:4,profitPositive:true,tutorialDone:true,rescuePlan:false,missedTwo:false,p30:1,risk:1,cardOpen:false,hasWorks:true,candidates:()=>[],tracked:[],active:[],duties:[],goodCandidates:[]},[{id:'event:9',struck:true}]);
  assert.deepEqual([storm.siteDay['edge:5'],storm.siteDay['edge:6'],storm.siteDay['edge:7']],[502,502,502]);
});
test('gate 7: the same type is never warned twice within 180 days, and not a third time running once another type has been on offer',()=>{
  // One type only: it may come again, at least 180 days after its last warning.
  const single=openDirector(),alone=roll(single,Array.from({length:12},(_,index)=>candidate({siteId:`edge:${index+1}`})),600,4_000);
  assert.ok(alone.length>=4);for(let index=1;index<alone.length;index++)assert.ok(alone[index]!.warnedDay-alone[index-1]!.warnedDay>=COOLDOWN.repeatDays,`${alone[index]!.warnedDay-alone[index-1]!.warnedDay} days`);
  // Two types on offer every day: never the same twice running.
  const both=openDirector(),mixed=roll(both,[...Array.from({length:6},(_,index)=>candidate({siteId:`edge:${index+1}`})),...Array.from({length:6},(_,index)=>candidate({type:'grassfire',siteId:`edge:${index+11}`}))],600,4_000);
  assert.ok(mixed.length>=6);for(let index=1;index<mixed.length;index++)assert.notEqual(mixed[index]!.type,mixed[index-1]!.type);
  // A second type that is there only now and then: two trees running may happen, three never.
  const seasonal=openDirector(),found:string[]=[];
  for(let year=0;year<30;year++){const trees=Array.from({length:8},(_,index)=>candidate({siteId:`edge:${index+1}`}));for(const item of roll(seasonal,trees,600+year*360,300))found.push(item.type);for(const item of roll(seasonal,[...trees,candidate({type:'grassfire',siteId:'edge:30'})],900+year*360,60))found.push(item.type);}
  assert.ok(found.length>10);for(let index=2;index<found.length;index++)assert.ok(!(found[index]===found[index-1]&&found[index]===found[index-2]),`three running at ${index}: ${found.join(' ')}`);
});
test('gate 9: each condition of the quiet gate shuts it by itself',()=>{
  const base:RiskSnapshot={day:1_000,difficulty:'normal',seed:1,lines:2,trains:4,earningTrains:4,profitPositive:true,tutorialDone:true,rescuePlan:false,missedTwo:false,p30:1,risk:1,cardOpen:false,hasWorks:false,candidates:()=>[],tracked:[],active:[],duties:[],goodCandidates:[]};
  const onset=(day:number,severity:1|2|3)=>({day,class:severity,type:'tree' as const,category:'nature' as const,lineId:null,struck:true,id:`event:${day}`,impact:.05,siteId:'edge:1'});
  assert.equal(quietGate(openDirector(),base),1);
  assert.equal(quietGate(emptyDirector(),base),0,'in the grace period');
  assert.equal(quietGate(openDirector(),{...base,profitPositive:false}),0,'operating profit of the last month not positive');
  assert.equal(quietGate(openDirector(),{...base,missedTwo:true}),0,'two instalments missed in a row');
  assert.equal(quietGate(openDirector(),{...base,rescuePlan:true}),0,'a rescue plan at the bank');
  assert.equal(quietGate(openDirector(),{...base,cardOpen:true}),0,'a decision card is open');
  const after=(day:number,severity:1|2|3)=>{const director=openDirector();director.onsets=[onset(day,severity)];return quietGate(director,base);};
  assert.equal(after(1_000-QUIET.refractoryDays+1,1),0,'within five days of any onset');assert.equal(after(1_000-QUIET.refractoryDays,1),1);
  assert.equal(after(1_000-QUIET.afterS2+1,2),0,'within 45 days of a serious event');assert.equal(after(1_000-QUIET.afterS2,2),1);
  assert.equal(after(1_000-119,3),0,'within 120 days of a severe one');assert.equal(after(1_000-120,3),1);
  // A pending warning or a false alarm does not shut it: only what struck.
  const pending=openDirector();pending.onsets=[{...onset(999,1),struck:null}];assert.equal(quietGate(pending,base),1);
  // The grace conditions, one at a time.
  const leaves=(over:Partial<RiskSnapshot>)=>{const director=emptyDirector();stepDirector(director,{...base,...over});return director.graceEndedDay!==null;};
  assert.equal(leaves({}),true);assert.equal(leaves({day:179}),false);assert.equal(leaves({earningTrains:1}),false);assert.equal(leaves({profitPositive:false}),false);assert.equal(leaves({tutorialDone:false}),false);assert.equal(leaves({rescuePlan:true}),false);
  // A company that falls below two earning trains is back in grace.
  const fallen=openDirector();stepDirector(fallen,{...base,earningTrains:1});assert.equal(fallen.graceEndedDay,null);
});
test('gate 9: a pending warning is withdrawn when the company enters a rescue plan',()=>{
  const world=builtOpening('norway');world.startTrain();const state=runDays(structuredClone(world.snapshot()) as GameState,3);state.operations.events.difficulty='normal';
  const today=Math.floor(state.tick/DAY),record=commitIncident(state,{type:'tree',category:'nature',class:1,siteId:riskInput(state).edges[0]!.siteId,lineId:state.routes[0]!.id,warnedDay:today,onsetDay:today+6,band:'likely',strikeU:0,magnitudeU:.5,riskU:.99,impact:.05,closure:true,first:false});
  prepareEvent(state,record.id,'caution');
  const loanId=`loan:${state.nextEntityId++}` as Id<'loan'>,amount=1_000_000;
  state.company.ledger=[...state.company.ledger,Object.freeze({id:`transaction:${state.nextEntityId++}` as Id<'transaction'>,tick:state.tick,category:'loan-draw' as const,amount,entityId:loanId,description:'Loan'})];state.company.cash+=amount;
  state.company.bank.loans.push({id:loanId,kind:'project',principal:amount,balance:amount,interestDue:0,arrears:0,rateBp:500,termMonths:120,instalment:10_000,startTick:state.tick,firstDueMonth:9_999,monthsPaid:0,missedInRow:0,rescue:true,stationIds:[]});
  runDays(state,1);
  assert.deepEqual(state.operations.events.records,[]);assert.deepEqual(state.operations.events.modifiers,[],'its speed order goes with it');
  const entry=state.operations.events.chronicle[0]!;assert.equal(entry.struck,false);assert.equal(entry.textKey,'chronicle.tree.withdrawn');assert.equal(state.operations.events.director.onsets.length,0);
});
test('gate 10: the whole of what a course books stays inside the class\'s share of liquid means',()=>{
  for(const type of ['tree','snowdrift','flood','grassfire','failed','brokenrail'] as const) {
    const severity=type==='flood'||type==='failed'?2:1,liquid=2_000_000,cap=Math.round(CLASS_LIMITS[severity].cash*liquid);
    for(const course of courses(context({type,class:severity,liquid,siteCost:40_000_000,magnitudeU:1})))assert.ok(course.cost+(course.risk?.cost??0)+(course.provisional?course.provisional.days*course.provisional.feePerDay:0)<=cap,`${type} ${course.id}: ${course.cost} + ${course.risk?.cost??0} against ${cap}`);
  }
});
test('gate 10: a committed failure waits for an engine that is merely out of traffic, and only an overhaul in time cancels it',()=>{
  const world=builtOpening('norway');world.startTrain();const base=runDays(structuredClone(world.snapshot()) as GameState,3);base.operations.events.difficulty='normal';
  const place=(state:GameState)=>{const train=state.trains[0]!,today=Math.floor(state.tick/DAY);state.operations.trainServices[train.id]!.condition=.35;return commitIncident(state,{type:'failed',category:'machine',class:2,siteId:train.id,lineId:state.routes[0]!.id,warnedDay:today,onsetDay:today+3,band:'likely',strikeU:0,magnitudeU:.5,riskU:.99,impact:.2,closure:true,first:false});};
  // In reserve on the day: the failure is not cancelled, it waits.
  const dodge=structuredClone(base) as GameState,record=place(dodge),service=dodge.operations.trainServices[dodge.trains[0]!.id]!;
  runDays(dodge,2);takeOut(service,'reserve');runDays(dodge,3);
  assert.equal(dodge.operations.events.records[0]!.state,'pending');assert.ok(dodge.operations.events.records[0]!.onsetDay>record.warnedDay+3);assert.equal(dodge.operations.events.chronicle.length,0);
  assert.equal(dodge.operations.events.director.onsets[0]!.day,dodge.operations.events.records[0]!.onsetDay);
  delete service.status;runDays(dodge,2);assert.equal(service.status,'failed','back in traffic, it fails');
  // The overhaul named on the warning card: ordered there, and an engine in the works does not fail on the road.
  const careful=structuredClone(base) as GameState,warned=place(careful);
  assert.ok(eventCourses(careful,warned).some(course=>course.id==='overhaul'&&course.stage==='warning'&&course.strikeFactor===0));
  prepareEvent(careful,warned.id,'overhaul');assert.equal(careful.operations.trainServices[careful.trains[0]!.id]!.overhaulOrdered,'contract');
  runDays(careful,4);assert.equal(careful.operations.events.chronicle[0]!.struck,false);assert.equal(careful.operations.events.chronicle[0]!.textKey,'chronicle.failed.overhauled');
});
