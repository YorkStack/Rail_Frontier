import {test} from 'node:test';
import assert from 'node:assert/strict';
import {townWorld,doorCatalogue} from './town-fixture.js';
import {planTownBase} from '../src/rendering/town/layout.js';
import type {TownRegion} from '../src/rendering/town/catalogue.js';
import type {GameState} from '../src/domain/model.js';
import type {GridTerrain} from '../src/world/terrain.js';
import type {PathPoint,SettlementPath} from '../src/world/settlement-paths.js';
import {eraWeight,paceOf,trafficMix,trafficModel,trafficModels,tramModels,tramPole} from '../src/world/traffic-catalogue.js';
import {buildDriveGraph,laneOffset,type TrafficStreet} from '../src/world/traffic-network.js';
import {streetHeight,townTrafficInput,trafficRails} from '../src/world/traffic-input.js';
import {CROSSING_STOP_M,TRAFFIC_COUNTS,TRAFFIC_GLOBAL_CAP,drivable,planTownTraffic,tramTowns,type TownTrafficPlan,type TrafficTownInput} from '../src/world/traffic-plan.js';
import {TrafficSim,tableDistance} from '../src/world/traffic-sim.js';

type World={state:GameState;terrain:GridTerrain;paths:SettlementPath[];hubs:Record<string,PathPoint>;obstacles:{x:number;z:number;radiusM:number}[];rails:PathPoint[][];region:TownRegion};
const worlds=new Map<TownRegion,Promise<World>>();
function world(region:TownRegion):Promise<World> {
  let entry=worlds.get(region);
  if(!entry){entry=(async()=>{
    const {state,terrain}=townWorld(region),base=planTownBase(terrain,state,await doorCatalogue(region),region==='arizona');
    return {state,terrain,paths:base.access.paths,hubs:base.access.hubs,obstacles:base.plots.map(plot=>({x:plot.x,z:plot.z,radiusM:plot.footprintRadiusM*plot.scale})),rails:trafficRails(state),region};
  })();worlds.set(region,entry);}
  return entry;
}
const inputFor=(w:World,townIndex:number,year:number,more:Partial<TrafficTownInput>={}):TrafficTownInput=>({...townTrafficInput({state:w.state,paths:w.paths,hubs:w.hubs,obstacles:w.obstacles,southwest:w.region==='arizona',year,density:1,rails:w.rails,groundAt:(x,z)=>w.terrain.sample(x,z).elevationM},w.state.towns[townIndex]!.id)!,...more});
const kinds=(plan:TownTrafficPlan)=>new Set(plan.trips.filter(trip=>!trip.tram).map(trip=>trafficModel(trip.model).kind));
const expected=(plan:TownTrafficPlan)=>plan.trips.filter(trip=>!trip.tram).reduce((sum,trip)=>sum+trip.table.visibleS/trip.table.periodS,0);
const lineGap=(p:PathPoint,points:readonly PathPoint[])=>{let best=Infinity;for(let i=1;i<points.length;i++){const a=points[i-1]!,b=points[i]!,dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/l));best=Math.min(best,Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t));}return best;};

test('street vehicles come and go with the years, and periods blend',()=>{
  const ids=(year:number)=>trafficMix(year).map(entry=>entry.model.id),has=(year:number,kind:string)=>trafficMix(year).some(entry=>entry.model.kind===kind);
  assert.deepEqual(ids(1900).sort(),['street-carriage-1900','street-cart-1900','street-handcart-1900']);
  for(const kind of ['car','bus','lorry','cart'])assert.ok(has(1930,kind),`1930 has a ${kind}`);
  assert.ok(ids(1960).includes('street-bus-1960')&&ids(1960).includes('street-lorry-1960')&&ids(1960).some(id=>id.startsWith('street-car-1960')));
  assert.deepEqual(ids(1995).sort(),['street-bus-1990','street-car-1990-a','street-car-1990-b','street-lorry-1990']);
  for(let year=1890;year<=2010;year++){const mix=trafficMix(year);assert.ok(mix.length>=3&&mix.length<=4,`three or four models in ${year}`);assert.ok(Math.abs(mix.reduce((sum,entry)=>sum+entry.weight,0)-1)<1e-9);}
  // A new period comes in over about ten years, and a few old vehicles stay on the road.
  const car=trafficModel('street-car-1930-a'),cart=trafficModel('street-cart-1900');
  assert.equal(eraWeight(car,1918),0);assert.ok(eraWeight(car,1924)>.3&&eraWeight(car,1924)<.8);assert.equal(eraWeight(car,1935),1);
  assert.ok(eraWeight(cart,1950)>0&&eraWeight(cart,1950)<.3);assert.equal(eraWeight(cart,1970),0);
  for(const item of trafficModels)for(let year=1890;year<2010;year++)assert.ok(eraWeight(item,year)>=0&&eraWeight(item,year)<=1);
  assert.deepEqual([1900,1910,1940,1970,1995].map(year=>tramModels(year)[0]!.id),['tram-horse-1900','tram-electric-1905','tram-1930','tram-1960','tram-1990']);
  assert.equal(tramPole(1900),null);assert.equal(tramPole(1930)!.id,'tram-pole-1905');assert.equal(tramPole(1975)!.id,'tram-pole-1960');
  // Carts go at walking pace and nothing is faster than 30 km/h.
  assert.ok(paceOf(cart,'main',1900,true)<2);
  for(const item of trafficModels)for(const pace of ['main','lane','track','turn','loop'] as const)assert.ok(paceOf(item,pace,1995,true)<=30/3.6+1e-9);
});

