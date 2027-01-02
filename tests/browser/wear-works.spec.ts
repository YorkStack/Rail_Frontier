import {expect,test,type Page} from '@playwright/test';

// Wear and the railway works in the browser: the bar on the train card, the overhaul, the works at a station, worn track.
// The clock stands, so that cash and orders change only by what the test does; the weather line shows that the interface has met the company.
const open=async(page:Page)=>{await page.goto('/?skip-menu=1&lang=de');await page.waitForFunction(()=>window.__railProbe?.ready===true,null,{timeout:120_000});await expect(page.locator('#weather-line')).toBeVisible();await page.evaluate(()=>window.__railProbe.setSpeed(0));};
const stationCard=async(page:Page)=>{await page.locator('#company-office').click();await page.evaluate(()=>{document.querySelector<HTMLDetailsElement>('#advanced-operations')!.open=true;});await page.locator('#station-roster button').first().click();await expect(page.locator('.station-condition')).toBeVisible();};

test('a worn engine shows its band on the train card, is named once, and can be sent for overhaul',async({page})=>{
  test.setTimeout(240_000);await open(page);
  // The clock stands: an ordered train would otherwise go into the works at its next stop.
  await page.evaluate(()=>{window.__railProbe.setSpeed(0);window.__railProbe.events.wearTrain(.42);});
  // One note for the change of band, with a way to the train.
  const note=page.locator('#event-strip .event-note');await expect(note).toHaveCount(1);await expect(note).toContainText('Zug 1: Schlecht');
  await note.locator('.event-note-show').click();
  const box=page.locator('.train-condition');await expect(box).toBeVisible();await expect(note).toHaveCount(0);
  await expect(box.locator('.condition-bar')).toHaveAttribute('data-band','poor');await expect(box.locator('.condition-head')).toContainText('Zustand: Schlecht (42 %)');
  await expect(box.locator('.condition-line')).toContainText('Betrieb 25 % teurer');
  const order=box.locator('button').first();await expect(order).toContainText('Überholung im Auftrag:');await expect(order).toContainText('14 Tage');
  await order.click();
  await expect(box).toContainText('Überholung bestellt');
  expect(await page.evaluate(()=>{const state=window.__railProbe.snapshot();return state.operations.trainServices[state.trains[0]!.id]!.overhaulOrdered;})).toBe('contract');
  // The month's report names what wear costs.
  await page.locator('#close-context').click();await page.locator('#company-office').click();await page.evaluate(()=>{document.querySelector<HTMLDetailsElement>('#advanced-operations')!.open=true;});
  await expect(page.locator('#wear-cost')).toContainText('Verschleißkosten diesen Monat');
});

test('a station offers the railway works with price, upkeep and reach; built, it stands beside the station and lists its trains',async({page})=>{
  test.setTimeout(240_000);await open(page);
  await page.evaluate(()=>window.__railProbe.events.cash(40_000_000));
  await stationCard(page);
  const module=page.locator('.station-condition .works-module');await expect(module).toContainText('Bahnwerk (Lokschuppen)');await expect(module).toContainText('12 km');await expect(module).toContainText('Lohnt sich ab drei Zügen');
  const build=module.locator('.works-build');await expect(build).toContainText('Lokschuppen bauen');await expect(build).toContainText('60.000');await expect(build).toContainText('Unterhalt');
  const before=await page.evaluate(()=>window.__railProbe.snapshot().company.cash);
  await build.click();
  await expect(module).toContainText('Stände: 0 von 2 belegt');await expect(module).toContainText('Hier beheimatet');
  const state=await page.evaluate(()=>{const snapshot=window.__railProbe.snapshot(),id=Object.keys(snapshot.operations.wear.works)[0]!;return {cash:snapshot.company.cash,id,at:window.__railProbe.events.worksAt(id),sheds:window.__railProbe.events.render().sheds};});
  expect(state.cash).toBe(before-6_000_000);expect(state.at).not.toBeNull();expect(state.sheds).toBe(1);
  // The train of the line that calls here is based here and can be opened from the list.
  await module.locator('.works-train').first().click();await expect(page.locator('#context-kind')).toHaveText('ZUG');
  // The overlay tints the track by condition and explains its colours.
  await page.locator('#close-context').click();await page.locator('#overlays').click();await page.locator('[data-overlay="condition"]').click();
  await expect(page.locator('#overlay-legend')).toContainText('Orange: schlecht');await expect(page.locator('[data-overlay="condition"]')).toHaveAttribute('aria-pressed','true');
});

test('worn track is listed on the station card with its renewal, and renewing shuts the section for the stated days',async({page})=>{
  test.setTimeout(240_000);await open(page);
  await page.evaluate(()=>{window.__railProbe.events.cash(40_000_000);window.__railProbe.events.wearTrack(.4);});
  await stationCard(page);
  const section=page.locator('.section-condition').first();await expect(section.locator('.condition-bar')).toHaveAttribute('data-band','poor');await expect(section).toContainText('Züge fahren hier nur noch drei Viertel');
  const renew=section.locator('button',{hasText:'Abschnitt erneuern, gesperrt'});await expect(renew).toContainText('Tage');
  await renew.click();
  await expect(page.locator('.section-condition').first().locator('.condition-bar')).toHaveAttribute('data-band','good');
  await expect(page.locator('.section-condition').first().locator('.condition-state')).toContainText('Strecke gesperrt bis');
  await expect.poll(()=>page.evaluate(()=>window.__railProbe.events.render().tinted)).toBeGreaterThan(0);
});
