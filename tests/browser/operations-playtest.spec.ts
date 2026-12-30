import {test,expect,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';

const shots='artifacts/evidence/operations-playtest';
const shoot=async(page:Page,name:string)=>{mkdirSync(shots,{recursive:true});await page.waitForTimeout(400);await page.screenshot({path:`${shots}/${name}.png`});};
const snapshot=(page:Page)=>page.evaluate(()=>window.__railProbe.snapshot());

test('what playtesters stumbled over: a line without a train, an ordered wagon and saving, the reason beside "assign", the save list',async({page})=>{
  test.setTimeout(600000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready);await page.locator('#choose-new-game').click();await page.locator('#free-game').click();await expect(page.locator('#main-menu')).toBeHidden({timeout:30000});
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  for(let index=0;index<2;index++){await page.locator('#place-station').click();await expect(page.locator('#commit-station')).toBeEnabled({timeout:40000});await page.locator('#commit-station').click();await expect(page.locator('#station-planner')).toBeHidden();}
  // A works beside a station without track is told so, truthfully.
  await page.locator('#company-office').click();await page.locator('#industry-list .office-row').filter({hasText:'Forst'}).click();await expect(page.locator('#context-copy')).toContainText('deckt diesen Standort ab, hat aber noch kein Gleis');await page.locator('#close-context').click();
  const note=page.locator('#line-needs-train');await expect(note).toBeHidden();
  await page.locator('#plan').click();await page.locator('#suggest-route').click();await expect(page.locator('#commit-track')).toBeEnabled({timeout:90000});await page.locator('#commit-track').click();await expect(page.locator('#planner')).toBeHidden();
  // The finished line asks for its train, and the adviser says the same.
  await expect(note).toBeVisible();await expect(note).toContainText('Die Strecke Sundvik–Granli ist fertig. Jetzt braucht sie einen Zug.');await shoot(page,'line-needs-train');
  await page.locator('#company-office').click();await expect(note).toBeHidden();await expect(page.locator('#advisor-top-text')).toContainText('hat Gleise, aber noch keinen Zug');await page.locator('#operations-panel').evaluate(panel=>{panel.scrollTop=panel.scrollHeight;});
  await page.locator('#operations').click();await expect(page.locator('#quick-service-title')).toHaveText('Sundvik ↔ Granli');await expect(page.locator('#quick-service-action')).toBeInViewport();
  await page.locator('#quick-service-action').click();await expect.poll(async()=>(await snapshot(page)).trains.length).toBe(1);await page.locator('#close-operations').click();await expect(note).toBeHidden();
  // No wagon is advised before the first trip.
  await page.locator('#company-office').click();await expect(page.locator('#advisor-office')).not.toContainText('Wagen anhängen');await page.locator('#close-operations').click();
  // Order a wagon while the train is on its way, save, reload: it is still on order, comes at the next stop and is paid once.
  const trainId=(await snapshot(page)).trains[0]!.id;await page.evaluate(()=>window.__railProbe.setSpeed(1));await expect.poll(async()=>(await snapshot(page)).trains[0]!.speedMps,{timeout:60000}).toBeGreaterThan(5);await page.evaluate(()=>window.__railProbe.setSpeed(0));
  await page.locator('#company-office').click();await page.evaluate(()=>document.querySelector<HTMLElement>('#train-roster .office-row')!.click());const coach=page.locator('#context-train-actions [data-wagon=coach]');await coach.click();
  await expect(coach).toHaveText(/Bestellt, kommt beim nächsten Halt · 30\.000\sNOK/);await expect(coach).toBeDisabled();await shoot(page,'wagon-on-order');
  await page.locator('#close-context').click();await page.locator('#save').click();await expect(page.locator('#toast')).toHaveText(/Spiel gespeichert · Tag 1 · 1900/);
  await page.reload();await page.waitForFunction(()=>window.__railProbe?.ready);await page.locator('[data-menu-view=saves]').click();
  const row=page.locator('.save-slot').first();await expect(row.locator('strong')).toHaveText('Gesellschaft Norwegische Fjorde');await expect(row.locator('.save-facts')).toHaveText(/Norwegische Fjorde · Tag 1 · 1900 · 4\.\d{3}\.\d{3}\sNOK/);await shoot(page,'save-list');
  await row.getByRole('button').first().click();await expect(page.locator('#main-menu')).toBeHidden({timeout:90000});await expect.poll(async()=>(await snapshot(page)).operations.trainServices[trainId]!.orderedVehicleIds?.length).toBe(1);
  const cash=(await snapshot(page)).company.ledger.filter(entry=>entry.description==='Train extension').length;expect(cash).toBe(0);
  await page.evaluate(()=>window.__railProbe.advanceDays(6));await expect.poll(async()=>(await snapshot(page)).trains[0]!.vehicleIds.length).toBe(3);expect((await snapshot(page)).company.ledger.filter(entry=>entry.description==='Train extension')).toHaveLength(1);
  // The ledger speaks German; upgrades that cannot be built are not offered.
  await page.evaluate(()=>window.__railProbe.setSpeed(0));await page.locator('#company-office').click();await expect(page.locator('#upgrade-station')).toBeHidden();await expect(page.locator('#operations-panel')).not.toContainText(/Level crossing|Train extension|Zug extension|noch nicht verfügbar/);
  // A second, waiting train: the existing line is chosen, and a blocked button gives its reason.
  await page.locator('#operations').click();if(await page.locator('#manage-service').isVisible())await page.locator('#manage-service').click();
  const reason=page.locator('#assign-reason'),assign=page.locator('#assign-route .office-action');await expect(reason).toContainText('fährt schon auf dieser Linie');await expect(assign).toBeDisabled();
  const state=await snapshot(page);await page.locator('#purchase-station').selectOption(state.stations[1]!.id);await page.locator('#consist-kind').selectOption('freight');await page.locator('#purchase-train .office-action').click();await expect.poll(async()=>(await snapshot(page)).trains.length).toBe(2);
  await expect(page.locator('#assign-route-select')).toHaveValue(state.routes[0]!.id);await expect(reason).toBeHidden();await expect(assign).toBeEnabled();await shoot(page,'assign-ready');
  // Left without a line it is the adviser's first word, and its button leads to the form.
  await page.locator('#company-office').click();await expect(page.locator('#advisor-top-text')).toContainText('ohne Linie');await page.locator('#advisor-top-action').click();await expect(assign).toBeInViewport();await assign.click();
  await expect.poll(async()=>(await snapshot(page)).trains.every(train=>train.routeId!==null)).toBe(true);expect(errors).toEqual([]);
});