test('a town of the top phase gets a tram; from 1930 the largest town does',()=>{
  const towns=[{id:'a',phase:3,population:3200},{id:'b',phase:2,population:1800},{id:'c',phase:1,population:900}];
  assert.deepEqual(tramTowns(towns,1925),[]);assert.deepEqual(tramTowns(towns,1930),['a']);
  assert.deepEqual(tramTowns([...towns,{id:'d',phase:4,population:6200}],1900),['d']);
  assert.deepEqual(tramTowns([{id:'x',phase:1,population:900}],1950),[]);
});

test('the lane offset keeps two vehicles apart and uses the verge in a narrow lane',()=>{
  assert.ok(Math.abs(laneOffset(6,1.7,true)-1.5)<1e-9);
  assert.ok(2*laneOffset(3.4,1.7,false)>=1.7+.3);
  assert.ok(laneOffset(3.4,2.9,false)<laneOffset(3.4,1.7,false));
});

test('the drive graph joins streets at junctions and ends a street at an unmanaged railway',()=>{
  const street=(id:string,role:TrafficStreet['role'],points:PathPoint[]):TrafficStreet=>({id,role,points,width:7,pavementM:1,paved:true});
  const streets=[street('t:main','main',[{x:0,z:0},{x:100,z:0},{x:200,z:0}]),street('t:lane:1','lane',[{x:100,z:60},{x:100,z:0}])],rail=[[{x:150,z:-50},{x:150,z:50}]];
  const open=buildDriveGraph(streets,[],[]);assert.equal(open.edges.length,3);assert.equal(open.nodes.filter(node=>node.edges.length===3).length,1);
  const cut=buildDriveGraph(streets,rail,[]);assert.equal(cut.cuts.length,1);
  for(const edge of cut.edges)for(const p of edge.points)assert.ok(Math.abs(p.x-150)>=8.9,'no stretch reaches the rails');
  assert.equal(cut.nodes.filter(node=>node.cut).length,2);
  const managed=buildDriveGraph(streets,rail,[{key:'x',x:150,z:0}]);assert.equal(managed.cuts.length,0);
  assert.deepEqual(managed.edges.flatMap(edge=>edge.crossings.map(item=>item.key)),['x']);
});

