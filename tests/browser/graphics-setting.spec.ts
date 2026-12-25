import {test,expect} from '@playwright/test';

test('graphics quality is offered in German, explains when to lower it and applies to the running scene',async({page})=>{
  test.setTimeout(90000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready);
  await page.locator('[data-menu-view=settings]').click();
  const row=page.locator('label.setting-row',{has:page.locator('#graphics-setting')});await expect(row).toBeVisible();await expect(row).toBeInViewport();
  await expect(row.locator('b')).toHaveText('Grafikqualität');await expect(row.locator('small')).toHaveText('Stell sie niedriger, wenn das Bild auf diesem Gerät ruckelt.');
  await expect(page.locator('#graphics-setting option')).toHaveText(['Niedrig','Mittel','Hoch']);await expect(page.locator('#graphics-setting')).toHaveValue('high');
  const preset=()=>page.evaluate(()=>window.__railProbe.graphics().quality.preset);expect(await preset()).toBe('high');
  await page.locator('#graphics-setting').selectOption('low');await expect.poll(preset).toBe('low');
  // The choice is kept for the next visit and for the next company.
  await page.reload();await page.waitForFunction(()=>window.__railProbe?.ready);expect(await preset()).toBe('low');
  await page.locator('[data-menu-view=settings]').click();await expect(page.locator('#graphics-setting')).toHaveValue('low');await page.locator('#graphics-setting').selectOption('high');await expect.poll(preset).toBe('high');
  expect(errors).toEqual([]);
});
