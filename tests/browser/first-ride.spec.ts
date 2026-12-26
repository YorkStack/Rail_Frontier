import {test,expect,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';

const shot=async(page:Page,name:string)=>{mkdirSync('artifacts/evidence',{recursive:true});await page.screenshot({path:`artifacts/evidence/first-ride-${name}.png`});};
const boxes=(page:Page,selectors:string[])=>page.evaluate(list=>list.map(selector=>{const node=document.querySelector<HTMLElement>(selector);if(!node||node.getClientRects().length===0)return null;const r=node.getBoundingClientRect();return {selector,left:r.left,top:r.top,right:r.right,bottom:r.bottom};}),selectors);
const overlap=(a:{left:number;top:number;right:number;bottom:number},b:{left:number;top:number;right:number;bottom:number})=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
/** Exactly one gold (primary) call to action may be visible while the guided ride is active. */
const goldButtons=(page:Page)=>page.evaluate(()=>['#tutorial-action','#commit-station','#commit-track','#suggest-route','#quick-service-action.gold','#first-ride-continue'].filter(selector=>{const node=document.querySelector<HTMLButtonElement>(selector);if(!node||node.getClientRects().length===0||node.disabled)return false;if(selector==='#suggest-route')return document.querySelector<HTMLElement>('#planner')!.dataset.phase==='start';return true;}));

for(const viewport of [{width:1440,height:900,language:'en'},{width:1210,height:900,language:'de'}] as const)
test(`first ride plays from the menu to the first fare through the real interface at ${viewport.width}×${viewport.height} (${viewport.language})`,async({page})=>{
  test.setTimeout(420000);const tag=`${viewport.width}-${viewport.language}`,german=viewport.language==='de';
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});
  await page.setViewportSize(viewport);await page.goto(german?'/?lang=de':'/');await page.waitForFunction(()=>window.__railProbe?.ready);
  await page.locator('#choose-new-game').click();await expect(page.locator('#new-game span')).toHaveText(german?'Erste Fahrt':'First ride');await page.locator('#new-game').click();
  await expect(page.getByRole('region',{name:german?'Hauptmenü':'Main menu'})).toBeHidden();
  const card=page.locator('#tutorial-card'),step=page.locator('#tutorial-step'),stepText=(n:number)=>german?`SCHRITT ${n} VON 7`:`STEP ${n} OF 7`;

  // 1 + 2: two stations, each one click on the card and one on "Build station".
  for(const [index,town] of ['Sundvik','Granli'].entries()) {
    await expect(step).toHaveText(stepText(index+1));await expect(page.locator('#tutorial-title')).toHaveText(german?['Dein erster Bahnhof','Ein Ziel für deine Fahrgäste'][index]!:['Your first station','Somewhere to go'][index]!);
    await expect(page.locator('#tutorial-instruction')).toContainText(town);expect(await goldButtons(page)).toEqual(['#tutorial-action']);
    if(index===0)await shot(page,`${tag}-1-start`);
    await page.locator('#tutorial-action').click();
    await expect(page.locator('#station-planner')).toBeVisible();await expect(card).toBeVisible();await expect(card).toHaveClass(/flow-compact/);await expect(page.locator('#tutorial-action')).toBeHidden();
    await expect(page.locator('#station-orientation')).toHaveValue('55');await expect(page.locator('#station-selection')).toContainText(town);
    await expect(page.locator('#commit-station')).toBeEnabled({timeout:30000});expect(await goldButtons(page)).toEqual(['#commit-station']);
    const [guide,panel]=await boxes(page,['#tutorial-card','#station-planner']);expect(guide&&panel&&!overlap(guide,panel)).toBe(true);
    if(index===0)await shot(page,`${tag}-2-station-tool`);
    await page.locator('#commit-station').click();
    if(index===0)await expect(page.locator('#flow-cheer')).toContainText(german?'Der erste Bahnhof steht. Sundvik ist auf der Karte.':'Your first station is up. Sundvik is on the map.');
  }
  expect(await page.evaluate(()=>{const state=window.__railProbe.snapshot();return state.stations.map(station=>state.towns.find(town=>town.id===station.townId)?.name);})).toEqual(['Sundvik','Granli']);

  // 3 + 4: suggested route, shown with its price, confirmed with one click.
  await expect(step).toHaveText(stepText(3));await page.locator('#tutorial-action').click();
  await expect(page.locator('#planner')).toBeVisible();await expect(card).toBeVisible();await expect(card).toHaveClass(/flow-compact/);
  await expect(page.locator('#suggest-route')).toBeVisible();await expect(page.locator('#suggest-route')).toContainText('Sundvik ↔ Granli');expect(await goldButtons(page)).toEqual(['#suggest-route']);
  await shot(page,`${tag}-3-track-tool`);
  await page.locator('#suggest-route').click();
  await expect(page.locator('#commit-track')).toBeEnabled({timeout:60000});await expect(step).toHaveText(stepText(4));await expect(page.locator('#suggest-route')).toBeHidden();
  const quoted=Number(await page.locator('#quote-cost').getAttribute('data-cost'));expect(quoted).toBeGreaterThan(0);expect(await goldButtons(page)).toEqual(['#commit-track']);
  {const [guide,panel]=await boxes(page,['#tutorial-card','#planner']);expect(guide&&panel&&!overlap(guide,panel)).toBe(true);}
  await shot(page,`${tag}-4-route-proposed`);
  const cashBeforeTrack=await page.evaluate(()=>window.__railProbe.snapshot().company.cash);
  await page.locator('#commit-track').click();await expect(step).toHaveText(stepText(5));
  expect(await page.evaluate(()=>window.__railProbe.snapshot().company.cash)).toBe(cashBeforeTrack-quoted);
  await expect(page.locator('#flow-cheer')).toContainText(german?'Die Gleise liegen.':'Track laid.');

  // 5 + 6: one recommended train, one button buys it, creates the shuttle and starts it.
  await page.locator('#tutorial-action').click();await expect(page.locator('#quick-service')).toBeVisible();
  await expect(page.locator('#quick-service-title')).toHaveText('Sundvik ↔ Granli');await expect(page.locator('#service-customize')).not.toHaveAttribute('open','');await expect(page.locator('#purchase-station')).toBeHidden();
  await expect(page.locator('#quick-service-action')).toBeFocused();expect(await goldButtons(page)).toEqual(['#quick-service-action.gold']);
  {const [guide,panel]=await boxes(page,['#tutorial-card','#operations-panel']);expect(guide&&panel&&!overlap(guide,panel)).toBe(true);}
  await shot(page,`${tag}-5-office`);
  const cashBeforeTrain=await page.evaluate(()=>window.__railProbe.snapshot().company.cash);
  await page.locator('#quick-service-action').click();
  await expect(step).toHaveText(stepText(7));await expect(page.locator('#operations-panel')).toBeHidden();
  const started=await page.evaluate(()=>{const state=window.__railProbe.snapshot(),train=state.trains[0]!,route=state.routes[0]!;return {trains:state.trains.length,routes:state.routes.length,assigned:train.routeId===route.id,mode:route.mode,stops:route.stops,stations:state.stations.map(station=>station.id),cash:state.company.cash,speed:document.querySelector('[data-speed="0"]')!.getAttribute('aria-pressed')};});
  expect(started).toMatchObject({trains:1,routes:1,assigned:true,mode:'shuttle',speed:'true'});expect(started.stops).toEqual(started.stations);expect(started.cash).toBeLessThan(cashBeforeTrain);

  // 7: follow the train; the first real fare ends the ride with a success card.
  await expect(page.locator('#tutorial-action')).toHaveText(german?'Zug begleiten':'Follow the train');expect(await goldButtons(page)).toEqual(['#tutorial-action']);
  await page.locator('#tutorial-action').click();await expect(page.locator('[data-speed="2"]')).toHaveAttribute('aria-pressed','true');
  await shot(page,`${tag}-6-following`);
  await page.locator('[data-speed="8"]').click();
  const success=page.locator('#first-ride-success');await expect(success).toBeVisible({timeout:300000});
  await expect(page.locator('[data-speed="0"]')).toHaveAttribute('aria-pressed','true');await expect(card).toBeHidden();await expect(page.locator('#first-ride-continue')).toBeFocused();
  const result=await page.evaluate(()=>{const state=window.__railProbe.snapshot();return {status:state.learning?.status,passengers:state.operations.delivered.passengers,fares:state.company.ledger.filter(entry=>entry.amount>0&&(entry.category==='passenger'||entry.category==='mail')).reduce((sum,entry)=>sum+entry.amount,0)};});
  expect(result.status).toBe('complete');expect(result.passengers).toBeGreaterThan(0);expect(result.fares).toBeGreaterThan(0);
  await expect(page.locator('#first-ride-success-title')).toHaveText(german?'Deine Bahn fährt!':'Your railway is running!');
  await expect(page.locator('#first-ride-success-copy')).toContainText(String(result.passengers));await expect(page.locator('#first-ride-success-copy')).toContainText(new Intl.NumberFormat(german?'de-DE':'en').format(Math.round(result.fares/100)));
  await expect(page.locator('#first-ride-next strong')).not.toBeEmpty();expect(await goldButtons(page)).toEqual(['#first-ride-continue']);
  const layout=await boxes(page,['#first-ride-success','.control-deck','.clock-deck','.masthead']);expect(layout[0]).not.toBeNull();
  expect(layout[0]!.left).toBeGreaterThanOrEqual(0);expect(layout[0]!.right).toBeLessThanOrEqual(viewport.width);expect(layout[0]!.bottom).toBeLessThanOrEqual(viewport.height);
  for(const other of layout.slice(1))if(other)expect(overlap(layout[0]!,other),`success card overlaps ${other.selector}`).toBe(false);
  await shot(page,`${tag}-7-success`);

  // Hand-over to free play: time resumes, one goal is shown, the rest is one click away.
  await page.locator('#first-ride-continue').click();await expect(success).toBeHidden();await expect(page.locator('[data-speed="0"]')).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('.objective-row:visible')).toHaveCount(1);await page.locator('#objective-toggle').click();await expect(page.locator('.objective-row:visible')).toHaveCount(5);
  await shot(page,`${tag}-8-free-play`);
  expect(errors).toEqual([]);
});

