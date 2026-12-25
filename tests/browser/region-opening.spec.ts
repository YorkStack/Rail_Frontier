import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';

for(const region of ['rhine','tyne'] as const)
test(`${region}: two stations, the suggested route and one click for the train start a paying line with cash to spare`,async({page})=>{
  test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready);await page.locator(`input[name=region][value=${region}]`).check({force:true});
  await page.locator('#choose-new-game').click();await page.locator('#free-game').click();await expect(page.locator('#main-menu')).toBeHidden({timeout:30000});
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  const opening=await page.evaluate(()=>window.__railProbe.snapshot().company.cash);
  for(let index=0;index<2;index++){await page.locator('#place-station').click();await expect(page.locator('#commit-station')).toBeEnabled({timeout:40000});await page.locator('#commit-station').click();await expect(page.locator('#station-planner')).toBeHidden();}
  expect(await page.evaluate(()=>window.__railProbe.snapshot().stations.map(station=>station.townId))).toEqual(['town:2','town:3']);
  await page.locator('#plan').click();await expect(page.locator('#suggest-route')).toBeVisible();await page.locator('#suggest-route').click();
  await expect(page.locator('#commit-track')).toBeEnabled({timeout:90000});mkdirSync('artifacts/evidence',{recursive:true});await page.screenshot({path:`artifacts/evidence/region-opening-${region}.png`});
  await page.locator('#commit-track').click();await expect(page.locator('#planner')).toBeHidden();
  await page.locator('#operations').click();await expect(page.locator('#quick-service')).toBeVisible();await expect(page.locator('#quick-service-action')).toBeEnabled();await page.locator('#quick-service-action').click();
  const state=await page.evaluate(()=>window.__railProbe.snapshot());
  expect(state.trains).toHaveLength(1);expect(state.trains[0]!.routeId).toBe(state.routes[0]!.id);expect(state.operations.completedObjectives).toContain(`${region}-connection`);
  expect(state.company.cash/opening,`cash left after the opening in ${region}`).toBeGreaterThanOrEqual(.25);
  expect(errors).toEqual([]);
});
