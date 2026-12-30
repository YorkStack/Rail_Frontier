import {expect,test,type Page} from '@playwright/test';
import type {TrafficProbe} from '../../src/rendering/traffic/traffic-renderer.js';

// Street traffic is scenery: at most 14 main-pass draw calls and 45,000 triangles in a view,
// and a view stays within 300 calls and 2.0 M triangles (PERFORMANCE.md).
type Point={x:number;y:number;z:number};
type Probe=Omit<typeof window.__railProbe,'setSpeed'>&{traffic:TrafficProbe;lookFrom(target:Point,offset:Point):void;setSpeed(speed:number):void};
const watch=(page:Page)=>{const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error'||message.type()==='warning')errors.push(message.text());});return errors;};
const open=async(page:Page,query:string)=>{await page.goto(`/?skip-menu=1${query}`);await page.waitForFunction(()=>window.__railProbe?.ready===true&&(window.__railProbe as unknown as {traffic?:unknown}).traffic!==undefined,null,{timeout:120_000});};
/** Looks at the centre of a town from an offset, runs the game and waits until that town has the traffic. */
const lookAtTown=async(page:Page,index:number,offset:{x:number;y:number;z:number},speed=1)=>{
  const id=await page.evaluate(({index,offset,speed})=>{const probe=window.__railProbe as unknown as Probe,state=probe.snapshot(),town=state.towns[index]!,hub=probe.settlementAccess().hubs[town.id]??town.position;probe.setSpeed(speed);probe.lookFrom({x:hub.x,y:town.position.y,z:hub.z},offset);return town.id;},{index,offset,speed});
  await page.waitForFunction(town=>(window.__railProbe as unknown as Probe).traffic.diagnostics().town===town,id,{timeout:20_000});return id;
};
const diagnostics=(page:Page)=>page.evaluate(()=>(window.__railProbe as unknown as Probe).traffic.diagnostics());
const vehicles=(page:Page)=>page.evaluate(()=>(window.__railProbe as unknown as Probe).traffic.vehicles());
/** What the traffic adds to the main pass of the current view. */
const cost=(page:Page)=>page.evaluate(async()=>{
  const probe=window.__railProbe as unknown as Probe,frames=(count:number)=>new Promise<void>(resolve=>{const step=()=>{if(--count<=0)resolve();else requestAnimationFrame(step);};requestAnimationFrame(step);});
  await frames(12);const shown=probe.stats();probe.traffic.show(false);await frames(3);const hidden=probe.stats();probe.traffic.show(true);await frames(2);
  return {calls:shown.realism.calls.main-hidden.realism.calls.main,triangles:shown.realism.triangles.main-hidden.realism.triangles.main,main:shown.realism.calls.main,mainTriangles:shown.realism.triangles.main,reported:probe.traffic.diagnostics()};
});
const withinBudget=(view:Awaited<ReturnType<typeof cost>>,name:string)=>{
  expect(view.calls,`${name}: traffic draw calls`).toBeLessThanOrEqual(14);expect(view.triangles,`${name}: traffic triangles`).toBeLessThanOrEqual(45_000);
  expect(view.reported.calls,`${name}: reported calls`).toBeLessThanOrEqual(14);expect(view.reported.triangles,`${name}: reported triangles`).toBeLessThanOrEqual(45_000);
  expect(view.main,`${name}: main calls`).toBeLessThanOrEqual(300);expect(view.mainTriangles,`${name}: main triangles`).toBeLessThanOrEqual(2_000_000);
};
const VIEWS=[{name:'close',offset:{x:40,y:28,z:48}},{name:'mid',offset:{x:-170,y:120,z:200}},{name:'far',offset:{x:420,y:330,z:480}}];
const budgets=async(page:Page,town:number,label:string)=>{const out:string[]=[];for(const view of VIEWS){await lookAtTown(page,town,view.offset);const measured=await cost(page);withinBudget(measured,`${label} ${view.name}`);out.push(`${label} ${view.name}: ${measured.calls} calls ${measured.triangles} tris (view ${measured.main} / ${measured.mainTriangles})`);}console.log(out.join('\n'));};
/** Where the vehicles are relative to the streets: how far the worst one is outside a street, how many are on footpaths only, and on which side of the main street they drive. */
const onStreets=(page:Page)=>page.evaluate(()=>{
  const probe=window.__railProbe as unknown as Probe,d=probe.traffic.diagnostics(),paths=probe.settlementAccess().paths.filter(path=>path.townId===d.town),foot=(path:typeof paths[number])=>path.role==='footpath'||path.kind==='door'||Boolean(path.site)||path.width<3.3||(path.id??'').endsWith(':step');
  const near=(p:{x:number;z:number},points:readonly {x:number;z:number}[])=>{let best=Infinity,cx=0,cz=0,tx=0,tz=0;for(let i=1;i<points.length;i++){const a=points[i-1]!,b=points[i]!,dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/l)),gap=Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t);if(gap<best){best=gap;cx=a.x+dx*t;cz=a.z+dz*t;tx=dx;tz=dz;}}return {gap:best,cx,cz,tx,tz};};
  let worst=0,offStreet=0,right=0,left=0;const main=paths.find(path=>path.role==='main');
  for(const vehicle of probe.traffic.vehicles()){
    const outside=Math.min(...paths.filter(path=>!foot(path)).map(path=>near(vehicle,path.points).gap-path.width/2));worst=Math.max(worst,outside);if(outside>1.6)offStreet++;
    if(!main||vehicle.speed<.3||vehicle.tram)continue;const at=near(vehicle,main.points);if(at.gap<.35||at.gap>4)continue;
    // Side of the centre line, seen in the direction the vehicle faces (front is -z).
    const fx=-Math.sin(vehicle.heading),fz=-Math.cos(vehicle.heading),side=(vehicle.x-at.cx)*-fz+(vehicle.z-at.cz)*fx;if(side>0)right++;else left++;
  }
  return {worst,offStreet,right,left};
});
/** Samples the sides over some seconds. */
const sides=async(page:Page,seconds:number)=>{let right=0,left=0,offStreet=0,worst=0;for(let i=0;i<seconds*2;i++){const now=await onStreets(page);right+=now.right;left+=now.left;offStreet+=now.offStreet;worst=Math.max(worst,now.worst);await page.waitForTimeout(500);}return {right,left,offStreet,worst};};

