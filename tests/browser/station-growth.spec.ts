import {test,expect,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';

const shots='artifacts/evidence/station-growth';
const watch=(page:Page)=>{const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});return errors;};
const shoot=async(page:Page,name:string)=>{mkdirSync(shots,{recursive:true});await page.waitForTimeout(400);await page.screenshot({path:`${shots}/${name}.png`});};
/** The same picture at the two supported widths. */
const shootBoth=async(page:Page,name:string)=>{for(const width of [1440,1210]){await page.setViewportSize({width,height:900});await page.waitForTimeout(250);await shoot(page,`${name}-${width}`);}await page.setViewportSize({width:1440,height:900});};
const snapshot=(page:Page)=>page.evaluate(()=>window.__railProbe.snapshot());
async function closeUp(page:Page,position:{x:number;y:number;z:number},steps=9){
  await page.evaluate(p=>window.__railProbe.focus(p),position);
  for(let step=0;step<steps;step++){await page.locator('#camera-zoom-in').click();await page.waitForTimeout(330);}
  await page.waitForTimeout(500);
}
/** A new Norwegian company with the suggested first line and its train. */
async function opening(page:Page){
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready);await page.locator('#choose-new-game').click();await page.locator('#free-game').click();await expect(page.locator('#main-menu')).toBeHidden({timeout:30000});
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  for(let index=0;index<2;index++){await page.locator('#place-station').click();await expect(page.locator('#commit-station')).toBeEnabled({timeout:40000});await page.locator('#commit-station').click();await expect(page.locator('#station-planner')).toBeHidden();}
  await page.locator('#plan').click();await expect(page.locator('#suggest-route')).toBeVisible();await page.locator('#suggest-route').click();
  await expect(page.locator('#commit-track')).toBeEnabled({timeout:90000});await page.locator('#commit-track').click();await expect(page.locator('#planner')).toBeHidden();
  // The line passes through Granli: the street it cuts gets its level crossing with the line.
  await expect.poll(async()=>(await snapshot(page)).operations.network.crossings.length,{timeout:60000}).toBe(1);
  await page.locator('#operations').click();await expect(page.locator('#quick-service-action')).toBeEnabled();await page.locator('#quick-service-action').click();
  await expect.poll(async()=>(await snapshot(page)).trains.length).toBe(1);
  if(await page.locator('#operations-panel').isVisible())await page.locator('#close-operations').click();
}