for(const region of ['norway','rhine','tyne','arizona'] as const)test(`${region}: plans are deterministic, keep to the streets and fit the size of the town`,async()=>{
  const w=await world(region);
  for(let index=0;index<w.state.towns.length;index++)for(const year of [1900,1930,1960,1990]){
    const input=inputFor(w,index,year),plan=planTownTraffic(input),again=planTownTraffic(inputFor(w,index,year)),label=`${w.state.towns[index]!.name} ${year}`;
    assert.deepEqual(JSON.parse(JSON.stringify({...plan,graph:null})),JSON.parse(JSON.stringify({...again,graph:null})),`${label}: same plan twice`);
    // Routes use streets, lanes, tracks and the station street only.
    const allowed=new Map(input.paths.filter(drivable).map(path=>[path.id!,path]));
    for(const id of plan.streets){assert.ok(allowed.has(id),`${label}: ${id} is drivable`);assert.ok(!/:door:|:cut$|:step$/.test(id),`${label}: ${id} is no footpath`);}
    for(const route of plan.routes){
      const streets=route.streets.map(id=>allowed.get(id)!);
      for(let i=0;i<route.x.length;i+=3){const p={x:route.x[i]!,z:route.z[i]!};assert.ok(Math.min(...streets.map(street=>lineGap(p,street.points)-street.width/2))<1.2,`${label}: ${route.id} stays on its streets`);}
      for(let i=1;i<route.cum.length;i++)assert.ok(route.cum[i]!>route.cum[i-1]!,`${label}: distances increase`);
    }
    // Counts follow the phase of the town.
    const counts=TRAFFIC_COUNTS[input.phase],usual=expected(plan);
    assert.equal(plan.most,counts.most);assert.ok(plan.most<=20&&plan.parked.length+plan.most+2<=TRAFFIC_GLOBAL_CAP);
    if(plan.trips.length)assert.ok(usual>counts.usual*.55&&usual<counts.usual*1.45+.3,`${label}: about ${counts.usual} vehicles, plan has ${usual.toFixed(1)}`);
    assert.ok(new Set(plan.trips.filter(trip=>!trip.tram).map(trip=>trip.model)).size<=4,`${label}: at most four models`);
    for(const trip of plan.trips)assert.ok(eraWeight(trafficModel(trip.model),year)>0,`${label}: ${trip.model} belongs to the year`);
    // Timetables: time and distance never run backwards.
    for(const trip of plan.trips){const {t,s,periodS}=trip.table;for(let i=1;i<t.length;i++){assert.ok(t[i]!>=t[i-1]!);assert.ok(s[i]!>=s[i-1]!-1e-9);}assert.ok(periodS>20&&trip.offsetS>=0&&trip.offsetS<=periodS);}
    if(year===1900)assert.ok([...kinds(plan)].every(kind=>kind==='cart'||kind==='carriage'||kind==='handcart'),`${label}: horses and handcarts only`);
    if(year===1990&&plan.trips.length>3)assert.ok(kinds(plan).has('car'),`${label}: cars`);
    for(const item of plan.parked){assert.ok(!input.obstacles.some(o=>Math.hypot(o.x-item.x,o.z-item.z)<o.radiusM*.9),`${label}: nothing parked in a building`);assert.ok(input.paths.every(path=>lineGap(item,path.points)>path.width/2+.6),`${label}: nothing parked on a street or path`);}
  }
});

test('half the vehicles at medium, parked vehicles only at low',async()=>{
  const w=await world('norway'),full=planTownTraffic(inputFor(w,2,1930)),half=planTownTraffic(inputFor(w,2,1930,{density:.5})),none=planTownTraffic(inputFor(w,2,1930,{density:0,tram:false}));
  assert.ok(expected(half)<expected(full)*.7&&expected(half)>expected(full)*.3);assert.equal(half.most,5);
  assert.equal(none.trips.length,0);assert.ok(none.parked.length>0&&none.parked.length<=5);assert.equal(none.tram,null);
});

test('vehicles keep right, and left on the Tyne',async()=>{
  for(const [region,sign] of [['norway',1],['tyne',-1]] as const){
    const w=await world(region),plan=planTownTraffic(inputFor(w,0,1930)),main=w.paths.find(path=>path.townId===w.state.towns[0]!.id&&path.role==='main')!;
    assert.equal(plan.leftHand,sign<0);let right=0,left=0;
    for(const route of plan.routes.filter(item=>item.kind!=='tram'))for(let i=1;i<route.x.length-1;i++){
      if(route.pace[i]!=='main'||route.off[i]!<.5)continue;
      // Side of the centre line of the main street, seen in the direction of travel.
      let best=Infinity,cx=0,cz=0;for(let k=1;k<main.points.length;k++){const a=main.points[k-1]!,b=main.points[k]!,dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((route.x[i]!-a.x)*dx+(route.z[i]!-a.z)*dz)/l)),px=a.x+dx*t,pz=a.z+dz*t,d=Math.hypot(route.x[i]!-px,route.z[i]!-pz);if(d<best){best=d;cx=px;cz=pz;}}
      if(best>4||best<.3)continue;
      const tx=route.x[i+1]!-route.x[i-1]!,tz=route.z[i+1]!-route.z[i-1]!,side=(route.x[i]!-cx)*-tz+(route.z[i]!-cz)*tx;if(side>0)right++;else left++;
    }
    assert.ok(right+left>100);
    assert.ok(sign>0?right>left*20:left>right*20,`${region}: right ${right}, left ${left}`);
  }
});

