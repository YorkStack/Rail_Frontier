import {test,expect,type Page} from '@playwright/test';
import {loadavg} from 'node:os';
import {mkdirSync,writeFileSync} from 'node:fs';
import {percentile,perfViewsByQuery} from './support/perf-views.js';

/* Frame-time guard for preset high in the fixed views (support/perf-views.ts).
 *
 * MACHINE NOTE. The limits were set on an Apple M2 Pro, installed Chrome, headless, 1440×900 at pixel ratio 1.
 * Measured there on 2026-12-27 (PERFORMANCE.md has the table): frame p95 16.7–16.8 ms in every view, no frame
 * over 20 ms, 2.6–5.1 ms for one frame drawn back to back (`burst`), 0.26–1.62 M main triangles.
 * What the numbers mean on that machine, and why the limits are wider than the measurements:
 *  - Frames are vsync-capped. A p95 of 16.8 ms says "no frames dropped", not "how much room is left".
 *  - `burst` is twenty frames drawn back to back followed by a read-back that waits for the GPU, least of
 *    five rounds, in ms per frame. It is the cost figure that does not depend on vsync.
 *  - The GPU of the reference machine changes speed by about 2.5× from time to time (lid closed, other
 *    programs using it). The same view then reads 8–11 ms burst and a GPU timer of 13–19 ms while still
 *    drawing 60 frames a second. The timer query is therefore recorded but only held to a loose limit.
 *  - Other programs on the machine cost frames. A view gets three attempts; a real regression fails all three.
 * On a slower machine raise the limits here in one place and say so in PERFORMANCE.md; do not delete the test. */
const LIMITS={frameP95Ms:17.6,framesOver20Share:.05,burstMs:12,gpuMedianMs:25,mainCalls:300,mainTriangles:2_000_000,reflectionCalls:60,reflectionTriangles:800_000,postCalls:20};
const ATTEMPTS=3,FRAMES=240;

interface Reading {frameP95Ms:number;framesOver20:number;frames:number;burstMs:number;gpuMedianMs:number;mainCalls:number;mainTriangles:number;reflectionCalls:number;reflectionTriangles:number;postCalls:number}
async function read(page:Page):Promise<Reading> {
  await page.evaluate(()=>window.__railProbe.resetMetrics());await page.waitForFunction(count=>window.__railProbe.metrics().frames.length>=count,FRAMES,{timeout:60_000});
  const metrics=await page.evaluate(()=>{const m=window.__railProbe.metrics() as unknown as {frames:number[];realism:{calls:Record<string,number>;triangles:Record<string,number>;gpuSamplesMs:number[]}};return {frames:m.frames,calls:m.realism.calls,triangles:m.realism.triangles,gpu:m.realism.gpuSamplesMs};});
  const bursts:number[]=[];for(let round=0;round<5;round++){bursts.push(await page.evaluate(()=>(window.__railProbe as unknown as {benchmark(frames:number):number}).benchmark(20)));await page.waitForTimeout(60);}
  return {frameP95Ms:percentile(metrics.frames,.95),framesOver20:metrics.frames.filter(ms=>ms>20).length,frames:metrics.frames.length,burstMs:Math.min(...bursts),gpuMedianMs:percentile(metrics.gpu,.5),
    mainCalls:metrics.calls.main!,mainTriangles:metrics.triangles.main!,reflectionCalls:metrics.calls.reflection!,reflectionTriangles:metrics.triangles.reflection!,postCalls:metrics.calls.post!};
}
const timely=(reading:Reading)=>reading.frameP95Ms<=LIMITS.frameP95Ms&&reading.framesOver20<=reading.frames*LIMITS.framesOver20Share&&reading.burstMs<=LIMITS.burstMs&&reading.gpuMedianMs<=LIMITS.gpuMedianMs;

