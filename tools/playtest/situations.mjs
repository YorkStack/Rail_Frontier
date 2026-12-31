/**
 * Dead-end audit: one picture of every situation a beginner can stand in.
 *
 * For each stage of a first game (nothing built, one station, two stations, a line, a running train) every
 * tool is opened once and photographed. The pictures get neutral numbers; `key.json` says what each one is
 * and stays with the examiner. Judges see a picture only and answer "what would you do next?".
 *
 *   node tools/playtest/situations.mjs <folder> <norway|rhine|tyne> [game url]
 */
import {createRequire} from 'node:module';import {mkdirSync,writeFileSync} from 'node:fs';import {join} from 'node:path';
const {chromium}=createRequire(process.cwd()+'/')('@playwright/test');
const [folder,region='norway',url='http://127.0.0.1:5193/']=process.argv.slice(2);mkdirSync(folder,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:900}});
await page.goto(url+'?lang=de',{timeout:120000});await page.waitForFunction(()=>window.__railProbe?.ready,null,{timeout:120000});
const key=[];let n=0;
const shoot=async(stage,tool)=>{await page.waitForTimeout(1500);const name=`${region}-${String(++n).padStart(2,'0')}.png`;await page.screenshot({path:join(folder,name)});key.push({picture:name,region,stage,tool});};
const closeAll=async()=>{for(const selector of ['#close-station','#close-planner','#close-operations','#close-context'])if(await page.locator(selector).isVisible().catch(()=>false))await page.locator(selector).click().catch(()=>{});await page.keyboard.press('Escape');await page.waitForTimeout(300);};
const tools=[['none',null],['stations','#place-station'],['track','#plan'],['trains','#operations'],['company','#company-office']];
const round=async stage=>{for(const [tool,selector] of tools){await closeAll();if(selector){if(!await page.locator(selector).isVisible().catch(()=>false))continue;await page.locator(selector).click();}await shoot(stage,tool);}await closeAll();};
await shoot('main menu','none');
if(region!=='norway')await page.locator(`input[name="region"][value="${region}"]`).check({force:true});
await page.locator('#choose-new-game').click();await shoot('main menu, new game opened','none');
await page.locator('#free-game').click();await page.waitForFunction(()=>document.querySelector('#main-menu').hidden,null,{timeout:120000});
await round('free play, nothing built');
const station=async()=>{await closeAll();await page.locator('#place-station').click();await page.waitForFunction(()=>!document.querySelector('#commit-station').disabled,null,{timeout:120000});await page.locator('#commit-station').click();await page.waitForTimeout(800);};
await station();await round('one station built');
await station();await round('two stations built, no track');
await closeAll();await page.locator('#plan').click();await page.locator('#suggest-route').click();await page.waitForFunction(()=>!document.querySelector('#commit-track').disabled,null,{timeout:120000});await shoot('two stations, suggested line shown, not built','track');
await page.locator('#commit-track').click();await page.waitForTimeout(2500);await round('line built, no train');
await closeAll();await page.locator('#operations').click();await page.locator('#quick-service-action').click();await page.waitForTimeout(2500);await shoot('train just bought','trains');
await round('one train exists');
await page.evaluate(()=>window.__railProbe.advanceDays(40));await round('forty days later');
writeFileSync(join(folder,`${region}-key.json`),JSON.stringify(key,null,1));console.log(region,key.length,'pictures');await browser.close();
