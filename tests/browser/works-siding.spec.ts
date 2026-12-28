import {expect,test,type Page} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync} from 'node:fs';
import type {GameState,Id} from '../../src/domain/model.js';
import type {WorksProbe} from '../../src/rendering/works/works-renderer.js';

// The acceptance journey of the private siding and the works railway, on the Tyne steel line of
// tests/siding-fixture.ts: card, gold preview, build, freight train, loading at the works, works shunter.
const shots='artifacts/evidence/works-siding',fixturePath='artifacts/siding/tyne-steel.json';
interface Fixture {state:GameState;harbour:Id<'station'>;sunderland:Id<'station'>;east:Id<'station'>;worksId:Id<'industry'>}
const watch=(page:Page)=>{const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});return errors;};
const shoot=async(page:Page,name:string)=>{mkdirSync(shots,{recursive:true});await page.waitForTimeout(400);await page.screenshot({path:`${shots}/${name}.png`});};
const snapshot=(page:Page)=>page.evaluate(()=>window.__railProbe.snapshot());
const look=(page:Page,target:{x:number;y:number;z:number},offset:{x:number;y:number;z:number})=>page.evaluate(([t,o])=>{(window.__railProbe as unknown as {works:WorksProbe}).works.look(t!,o!);},[target,offset]);
const fixture=():Fixture=>{
  if(!existsSync(fixturePath))execFileSync('npx',['tsx','tools/siding-fixture.ts',fixturePath],{stdio:'inherit'});
  return JSON.parse(readFileSync(fixturePath,'utf8')) as Fixture;
};
async function openSteelLine(page:Page,data:Fixture){
  await page.goto('/?world=tyne&skip-menu=1&lang=de&gfx=high');await page.waitForFunction(()=>window.__railProbe?.ready===true,null,{timeout:120_000});
  await page.evaluate(async state=>{await window.__railProbe.adopt(state);window.__railProbe.setSpeed(0);},data.state);
  await page.waitForFunction(()=>((window.__railProbe as unknown as {works?:WorksProbe}).works?.diagnostics().instances??0)>0,null,{timeout:120_000});
}
const openCard=async(page:Page)=>{await page.locator('#operations').click();const more=page.locator('#advanced-operations');if(!await more.evaluate(node=>(node as HTMLDetailsElement).open))await more.locator('summary').first().click();await page.locator('#industry-list button',{hasText:'Stahlwerk'}).click();await expect(page.locator('#context-panel')).toBeVisible();};

