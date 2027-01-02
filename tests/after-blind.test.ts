/** What the first blind playtests (playtest/blind1) found, each as a check that fails on the old behaviour. */
import assert from 'node:assert/strict';
import test from 'node:test';
import {ENGINEERING_RULES_VERSION} from '../src/content/engineering-rules.js';
import {stationDefinition} from '../src/content/stations.js';
import {trackClasses} from '../src/content/track-classes.js';
import type {GameState,Id,Vec3} from '../src/domain/model.js';
import {stationTownOrdinal} from '../src/domain/names.js';
import {RailNetwork} from '../src/rail/graph.js';
import {diagnoseRouteFailure} from '../src/rail/sketch-diagnostics.js';
import {stationHasExternalConnection,surveyStationSite} from '../src/rail/station-layout.js';
import {chainPoint,lineChain} from '../src/rail/turnout.js';
import {advise,ESTIMATE_BAND,estimateBand} from '../src/simulation/advisor.js';
import {currentYear} from '../src/simulation/calendar.js';
import {industryCoverage} from '../src/simulation/coverage.js';
import {arcPath,bestBranch,branchCandidate,suggestBranches,walk} from '../src/ui/branch-suggest.js';
import {companyEvents,companySummary,eventMark,nextOffers,yearReport,yearReports} from '../src/ui/company-events.js';
import {hasEarned,nextStep} from '../src/ui/next-step.js';
import {quickServicePlan,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {runDays} from './bank-fixture.js';
import {firstNetwork} from './first-network-fixture.js';
import {builtOpening} from './net-fixture.js';

const running=(region:'norway'|'rhine'|'tyne'='norway')=>{const world=builtOpening(region);world.startTrain();return world;};

// ---- 1: the next-step line ---------------------------------------------------------------------------------
test('the next-step line shows the first train until it earns, and never comes back after that',()=>{
  const world=running(),fresh=world.snapshot();
  assert.equal(hasEarned(fresh),false);assert.equal(nextStep(fresh)?.action,'watch');
  const earned=runDays(structuredClone(fresh) as GameState,12);assert.equal(hasEarned(earned),true);assert.equal(nextStep(earned),null);
  // A pair of stations without a through train, as after the third town is joined: the old line said
  // "your line is finished, it lacks a train" for two game years while trains ran.
  const unserved=structuredClone(earned);for(const train of unserved.trains)train.routeId=null;
  assert.notEqual(quickServicePlan(unserved).kind,'served');assert.equal(nextStep(unserved),null);
  // Before any money, a second pair waiting for its train does not hide the train that runs.
  const third=firstNetwork('norway','suggested',2).game,started=quickServicePlan(third.snapshot()) as QuickServiceOffer;assert.equal(started.kind,'ready');
  assert.equal(nextStep(third.snapshot())?.action,'train');
});

// ---- 2: the last goal and the turn of the year ---------------------------------------------------------------
test('the last goal and a new year are events, once each; a loaded company announces nothing',()=>{
  assert.deepEqual(companyEvents({year:1900,completed:4},{year:1900,completed:5},5),[{kind:'all-goals'}]);
  assert.deepEqual(companyEvents({year:1900,completed:5},{year:1900,completed:5},5),[]);
  assert.deepEqual(companyEvents({year:1900,completed:3},{year:1900,completed:4},5),[]);
  // Three years slept through: the last one is reported, and the goals with it.
  assert.deepEqual(companyEvents({year:1900,completed:4},{year:1903,completed:5},5),[{kind:'year-end',year:1902},{kind:'all-goals'}]);
  const state=running().snapshot(),mark=eventMark(state);assert.deepEqual(companyEvents(mark,mark,5),[]);
});
test('a year\'s report adds up the months of that year and nothing else; the summary carries the figures the card shows',()=>{
  const world=running(),state=runDays(structuredClone(world.snapshot()) as GameState,400),first=state.startingYear;
  assert.equal(currentYear(state),first+1);
  const report=yearReport(state,first),months=state.operations.monthlyAccounts.filter(account=>account.month<12);
  assert.ok(report.revenue>0);assert.equal(report.revenue,months.reduce((sum,account)=>sum+account.revenue,0));
  assert.equal(report.result,report.revenue-report.operatingCost);
  assert.equal(report.invested,months.reduce((sum,account)=>sum+account.capitalCost,0));
  const all=yearReports(state);assert.deepEqual(all.map(item=>item.year),[first,first+1]);
  assert.equal(all.reduce((sum,item)=>sum+item.revenue,0),state.operations.monthlyAccounts.reduce((sum,account)=>sum+account.revenue,0));
  const summary=companySummary(state);assert.equal(summary.passengers,state.operations.delivered.passengers);assert.equal(summary.stations,2);assert.equal(summary.trains,1);assert.ok(summary.trackKm>1&&summary.trackKm<10);
  // The third town has no station, and nothing but passengers was carried: both are offered, and another region last.
  const offers=nextOffers(state);assert.deepEqual(offers.map(offer=>offer.kind),['town','freight','region']);
  assert.equal(offers[0]!.kind==='town'&&offers[0]!.name,state.towns[2]!.name);
});

// ---- 3: a station of one's own beside the line ---------------------------------------------------------------
/** A halt 150 m beside the first line, platform along it: the blind player's forest station. */
function besideTheLine(fraction:number){
  const world=builtOpening('norway'),state=world.snapshot(),geometry=world.network().geometry,halt=stationDefinition('rural-halt')!;
  const internal=new Set(state.stations.flatMap(station=>station.layout.kind==='single-platform'?station.layout.internalEdgeIds:[])),edge=state.railway.edges.filter(item=>!internal.has(item.id)).sort((a,b)=>geometry.get(b.id)!.lengthM-geometry.get(a.id)!.lengthM)[0]!;
  const chain=lineChain(state,geometry,edge.id)!,host=chainPoint(chain,geometry,chain.lengthM*fraction),terrain=world.game.terrain;
  const spots=[1,-1].map(side=>({x:host.position.x-host.tangent.z*150*side,z:host.position.z+host.tangent.x*150*side})).sort((a,b)=>Math.abs(terrain.sample(a.x,a.z).elevationM-host.position.y)-Math.abs(terrain.sample(b.x,b.z).elevationM-host.position.y));
  const position=spots[0]!,orientationRad=Math.atan2(host.tangent.z,host.tangent.x),site=surveyStationSite(terrain,position,orientationRad,halt.platformLengthM);
  const built=world.dispatch({type:'placeStation',position,orientationRad,classId:halt.id,expectedRevision:state.railway.revision,quotedCost:halt.purchaseCost+site.earthworkCost});assert.equal(built.ok,true,JSON.stringify(built));
  return world;
}
test('a station without track beside a line is offered a short branch with its turnout and price, and the build command takes it',()=>{
  const world=besideTheLine(.3),state=world.snapshot() as GameState,geometry=world.network().geometry,station=state.stations.at(-1)!;
  assert.equal(stationHasExternalConnection(state,station),false);assert.equal(branchCandidate(state,geometry),station.id);
  const offer=bestBranch(state,world.game.terrain,geometry,trackClasses.local);assert.ok(offer,'no branch offered');
  assert.equal(offer.stationId,station.id);assert.equal(offer.turnouts,1);
  // The blind player was offered 3,810 m with a 661 m tunnel for 2.2 million, and the first line of the game cost about half a million.
  assert.ok(offer.routeLengthM<700,`${offer.routeLengthM} m`);assert.equal(Math.round(offer.tunnelM),0);assert.ok(offer.cost<200_000_00,`costs ${offer.cost/100}`);
  const done=world.dispatch({type:'buildAlignment',curves:offer.curves,from:{position:offer.curves[0]!.p0},to:{position:offer.curves.at(-1)!.p3},quotedCost:offer.cost,expectedRevision:state.railway.revision,trackClassId:'local',rulesVersion:ENGINEERING_RULES_VERSION});
  assert.equal(done.ok,true,JSON.stringify(done));
  const after=world.snapshot(),network=new RailNetwork(after.railway);// A turnout faces one way: the new station reaches at least one of the two old ones without reversing on the line.
  assert.ok(after.stations.slice(0,2).some(station=>network.findPath(after.stations.at(-1)!.nodeId,station.nodeId)),'the new station is not on the network');assert.equal(stationHasExternalConnection(after,after.stations.at(-1)!),true);assert.equal(quickServicePlan(after).kind,'ready');
  assert.equal(branchCandidate(after,network.geometry),null);
});
test('no branch is looked for while every station has track; arc paths end where they are asked to',()=>{
  const world=builtOpening('norway');assert.deepEqual(suggestBranches(world.snapshot(),world.network().geometry,()=>0,{minRadiusM:100}),[]);assert.equal(branchCandidate(world.snapshot(),world.network().geometry),null);
  for(const [to,radius] of [[{x:400,z:150,heading:0},135],[{x:-200,z:300,heading:Math.PI},135],[{x:60,z:40,heading:Math.PI/2},100],[{x:0,z:500,heading:-Math.PI/2},180]] as const){
    const from={x:0,z:0,heading:0},path=arcPath(from,to,radius);assert.ok(path);const end=walk(from,path.parts,radius,40).at(-1)!;
    assert.ok(Math.hypot(end.x-to.x,end.z-to.z)<1,`ends ${end.x},${end.z}`);assert.ok(Math.abs(Math.cos(end.heading)-Math.cos(to.heading))<1e-6&&Math.abs(Math.sin(end.heading)-Math.sin(to.heading))<1e-6);
    assert.ok(path.lengthM>=Math.hypot(to.x,to.z)-1e-6);
  }
});
test('"no buildable route" names a place and a reason a newcomer can act on',()=>{
  const limits={maxGrade:.04,minRadiusM:100},flat=(x:number,z:number,y=0):Vec3=>({x,y,z});
  // The end on a turnout, as the blind player's click on "Weiche bei Granli".
  assert.equal(diagnoseRouteFailure([flat(0,0),flat(300,0)],{},limits,'end')?.kind,'junction');assert.deepEqual(diagnoseRouteFailure([flat(0,0),flat(300,0)],{},limits,'end')?.position,flat(300,0));
  // Out of the platform heading east, the next point 80 m to the side: no bend of 100 m radius gets there.
  const side=diagnoseRouteFailure([flat(0,0),flat(20,80),flat(400,400)],{start:{x:1,z:0}},limits);assert.equal(side?.kind,'start-bend');assert.equal(side?.pointIndex,0);assert.equal(side?.aheadM,150);
  // Arriving square onto a line that runs north-south.
  assert.equal(diagnoseRouteFailure([flat(0,-300),flat(440,-60),flat(500,0)],{start:{x:1,z:0},end:{x:0,z:1}},limits)?.kind,'end-bend');
  // A wide sweep onto the same line is not blamed on the bend.
  assert.notEqual(diagnoseRouteFailure([flat(0,-600),flat(500,-400),flat(500,0)],{start:{x:1,z:0},end:{x:0,z:1}},limits)?.kind,'end-bend');
  // 60 m of height on 500 m of sketch with 4 % allowed.
  const steep=diagnoseRouteFailure([flat(0,0),flat(250,0,10),flat(500,0,60)],{start:{x:1,z:0},end:{x:1,z:0}},limits);assert.equal(steep?.kind,'steep');assert.equal(steep?.heightM,60);assert.equal(steep?.lengthM,500);assert.equal(steep?.pointIndex,2);
  // Nothing plain to name: still a place on the map.
  const unknown=diagnoseRouteFailure([flat(0,0),flat(600,0),flat(700,0),flat(1500,0)],{start:{x:1,z:0},end:{x:1,z:0}},limits);assert.equal(unknown?.kind,'unknown');assert.equal(unknown?.position.x,650);
  assert.equal(diagnoseRouteFailure([flat(0,0)],{},limits),null);
});
test('a town\'s second station gets a number: two signs must not read alike',()=>{
  const world=besideTheLine(.85),state=structuredClone(world.snapshot()) as GameState,[first,,third]=state.stations;third!.townId=first!.townId;
  assert.equal(stationTownOrdinal(state,first!.id),1);assert.equal(stationTownOrdinal(state,third!.id),2);
});

// ---- 9: the adviser against the numbers ------------------------------------------------------------------------
test('"the train is full" is not said after a first trip with a fifth of the seats taken; when it is said, full loads have arrived',()=>{
  const world=running(),state=structuredClone(world.snapshot()) as GameState,coach=(now:Readonly<GameState>)=>advise(now,world.game.terrain,20).find(item=>item.reason.key==='advisor.add-coach');
  const seats=(quickServicePlan(world.snapshot(),state.stations.map(station=>station.id),null,state.stations.map(station=>station.id)) as QuickServiceOffer).seats;
  let first:number|null=null,said:number|null=null;
  for(let day=1;day<=40&&said===null;day++){runDays(state,1);if(first===null&&state.operations.delivered.passengers>0){first=state.operations.delivered.passengers;assert.equal(coach(state),undefined,'advised a coach right after the first arrival');}if(coach(state))said=state.operations.delivered.passengers;}
  assert.ok(first!==null&&first<seats/2,`first arrival brought ${first} of ${seats}`);
  assert.ok(said!==null,'a full line never got the coach tip');assert.ok(said>=first+seats*.9,`said after ${said} passengers, ${seats} seats`);
});
test('a rough line estimate is shown as a span, and the planned line with its station and train lies inside it',()=>{
  assert.deepEqual(estimateBand(846_120_000),{low:470_000_000,high:1_200_000_000});assert.deepEqual(estimateBand(0),{low:0,high:0});
  for(const region of ['rhine','norway'] as const){
    const before=firstNetwork(region,'suggested',1,'one-by-one'),state=before.game.snapshot(),pair=[state.towns[1]!.id,state.towns[2]!.id],tip=advise(state,before.game.terrain,20).find(item=>item.kind==='connect-towns'&&item.action.type==='plan-line'&&pair.every(id=>item.action.type==='plan-line'&&item.action.townIds?.includes(id)));
    assert.ok(tip?.estimated,`${region}: no estimate for the third town`);assert.equal(before.lines.length,1);
    // The fixture has placed the third station already, so the tip is for the line and its train.
    const built=firstNetwork(region,'suggested',2,'one-by-one'),train=(quickServicePlan(built.game.snapshot()) as QuickServiceOffer).cost,actual=Math.round(built.lines[1]!.price*100)+train,band=estimateBand(tip.cost);
    assert.ok(built.lines[1]!.ok);assert.ok(actual>=tip.cost*ESTIMATE_BAND.low&&actual<=tip.cost*ESTIMATE_BAND.high,`${region}: planned ${actual/100}, estimate ${tip.cost/100}, span ${band.low/100}–${band.high/100}`);
  }
});
test('a freight tip names the station its works loads at, and that station is on the train\'s line',()=>{
  let seen=0;
  for(const region of ['rhine','tyne','norway'] as const){
    const world=running(region),state=runDays(structuredClone(world.snapshot()) as GameState,45),covered=industryCoverage(state);
    for(const tip of advise(state,world.game.terrain,40)){
      if(!['advisor.freight-wagon','advisor.freight-wagon.two','advisor.supply-town','advisor.supply-town.one'].includes(tip.reason.key)||tip.action.type!=='extend-train')continue;
      const action=tip.action,train=state.trains.find(item=>item.id===action.trainId)!,route=state.routes.find(item=>item.id===train.routeId)!,works=state.industries.filter(item=>item.definitionId===tip.reason.params.source&&route.stops.includes(covered.get(item.id) as Id<'station'>));
      assert.ok(works.length>0,`${region}: ${tip.reason.key} names ${tip.reason.params.source}, which no stop of the train serves`);
      const station=state.stations.find(item=>item.id===covered.get(works[0]!.id))!;assert.equal(tip.reason.params.sourceStation,state.towns.find(town=>town.id===station.townId)?.name);seen++;
    }
  }
  assert.ok(seen>0,'no freight tip to check in any region');
});
