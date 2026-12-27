import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',headless:true});
for(const dpr of [1,2]){
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:dpr});
  await page.goto(`http://127.0.0.1:5194/?skip-menu=1&visual-clock=sim&gfx=high`);await page.waitForFunction('window.__railProbe?.ready===true',null,{timeout:120000});
  await page.evaluate(`window.__railProbe.setSpeed(0);window.__railProbe.cameraPreset('shore')`);await page.waitForTimeout(3000);
  for(const n of [1,5,20,60]){const r=[];for(let i=0;i<5;i++)r.push(((await page.evaluate(`window.__railProbe.benchmark(${n})`)) as number).toFixed(2));console.log('dpr',dpr,'frames',n,'ms/frame',r.join(' '));}
  const m=await page.evaluate(`(()=>{const c=document.querySelector('#world');return [c.width,c.height]})()`);console.log('canvas',m);
  await page.close();
}
await browser.close();