test('Tyne steelworks: "Gleis anschließen" shows price and gold preview, builds the siding, and a freight train loads at the works',async({page})=>{
  test.setTimeout(600_000);page.setDefaultTimeout(40_000);const errors=watch(page),data=fixture();await openSteelLine(page,data);
  const before=await snapshot(page),steelworks=before.industries.find(industry=>industry.id===data.worksId)!;
  await openCard(page);
  // The card: one button with the price, what is built, and where trains can go from there.
  const offer=page.locator('#context-panel .siding-offer');await expect(offer).toBeVisible({timeout:20_000});await expect(offer).toHaveText(/Gleis anschließen · [\d.]+\s?(NOK|kr|£|GBP)?/);
  await expect(page.locator('#context-panel .siding-facts')).toContainText('240 Einheiten pro Halt statt 80');await expect(page.locator('#context-panel .siding-reaches')).toContainText('Züge fahren vom Werk nach');
  for(const width of [1440,1210]){await page.setViewportSize({width,height:900});await page.waitForTimeout(300);await shoot(page,`card-${width}`);const box=await page.locator('#context-panel .siding-options').boundingBox();expect(box!.x+box!.width,'the card stays on screen').toBeLessThanOrEqual(width);}
  await page.setViewportSize({width:1440,height:900});
  // First click: gold on the map, nothing built.
  await offer.click();await expect(page.locator('#context-panel .siding-build')).toBeVisible();await expect(page.locator('#context-panel .siding-confirm')).toContainText('in Gold');
  expect((await snapshot(page)).stations.length).toBe(before.stations.length);
  await look(page,{...steelworks.position,z:steelworks.position.z+120},{x:-60,y:420,z:330});await shoot(page,'preview-gold');
  // Second click builds turnout, branch, loading track and loading point.
  await page.locator('#context-panel .siding-build').click();
  await page.waitForFunction(count=>window.__railProbe.snapshot().stations.length===count+1,before.stations.length,{timeout:20_000});
  const built=await snapshot(page),siding=built.stations.find(station=>station.layout.kind==='works-siding')!,layout=siding.layout;if(layout.kind!=='works-siding')throw new Error('no siding');
  expect(layout.industryId).toBe(data.worksId);expect(before.company.cash-built.company.cash).toBeGreaterThan(3_000_000);expect(Object.keys(built.operations.network.turnouts)).toHaveLength(Object.keys(before.operations.network.turnouts).length+1);
  const node=(id:string)=>built.railway.nodes.find(item=>item.id===id)!.position,turnout=node(layout.turnoutNodeId!),stop=node(layout.stopNodeId),throat=node(layout.throatNodeId);
  await page.waitForTimeout(2_500);
  // The works did not move away from its own track.
  const ground=(await page.evaluate(()=>(window.__railProbe as unknown as {works:WorksProbe}).works.grounds())).find(item=>item.model==='shared-steelworks-1900-1')!;
  expect(Math.hypot(ground.x-layout.seat.x,ground.z-layout.seat.z)).toBeLessThan(.5);
  await look(page,{x:(stop.x+throat.x)/2,y:stop.y,z:(stop.z+throat.z)/2},{x:-150,y:120,z:170});await shoot(page,'siding-loading-track');
  await look(page,turnout,{x:40,y:55,z:90});await shoot(page,'siding-turnout');
  await look(page,{x:(turnout.x+stop.x)/2,y:stop.y,z:(turnout.z+stop.z)/2},{x:-80,y:520,z:420});await shoot(page,'siding-whole');
  await look(page,stop,{x:18,y:9,z:22});await shoot(page,'siding-buffer-stop');
  // The card now offers the freight train; one click buys it, makes the shuttle and sends it off.
  await openCard(page);await expect(page.locator('#context-panel .siding-connected')).toContainText('240 Einheiten Fracht pro Halt');
  const freight=page.locator('#context-panel .siding-freight');await expect(freight).toBeVisible();await shoot(page,'card-connected');await freight.click();
  await page.waitForFunction(()=>window.__railProbe.snapshot().trains.length===1,null,{timeout:20_000});
  const running=await snapshot(page),route=running.routes.at(-1)!,train=running.trains[0]!;
  expect(route.stops).toEqual([siding.id,data.east,data.harbour]);expect(train.routeId).toBe(route.id);
  // The works is a stop in the route list, with its name and the works icon.
  await page.locator('#operations').click();const customize=page.locator('#service-customize');if(!await customize.evaluate(node=>(node as HTMLDetailsElement).open))await customize.locator('summary').first().click();
  await expect(page.locator('#route-next-stop')).toContainText('Stahlwerk (Anschlussgleis)');await page.locator('#route-next-stop').selectOption(siding.id);await page.locator('#route-add-stop').click();
  await expect(page.locator('#route-draft li.works-stop')).toContainText('Stahlwerk (Anschlussgleis)');await expect(page.locator('#route-draft li.works-stop svg')).toHaveCount(1);await shoot(page,'route-stop-list');
  await page.locator('#close-operations').click();
  // The train loaded steel at the works on its first call and carries it to the harbour.
  expect(train.cargo.filter(lot=>lot.kind==='steel').reduce((sum,lot)=>sum+lot.quantity,0)).toBeGreaterThan(0);
  await look(page,{x:(stop.x+throat.x)/2,y:stop.y,z:(stop.z+throat.z)/2},{x:-70,y:38,z:80});await shoot(page,'train-loads-at-works');
  await page.evaluate(()=>window.__railProbe.setSpeed(1));
  let delivered=0;for(let step=0;step<400&&delivered===0;step++)delivered=await page.evaluate(()=>{window.__railProbe.advanceDays(.25);return window.__railProbe.snapshot().operations.delivered.steel??0;});
  expect(delivered,'steel reached the export harbour').toBeGreaterThan(0);
  const after=await snapshot(page);expect(after.company.ledger.some(entry=>entry.category==='freight'&&entry.amount>0)).toBe(true);
  expect(errors).toEqual([]);
});