test('the card offers a second track where trains wait; two trains then stand side by side, and a goods shed doubles the load per stop',async({page})=>{
  test.setTimeout(600000);const errors=watch(page);await opening(page);
  const start=await snapshot(page),granli=start.stations[1]!;
  // A second train is bought at Granli and left standing: it holds the only platform.
  await page.locator('#operations').click();if(await page.locator('#manage-service').isVisible())await page.locator('#manage-service').click();
  await page.locator('#purchase-station').selectOption(granli.id);await page.locator('#purchase-train .office-action').click();await expect.poll(async()=>(await snapshot(page)).trains.length).toBe(2);await page.locator('#close-operations').click();
  const card=page.locator('#growth-card');await expect(card).toBeHidden();
  // The running train waits outside Granli; after a few days the card appears. Nothing was spent.
  await page.evaluate(()=>window.__railProbe.setSpeed(1));
  for(let step=0;step<40&&await card.isHidden();step++){await page.evaluate(()=>window.__railProbe.advanceDays(.5));await page.waitForTimeout(700);}
  await page.evaluate(()=>window.__railProbe.setSpeed(0));
  await expect(card).toBeVisible();await expect(card).toContainText(/Granli braucht ein zweites Gleis\. Züge standen (in 10 Tagen|seit Spielbeginn schon) \d+ Stunden vor dem Bahnhof\./);await expect(card.locator('.growth-build')).toHaveText(/Für \d{2,3}\.\d{3}\sNOK ausbauen/);
  const before=await snapshot(page);await shootBoth(page,'card');
  await card.locator('.growth-show').click();await shoot(page,'card-preview');expect((await snapshot(page)).company.cash).toBe(before.company.cash);
  await card.locator('.growth-build').click();await expect(page.locator('#toast')).toContainText('hat ein zweites Gleis');
  let state=await snapshot(page);const layout=state.stations[1]!.layout;if(layout.kind!=='single-platform')throw new Error('no platform');
  expect(layout.tracks).toHaveLength(1);expect(Object.keys(state.operations.network.turnouts)).toHaveLength(1);expect(before.company.cash-state.company.cash).toBeGreaterThan(8_000_000);expect(before.company.cash-state.company.cash).toBeLessThan(14_000_000);
  await expect(card).toBeHidden();
  const centre=state.railway.nodes.find(node=>node.id===granli.nodeId)!.position;await closeUp(page,centre,8);await shoot(page,'two-track-station');
  const throat=state.railway.nodes.find(node=>node.turnout)!.position;await closeUp(page,throat,9);await shoot(page,'station-throat');
  // The running train now calls on the second track, beside the standing one.
  await page.evaluate(()=>window.__railProbe.setSpeed(1));let beside=false;
  for(let step=0;step<500&&!beside;step++){state=await page.evaluate(()=>{window.__railProbe.advanceDays(.02);return window.__railProbe.snapshot();});const running=state.trains[0]!;beside=running.phase==='dwelling'&&layout.tracks![0]!.edgeIds.includes(running.motion.path.at(-1)!.edgeId as never);}
  await page.evaluate(()=>window.__railProbe.setSpeed(0));expect(beside,'the running train stood on track 2 beside the idle one').toBe(true);
  await closeUp(page,centre,9);await shoot(page,'two-trains-side-by-side');
  // Cost of the view with the throat turnout, its signals and both trains: inside the budget of 300 main calls and 2.0 million triangles.
  await closeUp(page,centre,5);await page.waitForTimeout(600);const cost=await page.evaluate(()=>{const g=window.__railProbe.graphics() as unknown as {calls:{main:number};triangles:{main:number}};return {calls:g.calls.main,triangles:g.triangles.main};});
  console.log(`Two-track station view: ${cost.calls} main draw calls, ${(cost.triangles/1e6).toFixed(2)} M triangles`);expect(cost.calls).toBeLessThanOrEqual(300);expect(cost.triangles).toBeLessThanOrEqual(2_000_000);
  // On the low tier the turnout and the second track are rebuilt in the plain look.
  await page.evaluate(()=>window.__railProbe.setGraphics('low'));await page.waitForTimeout(1500);await closeUp(page,throat,9);await shoot(page,'station-throat-low');await closeUp(page,centre,8);await shoot(page,'two-track-station-low');
  await page.evaluate(()=>window.__railProbe.setGraphics('high'));await page.waitForTimeout(1500);
  for(const train of state.trains)expect(state.operations.trainServices[train.id]!.passUntilLeg??null).toBeNull();
  // The station card offers the goods shed with its price.
  // Click the station building: it stands 12 m beside the first track.
  const building={x:centre.x+Math.cos(layout.orientationRad)*12,y:centre.y+3,z:centre.z-Math.sin(layout.orientationRad)*12};await closeUp(page,centre,6);
  const screen=await page.evaluate(p=>window.__railProbe.project(p),building);await page.mouse.click(screen.x,screen.y);
  const options=page.locator('#context-panel .station-growth-options');await expect(options).toBeVisible({timeout:10000});await expect(options).toContainText('Bahnsteiggleise: 2 · Fracht pro Halt: 80 Einheiten');
  await expect(options.locator('.station-growth-goods-shed')).toHaveText(/Güterschuppen · 40\.000\sNOK/);await shootBoth(page,'station-card');
  await options.locator('.station-growth-goods-shed').click();await expect(page.locator('#toast')).toContainText('Güterschuppen in');
  state=await snapshot(page);const grown=state.stations[1]!.layout;if(grown.kind!=='single-platform')throw new Error('no platform');expect(grown.freight?.kind).toBe('goods-shed');
  await expect(page.locator('#context-panel .station-growth-options')).toContainText('Fracht pro Halt: 160 Einheiten');
  // The shed stands past the platform on the building side.
  const shedAt={x:centre.x+Math.cos(layout.orientationRad)*14.25+Math.sin(layout.orientationRad)*33,y:centre.y,z:centre.z-Math.sin(layout.orientationRad)*14.25+Math.cos(layout.orientationRad)*33};
  await page.locator('#close-context').click();await closeUp(page,shedAt,9);await shoot(page,'goods-shed');
  expect(errors).toEqual([]);
});

test('the preview company: the railway cuts Granli in two; the card builds a level crossing and the houses get their paths back',async({page})=>{
  test.setTimeout(300000);const errors=watch(page);
  await page.goto('/?skip-menu=1&lang=de');await page.waitForFunction(()=>window.__railProbe?.ready);await page.getByRole('button',{name:'Pause',exact:true}).click();
  const doors=()=>page.evaluate(()=>{const access=window.__railProbe.settlementAccess(),granli=window.__railProbe.snapshot().towns[1]!.id;let connected=0,blocked=0;for(const [id,status] of Object.entries(access.access)){const entrance=access.navigation.entrances[id];if(!entrance||entrance.townId!==granli||entrance.kind==='station')continue;if(status==='connected')connected++;else if(status==='blocked')blocked++;}return {connected,blocked};});
  const card=page.locator('#growth-card');await expect(card).toBeVisible({timeout:30000});await expect(card).toContainText(/Die Bahn teilt Granli: \d+ Häuser haben keinen Weg zum Bahnhof/);await expect(card.locator('.growth-build')).toHaveText(/Bahnübergang für 1\.500\sNOK bauen/);
  const before=await doors();expect(before.blocked).toBeGreaterThan(0);await shootBoth(page,'crossing-card');
  await card.locator('.growth-show').click();await shoot(page,'crossing-before');
  const cash=(await snapshot(page)).company.cash;await card.locator('.growth-build').click();await expect(page.locator('#toast')).toContainText('Bahnübergang in Granli gebaut');
  const state=await snapshot(page);expect(state.operations.network.crossings).toHaveLength(1);expect(cash-state.company.cash).toBe(150_000);
  await expect.poll(async()=>(await doors()).blocked,{timeout:30000}).toBe(0);const after=await doors();expect(after.connected).toBe(before.connected+before.blocked);
  console.log(`Granli doors: ${before.connected} connected and ${before.blocked} blocked before, ${after.connected} connected and ${after.blocked} blocked after the crossing`);
  await expect(card).toBeHidden();
  await closeUp(page,state.operations.network.crossings[0]!.position,10);await shoot(page,'level-crossing-close');
  await closeUp(page,state.operations.network.crossings[0]!.position,6);await shoot(page,'level-crossing-wide');
  expect(errors).toEqual([]);
});
