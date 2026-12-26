// npx tsx tools/scratch/shot.ts <world> <model> <dx,dy,dz> <out> [gapMs] [force] [gfx]
import {chromium} from '@playwright/test';
const [world,model,offset,out,gap='0',force='',gfx='high']=process.argv.slice(2);
const [dx,dy,dz]=offset!.split(',').map(Number);
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:900}});
const errors:string[]=[];page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errors.push(m.text());});page.on('pageerror',e=>errors.push(e.message));
await page.goto(`http://127.0.0.1:5195/?skip-menu=1&gfx=${gfx}${world==='norway'?'':'&world='+world}`);
await page.waitForFunction(()=>(window as any).__railProbe?.ready===true&&(window as any).__railProbe.works?.diagnostics().instances>0,null,{timeout:90000});
await page.addStyleTag({content:'#app>*:not(#world){visibility:hidden!important}'});
const info=await page.evaluate(({model,dx,dy,dz,force})=>{const p=(window as any).__railProbe,w=p.works;const [name,nth='0']=model.split('#');const list=w.instances().filter((i:any)=>i.model===name);const hit=list[Number(nth)];if(!hit)return {missing:w.instances().map((i:any)=>i.model)};if(force)for(const s of w.sites())w.force(s.id,force);p.setSpeed(1);w.look(hit,{x:dx,y:dy,z:dz});return {hit,sites:w.sites(),d:w.diagnostics()};},{model,dx,dy,dz,force});
console.log(JSON.stringify(info));
await page.waitForTimeout(7000);
await page.screenshot({path:out!.replace('.jpg','-a.jpg'),type:'jpeg',quality:82});
if(Number(gap)>0){await page.waitForTimeout(Number(gap));await page.screenshot({path:out!.replace('.jpg','-b.jpg'),type:'jpeg',quality:82});}
console.log(JSON.stringify(await page.evaluate(()=>{const p=(window as any).__railProbe,s=p.stats();return {works:s.works,calls:s.realism.calls,tri:s.realism.triangles};})));
console.log('errors',errors.slice(0,6));
await browser.close();
