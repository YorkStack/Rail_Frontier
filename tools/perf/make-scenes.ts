/** Builds the three railway scenes the performance views need and stores them as game states:
 * a two-track station with two trains side by side, a passing loop in the forest with two
 * trains crossing, and the level crossing on the same line seen from close by.
 * It plays the same journeys as station-growth.spec.ts and branch-and-loop.spec.ts through
 * the real interface, so the states are ones a player can reach. Rerun it after a save
 * schema change or when those journeys change:
 *   npx tsx tools/perf/make-scenes.ts <baseUrl> [outFile]
 * Needs a test-mode build being served. Takes a few minutes. */
import {chromium,type Page} from '@playwright/test';
import {writeFileSync} from 'node:fs';

const [baseUrl='http://127.0.0.1:5194',outFile='tests/browser/fixtures/perf-scenes.json']=process.argv.slice(2);
type Vec={x:number;y:number;z:number};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type State=any;
const snapshot=(page:Page):Promise<State>=>page.evaluate('window.__railProbe.snapshot()');
/** The camera offset the spec helper `closeUp(position,steps)` ends at: focus, then `steps` zoom clicks of one fifth each. */
const closeOffset=(steps:number):Vec=>{const k=.8**steps;return {x:160*k,y:110*k,z:190*k};};
const poll=async(check:()=>Promise<boolean>,timeoutMs:number,what:string)=>{const end=Date.now()+timeoutMs;while(Date.now()<end){if(await check())return;await new Promise(resolve=>setTimeout(resolve,250));}throw new Error(`Timed out: ${what}`);};

async function opening(page:Page):Promise<void>{
  await page.goto(`${baseUrl}/?lang=de`);await page.waitForFunction('window.__railProbe?.ready===true',null,{timeout:120_000});await page.locator('#choose-new-game').click();await page.locator('#free-game').click();
  await page.locator('#main-menu').waitFor({state:'hidden',timeout:60_000});await page.getByRole('button',{name:'Pause',exact:true}).click();
  for(let index=0;index<2;index++){await page.locator('#place-station').click();await poll(()=>page.locator('#commit-station').isEnabled(),60_000,'station site');await page.locator('#commit-station').click();await page.locator('#station-planner').waitFor({state:'hidden'});}
  await page.locator('#plan').click();await page.locator('#suggest-route').waitFor();await page.locator('#suggest-route').click();
  await poll(()=>page.locator('#commit-track').isEnabled(),120_000,'suggested route');await page.locator('#commit-track').click();await page.locator('#planner').waitFor({state:'hidden'});
  await poll(async()=>(await snapshot(page)).operations.network.crossings.length===1,60_000,'level crossing with the line');
  await page.locator('#operations').click();await poll(()=>page.locator('#quick-service-action').isEnabled(),20_000,'quick service');await page.locator('#quick-service-action').click();
  await poll(async()=>(await snapshot(page)).trains.length===1,20_000,'first train');
  if(await page.locator('#operations-panel').isVisible())await page.locator('#close-operations').click();
}
async function buySecondTrain(page:Page,stationId:string):Promise<void>{
  await page.locator('#operations').click();if(await page.locator('#manage-service').isVisible())await page.locator('#manage-service').click();
  await page.locator('#purchase-station').selectOption(stationId);await page.locator('#purchase-train .office-action').click();await poll(async()=>(await snapshot(page)).trains.length===2,20_000,'second train');
}

const browser=await chromium.launch({channel:'chrome',headless:true}),states:Record<string,State>={},views:Record<string,{state:string;target:Vec;offset:Vec;note:string}>={};

