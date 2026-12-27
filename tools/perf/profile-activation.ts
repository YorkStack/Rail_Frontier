/** CPU profile of one company start, summed by function (self time). Serve an unminified build for readable names:
 *   npx vite build --mode test --minify false --outDir artifacts/prof-site
 * Usage: npx tsx tools/perf/profile-activation.ts <baseUrl> <norway|rhine|tyne> [top] */
import {chromium} from '@playwright/test';
const [baseUrl='http://127.0.0.1:5196',region='rhine',top='28']=process.argv.slice(2);
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:900}});
await page.goto(`${baseUrl}/`);await page.waitForFunction(()=>(document.querySelector('#choose-new-game') as HTMLElement|null)?.onclick!=null,null,{timeout:120_000});
await page.locator('#choose-new-game').click();await page.locator(`input[name=region][value=${region}]`).check({force:true});
const session=await page.context().newCDPSession(page);await session.send('Profiler.enable');await session.send('Profiler.setSamplingInterval',{interval:500});await session.send('Profiler.start');
await page.locator('#free-game').click();await page.locator('#main-menu').waitFor({state:'hidden',timeout:60_000});
const {profile}=await session.send('Profiler.stop'),self=new Map<number,number>(),byId=new Map(profile.nodes.map(node=>[node.id,node]));
const deltas=profile.timeDeltas??[];(profile.samples??[]).forEach((id,index)=>self.set(id,(self.get(id)??0)+(deltas[index]??0)));
const totals=new Map<string,number>();for(const [id,micros] of self){const frame=byId.get(id)!.callFrame,name=`${frame.functionName||'(anonymous)'} ${frame.url.split('/').pop()}:${frame.lineNumber}`;totals.set(name,(totals.get(name)??0)+micros/1000);}
for(const [name,ms] of [...totals].sort((a,b)=>b[1]-a[1]).slice(0,Number(top)))console.log(ms.toFixed(0).padStart(6),'ms ',name);
await browser.close();
