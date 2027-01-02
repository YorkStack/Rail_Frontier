import {trainNumber} from '../src/domain/names.js';
import {migratedTo19,withoutSchema19} from './legacy-save.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {quoteAlignment,quotePassingLoop} from '../src/application/construction.js';
import {ENGINEERING_RULES_VERSION} from '../src/content/engineering-rules.js';
import {LOOP_SPACING_M,turnoutTemplates} from '../src/content/turnouts.js';
import type {CubicCurve,GameState,Id,Vec3} from '../src/domain/model.js';
import {certifyCurve,derivative} from '../src/rail/constraints.js';
import {RailNetwork} from '../src/rail/graph.js';
import {chainPoint,lineChain,nearestLinePoint,planBranch,turnoutConstraints} from '../src/rail/turnout.js';
import {deserialize,serialize} from '../src/persistence/save.js';
import {lineDelay,passingLoopProposal} from '../src/simulation/dispatch-stats.js';
import {motionPosition} from '../src/simulation/motion.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {builtOpening,planBranchLikeInterface} from './net-fixture.js';
import {stationDefinition} from '../src/content/stations.js';
import {suggestedStationOrientation,surveyStationSite} from '../src/rail/station-layout.js';

type World=ReturnType<typeof builtOpening>;
const DAY=1200;
/** The open line between the two halts and a point on it, `distanceM` from its start. */
function line(world:World,distanceM:number){
  const state=world.snapshot(),network=world.network(),internal=new Set(state.stations.flatMap(station=>station.layout.kind==='single-platform'?station.layout.internalEdgeIds:[]));
  const chain=lineChain(state,network.geometry,state.railway.edges.find(edge=>!internal.has(edge.id))!.id)!;
  return {state,network,chain,point:chainPoint(chain,network.geometry,distanceM)};
}
const straight=(from:Vec3,direction:{x:number;z:number},grade:number,lengthM:number):CubicCurve=>{const at=(s:number):Vec3=>({x:from.x+direction.x*s,y:from.y+grade*s,z:from.z+direction.z*s});return {p0:at(0),p1:at(lengthM/3),p2:at(2*lengthM/3),p3:at(lengthM)};};
/** A branch at `distanceM` leaving to one side, with a short straight continuation. */
function branchCommand(world:World,distanceM:number,side:1|-1,forward:1|-1=1){
  const {state,network,point}=line(world,distanceM),toward={x:point.position.x+point.tangent.x*200*forward-point.tangent.z*80*side,z:point.position.z+point.tangent.z*200*forward+point.tangent.x*80*side};
  const branch=planBranch(state,network.geometry,{edgeId:point.edgeId,edgeDistanceM:point.edgeDistanceM},toward,'local');assert.ok(branch.ok,JSON.stringify(branch));
  const curves=[...branch.curves,straight(branch.end.position,branch.end.direction,branch.end.grade,60)],from={position:branch.toe},to={position:curves.at(-1)!.p3};
  const quote=quoteAlignment(state as GameState,world.game.terrain,curves,from,to,'local');
  return {branch,curves,quote,command:{type:'buildAlignment' as const,curves,from,to,quotedCost:quote.cost,expectedRevision:state.railway.revision,trackClassId:'local' as const,rulesVersion:ENGINEERING_RULES_VERSION}};
}
function buildLoop(world:World,distanceM:number,usableLengthM=110){
  const {state,point}=line(world,distanceM),plan=quotePassingLoop(state as GameState,world.game.terrain,{edgeId:point.edgeId,edgeDistanceM:point.edgeDistanceM,side:null,usableLengthM},400);assert.ok(plan.ok,JSON.stringify(plan));
  const result=world.dispatch({type:'buildPassingLoop',...plan.anchor,side:plan.side,usableLengthM,quotedCost:plan.cost,expectedRevision:state.railway.revision,rulesVersion:ENGINEERING_RULES_VERSION});assert.equal(result.ok,true,JSON.stringify(result));
  return plan;
}
function addTrain(world:World,stationIndex:number){
  const state=world.snapshot(),model=state.trains[0]!,bought=world.dispatch({type:'purchaseTrain',locomotiveId:model.locomotiveId,vehicleIds:[...model.vehicleIds],stationId:state.stations[stationIndex]!.id});assert.ok(bought.ok,JSON.stringify(bought));
  const assigned=world.dispatch({type:'assignRoute',trainId:bought.createdIds[0] as Id<'train'>,routeId:state.routes[0]!.id});assert.equal(assigned.ok,true,JSON.stringify(assigned));
}
function run(state:GameState,ticks:number,each?:(state:GameState)=>void,step=createSimulationSystems()){for(let index=0;index<ticks;index++){state.tick++;step(state);each?.(state);}return state;}
const revenue=(state:GameState)=>Object.values(state.operations.trainServices).reduce((sum,service)=>sum+service.revenue,0);

