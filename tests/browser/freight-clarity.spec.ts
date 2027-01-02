import {expect,test,type Page} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync} from 'node:fs';
import type {GameState} from '../../src/domain/model.js';

// Freight without guessing, on the beginner's Norway of tests/first-network-fixture.ts: the works card names its
// buyer and the fare, the adviser's freight train shows what it carries and what it earns before it is bought,
// trains and lines have names, the ledger is dated like the clock, and the purchase is in the autosave at once.
const shots='artifacts/evidence/freight-clarity',fixturePath='artifacts/freight/norway-two-lines.json';
const fixture=():{state:GameState}=>{
  if(!existsSync(fixturePath))execFileSync('node',['--import','tsx','tools/freight-fixture.ts',fixturePath],{stdio:'inherit'});
  return JSON.parse(readFileSync(fixturePath,'utf8')) as {state:GameState};
};
const shoot=async(page:Page,name:string)=>{mkdirSync(shots,{recursive:true});await page.waitForTimeout(300);await page.screenshot({path:`${shots}/${name}.png`});};
const autosaved=(page:Page)=>page.evaluate(()=>new Promise<{trains:number}|null>((resolve,reject)=>{const open=indexedDB.open('rail-frontier',1);open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{const read=open.result.transaction('slots','readonly').objectStore('slots').get('autosave');read.onerror=()=>reject(read.error);read.onsuccess=()=>{const slot=read.result as {json:string}|undefined;resolve(slot?{trains:(JSON.parse(slot.json) as {state:GameState}).state.trains.length}:null);};};}));

test('Norway freight: buyer and fare on the works card, carried goods and monthly result before buying, named trains, and an autosave after the purchase',async({page})=>{
  test.setTimeout(300_000);page.setDefaultTimeout(30_000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/?skip-menu=1&lang=de');await page.waitForFunction(()=>window.__railProbe?.ready===true,null,{timeout:120_000});
  // Fix round 3: once the passenger train has been there and back, the adviser offers a wagon on it instead of a goods
  // train of its own (it pays back sooner). This journey is about the goods train's card, so the train has not run yet.
  const company=fixture().state;for(const service of Object.values(company.operations.trainServices)){service.revenue=0;service.distanceM=0;}
  await page.evaluate(async state=>{await window.__railProbe.adopt(state);window.__railProbe.setSpeed(0);},company);
  // The works card: who buys, and what a tonne earns on the track that is there.
  await page.locator('#company-office').click();await page.locator('#industry-list .office-row').filter({hasText:'Forst'}).click();
  const metrics=page.locator('#context-metrics');await expect(metrics).toContainText('Abnehmer');await expect(metrics).toContainText('Sägewerk Sundvik');await expect(metrics).toContainText(/Erlös[\s\S]*je t Holz bis Sägewerk Sundvik \(\d(,\d)? km\)/);await shoot(page,'works-card');
  await page.locator('#close-context').click();
  // The town card: what it buys by rail, under one name for the good.
  await page.locator('.settlements button',{hasText:'Granli'}).click();await expect(metrics).toContainText(/Kauft per Bahn[\s\S]*t Bretter am Tag/);await expect(page.locator('#context-panel')).not.toContainText('Schnittholz');await page.locator('#close-context').click();
  // The adviser's freight train, with the figure the card repeats.
  await page.locator('#company-office').click();const advisor=page.locator('#advisor-office'),more=advisor.locator('#advisor-more>button');
  if(await more.isVisible()&&await more.getAttribute('aria-expanded')!=='true')await more.click();
  const tip=advisor.locator('article,li').filter({hasText:'Güterzug Forst Granli → Sägewerk Sundvik'}).first();await expect(tip).toContainText(/etwa \d+ t Holz im Monat/);await expect(tip).toContainText(/\+[\d.]+\s?(NOK|kr)/);
  await tip.locator('button').click();
  const card=page.locator('#quick-service');await expect(card).toBeVisible();await expect(card.locator('#quick-service-title')).toHaveText('Granli ↔ Sundvik');
  await expect(card.locator('#quick-service-freight li').first()).toHaveText(/^Holz: Forst Granli → Sägewerk Sundvik, etwa \d+ t im Monat \(.+\)$/);await expect(card.locator('#quick-service-freight')).toContainText('Bretter: Sägewerk Sundvik → Granli');
  await expect(card.locator('#quick-service-freight-result')).toHaveText(/^Bringt etwa .+ im Monat nach den Kosten des Zugs\. Vorsichtig gerechnet: Er teilt sich das Gleis mit 1 anderen Zug\.$/);await shoot(page,'freight-card');
  expect(await autosaved(page),'nothing was built yet').toBeNull();
  await card.locator('#quick-service-action').click();await expect.poll(async()=>(await page.evaluate(()=>window.__railProbe.snapshot())).trains.length).toBe(2);
  // Bought with the clock stopped, and already in the autosave.
  await expect.poll(async()=>(await autosaved(page))?.trains??0,{timeout:15_000}).toBe(2);
  // Names instead of ids, and ledger dates like the clock.
  await page.locator('#close-operations').click();await page.locator('#operations').click();const details=page.locator('#advanced-operations');if(!await details.evaluate(node=>(node as HTMLDetailsElement).open))await details.locator('summary').first().click();
  const roster=page.locator('#train-roster');await expect(roster).toContainText('Zug 1 · Sundvik–Granli');await expect(roster).toContainText('Zug 2 · Sundvik–Granli');await expect(roster).not.toContainText(/Zug \d{2,}/);
  await expect(page.locator('#route-roster')).toContainText('Linie Sundvik–Granli');await expect(page.locator('#route-roster')).not.toContainText(/Linie \d/);
  await expect(page.locator('#ledger-list small').first()).toHaveText(/^Tag \d+ · 1900$/);await shoot(page,'roster');
  expect(errors).toEqual([]);
});