{ // Two-track station: the second train stands at Granli, the running one waits outside until the office offers the second track.
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});await opening(page);
  const start=await snapshot(page),granli=start.stations[1];await buySecondTrain(page,granli.id);await page.locator('#close-operations').click();
  const card=page.locator('#growth-card');await page.evaluate('window.__railProbe.setSpeed(1)');
  for(let step=0;step<60&&await card.isHidden();step++){await page.evaluate('window.__railProbe.advanceDays(.5)');await page.waitForTimeout(700);}
  await page.evaluate('window.__railProbe.setSpeed(0)');await card.locator('.growth-build').click();await page.waitForTimeout(1500);
  let state=await snapshot(page);const layout=state.stations[1].layout,centre:Vec=state.railway.nodes.find((node:State)=>node.id===granli.nodeId).position;
  if(!layout.tracks?.length)throw new Error('The second track was not built');
  await page.evaluate('window.__railProbe.setSpeed(1)');let beside=false;
  for(let step=0;step<600&&!beside;step++){state=await page.evaluate('(()=>{window.__railProbe.advanceDays(.02);return window.__railProbe.snapshot();})()');const running=state.trains[0];beside=running.phase==='dwelling'&&layout.tracks[0].edgeIds.includes(running.motion.path.at(-1).edgeId);}
  await page.evaluate('window.__railProbe.setSpeed(0)');if(!beside)throw new Error('The trains never stood side by side');
  state=await snapshot(page);states.station=state;views['two-track-station']={state:'station',target:centre,offset:closeOffset(5),note:'Granli with its second platform track; both trains stand side by side.'};
  const crossing:Vec=state.operations.network.crossings[0].position;views['level-crossing']={state:'station',target:crossing,offset:closeOffset(10),note:'The level crossing the first line gets in Granli, from close by.'};
  await page.close();console.log('two-track-station and level-crossing recorded');
}
{ // Passing loop: second train on the same route, the office builds the loop, both trains are on loop track at once.
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});await opening(page);
  const before=await snapshot(page);await buySecondTrain(page,before.stations[1].id);
  const second=(await snapshot(page)).trains[1].id;await page.locator('#assign-train').selectOption(second);await page.locator('#assign-route-select').selectOption(before.routes[0].id);
  const offer=page.locator('#assign-route .loop-offer');await offer.waitFor({timeout:20_000});await offer.locator('.loop-build').click();await page.waitForTimeout(800);await offer.locator('.loop-build').click();
  await poll(async()=>(await snapshot(page)).operations.network.loops.length===1,30_000,'passing loop');
  const built=await snapshot(page),loop=built.operations.network.loops[0];
  await page.evaluate('window.__railProbe.setSpeed(1)');let held=false;
  for(let step=0;step<200&&!held;step++){const state=await page.evaluate('(()=>{window.__railProbe.advanceDays(.02);return window.__railProbe.snapshot();})()'),first=state.trains[0];held=first.phase==='blocked'&&Boolean(state.operations.trainServices[first.id]?.hold?.loopKey);}
  await page.evaluate('window.__railProbe.setSpeed(0)');
  await page.locator('#assign-route .office-action').click();await poll(async()=>(await snapshot(page)).trains[1].routeId===before.routes[0].id,20_000,'second train assigned');await page.locator('#close-operations').click();
  const toe:Vec=built.railway.nodes.find((node:State)=>node.id===loop.nodeA).position,far:Vec=built.railway.nodes.find((node:State)=>node.id===loop.nodeB).position,middle={x:(toe.x+far.x)/2,y:(toe.y+far.y)/2,z:(toe.z+far.z)/2};
  const loopEdges=new Set(built.railway.edges.filter((edge:State)=>edge.preferred).map((edge:State)=>edge.id));
  await page.evaluate('window.__railProbe.setSpeed(1)');let crossed:State=null;
  for(let step=0;step<900&&!crossed;step++){const state=await page.evaluate('(()=>{window.__railProbe.advanceDays(.02);return window.__railProbe.snapshot();})()');if(state.trains.filter((train:State)=>loopEdges.has(train.motion.path[train.motion.leg]?.edgeId)).length===2)crossed=state;}
  await page.evaluate('window.__railProbe.setSpeed(0)');if(!crossed)throw new Error('The trains never met in the loop');
  states.loop=await snapshot(page);views['passing-loop']={state:'loop',target:middle,offset:closeOffset(6),note:'The passing loop in the forest between Sundvik and Granli with both trains on loop track.'};
  await page.close();console.log('passing-loop recorded');
}
await browser.close();writeFileSync(outFile,JSON.stringify({note:`Written by tools/perf/make-scenes.ts; game states reached through the real interface (save schema ${states.station.schemaVersion}).`,states,views})+'\n');console.log(`wrote ${outFile}`);
