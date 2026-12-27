// Calls and triangles of the fixed town views. Usage: tsx tools/town-measure.ts <baseUrl> <out.json> [query]
import {chromium} from '@playwright/test';
import {writeFileSync} from 'node:fs';
const [base='http://127.0.0.1:5196',out='artifacts/town-measure.json',query='']=process.argv.slice(2);
const views:[string,string][]=[['norway','entry'],['norway','village'],['norway','shore'],['norway','forest-edge'],['norway','regional'],['rhine','entry'],['rhine','settlement'],['tyne','settlement'],['arizona','settlement']];
const browser=await chromium.launch({channel:'chrome',headless:true}),rows:Record<string,unknown>[]=[];
let world='';let page=await browser.newPage({viewport:{width:1440,height:900}});
for(const [w,view] of views){
  if(w!==world){await page.close();page=await browser.newPage({viewport:{width:1440,height:900}});await page.goto(`${base}/?skip-menu=1&visual-clock=sim${w==='norway'?'':'&world='+w}${query}`);await page.waitForFunction(()=>(window as any).__railProbe?.ready===true,undefined,{timeout:120000});await page.evaluate(()=>(window as any).__railProbe.setSpeed(0));world=w;await page.waitForTimeout(2500);}
  await page.evaluate(id=>(window as any).__railProbe.cameraPreset(id),view);await page.waitForTimeout(1800);
  const g=await page.evaluate(()=>{const p=(window as any).__railProbe,s=p.stats();return {calls:s.realism.calls,triangles:s.realism.triangles,buildings:s.buildings};});
  rows.push({world:w,view,...g});console.log(w,view,'main',g.calls.main,'shadow',g.calls.shadow,'refl',g.calls.reflection,'tris main',g.triangles.main,'shadow',g.triangles.shadow,'refl',g.triangles.reflection,'buildings',g.buildings);
}
await browser.close();writeFileSync(out,JSON.stringify(rows,null,1));
