import {expect,test,type Page} from '@playwright/test';

// Events in the browser: the warning, the card that stops the clock, the answer, the span on the map, the setting, the save.
// The weather line shows that the interface has met the company: what is placed after that is news to it.
const open=async(page:Page)=>{await page.goto('/?skip-menu=1&lang=de');await page.waitForFunction(()=>window.__railProbe?.ready===true,null,{timeout:120_000});await expect(page.locator('#weather-line')).toBeVisible();};
const record=(page:Page,id:string|null)=>page.evaluate(id=>window.__railProbe.snapshot().operations.events.records.find(item=>item.id===id)??null,id);
const shut=(page:Page)=>page.evaluate(()=>{const state=window.__railProbe.snapshot(),day=Math.floor(state.tick/1200);return state.operations.events.modifiers.filter(item=>item.kind==='edge-closed'&&item.fromDay<=day&&(item.untilDay===null||day<item.untilDay)).length;});
const speed=(page:Page)=>page.locator('[data-speed][aria-pressed="true"]').getAttribute('data-speed');

test('a warning is a line with its day, slows fast-forward, and its card offers equal answers by keyboard',async({page})=>{
  test.setTimeout(240_000);await open(page);
  await page.evaluate(()=>window.__railProbe.setSpeed(8));
  const id=await page.evaluate(()=>window.__railProbe.events.force('tree',3));
  const line=page.locator('#event-strip .event-line');await expect(line).toHaveCount(1);await expect(line).toContainText('Warnung: Baum auf dem Gleis');await expect(line).toContainText('in 3 Tagen');
  // A class-1 warning opens no card and does not stop the game, but nobody runs past it at eight times speed.
  await expect(page.locator('#event-card')).toBeHidden();await expect.poll(()=>speed(page)).toBe('1');
  await expect(page.locator('.event-marker')).toHaveCount(1);
  await line.focus();await page.keyboard.press('Enter');
  const card=page.locator('#event-card');await expect(card).toBeVisible();await expect(card).toHaveAttribute('data-kind','warning');expect(await speed(page)).toBe('0');
  const choices=card.locator('#event-card-choices button');await expect(choices).toHaveCount(2);
  // No answer is the highlighted one: same class, same colours.
  const looks=await choices.evaluateAll(nodes=>nodes.map(node=>`${node.className}|${getComputedStyle(node).backgroundColor}|${getComputedStyle(node).color}`));expect(new Set(looks).size).toBe(1);
  await expect(card.locator('#event-card-default')).toContainText('Ohne Entscheidung');await expect(card.locator('#event-card-why')).toContainText('Warum hier');
  await expect(choices.first()).toBeFocused();await page.keyboard.press('Tab');await expect(choices.nth(1)).toBeFocused();await page.keyboard.press('Enter');
  await expect(card).toBeHidden();expect(await speed(page)).toBe('1');
  expect((await record(page,id))!.prepared).toEqual(['caution']);
  // The card can be read again; nothing is left to choose.
  await line.click();await expect(card.locator('#event-card-done')).toContainText('Vorbereitet: Vorsichtig fahren');await expect(choices).toHaveCount(0);
  await page.keyboard.press('Escape');await expect(card).toBeHidden();
});

test('a card that needs a decision stops fast-forward; the answer applies, the span closes and opens again',async({page})=>{
  test.setTimeout(300_000);await open(page);
  const id=await page.evaluate(()=>window.__railProbe.events.force('grassfire',1));
  await page.evaluate(()=>{const probe=window.__railProbe;probe.setSpeed(8);probe.advanceDays(1);});
  const card=page.locator('#event-card');await expect(card).toBeVisible({timeout:15_000});await expect(card).toHaveAttribute('data-kind','onset');expect(await speed(page)).toBe('0');
  await expect(card.locator('#event-card-title')).toHaveText('Böschungsbrand');await expect(card.locator('#event-card-paused')).toBeVisible();
  expect((await record(page,id))!.needsDecision).toBe(true);expect(await shut(page)).toBeGreaterThan(0);
  // The closed span is tinted on the map and the fire has its sign, inside the budget.
  await expect.poll(()=>page.evaluate(()=>window.__railProbe.events.render().tinted)).toBeGreaterThan(0);
  const drawn=await page.evaluate(()=>({...window.__railProbe.events.render(),budget:window.__railProbe.events.budget}));expect(drawn.signs).toBeGreaterThan(0);expect(drawn.calls).toBeLessThanOrEqual(drawn.budget.calls);expect(drawn.triangles).toBeLessThanOrEqual(drawn.budget.triangles);
  // The card fits the window: nothing is cut off.
  const box=(await card.boundingBox())!;expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(900);
  await card.locator('#event-card-choices button').first().click();
  await expect(card).toBeHidden();expect(await speed(page)).toBe('8');
  const after=await record(page,id);expect(after!.needsDecision).toBe(false);expect(after!.choice).toBe('gang');
  // What the button said is what the ledger booked.
  expect(after!.costBooked).toBeGreaterThan(0);expect(await page.evaluate(()=>window.__railProbe.snapshot().company.ledger.filter(entry=>entry.category==='incident').reduce((sum,entry)=>sum-entry.amount,0))).toBe(after!.costBooked);
  await expect(page.locator('#event-strip .event-line[data-tone="active"]')).toContainText('Böschungsbrand');
  await page.evaluate(()=>window.__railProbe.advanceDays(8));
  expect(await shut(page)).toBe(0);expect(await record(page,id)).toBeNull();
  await expect.poll(()=>page.evaluate(()=>window.__railProbe.events.render().tinted)).toBe(0);
  // It is in the chronicle with its outcome.
  await page.locator('#company-office').click();await page.evaluate(()=>{document.querySelector<HTMLDetailsElement>('#advanced-operations')!.open=true;});
  await expect(page.locator('#chronicle')).toContainText('Der Böschungsbrand von');await expect(page.locator('#chronicle')).toContainText('Der Bautrupp löschte');
});

