import {test,expect,type Page} from '@playwright/test';

/* How long a company takes to start from the main menu, and that the player is told what happens meanwhile.
 *
 * MACHINE NOTE. Apple M2 Pro, installed Chrome, headless, test-mode production build, 2026-12-27, measured with
 * tools/perf/activation.ts while other jobs were running: Norway first frame after 1.6 s (2.85 s before the
 * stabilization), Rhine 2.6–2.8 s, Tyne 1.6–2.2 s. The targets are 2.5 s for Norway and 4 s for the Rhine and the
 * Tyne. The limits below add a margin for a busy machine; each start may be taken twice. */
const LIMIT_MS={norway:3500,rhine:5000,tyne:5000} as const;

/** Clicks the button inside the page and measures there: menu hidden, then two animation frames. */
const start=(page:Page,selector:string)=>page.evaluate(selector=>new Promise<{hiddenMs:number;frameMs:number;indicatorSeen:boolean;steps:string[];phases:string[]}>(resolve=>{
  const menu=document.querySelector<HTMLElement>('#main-menu')!,indicator=document.querySelector<HTMLElement>('#session-loading')!,step=document.querySelector<HTMLElement>('#session-loading-step')!,steps:string[]=[];let indicatorSeen=false;
  const note=()=>{if(!indicator.hidden){indicatorSeen=true;const text=step.textContent??'';if(text&&steps.at(-1)!==text)steps.push(text);}};
  const watchIndicator=new MutationObserver(note);watchIndicator.observe(indicator,{attributes:true,subtree:true,childList:true,characterData:true});
  const started=performance.now(),watchMenu=new MutationObserver(()=>{if(!menu.hidden)return;watchMenu.disconnect();const hiddenMs=performance.now()-started;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{watchIndicator.disconnect();resolve({hiddenMs,frameMs:performance.now()-started,indicatorSeen,steps,phases:(window.__railProbe as unknown as {phaseTimings():{name:string}[]}).phaseTimings().map(phase=>phase.name)});}));});
  watchMenu.observe(menu,{attributes:true,attributeFilter:['hidden']});document.querySelector<HTMLElement>(selector)!.click();note();
}),selector);

for(const region of ['norway','rhine','tyne'] as const)test(`a new ${region} company starts within its time and says what it is doing`,async({page})=>{
  test.setTimeout(180_000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});
  let result:Awaited<ReturnType<typeof start>>|null=null;
  for(let attempt=0;attempt<2&&(!result||result.frameMs>LIMIT_MS[region]);attempt++){
    await page.goto('/');await page.waitForFunction(()=>window.__railProbe?.ready,null,{timeout:120_000});
    // While the page starts, the indicator is up; once the menu answers it is gone.
    await expect(page.locator('#session-loading')).toBeHidden();
    await page.locator('#choose-new-game').click();await page.locator(`input[name=region][value=${region}]`).check({force:true});
    result=await start(page,'#free-game');
    console.log(`${region}: menu hidden after ${Math.round(result.hiddenMs)} ms, first frame after ${Math.round(result.frameMs)} ms; steps: ${result.steps.join(' → ')}`);
  }
  expect(result!.indicatorSeen,'the loading indicator was shown').toBe(true);expect(result!.steps.length,'the indicator named more than one step').toBeGreaterThanOrEqual(2);expect(result!.steps[0]).toBe('Shaping the land');
  for(const phase of ['generate terrain','build scene','load and place assets'])expect(result!.phases).toContain(phase);
  await expect(page.locator('#session-loading')).toBeHidden();await expect(page.locator('#main-menu')).toBeHidden();
  expect(result!.frameMs,`${region}: first frame after the click (ms)`).toBeLessThanOrEqual(LIMIT_MS[region]);
  expect(errors).toEqual([]);
});

test('continuing the latest save shows the indicator and starts within the Norway limit',async({page})=>{
  test.setTimeout(180_000);
  await page.goto('/?skip-menu=1');await page.waitForFunction(()=>window.__railProbe?.ready,null,{timeout:120_000});await page.evaluate(()=>window.__railProbe.save());
  let result:Awaited<ReturnType<typeof start>>|null=null;
  for(let attempt=0;attempt<2&&(!result||result.frameMs>LIMIT_MS.norway);attempt++){
    await page.goto('/');await page.waitForFunction(()=>window.__railProbe?.ready,null,{timeout:120_000});await expect(page.locator('#continue-game')).toBeEnabled();
    result=await start(page,'#continue-game');console.log(`continue: menu hidden after ${Math.round(result.hiddenMs)} ms, first frame after ${Math.round(result.frameMs)} ms`);
  }
  expect(result!.indicatorSeen).toBe(true);expect(result!.frameMs).toBeLessThanOrEqual(LIMIT_MS.norway);await expect(page.locator('#session-loading')).toBeHidden();
});
