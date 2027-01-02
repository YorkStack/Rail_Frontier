import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';

test('a career is founded on a level, the first offers come on day 60, one is signed, and R1 arrives with its certificate',async({page})=>{
  test.setTimeout(300000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});
  // The same career 59 days on, with the opening and a goods train, built headless by the bot's hands (tools/career-bot.ts).
  const later=JSON.parse(execFileSync('node_modules/.bin/tsx',['tools/career-fixture-state.ts','rolling','59','50'],{encoding:'utf8',maxBuffer:64*1024*1024}));
  mkdirSync('artifacts/evidence',{recursive:true});
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready);await page.locator('#choose-new-game').click();
  // Founding: the career stands beside the guided ride and free play, with its level; Rolling Line is the default.
  const start=page.locator('#career-game'),level=page.locator('#career-level');await expect(start).toBeVisible();await expect(start).toContainText('Laufbahn');await expect(level).toHaveValue('rolling');
  await expect(page.locator('#career-level-choice small')).toContainText(/1\.600\.000/);await level.selectOption('level');await expect(page.locator('#career-level-choice small')).toContainText(/5\.000\.000/);await level.selectOption('rolling');
  await page.screenshot({path:'artifacts/evidence/career-menu.png'});
  await start.focus();await page.keyboard.press('Enter');await expect(page.locator('#main-menu')).toBeHidden();
  const seal=page.locator('#career-seal');await expect(seal).toBeVisible();await expect(seal).toContainText('Betriebsleiter auf Probe');await expect(seal).toContainText('Erfahrung 0');await expect(page.locator('#cash')).toContainText('1.600.000');
  const founded=await page.evaluate(()=>window.__railProbe.snapshot());expect(founded.career!.difficulty).toBe('rolling');expect(founded.career!.rank).toBe(0);expect(founded.orders!.round).toBe(0);
  // The career card takes the place of the goals box; what the rank has not opened is greyed in its menu.
  await expect(page.locator('#career-card')).toBeVisible();await expect(page.locator('.objective-card:not(.career-card)')).toBeHidden();await expect(page.locator('#career-next')).toContainText('Lokalbahnleiter');await expect(page.locator('#order-chip')).toBeHidden();
  await expect(page.locator('#station-class option[value="town-station"]')).toHaveJSProperty('disabled',true);await expect(page.locator('#station-class option[value="rural-halt"]')).toHaveJSProperty('disabled',false);await expect(page.locator('#track-class option[value="regional"]')).toHaveJSProperty('disabled',true);
  await page.evaluate(async state=>{await window.__railProbe.adopt(state);},later);
  await expect(seal).toContainText('Betriebsleiter auf Probe');await expect(page.locator('#order-chip')).toBeHidden();
  await expect(page.locator('#career-gates li[data-gate=earning]')).toHaveAttribute('data-met','true');await expect(page.locator('#career-gates li[data-gate=experience]')).toHaveAttribute('data-met','false');
  // Day 60: three offers, announced in the top bar.
  await page.evaluate(()=>window.__railProbe.advanceDays(1));
  const chip=page.locator('#order-chip');await expect(chip).toBeVisible();await expect(chip).toContainText('Auftragsbuch: 3 offen');
  await chip.focus();await page.keyboard.press('Enter');const book=page.locator('#order-book');await expect(book).toBeVisible();await expect(book.locator('.order-offer')).toHaveCount(3);
  const first=book.locator('.order-offer').first();await expect(first.locator('h3')).not.toBeEmpty();await expect(first.locator('.order-giver')).not.toBeEmpty();await expect(first.locator('.order-brief')).toContainText(/\d/);
  for(const term of ['objective','deadline','deposit','reward','loss','experience'])await expect(first.locator(`.order-terms li[data-term=${term}]`)).not.toBeEmpty();
  await expect(first.locator('.order-terms li[data-term=loss]')).toContainText(/% deiner flüssigen Mittel/);await expect(first.locator('.order-band')).toContainText('Risiko');
  await page.waitForTimeout(700);await page.screenshot({path:'artifacts/evidence/career-order-book.png'});
  // The accept dialog shows the gap and the hazard, and is reached and signed from the keyboard.
  await first.locator('button').focus();await page.keyboard.press('Enter');await expect(book).toHaveAttribute('data-view','offer');
  await expect(page.locator('#order-gap')).toContainText(/Verlangt werden|keinen Bahnhof|kein Gleis/);await expect(page.locator('#order-hazard')).not.toBeEmpty();await expect(page.locator('#order-exposure')).toContainText('50 %');
  // What is at stake is said in money and as a share, and so is what signing and doing nothing costs.
  await expect(page.locator('#order-book .order-terms li[data-term=loss]')).toContainText(/verlierst du .+: \d+ % deiner flüssigen Mittel/);await expect(page.locator('#order-stake')).toContainText(/änderst nichts|baust nichts/);
  await page.screenshot({path:'artifacts/evidence/career-accept.png'});
  const before=await page.evaluate(()=>window.__railProbe.snapshot()),offer=before.orders!.offers[0]!;
  await expect(page.locator('#order-sign')).toBeFocused();await page.keyboard.press('Enter');
  await expect(book).toHaveAttribute('data-view','list');await expect(book.locator('.order-running')).toBeVisible();await expect(book.locator('.order-offer')).toHaveCount(2);
  const signed=await page.evaluate(()=>window.__railProbe.snapshot());expect(signed.orders!.active!.templateId).toBe(offer.templateId);expect(signed.company.cash).toBe(before.company.cash-offer.deposit);expect(signed.orders!.active!.deadlineDay).toBe(60+offer.durationDays);
  await expect(chip).not.toContainText('offen');
  await page.keyboard.press('Escape');await expect(book).toBeHidden();
  // A few weeks on the goods train has carried its 200 tons: the first entry in the service record, and with it R1.
  for(let round=0;round<8;round++){await page.evaluate(()=>window.__railProbe.advanceDays(5));if(await page.evaluate(()=>window.__railProbe.snapshot().career!.rank)>0)break;}
  const certificate=page.locator('#career-certificate');await expect(certificate).toBeVisible();await expect(certificate.locator('h2')).toHaveText('Lokalbahnleiter');
  for(const item of ['Stadtbahnhof','Güterschuppen','Ein zweiter Projektkredit zur gleichen Zeit'])await expect(page.locator('#career-certificate-list')).toContainText(item);
  await expect(page.locator('#career-certificate-action')).toBeFocused();
  // The card pauses the game.
  const tick=await page.evaluate(()=>window.__railProbe.snapshot().tick);await page.waitForTimeout(700);expect(await page.evaluate(()=>window.__railProbe.snapshot().tick)).toBe(tick);
  await page.screenshot({path:'artifacts/evidence/career-certificate.png'});
  await page.keyboard.press('Enter');await expect(certificate).toBeHidden();
  await expect(seal).toContainText('Lokalbahnleiter');await expect(seal).toContainText('Erfahrung 1');await expect(page.locator('#career-next')).toContainText('Bahninspektor');
  const promoted=await page.evaluate(()=>window.__railProbe.snapshot());expect(promoted.career!.rank).toBe(1);expect(promoted.career!.certificate).toBe(null);expect(promoted.career!.record[0]!.id).toBe('first-goods-train');
  await expect(page.locator('#station-class option[value="town-station"]')).toHaveJSProperty('disabled',false);await expect(page.locator('#station-class option[value="city-station"]')).toHaveJSProperty('disabled',true);
  await page.locator('#career-record summary').click();await expect(page.locator('#career-record')).toContainText('Erster Güterzug');
  await page.screenshot({path:'artifacts/evidence/career-card.png'});
  expect(errors).toEqual([]);
});