test('works railway: the shunter moves ladle and ingot cars while the steelworks runs, stands when it stalls, and stays within the budgets',async({page})=>{
  test.setTimeout(420_000);page.setDefaultTimeout(40_000);const errors=watch(page),data=fixture();await openSteelLine(page,data);
  const rakes=()=>page.evaluate(()=>(window.__railProbe as unknown as {works:WorksProbe}).works.rakes()),diagnostics=()=>page.evaluate(()=>(window.__railProbe as unknown as {works:WorksProbe}).works.diagnostics());
  const first=await rakes();expect(first).toHaveLength(1);const rake=first[0]!;
  expect(rake.siteId).toBe(data.worksId);expect(rake.models).toEqual(['shared-works-shunter-1900','shared-works-ladle-car','shared-works-ingot-car','shared-works-ingot-car']);expect(rake.lengthM).toBeGreaterThan(120);
  expect((await diagnostics()).railway).toMatchObject({runs:1,tracks:1,skipped:[]});
  // Running: the rake is on its way. Two pictures two seconds apart.
  await page.evaluate(id=>{const handle=(window.__railProbe as unknown as {works:WorksProbe}).works;window.__railProbe.setSpeed(1);handle.force(id,'active');},data.worksId);
  await page.waitForFunction(()=>{const item=(window.__railProbe as unknown as {works:WorksProbe}).works.rakes()[0]!;return item.moving&&item.distanceM>12&&item.distanceM<item.travelM-30;},null,{timeout:120_000});
  const middle={x:(rake.a.x+rake.b.x)/2,y:rake.a.y,z:(rake.a.z+rake.b.z)/2};
  // The camera stands in front of the works, on the side the track runs along.
  const seat=(await page.evaluate(()=>(window.__railProbe as unknown as {works:WorksProbe}).works.grounds())).find(item=>item.model==='shared-steelworks-1900-1')!,along={x:(rake.b.x-rake.a.x)/rake.lengthM,z:(rake.b.z-rake.a.z)/rake.lengthM},side=(seat.x-rake.a.x)*along.z-(seat.z-rake.a.z)*along.x>0?-1:1,front={x:along.z*side,z:-along.x*side};
  const from=(out:number,up:number,slide:number)=>({x:front.x*out+along.x*slide,y:up,z:front.z*out+along.z*slide});
  const before=await rakes(),watchAt={x:before[0]!.x+along.x*12,y:before[0]!.y+1.5,z:before[0]!.z+along.z*12};await look(page,watchAt,from(30,11,-14));await shoot(page,'shunter-0s');
  await page.waitForTimeout(1_600);const later=await rakes();await shoot(page,'shunter-2s');
  const moved=Math.abs(later[0]!.distanceM-before[0]!.distanceM);expect(moved,'metres in about two seconds').toBeGreaterThan(1.5);expect(moved).toBeLessThan(12);
  await look(page,middle,from(120,85,-30));await shoot(page,'works-railway-whole');
  // Stalled: the works clock coasts to a stand and the rake with it.
  await page.evaluate(id=>{(window.__railProbe as unknown as {works:WorksProbe}).works.force(id,'stalled');},data.worksId);await page.waitForTimeout(7_000);
  const stood=await rakes();await page.waitForTimeout(2_000);const still=await rakes();expect(still[0]!.distanceM).toBe(stood[0]!.distanceM);expect(still[0]!.moving).toBe(false);
  await look(page,{x:still[0]!.x+along.x*12,y:still[0]!.y+1.5,z:still[0]!.z+along.z*12},from(30,11,-14));await shoot(page,'shunter-stalled');
  const writes=(await diagnostics()).railway.writes;await page.waitForTimeout(1_500);expect((await diagnostics()).railway.writes,'a standing rake writes nothing').toBe(writes);
  // It resumes where it stood.
  await page.evaluate(id=>{(window.__railProbe as unknown as {works:WorksProbe}).works.force(id,'active');},data.worksId);await page.waitForTimeout(2_500);
  const resumed=await rakes();expect(Math.abs(resumed[0]!.distanceM-still[0]!.distanceM)).toBeLessThan(9);expect(resumed[0]!.distanceM).not.toBe(still[0]!.distanceM);
  // Budgets: what the works, railway included, add to a view; and the whole view.
  const views=await page.evaluate(async target=>{
    const probe=window.__railProbe,handle=(probe as unknown as {works:WorksProbe}).works,frames=(count:number)=>new Promise<void>(resolve=>{const step=()=>{if(--count<=0)resolve();else requestAnimationFrame(step);};requestAnimationFrame(step);});
    const result:{name:string;main:number;triangles:number;worksCalls:number;worksTriangles:number}[]=[];
    for(const [name,offset] of [['close',{x:70,y:45,z:85}],['mid',{x:-230,y:150,z:260}],['yard',{x:-40,y:30,z:60}]] as const){
      handle.look(target,offset);await frames(20);const shown=probe.stats();handle.show(false);await frames(3);const hidden=probe.stats();handle.show(true);await frames(2);
      result.push({name,main:shown.realism.calls.main,triangles:shown.realism.triangles.main,worksCalls:shown.realism.calls.main-hidden.realism.calls.main,worksTriangles:shown.realism.triangles.main-hidden.realism.triangles.main});
    }
    return result;
  },middle);
  console.log('works railway views',JSON.stringify(views));
  for(const view of views){expect(view.worksCalls,`${view.name}: works draw calls`).toBeLessThanOrEqual(14);expect(view.worksTriangles,`${view.name}: works triangles`).toBeLessThanOrEqual(60_000);expect(view.main,`${view.name}: main calls`).toBeLessThanOrEqual(300);expect(view.triangles,`${view.name}: main triangles`).toBeLessThanOrEqual(2_000_000);}
  // Low tier: the rake stands and costs no more draws.
  const high=await diagnostics();await page.evaluate(()=>{window.__railProbe.setGraphics('low');});await page.waitForTimeout(1_500);
  const low0=await rakes();await page.waitForTimeout(1_500);const low1=await rakes(),low=await diagnostics();expect(low1[0]!.x).toBe(low0[0]!.x);expect(low.motion).toBe(false);expect(low.calls).toBeLessThanOrEqual(high.calls);
  await look(page,{x:low1[0]!.x+along.x*12,y:low1[0]!.y+1.5,z:low1[0]!.z+along.z*12},from(30,11,-14));await shoot(page,'shunter-low-tier');
  expect(errors).toEqual([]);
});
