import {chromium} from '@playwright/test';
const [baseUrl='http://127.0.0.1:5194',query='']=process.argv.slice(2);
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
const t0=Date.now();await page.goto(`${baseUrl}/?skip-menu=1&visual-clock=sim&gfx=high${query}`);await page.waitForFunction('window.__railProbe?.ready===true',null,{timeout:120000});
console.log('ready after',Date.now()-t0,'ms');
const out=await page.evaluate(`(()=>{const s=window.__railProbe.snapshot();return {phases:window.__railProbe.phaseTimings().map(p=>p.name+' '+p.ms.toFixed(0)).join(' | '),industries:s.industries.map(i=>i.definitionId+'@'+Math.round(i.position.x)+','+Math.round(i.position.z)),towns:s.towns.map(t=>t.name+'@'+Math.round(t.position.x)+','+Math.round(t.position.z)),works:window.__railProbe.stats().works}})()`);
console.log(JSON.stringify(out,null,1).slice(0,3500));await browser.close();