test('Norway 1900: carriages and carts move through the small town; later years bring cars, a bus and a lorry',async({page})=>{
  test.setTimeout(300_000);const errors=watch(page);await open(page,'&gfx=high');
  const townId=await lookAtTown(page,2,VIEWS[0]!.offset);
  await page.waitForFunction(()=>(window.__railProbe as unknown as Probe).traffic.diagnostics().active>=4,null,{timeout:30_000});
  const start=await diagnostics(page);expect(start.town).toBe(townId);expect(start.year).toBe(1900);expect(start.density).toBe(1);expect(start.leftHand).toBe(false);expect(start.tramLines).toBe(0);
  expect(start.models.every(id=>/^street-(carriage|cart|handcart)-1900$/.test(id)),start.models.join()).toBe(true);expect(start.models).toContain('street-carriage-1900');
  expect(start.active).toBeLessThanOrEqual(10);expect(start.vehicles).toBeGreaterThanOrEqual(6);
  // They move: places change, and the distance that turns wheels and legs grows.
  const first=await vehicles(page);await page.waitForTimeout(2_000);const second=await vehicles(page);let moved=0;
  for(const vehicle of first){const later=second.find(item=>item.id===vehicle.id);if(later&&Math.hypot(later.x-vehicle.x,later.z-vehicle.z)>.8&&later.odoM>vehicle.odoM+.8)moved++;}
  expect(moved).toBeGreaterThanOrEqual(2);expect((await diagnostics(page)).moving).toBeGreaterThanOrEqual(2);
  // On streets only, never on footpaths, and on the right.
  const where=await sides(page,8);expect(where.offStreet,`worst ${where.worst.toFixed(2)} m outside a street`).toBe(0);expect(where.right).toBeGreaterThan(where.left*4);
  await budgets(page,2,'Fjellhavn 1900');
  // The probe moves the traffic through the years; the game year stays.
  const year=async(value:number)=>{const d=await page.evaluate(v=>(window.__railProbe as unknown as Probe).traffic.setYear(v),value);expect(d.year).toBe(value);return d;};
  const thirties=await year(1930);for(const model of ['street-car-1930','street-bus-1930','street-lorry-1930','street-cart-1900'])expect(thirties.models.some(id=>id.startsWith(model)),`1930 has ${model}: ${thirties.models.join()}`).toBe(true);
  // Norway has no town of the top phase: its largest town gets the tram in 1930.
  expect(thirties.tramLines).toBe(1);expect(thirties.poles).toBeGreaterThan(4);expect(thirties.stops).toBeGreaterThanOrEqual(2);expect(thirties.models).toContain('tram-electric-1905');
  await lookAtTown(page,2,VIEWS[0]!.offset);
  await page.waitForFunction(()=>{const d=(window.__railProbe as unknown as Probe).traffic.diagnostics();return Object.keys(d.byModel).some(id=>id.startsWith('street-car-1930'))&&d.moving>=2;},null,{timeout:60_000});
  expect((await sides(page,4)).offStreet).toBe(0);await budgets(page,2,'Fjellhavn 1930');
  const sixties=await year(1960);expect(sixties.models.some(id=>id.startsWith('street-car-1960'))).toBe(true);expect(sixties.models.some(id=>/street-(bus|lorry)-1960/.test(id))).toBe(true);
  await page.waitForTimeout(1_500);expect((await diagnostics(page)).moving).toBeGreaterThanOrEqual(1);await budgets(page,2,'Fjellhavn 1960');
  const nineties=await year(1995);expect(nineties.models.filter(id=>id.startsWith('street-')).every(id=>/-1990(-[ab])?$/.test(id)),nineties.models.join()).toBe(true);expect(nineties.models).toContain('tram-1990');
  await page.waitForTimeout(1_500);expect((await diagnostics(page)).moving).toBeGreaterThanOrEqual(1);await budgets(page,2,'Fjellhavn 1995');
  expect((await year(1929)).tramLines).toBe(0);
  const back=await page.evaluate(()=>(window.__railProbe as unknown as Probe).traffic.setYear(null));expect(back.year).toBe(1900);
  // A hamlet sees a cart now and then, a village a few; neither has a tram, in any year.
  await lookAtTown(page,1,VIEWS[1]!.offset);const hamlet=await diagnostics(page);expect(hamlet.vehicles).toBeLessThanOrEqual(1);expect(hamlet.active).toBeLessThanOrEqual(1);
  await lookAtTown(page,0,VIEWS[1]!.offset);const village=await diagnostics(page);expect(village.vehicles).toBeGreaterThanOrEqual(2);expect(village.active).toBeLessThanOrEqual(4);
  expect((await year(1960)).tramLines).toBe(0);await page.evaluate(()=>(window.__railProbe as unknown as Probe).traffic.setYear(null));
  // Far from every town nothing is drawn.
  await page.evaluate(()=>(window.__railProbe as unknown as Probe).lookFrom({x:200,y:200,z:200},{x:60,y:60,z:60}));await page.waitForFunction(()=>(window.__railProbe as unknown as Probe).traffic.diagnostics().town===null,null,{timeout:10_000});
  const away=await diagnostics(page);expect(away.calls).toBe(0);expect(away.active).toBe(0);
  expect(errors).toEqual([]);
});