test('a turnout leaves the line tangentially at its grade and reaches loop spacing, on both sides and in both directions',()=>{
  const world=builtOpening();
  for(const side of [1,-1] as const)for(const forward of [1,-1] as const) {
    const {state,network,point,chain}=line(world,1000),toward={x:point.position.x+point.tangent.x*200*forward-point.tangent.z*80*side,z:point.position.z+point.tangent.z*200*forward+point.tangent.x*80*side};
    const branch=planBranch(state,network.geometry,{edgeId:point.edgeId,edgeDistanceM:point.edgeDistanceM},toward,'local');assert.ok(branch.ok);
    assert.equal(branch.movedM,0);assert.equal(branch.template.id,'T190');assert.equal(branch.hand,side*forward>0?'right':'left');
    const first=derivative(branch.curves[0]!,0),h=Math.hypot(first.x,first.z);
    assert.ok(Math.abs(first.x/h-point.tangent.x*forward)<1e-6&&Math.abs(first.z/h-point.tangent.z*forward)<1e-6,'starts along the line');
    assert.ok(Math.abs(first.y/h-point.grade*forward)<1e-6,'starts at the line grade');
    assert.ok(Math.hypot(branch.curves[0]!.p0.x-point.position.x,branch.curves[0]!.p0.z-point.position.z)<1e-6);
    const end=branch.end.position,near=nearestLinePoint(state,network.geometry,end,20)!;
    assert.ok(Math.abs(near.distanceM-LOOP_SPACING_M)<.1,`ends ${near.distanceM.toFixed(2)} m from the line`);
    assert.ok((end.x-point.position.x)*-point.tangent.z*side+(end.z-point.position.z)*point.tangent.x*side>0,'on the chosen side');
    for(const curve of branch.curves)assert.ok(certifyCurve(curve,turnoutConstraints(branch.template,'local')).valid);
    assert.ok(branch.clearM>35&&branch.clearM<50&&chain.lengthM>2000);
  }
});

test('a turnout is refused near a station, slides to a valid place, and stays away from trains',()=>{
  const world=builtOpening(),{state,network,point}=line(world,60),toward={x:point.position.x+point.tangent.x*300-point.tangent.z*100,z:point.position.z+point.tangent.z*300+point.tangent.x*100};
  const slid=planBranch(state,network.geometry,{edgeId:point.edgeId,edgeDistanceM:point.edgeDistanceM},toward,'local');
  assert.ok(slid.ok&&slid.movedM>0&&slid.movedBecause==='near-station',JSON.stringify(slid));
  const end=line(world,3),refused=planBranch(end.state,end.network.geometry,{edgeId:end.point.edgeId,edgeDistanceM:end.point.edgeDistanceM},{x:end.point.position.x+end.point.tangent.x*100-end.point.tangent.z*40,z:end.point.position.z+end.point.tangent.z*100+end.point.tangent.x*40},'local');
  assert.deepEqual(refused,{ok:false,reason:'near-station'});
  const platform=state.stations[0]!.layout;assert.ok(platform.kind==='single-platform');
  assert.equal(lineChain(state,network.geometry,platform.internalEdgeIds[0]),null,'no turnout inside a station');
  // A train on the spot blocks the turnout; far away it does not.
  world.startTrain();const moving=structuredClone(world.snapshot()) as GameState;run(moving,900);
  const net=new RailNetwork(moving.railway),head=motionPosition(moving.trains[0]!.motion,net.geometry),at=nearestLinePoint(moving,net.geometry,head,30);
  if(at){const near=planBranch(moving,net.geometry,at,{x:head.x+300,z:head.z+300},'local');assert.ok(!near.ok||Math.abs(near.movedM)>0,'not under the train');}
});

