import {test,expect,type Page} from '@playwright/test';

const ready=async(page:Page,path='/?lang=de')=>{await page.goto(path);await page.waitForFunction(()=>window.__railProbe?.ready);};

for(const viewport of [{width:1440,height:900},{width:1210,height:900}])test(`the menu fits one screen and starts the first ride in one click (${viewport.width})`,async({page})=>{
  await page.setViewportSize(viewport);await ready(page);
  await expect(page.locator('#quick-start')).toBeInViewport({ratio:1});await expect(page.locator('#quick-start')).toContainText('Geführt starten');
  expect(await page.locator('#main-menu').evaluate(menu=>menu.scrollHeight<=menu.clientHeight)).toBe(true);
  await page.locator('input[name=region][value=tyne]').check();await expect(page.locator('#main-menu')).toHaveAttribute('data-region','tyne');await expect(page.locator('#quick-start')).toContainText('Hier starten');
  await page.locator('input[name=region][value=norway]').check();await page.locator('#quick-start').click();
  await expect(page.locator('#main-menu')).toBeHidden({timeout:20000});expect(await page.evaluate(()=>window.__railProbe.snapshot().learning?.status)).toBe('active');
});

test('camera help appears once, stays reachable and the view moves relative to the camera',async({page})=>{
  await ready(page);await page.locator('#quick-start').click();await expect(page.locator('#camera-help')).toBeVisible({timeout:20000});
  await page.locator('#camera-help-close').click();await expect(page.locator('#camera-help')).toBeHidden();
  await page.keyboard.press('?');await expect(page.locator('#camera-help')).toContainText('Leertaste');await page.locator('#camera-help-close').click();
  const target=await page.evaluate(()=>window.__railProbe.snapshot().towns[0]!.position);
  const project=()=>page.evaluate(position=>window.__railProbe.project(position),target);
  // Turn well away from the default bearing: W must still move forward, so the old centre slides down the screen.
  for(let press=0;press<6;press++){await page.locator('#camera-turn-right').click();await page.waitForTimeout(450);}
  const before=await project();await page.locator('#world').focus();await page.keyboard.down('w');await page.waitForTimeout(500);await page.keyboard.up('w');
  const after=await project();expect(after.y-before.y).toBeGreaterThan(20);expect(Math.abs(after.x-before.x)).toBeLessThan((after.y-before.y)*.25);
  await page.reload();await page.waitForFunction(()=>window.__railProbe?.ready);await page.locator('#quick-start').click();await expect(page.locator('#main-menu')).toBeHidden({timeout:20000});await expect(page.locator('#camera-help')).toBeHidden();
});

test('panels end with their content and diagnostics live in the settings',async({page})=>{
  await ready(page);await expect(page.locator('.masthead #details')).toHaveCount(0);
  await page.locator('[data-menu-view=settings]').click();await page.locator('#details').click();await expect(page.locator('#diagnostics')).toBeVisible();await page.locator('.diagnostics-close').click();await expect(page.locator('#diagnostics')).toBeHidden();
  await page.locator('[data-menu-view=campaign]').click();await page.locator('#quick-start').click();await expect(page.locator('#main-menu')).toBeHidden({timeout:20000});
  await page.locator('#overlays').click();const panel=(await page.locator('#overlay-panel').boundingBox())!;expect(panel.width).toBeLessThanOrEqual(352);expect(panel.height).toBeLessThan(560);
  await page.keyboard.press('Escape');await page.locator('#company-office').click();/* The adviser's section comes first in the markup and stays hidden until there is advice: the first section the player sees is the company report. */await expect(page.locator('#advisor-office')).toBeHidden();await expect(page.locator('#advanced-operations .office-section:visible').first()).toContainText('Geschäftsbericht',{ignoreCase:true});await expect(page.locator('.company-strip')).toBeVisible();
});
