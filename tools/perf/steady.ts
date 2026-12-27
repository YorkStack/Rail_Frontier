/** Holds one view under vsync and prints, once a second: frames drawn, frames over 20 ms, median CPU submission,
 * median GPU timer reading and the GPU's device utilisation from ioreg (macOS).
 * Usage: npx tsx tools/perf/steady.ts <baseUrl> "<query>" <preset> [seconds] [gfx] */
import {chromium} from '@playwright/test';
import {execSync} from 'node:child_process';
const [baseUrl='http://127.0.0.1:5194',query='',preset='village',seconds='20',gfx='high']=process.argv.slice(2);
const util=()=>{try{return Number(/"Device Utilization %"=(\d+)/.exec(execSync('ioreg -r -d 1 -w 0 -c IOAccelerator').toString())?.[1]??NaN);}catch{return NaN;}};
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
await page.goto(`${baseUrl}/?skip-menu=1&visual-clock=sim&gfx=${gfx}${query}`);await page.waitForFunction('window.__railProbe?.ready===true',null,{timeout:120000});
await page.evaluate(`window.__railProbe.setSpeed(0);${preset==='@train'?'window.__railProbe.focusTrain()':`window.__railProbe.cameraPreset(${JSON.stringify(preset)})`}`);await page.waitForTimeout(2500);
const rows:number[][]=[];
for(let second=0;second<Number(seconds);second++){
  if(process.env.RF_BURST&&second===Number(process.env.RF_BURST)){const b=[];for(let i=0;i<7;i++)b.push(((await page.evaluate('window.__railProbe.benchmark(20)')) as number).toFixed(1));console.log('burst',b.join(' '));}
  await page.evaluate('window.__railProbe.resetMetrics()');await page.waitForTimeout(1000);const u=util();
  const r=await page.evaluate(`(()=>{const m=window.__railProbe.metrics(),med=a=>[...a].sort((x,y)=>x-y)[a.length>>1]??0;return [m.frames.length,m.frames.filter(v=>v>20).length,med(m.renderMs),med(m.realism.gpuSamplesMs)]})()`) as number[];
  rows.push([...r,u]);console.log(`t=${second}s frames ${r[0]} over20 ${r[1]} submit ${r[2]!.toFixed(1)} ms gpuTimer ${r[3]!.toFixed(1)} ms gpuUtil ${u}%`);
}
await browser.close();
