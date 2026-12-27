/** Ad hoc A/B in one view: each variant is measured between two baseline measurements (preset high) and repeated when those
 * disagree by more than 12 %, because the GPU of the reference machine changes speed.
 * A variant is JSON. `gfx` is a preset name or single techniques, for example '{"gfx":"low"}' or '{"gfx":{"reflection":"off"}}'.
 * Any other key is written to `globalThis.__rfExp` for code under test to read while an experiment is in the source
 * (the stabilization read postSamples, reflSamples and similar there; none of those switches is in the code now).
 * Usage: npx tsx tools/perf/experiment.ts <baseUrl> <viewId> <devicePixelRatio> '<variant>' ['<variant>' ...] */
import {chromium} from '@playwright/test';
import {perfViews} from '../../tests/browser/support/perf-views.js';
const [baseUrl,viewId,dpr,...variants]=process.argv.slice(2);const view=perfViews.find(item=>item.id===viewId)!;
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:Number(dpr)});
page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log('console:',m.text().slice(0,300));});
await page.goto(`${baseUrl}/?skip-menu=1&visual-clock=sim&gfx=high${view.query}`);await page.waitForFunction('window.__railProbe?.ready===true',null,{timeout:120000});await page.evaluate('window.__railProbe.setSpeed(0)');
await view.prepare(page);await page.waitForTimeout(2000);
const apply=async(exp:string)=>{const parsed=JSON.parse(exp) as Record<string,unknown>,gfx=parsed.gfx as Record<string,string>|string|undefined;delete parsed.gfx;
  await page.evaluate(`globalThis.__rfExp=${JSON.stringify(parsed)};window.__railProbe.setGraphics('low');window.__railProbe.setGraphics(${typeof gfx==='string'?JSON.stringify(gfx):`{...window.__railProbe.graphics().quality,preset:'custom',${Object.entries({terrainDetail:'high',foliageCards:'high',groundCover:'high',shadows:'high',translucency:'high',reflection:'high',water:'high',atmosphere:'high',bloom:'high',works:'high',...(gfx??{})}).map(([k,v])=>`${k}:'${v}'`).join(',')}}`})`);await page.waitForTimeout(700);};
const measure=()=>page.evaluate('(()=>{const probe=window.__railProbe;probe.benchmark(60);let least=Infinity;for(let round=0;round<5;round++)least=Math.min(least,probe.benchmark(30));return least;})()') as Promise<number>;
await apply('{}');let base=await measure();console.log(`${viewId} dpr ${dpr}: baseline ${base.toFixed(2)} ms/frame`);
for(const variant of variants){
  for(let attempt=0;attempt<3;attempt++){await apply(variant);const cost=await measure();await apply('{}');const after=await measure(),steady=Math.abs(after-base)/Math.min(after,base)<=.12,mean=(base+after)/2;base=after;
    if(steady||attempt===2){console.log(`  ${variant}: ${cost.toFixed(2)} vs ${mean.toFixed(2)} → ${Math.round((1-cost/mean)*100)} % saved${steady?'':' (unsteady)'}`);break;}}
}
await browser.close();
