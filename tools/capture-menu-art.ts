/**
 * Captures the main-menu pictures from the running game, so they always show the real renderer.
 * Usage: start the test build or dev server, then `RAIL_FRONTIER_URL=http://127.0.0.1:5173 npx tsx tools/capture-menu-art.ts`.
 */
import {chromium,type Page} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';

const base=process.env.RAIL_FRONTIER_URL??'http://127.0.0.1:5173',out='src/ui/menu-art',size={width:1600,height:1000};
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const only=process.argv[2];

async function save(page:Page,name:string):Promise<void> {
  // A drag may select what lies under the pointer; clear the selection ring.
  await page.evaluate(()=>{if(!document.querySelector<HTMLElement>('#context-panel')!.hidden)document.querySelector<HTMLButtonElement>('#close-context')!.click();});
  await page.addStyleTag({content:'#app>:not(#world){visibility:hidden!important}#app>:not(#world) *{visibility:hidden!important}'});await page.waitForTimeout(700);
  const png=(await page.screenshot()).toString('base64');
  const webp=await page.evaluate(async source=>{
    const image=new Image();image.src=`data:image/png;base64,${source}`;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;canvas.getContext('2d')!.drawImage(image,0,0);
    return canvas.toDataURL('image/webp',.8).split(',')[1]!;
  },png);
  await writeFile(`${out}/${name}.webp`,Buffer.from(webp,'base64'));
}
async function drag(page:Page,dx:number,dy:number,button:'left'|'right'='left'):Promise<void> {
  await page.mouse.move(800,500);await page.mouse.down({button});await page.mouse.move(800+dx,500+dy,{steps:12});await page.mouse.up({button});await page.waitForTimeout(900);
}
async function zoom(page:Page,steps:number):Promise<void> {
  await page.mouse.move(800,500);for(let index=0;index<Math.abs(steps);index++){await page.mouse.wheel(0,Math.sign(steps)*100);await page.waitForTimeout(40);}await page.waitForTimeout(900);
}
async function open(path:string):Promise<Page> {
  const context=await browser.newContext({viewport:size,locale:'en-GB'}),page=await context.newPage();page.setDefaultTimeout(60000);
  await page.goto(base+path);await page.waitForFunction(()=>window.__railProbe?.ready,null,{timeout:120000});return page;
}

if(!only||only==='norway'){
  const page=await open('/');await page.locator('#choose-new-game').click();await page.locator('#new-game').click();await page.locator('#regional').click();await page.waitForTimeout(1200);
  for(let index=0;index<2;index++){
    await page.locator('#place-station').click();await page.locator('#station-orientation').fill('55');
    await page.waitForFunction(()=>!document.querySelector<HTMLButtonElement>('#commit-station')!.disabled);await page.locator('#commit-station').click();
    await page.waitForFunction(count=>window.__railProbe.snapshot().stations.length===count,index+1);
  }
  await page.locator('#plan').click();await page.locator('#route-ports button').first().click();await page.locator('#route-ports button').first().click();
  await page.waitForFunction(()=>!document.querySelector<HTMLButtonElement>('#commit-track')!.disabled);await page.locator('#commit-track').click();
  await page.waitForFunction(()=>window.__railProbe.snapshot().railway.edges.length>4);
  await page.locator('#operations').click();await page.locator('#purchase-train .office-action').click();await page.waitForFunction(()=>window.__railProbe.snapshot().trains.length>0);
  const stops=await page.evaluate(()=>window.__railProbe.snapshot().stations.map(station=>station.id));
  if(await page.locator('#create-route-action').isDisabled())for(const stop of stops){await page.locator('#route-next-stop').selectOption(stop);await page.locator('#route-add-stop').click();}
  await page.locator('#create-route-action').click();
  await page.evaluate(()=>{for(const [selector,index] of [['#assign-train',0],['#assign-route-select',0]] as const){const select=document.querySelector<HTMLSelectElement>(selector)!;select.selectedIndex=[...select.options].findIndex((option,i)=>i>=index&&option.value!=='');select.dispatchEvent(new Event('change'));}});
  await page.locator('#assign-route button').click();await page.locator('#close-operations').click();
  await page.evaluate(()=>window.__railProbe.setSpeed(1));await page.waitForFunction(()=>window.__railProbe.snapshot().trains[0]!.speedMps>4,null,{timeout:120000});await page.waitForTimeout(2500);
  await page.evaluate(()=>{window.__railProbe.setSpeed(0);window.__railProbe.focusTrain();});await page.waitForTimeout(500);
  // Low view past the locomotive towards Sundvik and the fjord.
  await zoom(page,-3);await drag(page,0,-60);await drag(page,200,60,'right');await drag(page,390,0);await drag(page,390,0);await drag(page,30,0);await drag(page,190,10,'right');
  await save(page,'norway');
}
for(const [region,turn] of [['rhine',0],['tyne',-150]] as const)if(!only||only===region){
  const page=await open(`/?skip-menu=1&world=${region}`);await page.evaluate(()=>window.__railProbe.setSpeed(0));
  await zoom(page,-5);await drag(page,turn,-25);await drag(page,260,40,'right');
  await save(page,region);
}
await browser.close();
