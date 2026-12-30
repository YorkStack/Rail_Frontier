import {test,expect,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';

const shots='artifacts/evidence';
const watch=(page:Page)=>{const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});return errors;};
/** A picture at the two supported sizes; the layout must hold in both. */
async function shoot(page:Page,name:string){mkdirSync(shots,{recursive:true});for(const width of [1440,1210]){await page.setViewportSize({width,height:900});await page.waitForTimeout(150);await page.screenshot({path:`${shots}/${name}-${width}.png`});}await page.setViewportSize({width:1440,height:900});}
async function startWithBank(page:Page,shortYear=false){
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready);await page.locator('#choose-new-game').click();
  await expect(page.locator('#bank-game')).toContainText('Mit Bankkredit gründen');if(shortYear){await expect(page.locator('#year-length-choice')).toContainText('Länge eines Jahres');await page.locator('#year-length').selectOption('60');}await page.locator('#bank-game').click();await expect(page.locator('#main-menu')).toBeHidden({timeout:30000});
  await page.getByRole('button',{name:'Pause',exact:true}).click();await expect(page.locator('#cash')).toContainText('300.000');
  for(let index=0;index<2;index++){await page.locator('#place-station').click();await expect(page.locator('#commit-station')).toBeEnabled({timeout:40000});await page.locator('#commit-station').click();await expect(page.locator('#station-planner')).toBeHidden();}
}
async function planFirstLine(page:Page){
  await page.locator('#plan').click();await expect(page.locator('#suggest-route')).toBeVisible();await page.locator('#suggest-route').click();
  await expect(page.locator('#route-forecast')).toBeVisible({timeout:90000});
}