for(const [query,views] of perfViewsByQuery())test(`preset high holds its frame time in the fixed views (${query.replace('&world=','')||'norway'})`,async({page})=>{
  test.setTimeout(240_000+views.length*90_000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});
  await page.goto(`/?skip-menu=1&visual-clock=sim&gfx=high${query}`);await page.waitForFunction(()=>window.__railProbe?.ready,null,{timeout:120_000});await page.evaluate(()=>window.__railProbe.setSpeed(0));
  const report:Record<string,Reading&{attempts:number}>={};
  for(const view of views){
    await view.prepare(page);await page.waitForTimeout(1500);
    let reading=await read(page),attempts=1;while(!timely(reading)&&attempts<ATTEMPTS){await page.waitForTimeout(2500);reading=await read(page);attempts++;}
    report[view.id]={...reading,attempts};
    console.log(`${view.id}: frame p95 ${reading.frameP95Ms.toFixed(1)} ms, ${reading.framesOver20}/${reading.frames} over 20 ms, burst ${reading.burstMs.toFixed(2)} ms, GPU timer median ${reading.gpuMedianMs.toFixed(1)} ms, main ${reading.mainCalls} calls / ${(reading.mainTriangles/1e6).toFixed(2)} M, reflection ${reading.reflectionCalls} calls / ${(reading.reflectionTriangles/1e6).toFixed(2)} M (attempt ${attempts}, load ${loadavg()[0]!.toFixed(1)})`);
    // Counts do not depend on the machine: no retry.
    expect(reading.mainCalls,`${view.id}: main draw calls`).toBeLessThanOrEqual(LIMITS.mainCalls);expect(reading.mainTriangles,`${view.id}: main triangles`).toBeLessThanOrEqual(LIMITS.mainTriangles);
    expect(reading.reflectionCalls,`${view.id}: reflection draw calls`).toBeLessThanOrEqual(LIMITS.reflectionCalls);expect(reading.reflectionTriangles,`${view.id}: reflection triangles`).toBeLessThanOrEqual(LIMITS.reflectionTriangles);expect(reading.postCalls,`${view.id}: post draws`).toBeLessThanOrEqual(LIMITS.postCalls);
    expect(reading.frameP95Ms,`${view.id}: frame p95 (ms)`).toBeLessThanOrEqual(LIMITS.frameP95Ms);expect(reading.framesOver20,`${view.id}: frames over 20 ms of ${reading.frames}`).toBeLessThanOrEqual(reading.frames*LIMITS.framesOver20Share);
    expect(reading.burstMs,`${view.id}: one frame drawn back to back (ms)`).toBeLessThanOrEqual(LIMITS.burstMs);expect(reading.gpuMedianMs,`${view.id}: GPU timer median (ms)`).toBeLessThanOrEqual(LIMITS.gpuMedianMs);
  }
  mkdirSync('artifacts/evidence/frame-time',{recursive:true});writeFileSync(`artifacts/evidence/frame-time/${query.replace('&world=','')||'norway'}.json`,JSON.stringify({limits:LIMITS,loadAverage:loadavg(),views:report},null,2)+'\n');
  expect(errors).toEqual([]);
});

test('presets medium and low cost no more than high',async({page})=>{
  test.setTimeout(240_000);
  // Lowering the terrain detail once made a frame up to three times dearer (the classic terrain program read 26 textures per pixel).
  const cost=()=>page.evaluate(()=>{const probe=window.__railProbe as unknown as {benchmark(frames:number):number};probe.benchmark(40);let least=Infinity;for(let round=0;round<5;round++)least=Math.min(least,probe.benchmark(20));return least;});
  for(const [query,camera] of [['','regional'],['&world=arizona','regional']] as const){
    await page.goto(`/?skip-menu=1&visual-clock=sim&gfx=high${query}`);await page.waitForFunction(()=>window.__railProbe?.ready,null,{timeout:120_000});
    await page.evaluate(preset=>{window.__railProbe.setSpeed(0);window.__railProbe.cameraPreset(preset);},camera);await page.waitForTimeout(1500);
    for(const tier of ['low','medium'] as const){
      // High is measured before and after the lower tier; the GPU of the test machine changes speed, so a pair that disagrees is taken again.
      let verdict:{high:number;lower:number}|null=null;
      for(let attempt=0;attempt<4&&!verdict;attempt++){
        const before=await cost();await page.evaluate(value=>window.__railProbe.setGraphics(value),tier);await page.waitForTimeout(900);const lower=await cost();
        await page.evaluate(()=>window.__railProbe.setGraphics('high'));await page.waitForTimeout(900);const after=await cost();
        if(Math.abs(after-before)/Math.min(after,before)<=.15||attempt===3)verdict={high:(before+after)/2,lower};
      }
      console.log(`${query.replace('&world=','')||'norway'} ${camera}: high ${verdict!.high.toFixed(2)} ms, ${tier} ${verdict!.lower.toFixed(2)} ms per frame`);
      expect(verdict!.lower,`${tier} against high in ${query||'norway'} ${camera}`).toBeLessThanOrEqual(verdict!.high*1.08);
    }
  }
});
