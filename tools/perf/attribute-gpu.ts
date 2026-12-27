/** Attributes render cost per technique and per scene part in the fixed performance views
 * (tests/browser/support/perf-views.ts).
 * The measure is `__railProbe.benchmark`: frames rendered back to back, then a one-pixel
 * read-back that waits for the GPU. After a warm-up of 60 frames it takes five rounds of 30
 * and keeps the least, in ms per frame: CPU submission plus GPU execution with the GPU
 * saturated. The GPU timer query under vsync is not used: see PERFORMANCE.md, "How frame
 * time is measured". The machine's GPU also changes speed by a factor of about 2.5 from time
 * to time; therefore every variant is bracketed by two baseline measurements, and repeated
 * when those two disagree by more than 12 %.
 * Each view is measured at preset high, then with one technique lowered or one part of the
 * scene hidden. `savedMs` is the baseline minus the variant: positive means the item costs
 * that much; `savedPercent` is the same as a share of the bracketing baseline, which stays
 * comparable when the GPU changes speed. Shares do not add up exactly: passes overlap (a hidden terrain also empties the
 * reflection and the shadow map).
 * Usage: npx tsx tools/perf/attribute-gpu.ts <baseUrl> <out.json> [only-views,comma]
 * Needs a test-mode build being served. Run it on a quiet machine and nothing else beside it. */
import {chromium} from '@playwright/test';
import {writeFileSync} from 'node:fs';
import {perfViewsByQuery} from '../../tests/browser/support/perf-views.js';

const [baseUrl='http://127.0.0.1:5194',outFile='artifacts/perf/attribution.json',only='']=process.argv.slice(2),wanted=only?new Set(only.split(',')):null;
const techniques:[string,Record<string,string>][]=[
  ['terrainDetail→medium',{terrainDetail:'medium'}],['terrainDetail→low',{terrainDetail:'low'}],['foliageCards→low',{foliageCards:'low'}],['groundCover→off',{groundCover:'off'}],['shadows→low',{shadows:'low'}],
  ['translucency→low',{translucency:'low'}],['reflection→off',{reflection:'off'}],['reflection→medium',{reflection:'medium'}],['water→low (reflection off)',{water:'low',reflection:'off'}],
  ['bloom→off',{bloom:'off'}],['atmosphere→low + bloom→off (no post chain)',{atmosphere:'low',bloom:'off'}],['works→low',{works:'low'}],['preset medium',{preset:'medium'}],['preset low',{preset:'low'}]
];
const parts:[string,string][]=[['terrain','authoritative-terrain'],['track','derived-rail-track|track-loose-stones|track-plants'],['forest, rocks','^\\d+:Group:[a-z-]+:lod\\d$'],['towns, streets','^\\d+:Group:(?!street-furniture|works|construction-sites|shadow-only|ground-cover|derived-rail)[a-z-]*$'],['street furniture','street-furniture'],['works','^\\d+:Group:works'],['construction sites','construction-sites'],['shadow stand-ins','shadow-only-casters'],['ground cover','ground-cover'],['staffage','staffage']];
const browser=await chromium.launch({channel:'chrome',headless:true}),report:Record<string,unknown>={captured:new Date().toISOString(),unit:'ms per frame; benchmark(30) after a 60-frame warm-up, least of 5'};
for(const [query,views] of perfViewsByQuery(wanted)){
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'en-US'});
  await page.goto(`${baseUrl}/?skip-menu=1&visual-clock=sim&gfx=high${query}`);await page.waitForFunction('window.__railProbe?.ready===true',null,{timeout:120_000});await page.evaluate('window.__railProbe.setSpeed(0)');
  page.on('pageerror',error=>console.log('pageerror',error.message));page.on('console',message=>{if(message.type()==='error'||message.type()==='warning')console.log('console',message.text().slice(0,300));});
  const measure=async()=>{await page.waitForTimeout(500);return page.evaluate('(()=>{const probe=window.__railProbe;probe.benchmark(60);let least=Infinity;for(let round=0;round<5;round++)least=Math.min(least,probe.benchmark(30));return least;})()') as Promise<number>;};
  const facts=()=>page.evaluate('(()=>{const g=window.__railProbe.graphics();return {calls:g.calls,triangles:g.triangles};})()') as Promise<{calls:Record<string,number>;triangles:Record<string,number>}>;
  for(const view of views){
    await page.evaluate(`window.__railProbe.setGraphics('high')`);await view.prepare(page);await page.waitForTimeout(1800);
    let base=await measure();const rows:Record<string,number>={},shares:Record<string,number>={},unstable:string[]=[],result:Record<string,unknown>={baselineMs:+base.toFixed(2),...await facts()};
    /** Applies a change, measures, undoes it, measures the baseline again. */
    const variant=async(name:string,apply:()=>Promise<void>,undo:()=>Promise<void>)=>{
      for(let attempt=0;attempt<3;attempt++){
        await apply();const cost=await measure();await undo();const after=await measure(),steady=Math.abs(after-base)/Math.min(after,base)<=.12;
        if(process.env.RF_VERBOSE)console.log(`  ${name}: base ${base.toFixed(2)} variant ${cost.toFixed(2)} base again ${after.toFixed(2)}${steady?'':' (unsteady)'}`);
        if(steady||attempt===2){rows[name]=+((base+after)/2-cost).toFixed(2);shares[name]=Math.round(((base+after)/2-cost)/((base+after)/2)*100);if(!steady)unstable.push(name);base=after;return;}
        base=after;
      }
    };
    for(const [name,override] of techniques)await variant(name,
      async()=>{await page.evaluate(`window.__railProbe.setGraphics(${override.preset?JSON.stringify(override.preset):`{...window.__railProbe.graphics().quality,...${JSON.stringify(override)},preset:'custom'}`})`);},
      async()=>{await page.evaluate(`window.__railProbe.setGraphics('high')`);});
    for(const [name,match] of parts){
      const shown=await page.evaluate(`window.__railProbe.sceneParts().filter(part=>new RegExp(${JSON.stringify(match)}).test(part.label)&&part.visible&&part.meshes>0).map(part=>part.index)`) as number[];if(!shown.length)continue;
      const set=(visible:boolean)=>async()=>{await page.evaluate(`window.__railProbe.sceneParts({match:${JSON.stringify(`^(${shown.join('|')}):`)},visible:${visible}})`);};
      await variant(`hide ${name}`,set(false),set(true));
    }
    result.baselineEndMs=+base.toFixed(2);result.savedMs=rows;result.savedPercent=shares;result.unstable=unstable;report[view.id]=result;console.log(view.id,JSON.stringify(result));writeFileSync(outFile,JSON.stringify(report,null,2)+'\n');
  }
  await page.close();
}
await browser.close();
