/** The three fixes `docs/studio/events/CORE_REVIEW_2.md` asks for before a blind playtest. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RailFrontierGame} from '../src/application/game.js';
import {classCap} from '../src/content/director.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import type {EventTypeId} from '../src/domain/events.js';
import type {GameState} from '../src/domain/model.js';
import type {Commitment} from '../src/simulation/director.js';
import {eventImpact} from '../src/simulation/event-plans.js';
import {admitted,commitIncident,committedWeather,interrupts,lineTakings,riskInput,roundedTakings,waitingCards} from '../src/simulation/events.js';
import {closedEdges} from '../src/simulation/modifiers.js';
import {riskCandidates,type EdgeSite,type RiskInput} from '../src/simulation/risk.js';
import {DAY,runDays} from './bank-fixture.js';
import {mayPrintFigure,SET_BY_THE_GAME,VERIFIED_PREDICTIONS} from './figure-rule.js';
import {builtOpening} from './net-fixture.js';

const world=builtOpening('norway');world.startTrain();
const base=runDays(structuredClone(world.snapshot()) as GameState,40);
const copy=(difficulty:GameState['operations']['events']['difficulty']='gentle'):GameState=>{const state=structuredClone(base) as GameState;state.operations.events.difficulty=difficulty;return state;};
const today=(state:GameState)=>Math.floor(state.tick/DAY),takings=(state:GameState)=>Object.values(state.operations.trainServices).reduce((sum,service)=>sum+service.revenue,0);
const place=(state:GameState,type:EventTypeId,over:Partial<Commitment>={})=>commitIncident(state,{type,category:type==='brokenrail'?'machine':'nature',class:1,siteId:riskInput(state).edges.filter(edge=>edge.exposure.forest>=.5)[0]!.siteId,lineId:state.routes[0]!.id,warnedDay:today(state),onsetDay:today(state)+2,band:'likely',strikeU:0,magnitudeU:.5,riskU:.99,impact:.05,closure:true,first:false,...over});

test('fix 1: a predicted money figure may be printed only once it has been shown to predict',()=>{
  const sample=(count:number,off:number,share:number)=>Array.from({length:count},(_,index)=>({predicted:index<count*share?100:100*(1+off*3),measured:100}));
  assert.equal(mayPrintFigure(sample(40,0,1),'exact'),true);assert.equal(mayPrintFigure(sample(29,0,1),'exact'),false,'fewer than 30 events prove nothing');
  assert.equal(mayPrintFigure(Array.from({length:40},()=>({predicted:114,measured:100})),'exact'),true);assert.equal(mayPrintFigure(Array.from({length:40},()=>({predicted:120,measured:100})),'exact'),false);
  assert.equal(mayPrintFigure(Array.from({length:40},()=>({predicted:128,measured:100})),'about'),true);assert.equal(mayPrintFigure(Array.from({length:40},()=>({predicted:140,measured:100})),'about'),false);
  assert.equal(mayPrintFigure(sample(40,1,.85),'exact'),false);assert.equal(mayPrintFigure(sample(40,1,.9),'exact'),true);assert.equal(mayPrintFigure(sample(40,1,.75),'about'),false);assert.equal(mayPrintFigure(sample(40,1,.8),'about'),true);
  // Every placeholder of every text is either set by the game or a verified prediction. Lost revenue is neither.
  const texts=readFileSync(new URL('../docs/studio/events/TEXTS.md',import.meta.url),'utf8'),used=new Set([...texts.matchAll(/\{([A-Za-z]+)\}/g)].map(match=>match[1]!));
  assert.ok(used.size>20);assert.equal(used.has('lost'),false);assert.deepEqual(Object.keys(VERIFIED_PREDICTIONS),[]);
  for(const name of used)assert.ok(SET_BY_THE_GAME.includes(name)||name in VERIFIED_PREDICTIONS,`{${name}} is neither set by the game nor a verified prediction`);
});
test('fix 1: the card gets the line\'s past daily takings, and the chronicle no revenue at all',()=>{
  const state=copy(),route=state.routes[0]!.id,known=lineTakings(state,route);
  assert.ok(known!==null&&known>0,'after 30 days the takings of the line are known');
  assert.equal(lineTakings(structuredClone(world.snapshot()) as GameState,route),null,'before that nothing is stated');
  assert.deepEqual([1_234,98_765,1_449_999,7,0].map(roundedTakings),[1_200,99_000,1_400_000,7,0]);
  const record=place(state,'tree');assert.equal(record.data.takings,roundedTakings(known!));assert.ok(record.data.siteRevenue!>0,'the plans count a closure in what the line really took');
  runDays(state,5);const entry=state.operations.events.chronicle[0]!;assert.equal(entry.revenueLost,0);assert.equal(entry.alternativeEstimate,null);assert.deepEqual(Object.keys(entry.params).sort(),['cost','days','places','site']);
});
test('fix 2: a minor warning that is merely possible goes to the weather strip and stops nothing; a likely one gets its card',()=>{
  assert.equal(interrupts({class:1,band:'possible'}),false);assert.equal(interrupts({class:1,band:'likely'}),true);assert.equal(interrupts({class:2,band:'possible'}),true);
  const quiet=copy(),possible=place(quiet,'tree',{band:'possible',onsetDay:today(quiet)+3});
  assert.deepEqual(waitingCards(quiet),[]);assert.deepEqual(committedWeather(quiet).map(item=>[item.eventId,item.card,item.band]),[[possible.id,false,'possible']]);
  const game=new RailFrontierGame(quiet,campaignContentRegistry.resolve(quiet).worldGenerator.generate(quiet.world),{initialSpeed:8});
  assert.equal(game.awaitingCard,false);assert.ok(game.advance(1).steps>0,'the game runs on');
  // It can still strike, and it can still be answered from the strip.
  assert.equal(game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command:{type:'prepareEvent',eventId:possible.id,actionId:'caution'}}).ok,true);
  const loud=copy(),likely=place(loud,'tree',{band:'likely'});assert.deepEqual(waitingCards(loud).map(item=>item.id),[likely.id]);assert.equal(committedWeather(loud)[0]!.card,true);
});
const site=(index:number,line:number,over:Partial<EdgeSite>={}):EdgeSite=>({siteId:`edge:${index}`,lineId:`route:${line}`,lengthM:400,exposure:{forest:1.2,drift:0,flood:0,fire:0},measure:{forest:1,drift:1,flood:1,fire:1},standingDays:400,condition:1,sparse:false,share:.25,sparks:true,siteCost:7_000_000,enginePrice:12_000_000,gang:{days:8,byWorks:false,costFactor:1.5},passengerShare:1,orderLoss:{forest:.2,fire:.05},...over});
const trains=(count:number)=>Array.from({length:count},(_,index)=>({siteId:`train:${index+1}`,lineId:`route:${index%4+1}`,condition:1,share:.25,enginePrice:12_000_000,gang:site(1,1).gang,reliefDays:null,fetchDays:3,passengerShare:1}));
const input=(over:Partial<RiskInput>={}):RiskInput=>({day:400,difficulty:'normal',first:false,weather:{seed:140919,campaignId:'norwegian-fjords',daysPerYear:360},edges:Array.from({length:12},(_,index)=>site(index+1,index%4+1)),trains:trains(10),seed:77,p30:40_000_000,liquid:240_000_000,dayRevenue:2_000_000,maxPlaces:6,...over});
test('fix 2: one weather event covers the places it reaches, priced as one and admitted as one',()=>{
  let day=300;for(;day<1500;day++)if(riskCandidates(input({day})).some(item=>item.type==='tree'))break;
  const storm=riskCandidates(input({day})).filter(item=>item.type==='tree');
  assert.equal(storm.length,1,'one event of a type, not one per stretch');const candidate=storm[0]!;
  assert.ok(candidate.sites&&candidate.sites.length>1&&candidate.sites.length<=6);assert.equal(candidate.sites![0],candidate.siteId);assert.equal(new Set(candidate.sites).size,candidate.sites!.length);
  assert.equal(candidate.context!.places,candidate.sites!.length);assert.equal(candidate.context!.siteCost,candidate.sites!.length*7_000_000);
  assert.equal(candidate.impactMin,eventImpact(candidate.context!));assert.ok(candidate.impactMin>=.03&&candidate.impactMin<=classCap('normal',1));
  // The stage decides how many: three on a small company, ten on a large one, and never more than fit the class.
  const places=(maxPlaces:number,p30=40_000_000)=>riskCandidates(input({day,maxPlaces,p30,liquid:p30*6,dayRevenue:p30/20})).find(item=>item.type==='tree')?.sites?.length??1;
  assert.ok(places(3)<=3);assert.ok(places(10,150_000_000)>places(3,150_000_000));
  // A single stretch of a medium company is upkeep; several in one storm are an event. No fee grew with the company.
  assert.equal(riskCandidates(input({day,maxPlaces:1,edges:[site(1,4,{share:.1})]})).filter(item=>item.type==='tree').length,0);
  // Places that were hit or warned lately rest, and the storm passes them over.
  const rested=riskCandidates(input({day,resting:new Set(candidate.sites)})).find(item=>item.type==='tree');assert.ok(!rested||rested.sites!.every(place=>!candidate.sites!.includes(place)));
  // In the game every place of the card is shut and every place rests afterwards.
  const state=copy('normal'),forest=riskInput(state).edges.filter(edge=>edge.exposure.forest>=.5).slice(0,3).map(edge=>edge.siteId),record=place(state,'tree',{siteId:forest[0]!,sites:forest,riskU:.99,magnitudeU:.9});
  assert.deepEqual(record.siteIds,forest);runDays(state,2);
  const keep=state.operations.events.records[0]!;if(closedEdges(state).size>0)assert.deepEqual([...closedEdges(state)].sort(),[...forest].sort());
  assert.deepEqual(keep.siteIds,forest);runDays(state,4);for(const edgeId of forest)assert.equal(state.operations.events.director.siteDay[edgeId],record.onsetDay);
});
test('fix 3: paired runs on the first Norwegian line: no minor event truly costs more than twice the cap of its class',()=>{
  // The same company on the same day with and without the event; what it took from the warning to ten days after the end.
  // Only events the director would admit at this place are run; one that does not fit its class there does not happen.
  let measured=0;
  for(const difficulty of ['gentle','normal'] as const)for(const type of ['tree','grassfire','snowdrift','brokenrail'] as const)for(const magnitudeU of [.05,.5,.95])for(const riskU of [.99,.01]) {
    const state=copy(difficulty),cap=classCap(difficulty,1),siteId=riskInput(state).edges.filter(edge=>edge.exposure.forest>=.5)[0]!.siteId;
    if(type==='brokenrail'&&riskU<.5||!admitted(state,{type,siteId,class:1,band:'likely',magnitudeU}))continue;
    const twin=structuredClone(state) as GameState;twin.operations.events.difficulty='off';
    const before=takings(state),record=place(state,type,{magnitudeU,riskU}),p30=record.p30;
    assert.ok(record.plannedImpact<=cap+1e-9,`${type}: admitted at ${record.plannedImpact}, above its cap`);
    let days=0;while((state.operations.events.records.some(item=>item.id===record.id)||days<3)&&days<40){runDays(state,1);days++;}
    runDays(state,10);runDays(twin,days+10);
    // A delayed train's fares arrive in one lump, so the difference is averaged over the following 30 days.
    let sum=0;for(let sample=0;sample<30;sample++){runDays(state,1);runDays(twin,1);sum+=takings(twin)-takings(state);}void before;
    const entry=state.operations.events.chronicle.find(item=>item.id===record.id)!,lost=Math.max(0,sum/30),trueCost=(entry.costBooked+lost)/p30;
    assert.equal(entry.struck,true);assert.ok(trueCost<=2*cap,`${difficulty} ${type} magnitude ${magnitudeU} risk ${riskU}: booked ${entry.costBooked}, revenue lost ${lost}, together ${trueCost.toFixed(3)} P30 against twice the cap of ${cap}`);
    measured++;
  }
  assert.ok(measured>=4,`only ${measured} events were admitted on this line`);
});
