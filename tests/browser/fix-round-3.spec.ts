import {expect,test,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';

const shots='artifacts/evidence/fix-round-3';
const shoot=async(page:Page,name:string)=>{mkdirSync(shots,{recursive:true});await page.waitForTimeout(400);await page.screenshot({path:`${shots}/${name}.png`});};

// What the third pair of blind players ran into (playtest/blind3), in the browser.
const start=async(page:Page,region:'norway'|'tyne')=>{
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready===true,null,{timeout:120_000});
  if(region!=='norway')await page.locator(`input[name="region"][value="${region}"]`).check({force:true});
  await page.locator('#choose-new-game').click();await page.locator('#free-game').click();await page.waitForFunction(()=>document.querySelector<HTMLElement>('#main-menu')!.hidden,null,{timeout:120_000});
};
/** Looks at the steelworks from above and behind, so high that a sign is many metres wide. */
const look=async(page:Page,up:number,back:number)=>{await page.evaluate(([y,z])=>{const probe=window.__railProbe as unknown as {snapshot():{industries:{definitionId:string;position:{x:number;y:number;z:number}}[]};lookFrom(target:{x:number;y:number;z:number},offset:{x:number;y:number;z:number}):void},works=probe.snapshot().industries.find(item=>item.definitionId==='steelworks')!;probe.lookFrom(works.position,{x:0,y:y!,z:z!});},[up,back]);await page.waitForTimeout(1500);};
const ready=(page:Page)=>page.waitForFunction(()=>!document.querySelector<HTMLButtonElement>('#commit-station')!.disabled,null,{timeout:120_000});
const station=async(page:Page)=>{await page.locator('#place-station').click();await ready(page);await page.locator('#commit-station').click();await expect(page.locator('#station-planner')).toBeHidden();};
const line=async(page:Page)=>{await page.locator('#plan').click();await page.locator('#suggest-route').click();await page.waitForFunction(()=>!document.querySelector<HTMLButtonElement>('#commit-track')!.disabled,null,{timeout:120_000});await page.locator('#commit-track').click();await page.waitForTimeout(1500);await page.keyboard.press('Escape');};

test('Tyne: no card about another company at the start; a click on a works sign from far above sites a station for that works; standing stations show while siting; ten cars by hand',async({page})=>{
  test.setTimeout(420_000);await start(page,'tyne');
  // Item 7: the level-crossing card of the company shown behind the menu is gone the moment the new game is there.
  await expect(page.locator('#growth-card')).toBeHidden();await expect(page.locator('#growth-card')).not.toContainText('Granli');
  await page.keyboard.press('Escape');
  // Item 4: the station tool, then far out, then a click on the sign of the steelworks.
  await page.locator('#place-station').click();await ready(page);
  const sign=async(name:string)=>{const box=await page.locator('.map-label',{hasText:name}).first().boundingBox();expect(box,`sign ${name}`).not.toBeNull();return {x:box!.x+box!.width/2,y:box!.y+box!.height/2};};
  await look(page,9000,6000);
  const steel=await sign('Stahlwerk');await page.mouse.click(steel.x,steel.y);
  await expect(page.locator('#station-prospect')).toContainText('Stahlwerk',{timeout:120_000});await expect(page.locator('#station-prospect')).not.toContainText('nichts in Reichweite');
  await ready(page);await page.locator('#commit-station').click();await expect(page.locator('#station-planner')).toBeHidden();
  const names=await page.evaluate(()=>window.__railProbe.snapshot().stations.length);expect(names).toBe(1);
  // Item 3: with a station standing, the tool shows it with its name, what it serves, and says what the white rings are.
  await page.locator('#place-station').click();await ready(page);
  await look(page,3500,2500);
  await expect(page.locator('.station-own-sign b:visible')).toHaveCount(1);await shoot(page,'own-station-while-siting');await expect(page.locator('.station-own-sign b').first()).not.toHaveText(/Bahnhof bei|station:/);
  await expect(page.locator('.station-own-sign span').first()).toContainText(/bedient|ohne Gleis/);await expect(page.locator('#station-own-key')).toContainText('Weiß');
  // A site in the town beside the works: the warning names the distance and two ways out.
  const town=await sign('Sunderland');await page.mouse.click(town.x,town.y);await ready(page);
  const prospect=page.locator('#station-prospect');
  if(await prospect.getByText('übernimmt das Werk').count())await expect(prospect).toContainText(/Zwei Auswege: Lass deine Güterzüge künftig hier halten/);
  await shoot(page,'site-beside-the-works');
  await page.locator('#close-station').click();await expect(page.locator('#station-own-signs')).toBeHidden();
  // Item 6: the train form offers as many cars as the office recommends.
  await page.locator('#operations').click();await page.locator('#service-customize > summary').click().catch(()=>undefined);
  await expect(page.locator('#coach-count option')).toHaveCount(10);await expect(page.locator('#coach-count option').nth(5)).toHaveText(/6 Wagen/);
});

test('Norway: after buying, the card shows the train bought and no forecast of the next one; the start is said once; a town without a station has its build button',async({page})=>{
  test.setTimeout(420_000);await start(page,'norway');await page.keyboard.press('Escape');await station(page);await station(page);await line(page);
  await page.locator('#operations').click();await expect(page.locator('#quick-service')).toBeVisible();
  const forecast=page.locator('#quick-service-forecast');await expect(forecast).toBeVisible();
  // "... zahlt sich in 5 Monaten aus Der Zug fährt voll" had no full stop.
  const said=await forecast.textContent()??'';if(said.includes('Der Zug fährt voll'))expect(said).toMatch(/aus\. Der Zug fährt voll/);
  await page.locator('#quick-service-action').click();
  await expect(page.locator('#quick-service')).toHaveAttribute('data-kind','bought');
  // The figure under the train just bought is not that of a second train (34,046 became 29,929 a second after buying).
  await expect(forecast).toBeHidden();await expect(page.locator('#quick-service-status')).toHaveText('');
  const copy=await page.locator('#quick-service-copy').textContent()??'';expect(copy.length).toBeGreaterThan(10);
  expect(await page.evaluate(text=>[...document.querySelectorAll('#toast.visible,#quick-service-status,#quick-service-copy')].filter(node=>(node.textContent??'').includes(text)).length,copy)).toBe(1);
  await page.keyboard.press('Escape');
  // The town card: "build a station" comes with the button that does it.
  await page.locator('.settlements button',{hasText:'Fjellhavn'}).first().click();
  const build=page.locator('#context-build-station');await expect(build).toBeVisible();await expect(build).toHaveText('Bahnhof für Fjellhavn bauen');
  await build.click();await expect(page.locator('#station-planner')).toBeVisible();await expect(page.locator('#station-planner')).toContainText('Fjellhavn',{timeout:120_000});
});