test('Tyne and Wear: left-hand traffic, and a tram only in Newcastle, the town of the top phase',async({page})=>{
  test.setTimeout(300_000);const errors=watch(page);await open(page,'&world=tyne&gfx=high');
  await lookAtTown(page,0,VIEWS[0]!.offset);
  // 1900: a horse tram on rails, no wire.
  const horse=await diagnostics(page);expect(horse.leftHand).toBe(true);expect(horse.tramLines).toBe(1);expect(horse.poles).toBe(0);expect(horse.models).toContain('tram-horse-1900');expect(horse.vehicles).toBeGreaterThanOrEqual(12);
  await page.waitForFunction(()=>(window.__railProbe as unknown as Probe).traffic.diagnostics().moving>=4,null,{timeout:30_000});
  const where=await sides(page,10);expect(where.offStreet,`worst ${where.worst.toFixed(2)} m outside a street`).toBe(0);expect(where.left,`left ${where.left}, right ${where.right}`).toBeGreaterThan(where.right*4);
  await budgets(page,0,'Newcastle 1900');
  const electric=await page.evaluate(()=>{const traffic=(window.__railProbe as unknown as Probe).traffic,d=traffic.setYear(1935);return {d,tram:traffic.tram()!};});
  expect(electric.d.tramLines).toBe(1);expect(electric.d.poles).toBeGreaterThanOrEqual(6);expect(electric.d.stops).toBeGreaterThanOrEqual(2);expect(electric.tram.electric).toBe(true);expect(electric.tram.tracks).toHaveLength(2);expect(electric.tram.lengthM).toBeGreaterThan(120);
  expect(electric.d.models).toEqual(expect.arrayContaining(['tram-1930','tram-pole-1905','tram-stop-sign']));
  await lookAtTown(page,0,VIEWS[0]!.offset);await page.waitForFunction(()=>(window.__railProbe as unknown as Probe).traffic.diagnostics().trams>=1,null,{timeout:90_000});
  // The tram keeps to its track.
  const car=(await vehicles(page)).find(item=>item.tram)!,track=electric.tram.tracks.flat();expect(Math.min(...track.map(point=>Math.hypot(point.x-car.x,point.z-car.z)))).toBeLessThan(1.2);
  expect((await diagnostics(page)).active).toBeLessThanOrEqual(22);
  for(const value of [1935,1965,1995]){await page.evaluate(v=>(window.__railProbe as unknown as Probe).traffic.setYear(v),value);await page.waitForTimeout(1_500);await budgets(page,0,`Newcastle ${value}`);}
  // The smaller towns have no tram.
  for(const index of [1,2]){await lookAtTown(page,index,VIEWS[1]!.offset);const d=await diagnostics(page);expect(d.tramLines,`town ${index}`).toBe(0);expect(d.leftHand).toBe(true);}
  expect(errors).toEqual([]);
});

