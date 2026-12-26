import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Id} from '../src/domain/model.js';
import type {OperationsState} from '../src/domain/operations.js';
import {collectTunnelRuns,followLift,headTunnel,nextTunnelViewMode,portalPlane,resolveTunnelViewMode,roundedRemainingM,tunnelsOnPath,vehicleCover,type TunnelEdge} from '../src/rendering/tunnel-cover.js';

type Kind='ground'|'bridge'|'tunnel'|'station';
const edgeId=(n:number)=>`edge:${n}` as Id<'edge'>,nodeId=(n:number)=>`node:${n}` as Id<'node'>;
const edge=(id:number,from:number,to:number):TunnelEdge=>({id:edgeId(id),from:nodeId(from),to:nodeId(to)});
const railway=(spans:Record<number,[number,number,Kind][]>):OperationsState['infrastructure']=>Object.fromEntries(Object.entries(spans).map(([id,list])=>[`edge:${id}`,{spans:list.map(([startM,endM,kind])=>({startM,endM,kind})),constructionCost:0,maintenancePerDay:0,electrified:false,electrificationCost:0,electrificationMaintenancePerDay:0}]));
const length100=()=>100;
// Three edges of 100 m; the middle one is laid the other way round. Tunnel from 60 m to 230 m.
const edges=[edge(1,1,2),edge(2,3,2),edge(3,3,4)],spans=railway({1:[[0,60,'ground'],[60,100,'tunnel']],2:[[0,100,'tunnel']],3:[[0,30,'tunnel'],[30,100,'ground']]});
const path=[{edgeId:edgeId(1),reverse:false},{edgeId:edgeId(2),reverse:true},{edgeId:edgeId(3),reverse:false}];

test('one mountain across several edges is one tunnel with two portals',()=>{
  const runs=collectTunnelRuns(edges,length100,spans);assert.equal(runs.length,1);
  assert.equal(runs[0]!.lengthM,170);assert.deepEqual(runs[0]!.sections.map(section=>[section.edgeId,section.reverse]),[['edge:1',false],['edge:2',true],['edge:3',false]]);
  assert.equal(runs[0]!.portalStart&&runs[0]!.portalEnd,true);
});
test('separate mountains stay separate; bridges and stations are never tunnels',()=>{
  const runs=collectTunnelRuns([edge(1,1,2)],length100,railway({1:[[0,10,'station'],[10,30,'tunnel'],[30,50,'bridge'],[50,70,'tunnel'],[70,100,'ground']]}));
  assert.deepEqual(runs.map(run=>run.lengthM),[20,20]);
  assert.deepEqual(collectTunnelRuns([edge(1,1,2)],length100,railway({1:[[0,100,'bridge']]})),[]);
});
test('an underground junction ends the runs without inventing portals',()=>{
  const all=railway({1:[[50,100,'tunnel']],2:[[0,50,'tunnel']],3:[[0,50,'tunnel']]}),runs=collectTunnelRuns([edge(1,1,2),edge(2,2,3),edge(3,2,4)],length100,all);
  assert.equal(runs.length,3);assert.equal(runs.flatMap(run=>[run.portalStart,run.portalEnd]).filter(Boolean).length,3);
});
test('an underground loop terminates',()=>{
  const runs=collectTunnelRuns([edge(1,1,2),edge(2,2,1)],length100,railway({1:[[0,100,'tunnel']],2:[[0,100,'tunnel']]}));
  assert.equal(runs.length,1);assert.equal(runs[0]!.lengthM,200);
});
test('path chainage follows the running direction in both directions',()=>{
  const runs=collectTunnelRuns(edges,length100,spans),there=tunnelsOnPath(path,length100,runs),back=tunnelsOnPath([...path].reverse().map(leg=>({...leg,reverse:!leg.reverse})),length100,runs);
  assert.deepEqual(there.map(item=>[item.startM,item.endM]),[[60,230]]);assert.deepEqual(back.map(item=>[item.startM,item.endM]),[[70,240]]);
});
test('each vehicle knows whether it is outside, at the portal or underground, and where to be cut',()=>{
  const tunnels=[{startM:60,endM:260,runId:'a'}];
  assert.equal(vehicleCover(tunnels,40,16).state,'open');assert.equal(vehicleCover(tunnels,52,16).state,'open');
  assert.deepEqual(vehicleCover(tunnels,58,16),{state:'portal',runId:'a',cut:{atM:60,inward:1}});
  assert.deepEqual(vehicleCover(tunnels,80,16),{state:'underground',runId:'a',cut:{atM:60,inward:1}});
  assert.deepEqual(vehicleCover(tunnels,160,16),{state:'underground',runId:'a',cut:null});
  assert.deepEqual(vehicleCover(tunnels,262,16),{state:'portal',runId:'a',cut:{atM:260,inward:-1}});
});
test('the cutting plane is positive inside the rock at both portals',()=>{
  const at=(x:number)=>({x,y:0,z:5}),inside=(plane:{x:number;z:number;d:number},x:number)=>plane.x*x+plane.z*5+plane.d;
  const entry=portalPlane(at(60),at(59.5),at(60.5),1),exit=portalPlane(at(260),at(259.5),at(260.5),-1);
  assert.ok(Math.abs(inside(entry,63)-3)<1e-9);assert.ok(inside(entry,55)<0);assert.ok(Math.abs(inside(exit,250)-10)<1e-9);assert.ok(inside(exit,265)<0);
});
test('remaining distance counts from the head and is shown in calm steps',()=>{
  const tunnels=[{startM:60,endM:260,runId:'a'}];
  assert.equal(headTunnel(tunnels,50),null);assert.deepEqual(headTunnel(tunnels,50,30),{runId:'a',inside:false,remainingM:210,lengthM:200});
  assert.equal(headTunnel(tunnels,100)!.remainingM,160);assert.equal(headTunnel(tunnels,260),null);
  assert.deepEqual([421,419,95,3].map(roundedRemainingM),[440,420,100,10]);
});
test('the follow camera rises ahead of the mountain, never dips below its floor and returns',()=>{
  let lift=0;for(let metres=0;metres<200;metres++)lift=followLift(lift,80,0,1);assert.ok(lift>79&&lift<=80);
  assert.equal(followLift(0,80,35,0),35);assert.equal(followLift(20,80,0,0),20);
  for(let metres=0;metres<300;metres++)lift=followLift(lift,-10,-10,1);assert.ok(lift<.01);
});
test('the preference cycles through three modes and tolerates unknown values',()=>{
  assert.deepEqual([nextTunnelViewMode('auto'),nextTunnelViewMode('always'),nextTunnelViewMode('off')],['always','off','auto']);
  assert.equal(resolveTunnelViewMode('x-ray'),'auto');assert.equal(resolveTunnelViewMode(null),'auto');assert.equal(resolveTunnelViewMode('off'),'off');
});