test('a station built in the wrong place never strands the first ride',async({page})=>{
  test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});
  await page.goto('/');await page.waitForFunction(()=>window.__railProbe?.ready);await page.locator('#choose-new-game').click();await page.locator('#new-game').click();
  await page.locator('#tutorial-action').click();await expect(page.locator('#commit-station')).toBeEnabled({timeout:30000});
  // Move the gold preview halfway to Granli: far outside Sundvik's catchment.
  await page.getByRole('button',{name:'Overview'}).click();await page.waitForTimeout(1200);
  const far=await page.evaluate(()=>{const [a,b]=window.__railProbe.snapshot().towns;return window.__railProbe.project({x:(a!.position.x+b!.position.x)/2,y:(a!.position.y+b!.position.y)/2,z:(a!.position.z+b!.position.z)/2});});
  expect(far.visible).toBe(true);await page.mouse.click(far.x,far.y);
  await expect(page.locator('#tutorial-instruction')).toContainText('too far from Sundvik');await expect(page.locator('#tutorial-recover')).toHaveText('Put it back in Sundvik');
  // Building there is allowed and costs money, but the ride stays on step 1 and says how to carry on.
  await expect(page.locator('#commit-station')).toBeEnabled({timeout:30000});await page.locator('#commit-station').click();
  await expect(page.locator('#station-planner')).toBeHidden();
  expect(await page.evaluate(()=>{const state=window.__railProbe.snapshot();return {stations:state.stations.length,bound:state.learning?.bound.stationIds.length,town:state.stations[0]?.townId};})).toEqual({stations:1,bound:0,town:null});
  await expect(page.locator('#tutorial-step')).toHaveText('STEP 1 OF 7');await expect(page.locator('#tutorial-instruction')).toContainText('No harm done');
  await page.locator('#tutorial-action').click();await expect(page.locator('#station-selection')).toContainText('Sundvik');await expect(page.locator('#station-orientation')).toHaveValue('55');
  await expect(page.locator('#tutorial-recover')).toBeHidden();await expect(page.locator('#commit-station')).toBeEnabled({timeout:30000});await page.locator('#commit-station').click();
  await expect(page.locator('#tutorial-step')).toHaveText('STEP 2 OF 7');
  // The reset button repairs a misplaced preview without building anything.
  await page.locator('#tutorial-action').click();await expect(page.locator('#station-selection')).toContainText('Granli');
  await page.getByRole('button',{name:'Overview'}).click();await page.waitForTimeout(1200);
  const again=await page.evaluate(()=>{const [a,b]=window.__railProbe.snapshot().towns;return window.__railProbe.project({x:a!.position.x*.4+b!.position.x*.6,y:0,z:a!.position.z*.4+b!.position.z*.6});});
  await page.mouse.click(again.x,again.y);await expect(page.locator('#tutorial-recover')).toHaveText('Put it back in Granli');
  await page.locator('#tutorial-recover').click();await expect(page.locator('#tutorial-recover')).toBeHidden();await expect(page.locator('#station-selection')).toContainText('Granli');
  await expect(page.locator('#commit-station')).toBeEnabled({timeout:30000});await page.locator('#commit-station').click();await expect(page.locator('#tutorial-step')).toHaveText('STEP 3 OF 7');
  // The suggested route joins the two lesson stations, not the stray one.
  await page.locator('#tutorial-action').click();await expect(page.locator('#suggest-route')).toContainText('Sundvik ↔ Granli');
  expect(errors).toEqual([]);
});
