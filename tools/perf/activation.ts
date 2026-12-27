/** Measures a cold page start and the activation of a company from the main menu.
 * For each region: load the page (cold: a fresh browser context, nothing cached), wait until the
 * menu answers (its buttons have their handlers), pick the region, click "Free play" and take the time until (a) the menu is hidden and
 * (b) the first frame of the new game has been drawn (two animation frames later). Then save,
 * reload, and "Continue latest" the same way. Long tasks on the main thread (PerformanceObserver
 * `longtask`) during each activation are listed with their durations.
 * Usage: npx tsx tools/perf/activation.ts <baseUrl> [out.json] [rounds]
 * Needs a served build; a test-mode build also yields the phase list (`__railProbe.phaseTimings()`). */
import {chromium,type Page} from '@playwright/test';
import {writeFileSync} from 'node:fs';
const [baseUrl='http://127.0.0.1:5194',outFile='',roundsArg='3']=process.argv.slice(2),rounds=Number(roundsArg);
const median=(values:number[])=>[...values].sort((a,b)=>a-b)[values.length>>1]!;
/** Clicks `selector` inside the page and resolves with the times, measured in the page, until the menu is hidden and until a frame after that has been presented. */
const activate=(page:Page,selector:string)=>page.evaluate(selector=>new Promise<{hiddenMs:number;frameMs:number;longTasks:number[];phases:{name:string;ms:number}[]}>(resolve=>{
  const menu=document.querySelector<HTMLElement>('#main-menu')!,longTasks:number[]=[],observer=new PerformanceObserver(list=>{for(const entry of list.getEntries())longTasks.push(Math.round(entry.duration));});
  observer.observe({entryTypes:['longtask']});const started=performance.now();
  const watch=new MutationObserver(()=>{if(!menu.hidden)return;watch.disconnect();const hiddenMs=performance.now()-started;requestAnimationFrame(()=>requestAnimationFrame(()=>{const frameMs=performance.now()-started;setTimeout(()=>{observer.disconnect();resolve({hiddenMs,frameMs,longTasks,phases:(window as unknown as {__railProbe?:{phaseTimings():{name:string;ms:number}[]}}).__railProbe?.phaseTimings()??[]});},50);}));});
  watch.observe(menu,{attributes:true,attributeFilter:['hidden']});document.querySelector<HTMLElement>(selector)!.click();
}),selector);
const browser=await chromium.launch({channel:'chrome',headless:true}),report:Record<string,unknown>={captured:new Date().toISOString(),rounds};
for(const region of ['norway','rhine','tyne']){
  const cold:number[]=[],fresh:{hiddenMs:number;frameMs:number;longTasks:number[];phases:{name:string;ms:number}[]}[]=[],resumed:typeof fresh=[];
  for(let round=0;round<rounds;round++){
    const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'en-US'}),page=await context.newPage();
    const started=Date.now();await page.goto(`${baseUrl}/`);await page.waitForFunction(()=>(document.querySelector('#choose-new-game') as HTMLElement|null)?.onclick!=null,null,{timeout:120_000});await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));cold.push(Date.now()-started);
    await page.locator('#choose-new-game').click();await page.locator(`input[name=region][value=${region}]`).check({force:true});
    fresh.push(await activate(page,'#free-game'));
    // Save (the probe's save writes the same quick-save slot as the Save button), reload, continue.
    await page.waitForTimeout(800);await page.evaluate('window.__railProbe.save()');
    await page.reload();await page.waitForFunction(()=>{const button=document.querySelector('#continue-game') as HTMLButtonElement|null;return button!=null&&button.onclick!=null&&!button.hidden&&!button.disabled;},null,{timeout:120_000});await page.waitForTimeout(400);
    resumed.push(await activate(page,'#continue-game'));
    await context.close();
  }
  const pick=(items:typeof fresh)=>{const item=[...items].sort((a,b)=>a.frameMs-b.frameMs)[items.length>>1]!;return {menuHiddenMs:Math.round(item.hiddenMs),firstFrameMs:Math.round(item.frameMs),allFirstFrameMs:items.map(value=>Math.round(value.frameMs)),longTasksMs:item.longTasks,phases:item.phases.map(phase=>`${phase.name} ${Math.round(phase.ms)}`)};};
  report[region]={coldStartToMenuMs:median(cold),newCompany:pick(fresh),continueLatest:pick(resumed)};console.log(region,JSON.stringify(report[region]));
}
await browser.close();if(outFile)writeFileSync(outFile,JSON.stringify(report,null,2)+'\n');
