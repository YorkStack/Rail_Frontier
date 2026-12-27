import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
await page.goto(`http://127.0.0.1:5194/?skip-menu=1&visual-clock=sim&gfx=high`);await page.waitForFunction('window.__railProbe?.ready===true',null,{timeout:120000});
await page.evaluate(`window.__railProbe.setSpeed(0);window.__railProbe.cameraPreset('${process.argv[2]??'village'}')`);await page.waitForTimeout(2500);
for(let i=0;i<Number(process.argv[4]??14);i++){
  const r=await page.evaluate(`(()=>{const p=window.__railProbe;const warm=p.benchmark(${process.argv[3]??60});const b=[];for(let i=0;i<5;i++)b.push(p.benchmark(30));return [warm,...b].map(v=>v.toFixed(2)).join(' ')})()`);
  console.log('t',(i*5),'warm+5 rounds:',r);await page.waitForTimeout(5000);
}
await browser.close();
