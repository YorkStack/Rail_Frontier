/** Captures the fixed performance views (tests/browser/support/perf-views.ts) at one graphics tier:
 * the eleven review cameras of Norway and Arizona plus a grown town, a two-track station, a level
 * crossing, a passing loop, the Tyne colliery and the Rhine steelworks.
 * Usage: npx tsx tools/capture-realism.ts <baseUrl> <outDir> <low|medium|high> [suffix] [only]
 * `only` is a comma list such as norway-entry,arizona-regional; it also skips the frame-time sampling.
 * RF_GFX_CUSTOM='{"bloom":"off"}' overrides single techniques on top of the tier.
 * Needs a test-mode build being served (window.__railProbe). Writes JPEGs plus a JSON file with,
 * per view: draw calls, triangles, frame times over 240 frames under vsync, the GPU timer's median
 * and `burstMs`, the cost of one frame when twenty are drawn back to back (least of five rounds).
 * Read PERFORMANCE.md, "How frame time is measured", before comparing GPU numbers.
 * Look at the images; numbers alone say nothing about how the scene looks. */
import {chromium} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {percentile,perfViewsByQuery} from '../tests/browser/support/perf-views.js';

const [baseUrl='http://127.0.0.1:5194',outDir='docs/art/realism',tier='high',suffix=tier,only='']=process.argv.slice(2),wanted=only?new Set(only.split(',')):null;
mkdirSync(outDir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true}),report:Record<string,unknown>={tier,captured:new Date().toISOString()},errors:string[]=[];
for(const [query,views] of perfViewsByQuery(wanted)){
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'en-US'});
  page.on('pageerror',error=>errors.push(`${query||'norway'}: ${error.message}`));page.on('console',message=>{if(message.type()==='error'||message.type()==='warning')errors.push(`${query||'norway'}: ${message.text()}`);});
  await page.goto(`${baseUrl}/?skip-menu=1&visual-clock=sim&gfx=${tier}${query}`);await page.waitForFunction('window.__railProbe?.ready===true',null,{timeout:120_000});
  await page.evaluate('window.__railProbe.setSpeed(0)');
  if(process.env.RF_GFX_CUSTOM)await page.evaluate(`window.__railProbe.setGraphics({...window.__railProbe.graphics().quality,...${process.env.RF_GFX_CUSTOM},preset:'custom'})`);
  for(const view of views){
    await view.prepare(page);await page.waitForTimeout(1800);
    await page.locator('#world').screenshot({path:`${outDir}/${view.id}-${suffix}.jpg`,type:'jpeg',quality:74});if(wanted)continue;
    await page.evaluate('window.__railProbe.resetMetrics()');await page.waitForFunction('window.__railProbe.metrics().frames.length>=240',null,{timeout:60_000});
    const metrics=await page.evaluate('window.__railProbe.metrics()') as {frames:number[];renderMs:number[];realism:{calls:Record<string,number>;triangles:Record<string,number>;gpuSamplesMs:number[]}};
    const bursts:number[]=[];for(let round=0;round<5;round++){bursts.push(await page.evaluate('window.__railProbe.benchmark(20)') as number);await page.waitForTimeout(80);}
    report[view.id]={calls:metrics.realism.calls,triangles:metrics.realism.triangles,frameP50Ms:percentile(metrics.frames,.5),frameP95Ms:percentile(metrics.frames,.95),framesOver20Ms:metrics.frames.filter(ms=>ms>20).length,renderP95Ms:percentile(metrics.renderMs,.95),gpuMedianMs:percentile(metrics.realism.gpuSamplesMs,.5),burstMs:Math.min(...bursts)};
  }
  await page.close();
}
report.errors=errors;if(!wanted)writeFileSync(`${outDir}/metrics-${suffix}.json`,JSON.stringify(report,null,2)+'\n');await browser.close();
console.log(JSON.stringify(report));if(errors.length)process.exitCode=1;