test('vehicles never run into each other, and a town never shows more than its share',async()=>{
  for(const [region,index,year] of [['norway',2,1900],['norway',2,1930],['rhine',0,1960],['tyne',0,1900],['tyne',1,1990],['arizona',2,1930]] as const){
    const w=await world(region),plan=planTownTraffic(inputFor(w,index,year)),sim=new TrafficSim(plan),label=`${w.state.towns[index]!.name} ${year}`;sim.reset(500);
    let least=Infinity,shown=0,moved=0,longest=0;const stood=new Map<number,number>();
    for(let time=500;time<500+900;time+=.1){
      sim.step(time,new Set());const counts=sim.counts();least=Math.min(least,sim.minHeadwayM());shown=Math.max(shown,counts.active-counts.trams);moved+=counts.moving;
      for(const v of sim.vehicles){const s=v.visible&&v.waiting&&v.speed<.05?(stood.get(v.index)??0)+.1:0;stood.set(v.index,s);longest=Math.max(longest,s);}
    }
    assert.ok(least>=0,`${label}: headway ${least.toFixed(2)} m`);assert.ok(shown<=plan.most,`${label}: ${shown} of ${plan.most}`);
    assert.ok(moved>0,`${label}: something moves`);assert.ok(longest<240,`${label}: nobody waits for ever (${longest.toFixed(0)} s)`);
  }
});

test('the position is a function of time: a fresh simulation agrees with a running one',async()=>{
  const w=await world('norway'),plan=planTownTraffic(inputFor(w,0,1900)),running=new TrafficSim(plan),fresh=new TrafficSim(plan);running.reset(100);
  // Undisturbed vehicles are exactly on their timetable.
  for(let time=100;time<160;time+=.1)running.step(time,new Set());fresh.reset(running.timeS);
  let same=0;
  for(const v of running.vehicles){const other=fresh.vehicles[v.index]!,onTime=Math.abs(running.timeS+v.trip.offsetS-v.tau)<.05&&Math.abs(fresh.timeS+other.trip.offsetS-other.tau)<.05;if(onTime&&v.visible&&other.visible){assert.ok(Math.hypot(v.cx-other.cx,v.cz-other.cz)<.05);same++;}
    assert.ok(Math.abs(tableDistance(v.trip.table,v.tau).s-v.s)<1e-3);}
  assert.ok(same>0);
  // A new plan takes over delay and wheel position.
  const next=new TrafficSim(planTownTraffic(inputFor(w,0,1900)));next.reset(running.timeS,running.memory());
  for(const v of running.vehicles)if(v.visible&&next.vehicles[v.index]!.visible){assert.ok(Math.hypot(v.cx-next.vehicles[v.index]!.cx,v.cz-next.vehicles[v.index]!.cz)<.1);assert.equal(next.vehicles[v.index]!.odoM,v.odoM);}
});

test('a managed level crossing: vehicles wait in front of the rails while it is closed; an unmanaged railway is never crossed',async()=>{
  const w=await world('norway'),town=w.state.towns[0]!,main=w.paths.find(path=>path.townId===town.id&&path.role==='main')!,mid=main.points[Math.floor(main.points.length/2)]!,before=main.points[Math.floor(main.points.length/2)-1]!;
  const dx=mid.x-before.x,dz=mid.z-before.z,l=Math.hypot(dx,dz),rail=[[{x:mid.x+dz/l*80,z:mid.z-dx/l*80},{x:mid.x-dz/l*80,z:mid.z+dx/l*80}]],near=(x:number,z:number)=>Math.abs((x-mid.x)*dx/l+(z-mid.z)*dz/l);
  const cut=planTownTraffic(inputFor(w,0,1930,{rails:rail,crossings:[]}));assert.ok(cut.graph.cuts.length>0);
  for(const route of cut.routes)for(let i=0;i<route.x.length;i++)assert.ok(Math.hypot(route.x[i]!-mid.x,route.z[i]!-mid.z)>6,'no route crosses the unmanaged railway');
  const plan=planTownTraffic(inputFor(w,0,1930,{rails:rail,crossings:[{key:'granli',x:mid.x,z:mid.z}]})),over=plan.routes.filter(route=>route.crossings.length>0);assert.ok(over.length>0,'routes use the crossing');
  const sim=new TrafficSim(plan);sim.reset(0);let waited=0,passed=0;
  const onRails=()=>sim.vehicles.filter(v=>v.visible&&Math.hypot(v.x-mid.x,v.z-mid.z)<20&&near(v.x,v.z)<v.model.lengthM/2+1.6);
  for(let time=0;time<1800;time+=.1){
    // Closed for 40 s in every 150 s; the train is at the crossing 18 s after it closes.
    const phase=time%150,closed=phase>=100&&phase<140;sim.step(time,new Set(closed?['granli']:[]));
    if(closed&&phase>=118)assert.equal(onRails().length,0,`nobody stands on the rails at ${time.toFixed(1)} s`);
    if(closed)waited=Math.max(waited,sim.counts().waitingAtCrossings);else passed+=onRails().length;
  }
  assert.ok(waited>=1,'vehicles queue at the closed crossing');assert.ok(passed>0,'vehicles cross while it is open');
  for(const v of sim.vehicles)if(v.visible&&v.waiting==='crossing')assert.ok(near(v.x,v.z)>=CROSSING_STOP_M-1.2);
});

