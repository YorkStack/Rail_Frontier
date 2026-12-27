import {expect,test,type Page} from '@playwright/test';
import type {WorksProbe} from '../../src/rendering/works/works-renderer.js';

// Budgets of NETWORK_AND_INDUSTRY_DESIGN.md D.4: the works add at most 10 draw calls and
// 60,000 triangles to the main pass of a view; a view stays within 300 calls and 2.0 M triangles.
const watch=(page:Page)=>{const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error'||message.type()==='warning')errors.push(message.text());});return errors;};
const open=async(page:Page,query:string)=>{await page.goto(`/?skip-menu=1${query}`);await page.waitForFunction(()=>window.__railProbe?.ready===true&&((window.__railProbe as unknown as {works?:WorksProbe}).works?.diagnostics().instances??0)>0,null,{timeout:90_000});};
const site=(page:Page,definitionId:string)=>page.evaluate(id=>(window.__railProbe as unknown as {works:WorksProbe}).works.sites().find(item=>item.definitionId===id)!,definitionId);
/** Looks at every works building from a fixed offset and returns what the works cost in that view. */
const budgets=(page:Page,presets:string[])=>page.evaluate(async ids=>{
  const probe=window.__railProbe,handle=(window.__railProbe as unknown as {works:WorksProbe}).works,frames=(count:number)=>new Promise<void>(resolve=>{const step=()=>{if(--count<=0)resolve();else requestAnimationFrame(step);};requestAnimationFrame(step);});
  const views:{name:string;apply():void}[]=[...ids.map(id=>({name:id,apply:()=>probe.cameraPreset(id)})),...handle.sites().flatMap(item=>[{name:`${item.definitionId} close`,apply:()=>handle.look(item.position,{x:70,y:45,z:85})},{name:`${item.definitionId} mid`,apply:()=>handle.look(item.position,{x:-230,y:150,z:260})}]),
    ...handle.instances().filter(item=>/quay|staith|coaster/.test(item.model)).map(item=>({name:`${item.model} close`,apply:()=>handle.look(item,{x:-110,y:70,z:-90})}))];
  const result:{name:string;calls:number;without:number;main:number;triangles:number;worksTriangles:number;worksCalls:number;particles:number}[]=[];
  for(const view of views){
    view.apply();await frames(20);const shown=probe.stats();handle.show(false);await frames(3);const hidden=probe.stats();handle.show(true);await frames(2);
    result.push({name:view.name,calls:shown.realism.calls.main,without:hidden.realism.calls.main,main:shown.realism.calls.main,triangles:shown.realism.triangles.main,worksTriangles:shown.realism.triangles.main-hidden.realism.triangles.main,worksCalls:shown.realism.calls.main-hidden.realism.calls.main,particles:shown.works.particles});
  }
  return result;
},presets);
const withinBudget=(views:Awaited<ReturnType<typeof budgets>>)=>{for(const view of views){expect(view.worksCalls,`${view.name}: extra main-pass calls`).toBeLessThanOrEqual(10);expect(view.worksTriangles,`${view.name}: works triangles`).toBeLessThanOrEqual(60_000);expect(view.main,`${view.name}: main calls`).toBeLessThanOrEqual(300);expect(view.triangles,`${view.name}: main triangles`).toBeLessThanOrEqual(2_000_000);expect(view.particles,`${view.name}: particles`).toBeLessThanOrEqual(96);}};

test('Norway sawmill turns while it produces, coasts to a halt when stalled and resumes where it stood',async({page})=>{
  test.setTimeout(150_000);const errors=watch(page);await open(page,'&gfx=high');
  const start=await page.evaluate(()=>{const handle=(window.__railProbe as unknown as {works:WorksProbe}).works;return {sites:handle.sites(),diagnostics:handle.diagnostics(),buildings:window.__railProbe.stats().buildings,works:window.__railProbe.stats().works};});
  expect(start.sites.map(item=>item.definitionId).sort()).toEqual(['forest','sawmill']);expect(start.diagnostics.skipped).toEqual([]);expect(start.diagnostics.motion).toBe(true);expect(start.works.sites).toBe(2);
  const sawmill=start.sites.find(item=>item.definitionId==='sawmill')!,forest=start.sites.find(item=>item.definitionId==='forest')!;
  expect(sawmill.models).toEqual(expect.arrayContaining(['norway-sawmill-1900-1','norway-mill-race-1900','shared-lumber-stack','shared-forestry-log-pile']));
  // No levelled yard: every building stands on natural ground within its tolerance, and the water mill has its brook.
  const siting=await page.evaluate(()=>{const handle=(window.__railProbe as unknown as {works:WorksProbe}).works;return {grounds:handle.grounds(),brooks:handle.brooks()};});
  expect(siting.grounds.map(item=>item.model).sort()).toEqual(['norway-forestry-1900-1','norway-sawmill-1900-1']);for(const ground of siting.grounds){expect(ground.withinTolerance,ground.model).toBe(true);expect(ground.buriedM,ground.model).toBeLessThanOrEqual(.3);expect(ground.offsetM,ground.model).toBeLessThanOrEqual(160);}
  expect(siting.brooks).toHaveLength(1);expect(siting.brooks[0]!.head.length).toBeGreaterThan(10);expect(siting.brooks[0]!.end==='water'||siting.brooks[0]!.pond!==null).toBe(true);expect(forest.models).toEqual(expect.arrayContaining(['norway-forestry-1900-1','shared-forestry-log-pile','shared-forestry-stumps','shared-forestry-feller-1900','shared-forestry-horse-team-1900']));
  // The opening state: the forest fells, the sawmill waits for timber. The older stand-in buildings are gone, the houses stay.
  expect(forest.running).toBe(true);expect(sawmill.running).toBe(false);expect(sawmill.reason).toBe('inputs');expect(sawmill.fill).toBe(.25);
  expect(start.diagnostics.models).toEqual(expect.arrayContaining(['shared-fishing-boat-1900','shared-ship-coaster-1900']));
  await page.evaluate(id=>{const handle=(window.__railProbe as unknown as {works:WorksProbe}).works;window.__railProbe.setSpeed(1);handle.look(handle.sites().find(item=>item.id===id)!.position,{x:45,y:28,z:55});handle.force(id,'active');},sawmill.id);
  await page.waitForFunction(()=>(window.__railProbe as unknown as {works:WorksProbe}).works.diagnostics().particles>=16,null,{timeout:10_000});
  const local=async()=>(await site(page,'sawmill')).localTimeS,diagnostics=()=>page.evaluate(()=>(window.__railProbe as unknown as {works:WorksProbe}).works.diagnostics());
  await page.waitForTimeout(5_000);const running=await diagnostics(),first=await local();await page.waitForTimeout(1_500);const second=await local();
  expect(second-first).toBeGreaterThan(1);expect(second-first).toBeLessThan(2.2);expect(running.active).toBe(2);expect(running.stalled).toBe(0);expect(running.animated).toBeGreaterThanOrEqual(2);
  // Nothing is written per frame: a second and a half of running adds no attribute write.
  expect((await diagnostics()).writes).toBe(running.writes);
  await page.evaluate(id=>{(window.__railProbe as unknown as {works:WorksProbe}).works.force(id,'stalled');},sawmill.id);
  const atStop=await local();expect(atStop-second).toBeLessThan(.6);
  await page.waitForTimeout(5_500);const rest=await local();expect(rest-atStop).toBeGreaterThan(1.2);expect(rest-atStop).toBeLessThan(2.6);
  await page.waitForTimeout(1_500);expect(await local()).toBe(rest);const stalled=await diagnostics();expect(stalled.stalled).toBe(1);expect(stalled.animated).toBeLessThan(running.animated);
  // Its last smoke has drifted away after a puff's lifetime; the forest camp still smokes.
  await page.waitForFunction(count=>(window.__railProbe as unknown as {works:WorksProbe}).works.diagnostics().particles<count,running.particles,{timeout:15_000});
  await page.evaluate(id=>{(window.__railProbe as unknown as {works:WorksProbe}).works.force(id,'active');},sawmill.id);
  const resumed=await local();expect(resumed-rest).toBeGreaterThanOrEqual(0);expect(resumed-rest).toBeLessThan(.4);
  // The work clock rests with the game.
  await page.evaluate(()=>window.__railProbe.setSpeed(0));await page.waitForTimeout(300);const paused=(await diagnostics()).workTimeS;await page.waitForTimeout(700);expect((await diagnostics()).workTimeS).toBe(paused);
  await page.evaluate(id=>{(window.__railProbe as unknown as {works:WorksProbe}).works.force(id,null);},sawmill.id);expect((await site(page,'sawmill')).reason).toBe('inputs');
  await page.evaluate(()=>window.__railProbe.setSpeed(1));withinBudget(await budgets(page,['entry','regional','shore','station','train','forest-edge','village']));
  // Low is static and has no smoke; the works cost no more draws than on high.
  // The tiers are compared from the entry view. (Switching from low to medium while the camera looks closely at open water
  // makes the reflection pass of main log a GL feedback warning, with or without the works.)
  await page.evaluate(()=>window.__railProbe.cameraPreset('entry'));await page.waitForTimeout(600);
  const high=await page.evaluate(()=>window.__railProbe.stats());await page.evaluate(()=>{window.__railProbe.setGraphics('low');});await page.waitForTimeout(1_200);
  const low=await page.evaluate(()=>window.__railProbe.stats());expect(low.works.motion).toBe(false);expect(low.works.particles).toBe(0);expect(low.works.animated).toBe(0);expect(low.works.calls).toBeLessThanOrEqual(high.works.calls);expect(low.works.calls).toBeLessThanOrEqual(10);expect(low.works.sites).toBe(2);
  await page.evaluate(()=>{window.__railProbe.setGraphics('medium');});await page.waitForTimeout(1_200);const medium=await page.evaluate(()=>window.__railProbe.stats().works);expect(medium.motion).toBe(true);expect(medium.particles).toBeLessThanOrEqual(48);
  expect(errors).toEqual([]);
});

test('Tyne colliery, steelworks, staith and harbour stand, move and stay within the budgets',async({page})=>{
  test.setTimeout(150_000);const errors=watch(page);await open(page,'&world=tyne&gfx=high');
  const start=await page.evaluate(()=>{const handle=(window.__railProbe as unknown as {works:WorksProbe}).works;window.__railProbe.setSpeed(1);return {sites:handle.sites(),diagnostics:handle.diagnostics(),instances:handle.instances()};});
  expect(start.sites.map(item=>item.definitionId).sort()).toEqual(['brickworks','coal-mine','freight-port','steelworks']);expect(start.diagnostics.skipped).toEqual([]);
  expect(start.sites.find(item=>item.definitionId==='coal-mine')!.models).toEqual(expect.arrayContaining(['tyne-colliery-1900-1','shared-stockpile-bulk']));
  expect(start.sites.find(item=>item.definitionId==='freight-port')!.models).toEqual(expect.arrayContaining(['shared-harbour-quay-1900-1','shared-harbour-crane-1900','tyne-staith-1900-1','shared-ship-coaster-1900','shared-fishing-boat-1900']));
  // The colliery winds coal from the first day: its wheels turn, the steelworks waits for coal and ore.
  const colliery=await site(page,'coal-mine');expect(colliery.running).toBe(true);expect((await site(page,'steelworks')).running).toBe(false);
  await page.waitForTimeout(1_200);expect((await site(page,'coal-mine')).localTimeS-colliery.localTimeS).toBeGreaterThan(.6);
  await page.evaluate(()=>{const handle=(window.__railProbe as unknown as {works:WorksProbe}).works;for(const item of handle.sites())handle.force(item.id,'active');});await page.waitForTimeout(1_500);
  withinBudget(await budgets(page,['entry','regional','settlement','industry','coast']));
  // A town that grows rebuilds its houses and sites, not the works: same instances, no restart, no extra writes beyond the state.
  const grow=()=>page.evaluate(()=>{const probe=window.__railProbe as unknown as {townFastForward(days:number):{buildings:number;sites:unknown[]};towns():{buildings:number}},handle=(window.__railProbe as unknown as {works:WorksProbe}).works;return {before:probe.towns().buildings,local:handle.sites().find(item=>item.definitionId==='coal-mine')!.localTimeS,instances:handle.diagnostics().instances,grown:probe.townFastForward(900).buildings,after:handle.sites().find(item=>item.definitionId==='coal-mine')!.localTimeS,instancesAfter:handle.diagnostics().instances,yards:handle.instances().filter(item=>/colliery|steelworks|brickworks|goods-shed/.test(item.model))};});
  const grown=await grow();expect(grown.grown).toBeGreaterThan(grown.before);expect(grown.instancesAfter).toBe(grown.instances);expect(grown.after-grown.local).toBeGreaterThanOrEqual(0);expect(grown.after-grown.local).toBeLessThan(.5);
  // No house or site of the grown towns stands on a works building.
  const overlaps=await page.evaluate(yards=>{const report=(window.__railProbe as unknown as {towns():{sites:{x:number;z:number}[]};settlementAccess():unknown}).towns();return report.sites.filter(site=>yards.some(yard=>Math.hypot(site.x-yard.x,site.z-yard.z)<18)).length;},grown.yards);expect(overlaps).toBe(0);
  await page.waitForTimeout(800);withinBudget(await budgets(page,['settlement','industry']));
  expect(errors).toEqual([]);
});

test('Rhine brickworks, mine, steelworks and quays stay within the budgets and survive a session switch',async({page})=>{
  test.setTimeout(180_000);const errors=watch(page);await open(page,'&world=rhine&gfx=high');
  const start=await page.evaluate(()=>{const handle=(window.__railProbe as unknown as {works:WorksProbe}).works;window.__railProbe.setSpeed(1);for(const item of handle.sites())handle.force(item.id,'active');return {sites:handle.sites(),diagnostics:handle.diagnostics()};});
  expect(start.sites.map(item=>item.definitionId).sort()).toEqual(['brickworks','coal-terminal','freight-port','iron-mine','steelworks']);expect(start.diagnostics.skipped).toEqual([]);
  expect(start.diagnostics.models).toEqual(expect.arrayContaining(['shared-brickworks-1900-1','rhine-mine-1900-1','shared-steelworks-1900-1','shared-harbour-quay-1900-1']));expect(start.diagnostics.models).not.toContain('shared-cement-1930-1');
  await page.waitForTimeout(1_500);withinBudget(await budgets(page,['entry','regional','settlement','industry','coast']));
  // A session switch disposes the old scene: the second switch must not leave more behind than the first.
  const counts=()=>page.evaluate(()=>{const stats=window.__railProbe.stats();return {geometries:stats.geometries,textures:stats.textures,instances:stats.works.instances,sites:stats.works.sites};});
  const adopt=async()=>{await page.evaluate(async()=>{await window.__railProbe.adopt(window.__railProbe.snapshot());});await page.waitForFunction(()=>((window.__railProbe as unknown as {works?:WorksProbe}).works?.diagnostics().instances??0)>0&&window.__railProbe.stats().realism.calls.total>0,null,{timeout:90_000});await page.waitForTimeout(1_000);};
  const before=await counts();await adopt();const once=await counts();await adopt();const twice=await counts();
  expect(once.instances).toBe(before.instances);expect(twice.sites).toBe(5);expect(twice.geometries).toBeLessThanOrEqual(once.geometries);expect(twice.textures).toBeLessThanOrEqual(once.textures);expect(once.geometries).toBeLessThanOrEqual(before.geometries+2);
  expect(await page.evaluate(()=>window.__railProbe.stats().contextLost)).toBe(false);
  expect(errors).toEqual([]);
});
