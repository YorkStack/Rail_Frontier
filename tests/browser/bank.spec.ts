import {test,expect,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';

const shots='artifacts/evidence';
const watch=(page:Page)=>{const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});return errors;};
/** A picture at the two supported sizes; the layout must hold in both. */
async function shoot(page:Page,name:string){mkdirSync(shots,{recursive:true});for(const width of [1440,1210]){await page.setViewportSize({width,height:900});await page.waitForTimeout(150);await page.screenshot({path:`${shots}/${name}-${width}.png`});}await page.setViewportSize({width:1440,height:900});}
async function startWithBank(page:Page){
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready);await page.locator('#choose-new-game').click();
  await expect(page.locator('#bank-game')).toContainText('Mit Bankkredit gründen');await page.locator('#bank-game').click();await expect(page.locator('#main-menu')).toBeHidden({timeout:30000});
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
  await page.getByRole('button',{name:'Pause',exact:true}).click();if(await page.locator('#operations-panel').isVisible())await page.locator('#close-operations').click();
  await page.locator('#company-office').click();const office=page.locator('#bank-office');await expect(office).toBeVisible();await office.scrollIntoViewIfNeeded();
  await expect(office.locator('.bank-loan h4')).toHaveText('Sundvik ↔ Granli');await expect(office.locator('.bank-loan')).toContainText('Restschuld');await expect(office.locator('.bank-loan')).toContainText('Noch zu zahlen34 Raten');
  // The adviser sits above the bank with one primary action.
  const advisor=page.locator('#advisor-office');await expect(advisor).toBeVisible();await expect(advisor.locator('#advisor-top-text')).toHaveText(/Strecke Granli–Fjellhavn|Wagen anhängen Sundvik–Granli/);await expect(advisor.locator('button.gold')).toHaveCount(1);
  await advisor.scrollIntoViewIfNeeded();await shoot(page,'bank-advisor');await office.scrollIntoViewIfNeeded();
  await expect(office.locator('#bank-rating')).toContainText('Bonität: gut');await expect(office.locator('#bank-line')).toContainText('Betriebskredit');await shoot(page,'bank-loans');
  await office.locator('.bank-repay').click();await expect(office.locator('[data-repay=all]')).toBeVisible();await expect(office.locator('[data-repay=part]')).toHaveText(/10\.000\sNOK zurückzahlen/);await shoot(page,'bank-repay');
  const paused=await page.evaluate(()=>window.__railProbe.snapshot());await office.locator('[data-repay=part]').click();const after=await page.evaluate(()=>window.__railProbe.snapshot());
  expect(after.company.bank.loans[0]!.balance).toBe(loan.balance-1_000_000);expect(after.company.cash).toBeLessThanOrEqual(paused.company.cash-1_000_000+5_000);
  await expect(page.locator('#ledger-list')).toContainText('Kredittilgung');
  expect(errors).toEqual([]);
});

test('a plan the bank cannot carry is refused with its reason, and the founder loan remains as the way out',async({page})=>{
  test.setTimeout(240000);const errors=watch(page);await startWithBank(page);
  // An expensive mistake later: 60,000 left.
  await page.evaluate(async()=>{const state=window.__railProbe.snapshot(),delta=state.company.cash-6_000_000;state.company.cash-=delta;state.company.openingCash-=delta;await window.__railProbe.adopt(state);});
  await page.getByRole('button',{name:'Pause',exact:true}).click();await planFirstLine(page);
  await expect(page.locator('#ask-bank')).toBeVisible();await expect(page.locator('.money-help[data-tool=track]')).toBeVisible();await expect(page.locator('.money-help[data-tool=track] p')).toContainText('Gründerkredit');
  await page.locator('#ask-bank').click();const card=page.locator('#bank-card');await expect(card).toBeVisible();
  await expect(card.locator('#bank-verdict')).toHaveText(/Die Bank sagt nein: Alle Kredite zusammen dürfen drei Viertel dessen erreichen, was deine Bahn besitzt\. Damit sind höchstens 330\.000\sNOK möglich\. Du brauchst mindestens \d{3}\.\d{3}\sNOK eigenes Geld\. Dir fehlen \d{3}\.\d{3}\sNOK\./);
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