test('with events off nothing is shown, and nothing happens',async({page})=>{
  test.setTimeout(240_000);await open(page);
  await expect(page.locator('#weather-line')).toBeVisible();await expect(page.locator('#weather-line')).toContainText('Wetter:');
  await page.evaluate(()=>{const probe=window.__railProbe;probe.events.difficulty('off');probe.events.wearTrain(.4);probe.advanceDays(40);});
  await expect(page.locator('#weather-line')).toBeHidden();await expect(page.locator('#event-strip')).toBeHidden();await expect(page.locator('#event-card')).toBeHidden();await expect(page.locator('.event-marker')).toHaveCount(0);
  expect(await page.evaluate(()=>window.__railProbe.snapshot().operations.events.records.length)).toBe(0);
  expect(await page.evaluate(()=>window.__railProbe.events.render())).toMatchObject({calls:0,triangles:0,signs:0,tinted:0});
  await page.locator('#operations').click();await page.locator('#train-roster button').first().click();
  await expect(page.locator('#context-panel')).toBeVisible();await expect(page.locator('.train-condition')).toHaveCount(0);
});

test('a waiting card survives save and load, and a new game takes the difficulty chosen in the menu',async({page})=>{
  test.setTimeout(360_000);await open(page);
  const id=await page.evaluate(()=>window.__railProbe.events.force('flood',1));
  await page.evaluate(()=>{const probe=window.__railProbe;probe.setSpeed(2);probe.advanceDays(1);});
  const card=page.locator('#event-card');await expect(card).toBeVisible({timeout:15_000});await expect(card.locator('#event-card-title')).toHaveText('Strecke unter Wasser');
  // The main line may not be suspended: the course stays on the card and says why.
  await expect(card.locator('#event-card-choices button')).toHaveCount(4);
  await card.locator('#event-card-close').click();await expect(card).toBeHidden();await expect(page.locator('#event-strip .event-line[data-tone="decide"]')).toBeVisible();
  await page.evaluate(()=>window.__railProbe.save());await page.evaluate(()=>window.__railProbe.events.clear());expect(await record(page,id)).toBeNull();
  await page.evaluate(()=>window.__railProbe.load());
  await expect(card).toBeVisible({timeout:60_000});await expect(card.locator('#event-card-title')).toHaveText('Strecke unter Wasser');expect((await record(page,id))!.needsDecision).toBe(true);
  await card.locator('#event-card-choices button').first().click();await expect(card).toBeHidden();
  // The menu: four settings with one sentence each; a new company starts with the chosen one.
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready===true,null,{timeout:120_000});
  await page.locator('#choose-new-game').click();
  const select=page.locator('#event-difficulty');await expect(select).toHaveValue('gentle');await expect(select.locator('option')).toHaveText(['Aus','Sanft','Normal','Hart']);
  await expect(page.locator('#event-difficulty-choice small')).toContainText('Ein Jahr Schonfrist');
  await select.selectOption('off');await expect(page.locator('#event-difficulty-choice small')).toContainText('Kein Verschleiß');
  await page.locator('#free-game').click();await page.waitForFunction(()=>document.querySelector<HTMLElement>('#main-menu')!.hidden,null,{timeout:120_000});
  expect(await page.evaluate(()=>window.__railProbe.snapshot().operations.events.difficulty)).toBe('off');
  await page.evaluate(()=>localStorage.removeItem('rail-frontier:event-difficulty:v1'));
});
