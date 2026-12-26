// Screenshots of growing towns. Usage: tsx tools/town-capture.ts <baseUrl> <outDir> <shot>...
// shot = name:world:days:supply:view   view = preset id | town index (camera over that town) | site (close on the first site) | site2
import {chromium} from '@playwright/test';
import {mkdirSync} from 'node:fs';
const [base='http://127.0.0.1:5296',out='artifacts/towns',...shots]=process.argv.slice(2);
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});let world='',page=await browser.newPage({viewport:{width:1440,height:900}});const errors:string[]=[];
for(const shot of shots){
  const [name,w,days,supply,view,gfx='']=shot.split(':') as [string,string,string,string,string,string?];
  if(w+gfx!==world){await page.close();page=await browser.newPage({viewport:{width:1440,height:900}});page.on('console',message=>{if(message.type()==='error'||message.type()==='warning')errors.push(message.text());});page.on('pageerror',error=>errors.push(error.message));
    await page.goto(`${base}/?skip-menu=1${w==='norway'?'':'&world='+w}${gfx?'&gfx='+gfx:''}`);await page.waitForFunction(()=>(window as any).__railProbe?.ready===true,undefined,{timeout:120000});await page.evaluate(()=>(window as any).__railProbe.setSpeed(0));world=w+gfx;await page.waitForTimeout(2500);await page.addStyleTag({content:'#toast,.toast{display:none!important}'});}
  const report=await page.evaluate(([d,s])=>(window as any).__railProbe.townFastForward(Number(d),s),[days,supply]);
  await page.evaluate(([v])=>{const p=(window as any).__railProbe,state=p.snapshot(),r=p.towns();
    if(v!.startsWith('site')){const n=Number(v!.slice(4)||0),s=r.sites[Math.min(r.sites.length-1,n)];if(s)p.lookFrom({x:s.x,y:s.y+3,z:s.z},{x:26,y:17,z:30});return;}
    if(v!.startsWith('wide')){const n=Number(v!.slice(4)||0),s=r.sites[Math.min(r.sites.length-1,n)];if(s)p.lookFrom({x:s.x,y:s.y+3,z:s.z},{x:-70,y:48,z:85});return;}
    if(/^\d$/.test(v!)){const t=state.towns[Number(v)];p.focus(t.position);return;}
    p.cameraPreset(v);},[view]);
  await page.waitForTimeout(3500);
  const g=await page.evaluate(()=>{const p=(window as any).__railProbe,s=p.stats(),t=p.towns();return {main:s.realism.calls.main,shadow:s.realism.calls.shadow,tris:s.realism.triangles.main,lod:t.houseLod,sites:t.siteMeshes};});
  await page.screenshot({path:`${out}/${name}.jpg`,type:'jpeg',quality:70});
  console.log(name,JSON.stringify(g),(report.towns as any[]).map(t=>`${t.buildings}b/${t.sites}s/st${t.stalled}/unc${t.unconnected}/unp${t.unplaced}/rel${t.relocated} ${Object.values(t.eras).join('-')}`).join(' | '),'missing',report.assets.missing.length);
}
if(errors.length)console.log('CONSOLE',[...new Set(errors)].slice(0,8).join('\n'));
await browser.close();