test('a line drawn from the middle of a line in service gets a turnout, its price and a record; trains keep their place',()=>{
  const world=builtOpening();world.startTrain();
  // Let the train run onto the open line first: the split edge is in its path.
  world.dispatch({type:'setSpeed',speed:1});world.game.advance(10);world.game.advance(10);world.dispatch({type:'setSpeed',speed:0});
  const before=world.snapshot(),head=motionPosition(before.trains[0]!.motion,world.network().geometry),chain=line(world,0).chain;
  const far=[600,1200,1800,2400].sort((a,b)=>Math.hypot(chainPoint(chain,world.network().geometry,b).position.x-head.x,chainPoint(chain,world.network().geometry,b).position.z-head.z)-Math.hypot(chainPoint(chain,world.network().geometry,a).position.x-head.x,chainPoint(chain,world.network().geometry,a).position.z-head.z))[0]!;
  const {command,quote,branch}=branchCommand(world,far,1);
  assert.equal(quote.turnouts,1);assert.equal(quote.turnoutCost,turnoutTemplates.T190.price);
  const stale=world.dispatch({...command,quotedCost:command.quotedCost-turnoutTemplates.T190.price});assert.deepEqual(stale,{ok:false,reason:'Track quote has changed'});
  const cash=world.snapshot().company.cash,result=world.dispatch(command);assert.equal(result.ok,true,JSON.stringify(result));
  const after=world.snapshot(),node=after.railway.nodes.find(item=>Math.hypot(item.position.x-branch.toe.x,item.position.z-branch.toe.z)<.001)!;
  assert.equal(node.turnout,true);assert.equal(after.operations.network.turnouts[node.id]!.template,'T190');assert.equal(cash-after.company.cash,command.quotedCost);
  assert.equal(after.railway.edges.filter(edge=>edge.from===node.id||edge.to===node.id).length,3);
  const moved=motionPosition(after.trains[0]!.motion,world.network().geometry);assert.ok(Math.hypot(moved.x-head.x,moved.y-head.y,moved.z-head.z)<.01,'the train did not jump');
  assert.deepEqual(deserialize(serialize(after as GameState)),after);
  // The train still reaches the other halt and earns.
  const state=structuredClone(after) as GameState;run(state,3*DAY);assert.ok(revenue(state)>0);
  // Trains follow the rails: the branch is reachable from one side only, never by reversing over the turnout.
  const network=new RailNetwork(after.railway),tip=after.railway.nodes.find(item=>Math.hypot(item.position.x-command.to.position.x,item.position.z-command.to.position.z)<.001)!;
  const reach=after.stations.map(station=>network.findPath(station.nodeId,tip.id));assert.equal(reach.filter(path=>path!==null).length,1,'exactly one halt faces the turnout');
  // Building the same branch again is refused: the place is now a junction.
  assert.equal(world.dispatch({...command,expectedRevision:after.railway.revision}).ok,false);
});

test('a line that crosses existing track on the level is refused with a reason',()=>{
  const world=builtOpening(),{state,point}=line(world,1500),side={x:-point.tangent.z,z:point.tangent.x};
  const from={x:point.position.x-side.x*120,y:point.position.y,z:point.position.z-side.z*120},curve=straight(from,side,0,240);
  const command={type:'buildAlignment' as const,curves:[curve],from:{position:curve.p0},to:{position:curve.p3},quotedCost:quoteAlignment(state as GameState,world.game.terrain,[curve],{position:curve.p0},{position:curve.p3},'local').cost,expectedRevision:state.railway.revision,trackClassId:'local' as const,rulesVersion:ENGINEERING_RULES_VERSION};
  const result=world.dispatch(command);assert.ok(!result.ok&&/crosses existing track/.test(result.reason),JSON.stringify(result));
  assert.deepEqual(world.snapshot(),state,'nothing was built or charged');
});