test('start with a bank loan: the first line is planned, financed, built, and two instalments are paid',async({page})=>{
  test.setTimeout(420000);const errors=watch(page);await startWithBank(page);await planFirstLine(page);
  // The forecast stands beside the price; the line costs more than the cash at hand.
  await expect(page.locator('#route-forecast')).toHaveText(/Bringt etwa 3\d\.\d{3}\sNOK im Monat · zahlt sich in 2\d Monaten aus/);
  await expect(page.locator('#commit-track')).toBeDisabled();await expect(page.locator('#ask-bank')).toHaveText('Mit Kredit bauen');
  // The one-time founder loan stays in reserve while the bank would finance the plan.
  await expect(page.locator('.money-help[data-tool=track]')).toBeHidden();await shoot(page,'bank-planner');
  await page.locator('#ask-bank').click();const card=page.locator('#bank-card');await expect(card).toBeVisible();
  await expect(card.locator('#bank-verdict')).toHaveText(/Die Bank ist dabei\. Du bekommst \d{3}\.000\sNOK und zahlst 36-mal 1\d\.\d{3}\sNOK im Monat zurück\./);
  await expect(card.locator('#bank-facts')).toContainText('Monatsrate');await expect(card.locator('#bank-facts')).toContainText('6 % im Jahr, fest');await expect(card.locator('#bank-accept')).toBeFocused();
  await shoot(page,'bank-offer');
  // Twelve instalments are too few for this line; 24 work and cost more each time.
  await expect(card.locator('#bank-terms button').first()).toBeDisabled();await card.locator('#bank-terms button').nth(1).click();
  await expect(card.locator('#bank-facts')).toContainText('24 Monate');await card.locator('#bank-terms button').nth(2).click();await expect(card.locator('#bank-verdict')).toContainText('36-mal');
  await card.locator('#bank-why summary').click();await expect(card.locator('#bank-schedule')).toContainText('Restschuld');await expect(card.locator('#bank-rules .bank-advice')).toContainText('Der Berater sagt: Strecke Sundvik–Granli');await expect(card.locator('#bank-rules')).toContainText('Mindestens 30 % zahlst du selbst');await shoot(page,'bank-offer-details');
  await card.locator('#bank-accept').click();await expect(card).toBeHidden();await expect(page.locator('#planner')).toBeHidden();
  await expect(page.locator('#toast')).toContainText('Kredit unterschrieben: ');
  let state=await page.evaluate(()=>window.__railProbe.snapshot());
  expect(state.company.bank.loans).toHaveLength(1);expect(state.company.bank.loans[0]).toMatchObject({kind:'project',termMonths:36,monthsPaid:0});const principal=state.company.bank.loans[0]!.principal;
  expect(state.railway.edges.length).toBeGreaterThan(4);expect(state.company.cash).toBeGreaterThan(18_000_000+2_000_000);expect(state.company.cash).toBeLessThan(18_000_000+4_000_000);expect(state.company.ledger.reduce((sum,entry)=>sum+entry.amount,state.company.openingCash)).toBe(state.company.cash);
  // The train money stayed in the cash box: one click starts the service.
  await page.locator('#operations').click();await expect(page.locator('#quick-service-action')).toBeEnabled();await expect(page.locator('#quick-service-forecast')).toContainText('Bringt etwa');await page.locator('#quick-service-action').click();
  await page.evaluate(()=>window.__railProbe.setSpeed(1));
  for(let chunk=0;chunk<11;chunk++)await page.evaluate(()=>window.__railProbe.advanceDays(9));
  state=await page.evaluate(()=>window.__railProbe.snapshot());const loan=state.company.bank.loans[0]!;
  expect(loan.monthsPaid).toBe(2);expect(loan.missedInRow).toBe(0);expect(loan.balance).toBeLessThan(principal-2*1_200_000);
  expect(state.company.ledger.filter(entry=>entry.category==='interest').length).toBe(2);expect(state.company.cash).toBeGreaterThan(0);
  // The office lists the loan with what is owed, the next instalment and early repayment.
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  // The train card couples a coach: at once when the train stands, otherwise at its next stop.
  await page.evaluate(()=>document.querySelector<HTMLElement>('#train-roster .office-row')!.click());const trainCard=page.locator('#context-panel');await expect(trainCard).toBeVisible();
  const coach=trainCard.locator('#context-train-actions [data-wagon=coach]');await expect(coach).toHaveText(/Wagen anhängen · 30\.000\sNOK/);await shoot(page,'train-card');
  await coach.click();
  if((await page.evaluate(()=>window.__railProbe.snapshot().trains[0]!.vehicleIds.length))===2){await expect(trainCard.locator('#context-train-status')).toHaveText('Wird beim nächsten Halt angehängt.');await expect(coach).toBeDisabled();await page.evaluate(()=>window.__railProbe.setSpeed(4));}
  await expect.poll(()=>page.evaluate(()=>window.__railProbe.snapshot().trains[0]!.vehicleIds.length),{timeout:60000}).toBe(3);await page.evaluate(()=>window.__railProbe.setSpeed(0));await expect(page.locator('#toast')).toContainText('angehängt');
  await page.locator('#close-context').click();
  // A new best tip lights the lamp in the top bar; it opens the adviser.
  const lamp=page.locator('#advisor-hint');await expect(lamp).toBeVisible();await lamp.click();await expect(lamp).toBeHidden();const office=page.locator('#bank-office');await expect(office).toBeVisible();await office.scrollIntoViewIfNeeded();
  await expect(office.locator('.bank-loan h4')).toHaveText('Sundvik ↔ Granli');await expect(office.locator('.bank-loan')).toContainText('Restschuld');await expect(office.locator('.bank-loan')).toContainText('Noch zu zahlen34 Raten');
  // The adviser sits above the bank with one primary action.
  const advisor=page.locator('#advisor-office');await expect(advisor).toBeVisible();await expect(advisor.locator('#advisor-top-text')).toHaveText(/Strecke Granli–Fjellhavn|Wagen anhängen Sundvik–Granli|Granli baut/);await expect(advisor.locator('button.gold')).toHaveCount(1);
  await advisor.scrollIntoViewIfNeeded();await shoot(page,'bank-advisor');await office.scrollIntoViewIfNeeded();
  await expect(office.locator('#bank-rating')).toContainText('Bonität: gut');await expect(office.locator('#bank-line')).toContainText('Betriebskredit');await shoot(page,'bank-loans');
  await office.locator('.bank-repay').click();await expect(office.locator('[data-repay=all]')).toBeVisible();await expect(office.locator('[data-repay=part]')).toHaveText(/10\.000\sNOK zurückzahlen/);await shoot(page,'bank-repay');
  const paused=await page.evaluate(()=>window.__railProbe.snapshot());await office.locator('[data-repay=part]').click();const after=await page.evaluate(()=>window.__railProbe.snapshot());
  expect(after.company.bank.loans[0]!.balance).toBe(loan.balance-1_000_000);expect(after.company.cash).toBeLessThanOrEqual(paused.company.cash-1_000_000+5_000);
  await expect(page.locator('#ledger-list')).toContainText('Kredittilgung');
  // The monthly report reconciles with the cash, and the company value shows the debt.
  await expect(page.locator('#company-report')).toContainText('Bankschulden');await expect(page.locator('#ledger-summary')).toContainText('Kredit getilgt');await expect(page.locator('#ledger-summary')).toContainText('Veränderung Guthaben');
  // The town card says how the town grows.
  await page.evaluate(()=>document.querySelector<HTMLElement>('#demand-list .office-row')!.click());const townCard=page.locator('#context-panel');await expect(townCard).toBeVisible();await expect(townCard.locator('#context-title')).toHaveText('Sundvik');
  await expect(townCard.locator('#context-metrics')).toContainText('Ortsgröße');await expect(townCard.locator('#context-metrics')).toContainText(/Weiler|Dorf|Kleinstadt|Stadt/);await expect(townCard.locator('#context-metrics')).toContainText('Lager · Bretter');await expect(townCard.locator('#context-metrics')).toContainText('Baustellen');await shoot(page,'town-card');
  // The adviser's primary action does what it says.
  await page.locator('#close-context').click();await page.locator('#company-office').click();const tip=page.locator('#advisor-top-action');await tip.scrollIntoViewIfNeeded();const label=await tip.textContent();await tip.click();
  if(/Bahnhof in/.test(label??''))await expect(page.locator('#station-planner')).toBeVisible();else if(/Strecke planen/.test(label??''))await expect(page.locator('#planner')).toBeVisible();else if(/anhängen/.test(label??''))await expect(page.locator('#toast')).toContainText(/angehängt|Bahnsteig|fehlen/);else await expect(page.locator('#operations-panel')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a plan the bank cannot carry is refused with its reason, and the founder loan remains as the way out',async({page})=>{
  test.setTimeout(240000);const errors=watch(page);await startWithBank(page);
  // An expensive mistake later: 60,000 left.
  await page.evaluate(async()=>{const state=window.__railProbe.snapshot(),delta=state.company.cash-6_000_000;state.company.cash-=delta;state.company.openingCash-=delta;await window.__railProbe.adopt(state);});
  await page.getByRole('button',{name:'Pause',exact:true}).click();await planFirstLine(page);
  await expect(page.locator('#ask-bank')).toBeVisible();await expect(page.locator('.money-help[data-tool=track]')).toBeVisible();await expect(page.locator('.money-help[data-tool=track] p')).toContainText('Gründerkredit');
  await page.locator('#ask-bank').click();const card=page.locator('#bank-card');await expect(card).toBeVisible();
  await expect(card.locator('#bank-verdict')).toHaveText(/Die Bank sagt nein: Sie leiht höchstens drei Viertel dessen, was deine Bahn wert ist\. Das sind hier höchstens 330\.000\sNOK\. Du brauchst mindestens \d{3}\.\d{3}\sNOK eigenes Geld\. Dir fehlen \d{3}\.\d{3}\sNOK\./);
  await expect(card.locator('#bank-facts')).toBeHidden();await expect(card.locator('#bank-accept')).toHaveText(/Gründerkredit über 740\.000\sNOK nehmen/);await shoot(page,'bank-rejection');
  await card.locator('#bank-accept').click();await expect(card).toBeHidden();await expect(page.locator('#cash')).toContainText('800.000');await expect(page.locator('#toast')).toContainText('Gründerkredit über 740.000');
  const state=await page.evaluate(()=>window.__railProbe.snapshot());expect(state.company.bank.loans[0]).toMatchObject({kind:'founder',rateBp:200,termMonths:60});expect(state.company.bank.loans[0]!.firstDueMonth).toBeGreaterThanOrEqual(12);
  await expect(page.locator('#commit-track')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('the guided introduction never shows the bank',async({page})=>{
  test.setTimeout(120000);const errors=watch(page);
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready);await page.locator('#choose-new-game').click();await page.locator('#new-game').click();await expect(page.locator('#main-menu')).toBeHidden({timeout:30000});
  await expect(page.locator('#ask-bank')).toBeHidden();await expect(page.locator('#bank-card')).toBeHidden();await expect(page.locator('#advisor-hint')).toBeHidden();
  await page.locator('#company-office').click();await expect(page.locator('#company-report')).toBeVisible();await expect(page.locator('#bank-office')).toBeHidden();await expect(page.locator('#advisor-office')).toBeHidden();
  expect(errors).toEqual([]);
});

test('with the short year the bank still counts every 30 days, and says so',async({page})=>{
  test.setTimeout(420000);const errors=watch(page);await startWithBank(page,true);await planFirstLine(page);
  await expect(page.locator('#route-forecast')).toHaveText(/Bringt etwa 3\d\.\d{3}\sNOK alle 30 Tage · zahlt sich in \d{3} Tagen aus/);
  await page.locator('#ask-bank').click();const card=page.locator('#bank-card');await expect(card).toBeVisible();
  await expect(card.locator('#bank-verdict')).toHaveText(/Die Bank ist dabei\. Du bekommst \d{3}\.000\sNOK und zahlst 36-mal 1\d\.\d{3}\sNOK alle 30 Tage zurück\./);
  await expect(card.locator('#bank-facts')).toContainText('Rate alle 30 Tage');await expect(card.locator('#bank-facts')).toContainText('36 Raten, alle 30 Tage');await expect(card.locator('#bank-facts')).toContainText('0,5 % je 30 Tage, fest');await shoot(page,'bank-offer-short-year');
  await card.locator('#bank-accept').click();await expect(page.locator('#planner')).toBeHidden();
  await page.locator('#operations').click();await page.locator('#quick-service-action').click();await page.evaluate(()=>window.__railProbe.setSpeed(1));
  const paid=()=>page.evaluate(()=>{const state=window.__railProbe.snapshot();return {days:Math.floor(state.tick/1200),paid:state.company.bank.loans[0]!.monthsPaid,year:state.daysPerYear};});
  // Day 55: eleven short months have passed and nothing was charged. The first instalment comes on day 60, the second on day 90.
  for(let chunk=0;chunk<5;chunk++)await page.evaluate(()=>window.__railProbe.advanceDays(11));expect(await paid()).toMatchObject({paid:0,year:60});
  await page.evaluate(()=>window.__railProbe.advanceDays(8));expect((await paid()).paid).toBe(1);
  for(let chunk=0;chunk<3;chunk++)await page.evaluate(()=>window.__railProbe.advanceDays(10));expect((await paid()).paid).toBe(2);
  const state=await page.evaluate(()=>window.__railProbe.snapshot());expect(state.company.ledger.filter(entry=>entry.category==='interest')).toHaveLength(2);
  await page.getByRole('button',{name:'Pause',exact:true}).click();await page.locator('#company-office').click();await expect(page.locator('#bank-office .bank-loan')).toContainText('0,5 % je 30 Tage');await expect(page.locator('#bank-office .bank-loan')).toContainText('34 Raten');
  expect(errors).toEqual([]);
});

test('a train the cash does not cover is bought with a loan from the train card',async({page})=>{
  test.setTimeout(300000);const errors=watch(page);await startWithBank(page);
  // Enough of its own money for the line, but not for the train afterwards.
  await page.evaluate(async()=>{const state=window.__railProbe.snapshot(),delta=70_000_000-state.company.cash;state.company.cash+=delta;state.company.openingCash+=delta;await window.__railProbe.adopt(state);});
  await page.getByRole('button',{name:'Pause',exact:true}).click();await planFirstLine(page);await expect(page.locator('#commit-track')).toBeEnabled({timeout:90000});await expect(page.locator('#ask-bank')).toHaveText('Bank fragen');
  await page.locator('#commit-track').click();await expect(page.locator('#planner')).toBeHidden();
  await page.locator('#operations').click();await expect(page.locator('#quick-service-action')).toBeDisabled();const ask=page.locator('#ask-bank-train');await expect(ask).toHaveText('Mit Kredit kaufen');
  await ask.click();const card=page.locator('#bank-card');await expect(card).toBeVisible();await expect(card.locator('#bank-card-title')).toHaveText('Kredit für einen Zug Sundvik ↔ Granli');
  await expect(card.locator('#bank-verdict')).toContainText('Die Bank ist dabei');await expect(card.locator('#bank-accept')).toHaveText('Annehmen und Zug starten');await shoot(page,'bank-train-loan');
  // The level crossing of the new line is built by itself a moment later and changes the railway under the open card:
  // the card stays, and the page keeps drawing frames while it is open.
  const frames=await page.evaluate(()=>new Promise<number>(resolve=>{let count=0;const started=performance.now(),tick=()=>{count++;if(performance.now()-started<2000)requestAnimationFrame(tick);else resolve(count);};requestAnimationFrame(tick);}));
  expect(frames,'frames in two seconds with the loan card open').toBeGreaterThan(30);await expect(card).toBeVisible();await expect(card.locator('#bank-accept')).toBeVisible();
  await card.locator('#bank-accept').click();await expect(card).toBeHidden();await expect(page.locator('#toast')).toContainText('Kredit unterschrieben');
  const state=await page.evaluate(()=>window.__railProbe.snapshot());
  expect(state.trains).toHaveLength(1);expect(state.trains[0]!.routeId).toBe(state.routes[0]!.id);expect(state.company.bank.loans).toHaveLength(1);expect(state.company.bank.loans[0]!.kind).toBe('project');
  expect(state.company.cash).toBeGreaterThan(0);expect(state.company.ledger.reduce((sum,entry)=>sum+entry.amount,state.company.openingCash)).toBe(state.company.cash);
  expect(errors).toEqual([]);
});
