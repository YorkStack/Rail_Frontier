import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log('console:',m.text().slice(0,200));});
await page.goto(`http://127.0.0.1:5194/?skip-menu=1&visual-clock=sim&gfx=high`);await page.waitForFunction('window.__railProbe?.ready===true',null,{timeout:120000});
await page.evaluate(`window.__railProbe.setSpeed(0);window.__railProbe.cameraPreset('village')`);await page.waitForTimeout(3000);
const mode=process.argv[2]??'switch';
const sample=async(tag:string)=>{await page.evaluate('window.__railProbe.resetMetrics()');await page.waitForTimeout(1000);const r=await page.evaluate(`(()=>{const m=window.__railProbe.metrics();const b=[];for(let i=0;i<3;i++)b.push(window.__railProbe.benchmark(20).toFixed(2));return {fps:m.frames.length,render:[...m.renderMs].sort((a,b)=>a-b)[m.renderMs.length>>1],bench:b.join(' '),geo:m.geometries,tex:m.textures,calls:m.realism.calls.total,programs:undefined}})()`);console.log(tag,JSON.stringify(r));};
await sample('start');
for(let i=0;i<12;i++){
  if(mode==='switch'){await page.evaluate(`window.__railProbe.setGraphics({...window.__railProbe.graphics().quality,terrainDetail:'low',preset:'custom'})`);await page.waitForTimeout(500);await sample('low '+i);await page.evaluate(`window.__railProbe.setGraphics('high')`);await page.waitForTimeout(500);}
  await sample(mode+' high '+i);
}
await browser.close();