test('graphics tiers: parked vehicles only at low, half the traffic at medium; a new session leaves nothing behind',async({page})=>{
  test.setTimeout(300_000);const errors=watch(page);await open(page,'&gfx=low');
  await lookAtTown(page,2,VIEWS[0]!.offset);await page.waitForTimeout(1_500);
  const low=await diagnostics(page);expect(low.density).toBe(0);expect(low.vehicles).toBe(0);expect(low.active).toBe(0);expect(low.moving).toBe(0);expect(low.tramLines).toBe(0);expect(low.parked).toBeGreaterThanOrEqual(1);expect(low.parked).toBeLessThanOrEqual(5);expect(low.calls).toBeLessThanOrEqual(6);
  expect((await page.evaluate(()=>(window.__railProbe as unknown as Probe).traffic.setYear(1960))).tramLines).toBe(0);await page.evaluate(()=>(window.__railProbe as unknown as Probe).traffic.setYear(null));
  await page.evaluate(()=>{window.__railProbe.setGraphics('high');});await page.waitForFunction(()=>(window.__railProbe as unknown as Probe).traffic.diagnostics().vehicles>0,null,{timeout:20_000});const high=await diagnostics(page);
  await page.evaluate(()=>{window.__railProbe.setGraphics('medium');});await page.waitForFunction(()=>(window.__railProbe as unknown as Probe).traffic.diagnostics().density===.5,null,{timeout:20_000});
  // The plan is rebuilt a moment after the tier changes: wait for the smaller fleet instead of reading at once.
  await expect.poll(async()=>(await diagnostics(page)).vehicles,{timeout:15_000}).toBeLessThan(high.vehicles);const medium=await diagnostics(page);
  expect(high.density).toBe(1);expect(medium.vehicles).toBeLessThan(high.vehicles);expect(medium.vehicles).toBeGreaterThanOrEqual(2);
  // Session switch: the old renderer's traffic is disposed with it, the new one starts afresh.
  await page.evaluate(()=>{window.__railProbe.setGraphics('high');});await page.waitForTimeout(1_500);
  const counts=async()=>{await page.waitForFunction(()=>(window.__railProbe as unknown as Partial<Probe>).traffic!==undefined,null,{timeout:60_000});await lookAtTown(page,2,VIEWS[0]!.offset);await page.waitForFunction(()=>(window.__railProbe as unknown as Probe).traffic.diagnostics().active>=3,null,{timeout:60_000});await page.waitForTimeout(1_000);return page.evaluate(()=>{const stats=window.__railProbe.stats();return {geometries:stats.geometries,textures:stats.textures,plans:(window.__railProbe as unknown as Probe).traffic.diagnostics().plans};});};
  await counts();
  await page.evaluate(async()=>{await window.__railProbe.adopt(window.__railProbe.snapshot());});const once=await counts();
  await page.evaluate(async()=>{await window.__railProbe.adopt(window.__railProbe.snapshot());});const twice=await counts();
  expect(twice.plans).toBeLessThanOrEqual(4);expect(Math.abs(twice.geometries-once.geometries)).toBeLessThanOrEqual(4);expect(Math.abs(twice.textures-once.textures)).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test('a level crossing: street vehicles stop in front of the rails while it is closed and drive on when it opens',async({page})=>{
  test.setTimeout(420_000);const errors=watch(page);await open(page,'&gfx=high');
  await page.evaluate(()=>window.__railProbe.setSpeed(1));
  // The preview company cuts Granli in two; its card builds the level crossing.
  const card=page.locator('#growth-card');await expect(card).toBeVisible({timeout:60_000});await card.locator('.growth-build').click();
  await page.waitForFunction(()=>window.__railProbe.snapshot().operations.network.crossings.length===1,null,{timeout:60_000});
  const crossing=await page.evaluate(()=>window.__railProbe.snapshot().operations.network.crossings[0]!);
  await page.waitForTimeout(2_500);await page.evaluate(position=>(window.__railProbe as unknown as Probe).lookFrom(position,{x:38,y:26,z:44}),crossing.position);
  // Granli is a hamlet; for the test it gets the traffic of a small town.
  await page.waitForFunction(()=>(window.__railProbe as unknown as Probe).traffic.diagnostics().town!==null,null,{timeout:20_000});
  const plan=await page.evaluate(()=>{const traffic=(window.__railProbe as unknown as Probe).traffic;traffic.setPhase(3);return {d:traffic.diagnostics(),routes:traffic.routes()};});
  expect(plan.routes.some(route=>route.crossings.includes(crossing.key)),'a route uses the crossing').toBe(true);expect(plan.d.vehicles).toBeGreaterThanOrEqual(5);
  const near=()=>page.evaluate(position=>(window.__railProbe as unknown as Probe).traffic.vehicles().map(item=>({model:item.model,waiting:item.waiting,gap:Math.hypot(item.x-position.x,item.z-position.z)})),crossing.position);
  // Closed by hand: the vehicles that come stop in front of the rails and queue.
  await page.evaluate(key=>{(window.__railProbe as unknown as Probe).setSpeed(2);(window.__railProbe as unknown as Probe).traffic.forceCrossing(key,true);},crossing.key);
  await page.waitForFunction(()=>(window.__railProbe as unknown as Probe).traffic.diagnostics().waitingAtCrossings>=1,null,{timeout:240_000});
  await page.waitForTimeout(8_000);
  const held=await near(),queue=held.filter(item=>item.waiting==='crossing');expect(queue.length).toBeGreaterThanOrEqual(1);
  for(const item of held)expect(item.gap,`${item.model} keeps off the rails`).toBeGreaterThan(4.5);
  expect((await diagnostics(page)).closedCrossings).toEqual([crossing.key]);
  // Open again: the queue drives on and crosses the rails.
  await page.evaluate(key=>(window.__railProbe as unknown as Probe).traffic.forceCrossing(key,null),crossing.key);
  await page.waitForFunction(position=>(window.__railProbe as unknown as Probe).traffic.vehicles().some(item=>Math.hypot(item.x-position.x,item.z-position.z)<3),crossing.position,{timeout:120_000,polling:100});
  expect(errors).toEqual([]);
});