test('the street surface climbs to the deck of a level crossing',()=>{
  const height=streetHeight(()=>10,[{position:{x:0,y:10.9,z:0}}],[[{x:0,z:-50},{x:0,z:50}]]);
  assert.equal(height(0,0),10.9);assert.equal(height(1.5,1),10.9);assert.ok(Math.abs(height(40,0)-10.16)<1e-9);
  const half=height(5.5,0);assert.ok(half<10.86&&half>10.2);assert.ok(Math.abs(height(9,0)-10.16)<.02);
});

test('tram lines: along the main street, with masts, wire and stops; none where the railway cuts the street',async()=>{
  const tyne=await world('tyne'),horse=planTownTraffic(inputFor(tyne,0,1900)),electric=planTownTraffic(inputFor(tyne,0,1935)),modern=planTownTraffic(inputFor(tyne,0,1995));
  assert.ok(horse.tram&&!horse.tram.electric&&horse.tram.poles.length===0,'the horse tram has no wire');assert.equal(horse.trips.filter(trip=>trip.tram)[0]!.model,'tram-horse-1900');
  assert.ok(electric.tram&&electric.tram.electric&&electric.tram.poles.length>=6);assert.ok(electric.tram.stops.length>=2&&electric.tram.stops.length<=8);assert.equal(electric.tram.tracks.length,2);
  assert.ok(electric.trips.some(trip=>trip.model==='tram-1930'));assert.ok(modern.trips.some(trip=>trip.model==='tram-1990'));
  const trams=electric.trips.filter(trip=>trip.tram).length;assert.ok(trams>=1&&trams<=2);
  const main=tyne.paths.find(path=>path.townId===tyne.state.towns[0]!.id&&path.role==='main')!;
  for(const track of electric.tram.tracks)for(const p of track)assert.ok(lineGap(p,main.points)<main.width/2+.5,'the track lies in the main street');
  for(const pole of electric.tram.poles)assert.ok(!tyne.obstacles.some(o=>Math.hypot(o.x-pole.x,o.z-pole.z)<o.radiusM*.85),'no mast in a building');
  // Smaller towns of the region have none.
  assert.equal(planTownTraffic(inputFor(tyne,1,1935)).tram,null);
  // Norway: no town of the top phase; the largest gets its tram in 1930.
  const norway=await world('norway');assert.equal(planTownTraffic(inputFor(norway,2,1925)).tram,null);assert.ok(planTownTraffic(inputFor(norway,2,1930)).tram);
  // The railway across the main street without a crossing: the line would be too short.
  const mid=main.points[Math.floor(main.points.length/2)]!,rails=[[{x:mid.x-60,z:mid.z-60},{x:mid.x+60,z:mid.z+60}],[{x:mid.x-60,z:mid.z+60},{x:mid.x+60,z:mid.z-60}]],cut=planTownTraffic(inputFor(tyne,0,1935,{rails,crossings:[]}));
  if(cut.tram)for(const track of cut.tram.tracks)for(const p of track)assert.ok(Math.hypot(p.x-mid.x,p.z-mid.z)>6);else assert.match(cut.tramRefused??'',/railway|short|main street/);
});
