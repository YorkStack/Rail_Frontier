/** Ad hoc: prints scene parts and graphics diagnostics for one URL query and camera preset.
 * Usage: npx tsx tools/perf/peek.ts <baseUrl> "<query>" <preset> */
import {chromium} from '@playwright/test';
const [baseUrl='http://127.0.0.1:5194',query='',preset='entry']=process.argv.slice(2);
const browser=await chromium.launch({channel:'chrome',headless:true,args:process.env.RF_UNCAPPED?['--disable-gpu-vsync','--disable-frame-rate-limit']:[]}),page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log('console:',m.text());});
await page.goto(`${baseUrl}/?skip-menu=1&visual-clock=sim&gfx=high${query}`);await page.waitForFunction('window.__railProbe?.ready===true',null,{timeout:120000});
await page.evaluate(`window.__railProbe.setSpeed(0);window.__railProbe.cameraPreset(${JSON.stringify(preset)})`);await page.waitForTimeout(4000);
await page.evaluate('window.__railProbe.resetMetrics()');await page.waitForTimeout(3000);
const out=await page.evaluate(`(()=>{const g=window.__railProbe.graphics();const m=window.__railProbe.metrics();const f=[...m.frames].sort((a,b)=>a-b);const gl=document.querySelector('#world').getContext('webgl2');return {parts:undefined,frames:f.length,frameMed:f[f.length>>1],frameP95:f[Math.floor(f.length*.95)],renderMed:[...m.renderMs].sort((a,b)=>a-b)[m.renderMs.length>>1],calls:g.calls,triangles:g.triangles,gpuMed:[...g.gpuSamplesMs].sort((a,b)=>a-b)[g.gpuSamplesMs.length>>1],shadowMapSize:g.shadowMapSize,dpr:devicePixelRatio,canvas:[document.querySelector('#world').width,document.querySelector('#world').height]}})()`);
console.log(JSON.stringify(out));const bench=[];for(let i=0;i<7;i++){bench.push(await page.evaluate('window.__railProbe.benchmark(20)'));await page.waitForTimeout(100);}console.log('bench ms/frame',bench.map(v=>(v as number).toFixed(2)).join(' '));await browser.close();
