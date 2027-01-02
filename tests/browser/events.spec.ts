import {expect,test,type Page} from '@playwright/test';

// Events in the browser: the warning, the card that stops the clock, the answer, the span on the map, the setting, the save.
// The weather line shows that the interface has met the company: what is placed after that is news to it.
const open=async(page:Page)=>{await page.goto('/?skip-menu=1&lang=de');await page.waitForFunction(()=>window.__railProbe?.ready===true,null,{timeout:120_000});await expect(page.locator('#weather-line')).toBeVisible();};
const record=(page:Page,id:string|null)=>page.evaluate(id=>window.__railProbe.snapshot().operations.events.records.find(item=>item.id===id)??null,id);
const shut=(page:Page)=>page.evaluate(()=>{const state=window.__railProbe.snapshot(),day=Math.floor(state.tick/1200);return state.operations.events.modifiers.filter(item=>item.kind==='edge-closed'&&item.fromDay<=day&&(item.untilDay===null||day<item.untilDay)).length;});
const speed=(page:Page)=>page.locator('[data-speed][aria-pressed="true"]').getAttribute('data-speed');

const tick=(page:Page)=>page.evaluate(()=>window.__railProbe.snapshot().tick);

test('a warning with actions opens its card and holds the game; equal answers by keyboard; afterwards it is a line with its day',async({page})=>{
  test.setTimeout(240_000);await open(page);
  await page.evaluate(()=>window.__railProbe.setSpeed(8));
  const id=await page.evaluate(()=>window.__railProbe.events.force('tree',3));
  const card=page.locator('#event-card');await expect(card).toBeVisible();await expect(card).toHaveAttribute('data-kind','warning');await expect(card.locator('#event-card-title')).toHaveText('Baum auf dem Gleis');
  // The game holds itself while the card waits, at whatever speed it was running.
  await expect(card.locator('#event-card-paused')).toContainText('wartet auf deine Entscheidung');const held=await tick(page);await page.waitForTimeout(700);expect(await tick(page)).toBe(held);expect(await speed(page)).toBe('8');
  const choices=card.locator('#event-card-choices button');await expect(choices).toHaveCount(2);
  // No answer is the highlighted one: same class, same colours.
  const looks=await choices.evaluateAll(nodes=>nodes.map(node=>`${node.className}|${getComputedStyle(node).backgroundColor}|${getComputedStyle(node).color}`));expect(new Set(looks).size).toBe(1);
  await expect(card.locator('#event-card-default')).toContainText('Ohne Entscheidung');await expect(card.locator('#event-card-why')).toContainText('Warum hier');
  await choices.first().focus();await page.keyboard.press('Tab');await expect(choices.nth(1)).toBeFocused();await page.keyboard.press('Enter');
  await expect(card).toBeHidden();await expect.poll(()=>tick(page)).toBeGreaterThan(held);
  expect((await record(page,id))!.prepared).toEqual(['caution']);
  const line=page.locator('#event-strip .event-line');await expect(line).toHaveCount(1);await expect(line).toContainText('Warnung: Baum auf dem Gleis');await expect(line).toContainText(/in \d Tagen|morgen/);
  await expect(page.locator('.event-marker')).toHaveCount(1);
  // The card can be read again; nothing is left to choose.
  await line.focus();await page.keyboard.press('Enter');await expect(card.locator('#event-card-done')).toContainText('Vorbereitet: Vorsichtig fahren');await expect(choices).toHaveCount(0);
  await page.keyboard.press('Escape');await expect(card).toBeHidden();
});

