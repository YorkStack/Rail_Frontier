/** Captures the fixed realism review cameras for Norway and Arizona at one graphics tier.
 * Usage: npx tsx tools/capture-realism.ts <baseUrl> <outDir> <low|medium|high> [suffix] [only]
 * `only` is a comma list such as norway-entry,arizona-regional; it also skips the frame-time sampling.
 * RF_GFX_CUSTOM='{"bloom":"off"}' overrides single techniques on top of the tier.
 * Needs a test-mode build being served (window.__railProbe). Writes JPEGs plus a JSON file
 * with draw calls, triangles and frame times per view. Look at the images; numbers alone
 * say nothing about how the scene looks. */
import {chromium} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';

const [baseUrl='http://127.0.0.1:5191',outDir='docs/art/realism',tier='high',suffix=tier,only='']=process.argv.slice(2),wanted=only?new Set(only.split(',')):null;
const views:Record<string,{query:string;presets:[label:string,preset:string][]}>={
  norway:{query:'',presets:[['entry','entry'],['settlement','village'],['landmark','waterfall'],['regional','regional'],['train','@train'],['shore','shore']]},
  arizona:{query:'&world=arizona',presets:[['entry','entry'],['settlement','settlement'],['landmark','canyon'],['regional','regional'],['train','train']]}
};
const percentile=(values:number[],fraction:number)=>[...values].sort((a,b)=>a-b)[Math.min(values.length-1,Math.floor(values.length*fraction))]??0;
mkdirSync(outDir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true}),report:Record<string,unknown>={tier,captured:new Date().toISOString()},errors:string[]=[];
for(const [world,{query,presets:allPresets}] of Object.entries(views)){
  const presets=allPresets.filter(([label])=>!wanted||wanted.has(`${world}-${label}`));if(presets.length===0)continue;
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'en-US'});
  page.on('pageerror',error=>errors.push(`${world}: ${error.message}`));page.on('console',message=>{if(message.type()==='error'||message.type()==='warning')errors.push(`${world}: ${message.text()}`);});
  await page.goto(`${baseUrl}/?skip-menu=1&visual-clock=sim&gfx=${tier}${query}`);await page.waitForFunction('window.__railProbe?.ready===true',null,{timeout:120_000});
  await page.evaluate('window.__railProbe.setSpeed(0)');
  if(process.env.RF_GFX_CUSTOM)await page.evaluate(`window.__railProbe.setGraphics({...window.__railProbe.graphics().quality,...${process.env.RF_GFX_CUSTOM},preset:'custom'})`);
  for(const [label,preset] of presets){
    await page.evaluate(preset==='@train'?'window.__railProbe.focusTrain()':`window.__railProbe.cameraPreset(${JSON.stringify(preset)})`);
    await page.waitForTimeout(1800);await page.evaluate('window.__railProbe.resetMetrics()');await page.waitForFunction(`window.__railProbe.metrics().frames.length>=${wanted?10:150}`,null,{timeout:60_000});
    const metrics=await page.evaluate('window.__railProbe.metrics()') as {frames:number[];renderMs:number[];calls:number;triangles:number;realism:{calls:Record<string,number>;gpuMs:number|null}};
    report[`${world}-${label}`]={calls:metrics.realism.calls,triangles:metrics.triangles,frameP50Ms:percentile(metrics.frames,.5),frameP95Ms:percentile(metrics.frames,.95),renderP95Ms:percentile(metrics.renderMs,.95),gpuMs:metrics.realism.gpuMs};
    await page.locator('#world').screenshot({path:`${outDir}/${world}-${label}-${suffix}.jpg`,type:'jpeg',quality:74});
  }
  await page.close();
}
report.errors=errors;if(!wanted)writeFileSync(`${outDir}/metrics-${suffix}.json`,JSON.stringify(report,null,2)+'\n');await browser.close();
console.log(JSON.stringify(report));if(errors.length)process.exitCode=1;