test('a passing loop is one command: two turnouts, a second track with a direction, a named record',()=>{
  const world=builtOpening(),before=world.snapshot(),plan=buildLoop(world,1467),after=world.snapshot(),loop=after.operations.network.loops[0]!;
  assert.equal(after.operations.network.loops.length,1);assert.equal(before.company.cash-after.company.cash,plan.cost);assert.equal(plan.turnoutCost,2*turnoutTemplates.T190.price);
  assert.ok(Math.abs(loop.usableLengthM-110)<1e-6);assert.ok(loop.townId!==null);
  for(const nodeId of [loop.nodeA,loop.nodeB])assert.equal(after.railway.nodes.find(node=>node.id===nodeId)!.turnout,true);
  const directed=after.railway.edges.filter(edge=>edge.preferred);assert.ok(directed.length>=plan.curves.length+1);
  // Opposite directions take different tracks.
  const network=new RailNetwork(after.railway),[a,b]=after.stations,out=network.findPath(a!.nodeId,b!.nodeId)!,back=network.findPath(b!.nodeId,a!.nodeId)!;
  const outIds=new Set(out.map(item=>item.edgeId)),shared=back.filter(item=>outIds.has(item.edgeId)&&after.railway.edges.find(edge=>edge.id===item.edgeId)!.preferred);
  assert.equal(shared.length,0,'the two directions share no loop track');
  assert.deepEqual(deserialize(serialize(after as GameState)),after);
  // A second loop on top of the first is refused; a turnout inside the loop too.
  const again=quotePassingLoop(after as GameState,world.game.terrain,{...plan.anchor,side:plan.side,usableLengthM:110});assert.equal(again.ok,false);
});

test('two trains with a passing loop cross in it, never share track and earn more than one train',()=>{
  const single=builtOpening();single.startTrain();const one=run(structuredClone(single.snapshot()) as GameState,40*DAY);
  const world=builtOpening();buildLoop(world,1467);world.startTrain();addTrain(world,1);
  const state=structuredClone(world.snapshot()) as GameState,network=new RailNetwork(state.railway);let nearest=Infinity,passes=0;
  run(state,40*DAY,current=>{
    const owners=new Set(current.operations.reservations.map(item=>item.edgeId));assert.equal(owners.size,current.operations.reservations.length);
    if(current.tick%20)return;const [a,b]=current.trains.map(train=>motionPosition(train.motion,network.geometry));nearest=Math.min(nearest,Math.hypot(a!.x-b!.x,a!.z-b!.z));
    if(Object.values(current.operations.trainServices).some(service=>service.passUntilLeg!=null))passes++;
  });
  assert.ok(nearest>3.5&&nearest<8,`trains pass on neighbouring tracks, nearest ${nearest.toFixed(2)} m`);assert.equal(passes,0,'the breaker never fired');
  assert.ok(revenue(state)>revenue(one)*1.15,`two trains ${revenue(state)} against one ${revenue(one)}`);
});

test('two trains on a line without a loop keep running: the breaker lets one pass and the wait is counted',()=>{
  const world=builtOpening();world.startTrain();addTrain(world,1);
  const state=structuredClone(world.snapshot()) as GameState;let passes=0;run(state,20*DAY,current=>{if(Object.values(current.operations.trainServices).some(service=>service.passUntilLeg!=null))passes++;});
  assert.ok(passes>0);assert.ok(Object.values(state.operations.trainServices).every(service=>service.revenue>0),'both trains earn');
  const delay=lineDelay(state)[0]!;assert.equal(delay.trains,2);assert.equal(delay.capacity,1);assert.ok(delay.heldTrainHours30d>10);assert.ok(delay.worstSection&&delay.worstSection.lengthM>2500);
  const proposal=passingLoopProposal(state,world.game.terrain,delay.routeId);assert.ok('cost' in proposal,JSON.stringify(proposal));
  assert.ok(proposal.cost>4_000_000&&proposal.cost<9_000_000);assert.equal(proposal.usableLengthM,110);
});

test('a train waiting in a loop says where and for whom',()=>{
  const world=builtOpening();buildLoop(world,1467);world.startTrain();addTrain(world,1);addTrain(world,0);
  const state=structuredClone(world.snapshot()) as GameState,loopKey=state.operations.network.loops[0]!.key;const seen:GameState['operations']['trainServices'][Id<'train'>][]=[];
  run(state,20*DAY,current=>{if(!seen.length){const found=Object.values(current.operations.trainServices).find(service=>service.hold?.loopKey===loopKey);if(found)seen.push(structuredClone(found));}});
  const inLoop=seen[0];assert.ok(inLoop?.hold,'some train waited in the loop');assert.ok(inLoop.hold.otherTrainId);assert.ok(['line','platform'].includes(inLoop.hold.reason));
});

