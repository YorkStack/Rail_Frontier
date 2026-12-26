import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';

test('a company that cannot afford its first station is offered starter aid once, and cash updates at once',async({page})=>{
  test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready);await page.locator('#choose-new-game').click();await page.locator('#free-game').click();await expect(page.locator('#main-menu')).toBeHidden();
  // A nearly empty cash box, as after an expensive mistake: 1,000 NOK.
  await page.evaluate(async()=>{const state=window.__railProbe.snapshot();state.company.openingCash=100_000;state.company.cash=100_000;await window.__railProbe.adopt(state);});
  await page.getByRole('button',{name:'Pause',exact:true}).click();await expect(page.locator('#cash')).toContainText('1.000');
  await page.locator('#place-station').click();await expect(page.locator('#station-valid')).toHaveClass(/invalid/);
  const help=page.locator('.money-help[data-tool=station]');await expect(help).toBeVisible();await expect(help.locator('p')).toHaveText(/Einmalig hilft dir die Bank mit einem Gründerkredit über 799\.000\sNOK: wenig Zins, die erste Rate erst nach 360 Tagen\./);
  await expect(page.locator('#commit-station')).toBeDisabled();await expect(help.locator('button')).toHaveText('Gründerkredit nehmen');
  mkdirSync('artifacts/evidence',{recursive:true});await page.screenshot({path:'artifacts/evidence/starter-aid-offer.png'});
  await help.locator('button').click();
  // The game is paused: the cash display must not wait for the clock.
  await expect(page.locator('#cash')).toContainText('800.000');await expect(page.locator('#station-planner .tool-balance')).toContainText('800.000');
  await expect(page.locator('#toast')).toContainText('Gründerkredit über');await expect(help).toBeHidden();
  await expect(page.locator('#commit-station')).toBeEnabled({timeout:30000});await page.locator('#commit-station').click();
  await expect(page.locator('#cash')).toContainText('775.000');
  const state=await page.evaluate(()=>window.__railProbe.snapshot());expect(state.company.ledger.filter(entry=>entry.category==='loan-draw')).toHaveLength(1);expect(state.company.bank.loans[0]!.kind).toBe('founder');expect(state.company.cash).toBe(state.company.openingCash+state.company.ledger.reduce((sum,entry)=>sum+entry.amount,0));
  // The ledger names the aid in the player's language.
  await page.locator('#company-office').click();await expect(page.locator('#ledger-list')).toContainText('Gründerkredit ausgezahlt');
  expect(errors).toEqual([]);
});