test('a warning can be set aside; the card at the onset must be answered; the answer applies, the span closes and opens again',async({page})=>{
  test.setTimeout(300_000);await open(page);
  const id=await page.evaluate(()=>window.__railProbe.events.force('grassfire',1));
  const card=page.locator('#event-card');await expect(card).toBeVisible();await expect(card).toHaveAttribute('data-kind','warning');
  // Setting the warning aside leaves its default: nothing special is done.
  await card.locator('#event-card-close').click();await expect(card).toBeHidden();expect((await record(page,id))!.acknowledged).toBe(true);expect((await record(page,id))!.prepared).toEqual([]);
  await page.evaluate(()=>{const probe=window.__railProbe;probe.setSpeed(8);probe.advanceDays(1);});
  await expect(card).toBeVisible({timeout:15_000});await expect(card).toHaveAttribute('data-kind','onset');
  await expect(card.locator('#event-card-title')).toHaveText('Böschungsbrand');await expect(card.locator('#event-card-paused')).toBeVisible();
  // It cannot be put off: no close button, and Escape leaves it open.
  await expect(card.locator('#event-card-close')).toBeHidden();await card.locator('#event-card-choices button').first().focus();await page.keyboard.press('Escape');await expect(card).toBeVisible();
  const held=await tick(page);await page.waitForTimeout(600);expect(await tick(page)).toBe(held);
  expect((await record(page,id))!.needsDecision).toBe(true);expect(await shut(page)).toBeGreaterThan(0);
  // The closed span is tinted on the map and the fire has its sign, inside the budget.
  await expect.poll(()=>page.evaluate(()=>window.__railProbe.events.render().tinted)).toBeGreaterThan(0);
  const drawn=await page.evaluate(()=>({...window.__railProbe.events.render(),budget:window.__railProbe.events.budget}));expect(drawn.signs).toBeGreaterThan(0);expect(drawn.calls).toBeLessThanOrEqual(drawn.budget.calls);expect(drawn.triangles).toBeLessThanOrEqual(drawn.budget.triangles);
  // The card fits the window: nothing is cut off.
  const box=(await card.boundingBox())!;expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(900);
  await card.locator('#event-card-choices button').first().click();
  await expect(card).toBeHidden();expect(await speed(page)).toBe('8');await expect.poll(()=>tick(page)).toBeGreaterThan(held);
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

test('a waiting card survives save and load; an older save is offered the events once; a new game takes the difficulty of the menu',async({page})=>{
  test.setTimeout(360_000);await open(page);
  const id=await page.evaluate(()=>window.__railProbe.events.force('flood',1));
  // A warning without actions does not hold the game: it is a line in the strip.
  await expect(page.locator('#event-strip .event-line[data-tone="warning"]')).toBeVisible();await expect(page.locator('#weather-line')).toContainText('Hochwasser erwartet');
  await page.evaluate(()=>{const probe=window.__railProbe;probe.setSpeed(2);probe.advanceDays(1);});
  const card=page.locator('#event-card');await expect(card).toBeVisible({timeout:15_000});await expect(card.locator('#event-card-title')).toHaveText('Strecke unter Wasser');
  // The main line may not be suspended: the course stays on the card and says why.
  await expect(card.locator('#event-card-choices button')).toHaveCount(4);await expect(card.locator('#event-card-choices button:disabled')).toHaveCount(1);
  await page.evaluate(()=>window.__railProbe.save());await page.evaluate(()=>window.__railProbe.events.clear());expect(await record(page,id)).toBeNull();await expect(card).toBeHidden();
  await page.evaluate(()=>window.__railProbe.load());
  await expect(card).toBeVisible({timeout:60_000});await expect(card.locator('#event-card-title')).toHaveText('Strecke unter Wasser');expect((await record(page,id))!.needsDecision).toBe(true);
  await card.locator('#event-card-choices button').first().click();await expect(card).toBeHidden();
  // An older save opens with events off and an offer, asked once, with the four levels.
  await page.evaluate(async()=>{const probe=window.__railProbe,state=probe.snapshot();state.operations.events.records=[];state.operations.events.modifiers=[];state.operations.events.director.onsets=state.operations.events.director.onsets.filter(onset=>state.operations.events.chronicle.some(entry=>entry.id===onset.id));state.operations.events.difficulty='off';state.operations.events.offer=true;await probe.adopt(state);});
  await expect(card).toBeVisible({timeout:60_000});await expect(card.locator('#event-card-title')).toHaveText('Neu: Verschleiß und Ereignisse');await expect(card.locator('#event-card-choices button')).toHaveCount(4);
  await card.locator('#event-card-choices button[data-choice="gentle"]').click();await expect(card).toBeHidden();
  expect(await page.evaluate(()=>{const events=window.__railProbe.snapshot().operations.events;return [events.difficulty,events.offer??null];})).toEqual(['gentle',null]);
  // The menu: four settings with one sentence each; a new company starts with the chosen one.
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready===true,null,{timeout:120_000});
  await page.locator('#choose-new-game').click();
  const select=page.locator('#event-difficulty');await expect(select).toHaveValue('gentle');await expect(select.locator('option')).toHaveText(['Verschleiß und Ereignisse: aus','Sanft','Normal','Hart']);
  await expect(page.locator('#event-difficulty-choice small')).toContainText('Schonfrist');
  await select.selectOption('off');await expect(page.locator('#event-difficulty-choice small')).toContainText('altern nicht');
  await page.locator('#free-game').click();await page.waitForFunction(()=>document.querySelector<HTMLElement>('#main-menu')!.hidden,null,{timeout:120_000});
  expect(await page.evaluate(()=>window.__railProbe.snapshot().operations.events.difficulty)).toBe('off');
  await page.evaluate(()=>localStorage.removeItem('rail-frontier:event-difficulty:v1'));
});