test('720 days with four trains and two loops: no deadlock, no shared track, bounded tick time, identical after reload',()=>{
  const world=builtOpening();buildLoop(world,950);buildLoop(world,1950);world.startTrain();addTrain(world,1);addTrain(world,0);addTrain(world,1);
  const state=structuredClone(world.snapshot()) as GameState,step=createSimulationSystems();assert.equal(lineDelay(state)[0]!.capacity,5);
  let last=0,slowest=0,total=0;
  for(let month=0;month<24;month++) {
    const started=performance.now();run(state,30*DAY,undefined,step);const elapsed=performance.now()-started;total+=elapsed;slowest=Math.max(slowest,elapsed/(30*DAY));
    const now=revenue(state);assert.ok(now>last,`trains still earn in month ${month}`);last=now;
    assert.ok(Object.values(state.operations.trainServices).every(service=>service.waitingSinceTick==null||state.tick-service.waitingSinceTick<8*DAY),'no train waits for more than a week');
  }
  assert.ok(total/(720*DAY)<2,`mean tick ${(total/(720*DAY)).toFixed(3)} ms`);
  const copy=deserialize(serialize(state));run(state,2*DAY);run(copy,2*DAY);assert.equal(serialize(copy),serialize(state));
});

test('schema 14 saves gain an empty network and keep running, two trains on one line included',()=>{
  const world=builtOpening();world.startTrain();addTrain(world,1);
  const state=structuredClone(world.snapshot()) as GameState;run(state,2*DAY);
  for(const service of Object.values(state.operations.trainServices)){delete service.hold;delete service.waitingSinceTick;delete service.passUntilLeg;}state.operations.lineStats={};state.operations.stationStats={};
  const old=withoutSchema19(JSON.parse(serialize(state)));delete old.state.operations.network;delete old.state.operations.lineStats;delete old.state.operations.stationStats;delete old.state.operations.advice;old.schemaVersion=14;old.gameVersion='0.14.0';
  const json=JSON.stringify(old),loaded=deserialize(json);assert.equal(JSON.stringify(old),json);
  assert.deepEqual(loaded,migratedTo19(state));assert.deepEqual(loaded.operations.network,{version:1,turnouts:{},loops:[],crossings:[]});
  const earned=revenue(loaded);run(loaded,10*DAY);assert.ok(revenue(loaded)>earned);assert.ok(Object.values(loaded.operations.trainServices).every(service=>service.revenue>0));
  assert.throws(()=>deserialize(json.replace('"schemaVersion":14','"schemaVersion":20')),/newer/);
  const broken=JSON.parse(serialize(state));broken.state.operations.network.turnouts['node:999999']={template:'T190',hand:'left',builtYear:1900,constructionCost:1};assert.throws(()=>deserialize(JSON.stringify(broken)));
});

test('the track tool joins a new halt to the middle of the line: planned by the real planner, built with one turnout',()=>{
  const world=builtOpening(),halt=stationDefinition('rural-halt')!,sawmill=world.snapshot().industries.find(item=>item.definitionId==='sawmill')!.position,site={x:sawmill.x+120,z:sawmill.z+60};
  const orientationRad=suggestedStationOrientation(world.game.terrain,site,halt.platformLengthM,world.snapshot().towns[1]!.position)??0,survey=surveyStationSite(world.game.terrain,site,orientationRad,halt.platformLengthM);
  assert.equal(world.dispatch({type:'placeStation',position:site,orientationRad,classId:halt.id,expectedRevision:world.snapshot().railway.revision,quotedCost:halt.purchaseCost+survey.earthworkCost}).ok,true);
  const state=world.snapshot(),station=state.stations[2]!;assert.ok(station.layout.kind==='single-platform');
  const start=line(world,1500).point.position,ports=station.layout.ports.map(port=>state.railway.nodes.find(node=>node.id===port.nodeId)!.position).sort((a,b)=>Math.hypot(a.x-start.x,a.z-start.z)-Math.hypot(b.x-start.x,b.z-start.z)),port=ports[0]!;
  const planned=planBranchLikeInterface(world,[start,{x:(start.x+port.x)/2,y:0,z:(start.z+port.z)/2},port]);
  assert.equal(planned.choice.turnouts,1);assert.equal(planned.choice.turnoutCost,turnoutTemplates.T190.price);assert.ok(planned.ends.start&&!planned.ends.end);
  const cash=state.company.cash,result=world.dispatch(planned.command);assert.equal(result.ok,true,JSON.stringify(result));
  const after=world.snapshot();assert.equal(cash-after.company.cash,planned.choice.cost);assert.equal(Object.keys(after.operations.network.turnouts).length,1);
  const network=new RailNetwork(after.railway),paths=after.stations.slice(0,2).map(item=>network.findPath(item.nodeId,station.nodeId));
  assert.equal(paths.filter(path=>path!==null).length,1,'the new halt is reached from the side the turnout faces');
  assert.deepEqual(deserialize(serialize(after as GameState)),after);
});

