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
  // The commissioned preview line: the first train leaves the low bridge between Granli and Fjellhavn.
  const page=await open('/?skip-menu=1&gfx=high');await page.evaluate(()=>window.__railProbe.setSpeed(8));
  // Stops itself in the page: at 8x a reply from here would come too late.
  await page.waitForFunction(()=>{const state=window.__railProbe.snapshot(),motion=state.trains[0]!.motion,bridge=state.operations.infrastructure[motion.path[motion.leg]!.edgeId]?.spans.find(span=>span.kind==='bridge');if(!bridge||motion.distanceM<bridge.endM+6)return false;window.__railProbe.setSpeed(0);return true;},null,{polling:20,timeout:180000});
  await page.evaluate(()=>window.__railProbe.focusTrain());await page.waitForTimeout(800);
  // Lower the view and move the train into the right half; the menu covers the left one.
  await drag(page,-25,-22);await drag(page,330,40,'right');
  await save(page,'norway');
}
for(const [region,turn] of [['rhine',0],['tyne',-150]] as const)if(!only||only===region){
  const page=await open(`/?skip-menu=1&gfx=high&world=${region}`);await page.evaluate(()=>window.__railProbe.setSpeed(0));
  await zoom(page,-5);await drag(page,turn,-25);await drag(page,260,40,'right');
  await save(page,region);
}
await browser.close();
