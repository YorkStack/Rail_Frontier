import {expect,test,type Page} from '@playwright/test';

// What the first blind playtests (playtest/blind1) ran into, in the browser.
const start=async(page:Page,region:'norway'|'rhine')=>{
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready===true,null,{timeout:120_000});
  if(region!=='norway')await page.locator(`input[name="region"][value="${region}"]`).check({force:true});
  await page.locator('#choose-new-game').click();await page.locator('#free-game').click();await page.waitForFunction(()=>document.querySelector<HTMLElement>('#main-menu')!.hidden,null,{timeout:120_000});
  await page.keyboard.press('Escape');
};
const station=async(page:Page)=>{await page.locator('#place-station').click();await page.waitForFunction(()=>!document.querySelector<HTMLButtonElement>('#commit-station')!.disabled,null,{timeout:120_000});await page.locator('#commit-station').click();await expect(page.locator('#station-planner')).toBeHidden();};

test('a works sign opens the works card, also after another region was started',async({page})=>{
  test.setTimeout(240_000);await start(page,'rhine');
  await page.locator('#regional').click();
  const sign=page.locator('.map-label.industry:visible').first();await expect(sign).toBeVisible();const name=(await sign.textContent())!.trim();
  await sign.click();
  await expect(page.locator('#context-panel')).toBeVisible();await expect(page.locator('#context-title')).toHaveText(name);
  // What it makes and who buys it.
  await expect(page.locator('#context-metrics')).toContainText(/Erzeugt|Verarbeitet|Nimmt/);
});

test('three stations, a line and a train: the station tool proposes no second station for a town, a year ends with its result',async({page})=>{
  test.setTimeout(420_000);await start(page,'norway');
  // The first station is greeted by the banner; from the second on the message says what is true: no track yet, and where to get it.
  await station(page);
  await station(page);await expect(page.locator('#toast')).toContainText('noch kein Gleis');await expect(page.locator('#toast')).not.toContainText('markierten');
  await station(page);
  await page.locator('#place-station').click();
  await expect(page.locator('#station-planner h2')).toHaveText('Jeder Ort hat seinen Bahnhof');await expect(page.locator('#station-valid')).toContainText('Noch kein Platz gewählt');await expect(page.locator('#commit-station')).toBeDisabled();
  await page.locator('#close-station').click();
  await page.locator('#plan').click();await page.locator('#suggest-route').click();
  await page.waitForFunction(()=>!document.querySelector<HTMLButtonElement>('#commit-track')!.disabled,null,{timeout:120_000});await page.locator('#commit-track').click();
  await page.locator('#operations').click();await page.locator('#quick-service-action').click();
  // Bought: the card says so, and its gold button no longer buys.
  await expect(page.locator('#quick-service')).toHaveAttribute('data-kind','bought');await expect(page.locator('#quick-service-action')).toHaveText('Dem Zug zusehen');
  const trains=await page.evaluate(()=>window.__railProbe.snapshot().trains.length);expect(trains).toBe(1);
  await page.locator('#close-operations').click();
  const year=await page.evaluate(()=>{const probe=window.__railProbe,state=probe.snapshot();probe.advanceDays(state.daysPerYear-Math.floor(state.tick/1200)%state.daysPerYear+1);return state.startingYear;});
  // In Norway one full train meets the whole charter within the year: then the card comes first, with figures and what to do next, and the game waits.
  const goals=await page.evaluate(()=>{const state=window.__railProbe.snapshot();return state.operations.completedObjectives.length;});
  if(goals>=5){await expect(page.locator('#company-event')).toBeVisible();await expect(page.locator('#company-event-title')).toHaveText('Alle Ziele erreicht.');await expect(page.locator('#company-event-figures')).toContainText('Beförderte Fahrgäste');
    expect(await page.locator('#company-event-actions button').count()).toBeGreaterThanOrEqual(2);await expect(page.locator('#year-note')).not.toBeVisible();
    await page.locator('#company-event-actions button').last().click();await expect(page.locator('#company-event')).toBeHidden();}
  await expect(page.locator('#year-note')).toBeVisible();await expect(page.locator('#year-note strong')).toHaveText(`${year} ist zu Ende`);await expect(page.locator('#year-note span')).toContainText('Einnahmen');
  // The line "your line lacks a train" is gone for good once money came in, although two stations still have no train between them.
  await expect(page.locator('#next-step')).toBeHidden();
  // Now that the next-step line is silent, the station without track carries a sign that leads to the track tool.
  await expect(page.locator('.bare-station-chip')).toHaveCount(1);await expect(page.locator('.bare-station-chip')).toContainText('noch ohne Gleis');
  await page.locator('#year-note-report').click();
  await expect(page.locator('#year-results')).toBeVisible();await expect(page.locator('#year-results')).toContainText(String(year));await expect(page.locator('#year-note')).toBeHidden();
});