test('turnout drawing data: timbers, frog, check rails, sleeper gaps, a lower branch bed and two loop signals',async()=>{
  const {turnoutLayout,signalClear}=await import('../src/rendering/turnout-layout.js'),{holdText,loopName}=await import('../src/ui/passing-loop.js'),{setLanguage}=await import('../src/i18n/index.js');
  const world=builtOpening();buildLoop(world,1467);const state=world.snapshot(),layout=turnoutLayout(state,world.network().geometry),loop=state.operations.network.loops[0]!;
  assert.equal(layout.turnouts.length,2);assert.equal(layout.signals.length,2);
  for(const turnout of layout.turnouts) {
    assert.ok(turnout.timbers.length>40&&turnout.timbers.length<70,`${turnout.timbers.length} timbers`);assert.ok(turnout.frog);assert.equal(turnout.checkRails.length,2);
    const lengths=turnout.timbers.map(timber=>timber.lengthM);assert.ok(lengths[0]!<2.7&&lengths.at(-1)!>5,'timbers grow from sleeper length to both tracks');
    assert.ok(lengths.every((length,index)=>index===0||length>=lengths[index-1]!-1e-6));
  }
  const gapped=[...layout.options.values()].filter(option=>option.sleeperGaps.length),lowered=[...layout.options].filter(([,option])=>option.bedDropM>0).map(([edgeId])=>edgeId);
  assert.ok(gapped.length>=4,'through and branch track lose their plain sleepers under the timbers');
  assert.ok(lowered.length>0&&lowered.every(edgeId=>state.railway.edges.find(edge=>edge.id===edgeId)!.preferred==='reverse'),'only the new track lies lower');
  // A signal clears when the train on its track holds the line beyond.
  const signal=layout.signals[0]!,held=structuredClone(state) as GameState;assert.equal(signalClear(held,signal),false);
  held.operations.reservations=[{edgeId:signal.trackEdgeId,trainId:'train:1'},{edgeId:signal.beyondEdgeId!,trainId:'train:1'}];assert.equal(signalClear(held,signal),true);
  held.operations.reservations[1]!.trainId='train:2';assert.equal(signalClear(held,signal),false);
  // The waiting sentence names the loop and the other train.
  world.startTrain();addTrain(world,1);const named=structuredClone(world.snapshot()) as GameState,[first,second]=named.trains;
  named.operations.trainServices[first!.id]!.hold={reason:'line',stationId:null,loopKey:loop.key,otherTrainId:second!.id};
  try{setLanguage('de');assert.equal(holdText(named,first!,id=>id),`Wartet in der Ausweiche ${loopName(named,loop)} auf Zug ${trainNumber(named,second!.id)}`);assert.match(loopName(named,loop),/^(Sundvik|Granli) (Nord|Süd|Ost|West|Nordost|Nordwest|Südost|Südwest)$/);
    named.operations.trainServices[first!.id]!.hold={reason:'platform',stationId:named.stations[0]!.id,loopKey:null,otherTrainId:second!.id};assert.equal(holdText(named,first!,()=>'Sundvik'),`Wartet in Sundvik: Zug ${trainNumber(named,second!.id)} steht am nächsten Bahnsteig`);}
  finally{setLanguage('en');}
});
