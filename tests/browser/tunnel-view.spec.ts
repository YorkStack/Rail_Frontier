import {expect,test,type Page} from '@playwright/test';

/** Lesson 3 through the real interface: a tunnel, one bought train and its line. */
async function openRidgeRailway(page:Page):Promise<void> {
  await page.goto('/?draw-practice=1&lesson=ridge&lang=de');await expect(page.locator('#planner')).toBeVisible({timeout:30000});
  await page.locator('#route-ports button').first().click();await page.locator('#route-ports button').first().click();await expect(page.locator('#commit-track')).toBeEnabled({timeout:20000});
  await expect(page.locator('#quote-kind')).toContainText('Tunnel');await page.locator('#commit-track').click();
  await page.locator('#practice-service-action').click();await page.locator('#purchase-train .office-action').click();await expect(page.locator('#create-route-action')).toBeFocused();
  await page.locator('#create-route-action').click();await expect(page.locator('#assign-route .office-action')).toBeFocused();await page.locator('#assign-route .office-action').click();await expect(page.locator('#follow-service')).toBeFocused();
  await page.locator('#close-operations').click();
}
const view=(page:Page)=>page.evaluate(()=>window.__railProbe.stats().tunnelView);
const calls=(page:Page)=>page.evaluate(()=>window.__railProbe.stats().frameCalls);
const settle=async(page:Page)=>{await page.evaluate(()=>window.__railProbe.setSpeed(0));await page.waitForTimeout(1200);};

test('a followed train stays visible through the mountain in every mode and tier',async({page})=>{
  test.setTimeout(240000);page.setDefaultTimeout(30000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});
  await openRidgeRailway(page);const button=page.locator('#tunnel-view'),chip=page.locator('#tunnel-status');
  await expect(button).toHaveAttribute('data-mode','auto');await expect(button).toHaveAttribute('aria-label','Tunnelsicht: automatisch.');await expect(chip).toBeHidden();
  // Above ground nothing is drawn.
  await settle(page);expect(await view(page)).toMatchObject({mode:'auto',tunnels:1,undergroundVehicles:0,drawCalls:0,status:null});
  const railway=await page.evaluate(()=>window.__railProbe.snapshot());

  await page.evaluate(()=>{window.__railProbe.focusTrain();window.__railProbe.setSpeed(4);});
  await page.waitForFunction(()=>window.__railProbe.stats().tunnelView.cutVehicles>0,null,{polling:20,timeout:90000});
  await page.waitForFunction(()=>{const status=window.__railProbe.stats().tunnelView.status;return status!==null&&status.remainingM<450;},null,{polling:20,timeout:60000});
  await settle(page);const inside=await view(page);
  expect(inside).toMatchObject({undergroundTrains:1,undergroundVehicles:3,shownTunnels:1});expect(inside.status!.lengthM).toBeGreaterThan(500);expect(inside.drawCalls).toBeGreaterThan(0);expect(inside.drawCalls).toBeLessThanOrEqual(4);
  await expect(chip).toBeVisible();await expect(chip).toHaveText(/^Im Tunnel · noch \d+ m$/);
  // The camera stays above the ground that it looks through.
  expect(await page.evaluate(()=>window.__railProbe.pick(innerWidth/2,innerHeight*.6)!==null)).toBe(true);

  // Budget: the same frozen frame with and without the view, on every tier.
  for(const tier of ['low','high'] as const){
    await page.evaluate(preset=>window.__railProbe.setGraphics(preset),tier);await page.waitForTimeout(1200);
    await page.locator('#world').focus();const shown=await calls(page);
    await page.keyboard.press('t');await page.keyboard.press('t');await expect(button).toHaveAttribute('data-mode','off');await page.waitForTimeout(1500);
    expect((await view(page)).drawCalls).toBe(0);const hidden=await calls(page);expect(shown-hidden).toBeGreaterThan(0);expect(shown-hidden).toBeLessThanOrEqual(4);
    await page.keyboard.press('t');await expect(button).toHaveAttribute('data-mode','auto');await page.waitForTimeout(1200);
  }

  // "Always" also marks an empty tunnel, and the choice survives a reload.
  await button.click();await expect(button).toHaveAttribute('data-mode','always');
  await page.evaluate(async state=>{await window.__railProbe.adopt(state);window.__railProbe.setSpeed(0);window.__railProbe.regional();},railway);await page.waitForTimeout(1500);
  expect(await view(page)).toMatchObject({mode:'always',shownTunnels:1,undergroundVehicles:0,drawCalls:1});await expect(chip).toBeHidden();
  // Switching sessions releases the previous scene's resources.
  const before=await page.evaluate(()=>window.__railProbe.stats());
  await page.evaluate(async state=>{await window.__railProbe.adopt(state);window.__railProbe.setSpeed(0);window.__railProbe.regional();},railway);await page.waitForTimeout(1500);
  const after=await page.evaluate(()=>window.__railProbe.stats());expect(after.geometries).toBeLessThanOrEqual(before.geometries);expect(after.textures).toBeLessThanOrEqual(before.textures);
  await page.goto('/?skip-menu=1&lang=en');await page.waitForFunction(()=>window.__railProbe?.ready);await expect(button).toHaveAttribute('aria-label','Tunnel view: always on.');
  expect(await view(page)).toMatchObject({mode:'always',tunnels:0,drawCalls:0});expect(errors).toEqual([]);
});
