/**
 * Eyes and hands for a blind playtest.
 *
 * A tester gets nothing but what a person has: the picture, a mouse and a keyboard. This server holds one
 * browser with the game and offers exactly these actions over HTTP. It never returns page text, element
 * names or game state, and it writes every action to a log, so that hesitation and misclicks can be counted
 * afterwards instead of being reported by the tester.
 *
 *   node tools/playtest/hands.mjs <folder> [port] [game url]
 *   curl 'localhost:PORT/look'                  -> path of a fresh screenshot (1440x900)
 *   curl 'localhost:PORT/click?x=700&y=400'     -> click, then path of a screenshot
 *   curl 'localhost:PORT/drag?x=..&y=..&x2=..&y2=..'   (left button; add &button=right to pan)
 *   curl 'localhost:PORT/wheel?x=..&y=..&dy=-600'      (negative zooms in)
 *   curl 'localhost:PORT/key?k=Escape'   curl 'localhost:PORT/type?t=Hello'
 *   curl 'localhost:PORT/wait?s=5'              -> real seconds, at most 20
 *   curl 'localhost:PORT/sleep?days=30'         -> lets game days pass; only once a train exists
 *   curl 'localhost:PORT/quit'
 */
import {createRequire} from 'node:module';import {createServer} from 'node:http';import {appendFileSync,mkdirSync} from 'node:fs';import {join} from 'node:path';
const {chromium}=createRequire(process.cwd()+'/')('@playwright/test');
const [folder,port='5301',url='http://127.0.0.1:5193/']=process.argv.slice(2);if(!folder)throw new Error('folder missing');
mkdirSync(join(folder,'shots'),{recursive:true});
const context=await chromium.launchPersistentContext(join(folder,'profile'),{channel:'chrome',headless:true,viewport:{width:1440,height:900}}),page=context.pages()[0]??await context.newPage();
const errors=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
// A person sees the list the operating system opens for a <select>; a screenshot does not. Draw that list in the page,
// so that the player can read the choices and click one. Nothing else about the game changes.
await page.addInitScript(()=>{
  const close=()=>document.getElementById('hands-select-list')?.remove();
  addEventListener('mousedown',event=>{
    const open=document.getElementById('hands-select-list');if(open&&open.contains(event.target))return;close();
    const select=event.target instanceof HTMLSelectElement?event.target:null;if(!select||select.disabled)return;
    event.preventDefault();select.focus();
    const box=select.getBoundingClientRect(),list=document.createElement('div');list.id='hands-select-list';
    list.style.cssText=`position:fixed;z-index:2147483647;left:${box.left}px;min-width:${box.width}px;max-height:320px;overflow:auto;background:#fff;color:#111;border:1px solid #555;box-shadow:0 4px 14px rgba(0,0,0,.4);font:14px/1.2 system-ui,sans-serif`;
    [...select.options].forEach((option,index)=>{const row=document.createElement('div');row.textContent=option.textContent;row.style.cssText=`padding:7px 12px;white-space:nowrap;cursor:default;${index===select.selectedIndex?'background:#2a62d8;color:#fff;':''}${option.disabled?'color:#999;':''}`;
      if(!option.disabled)row.addEventListener('mousedown',pick=>{pick.preventDefault();pick.stopPropagation();select.selectedIndex=index;select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));close();});list.append(row);});
    document.body.append(list);const height=Math.min(320,list.scrollHeight);list.style.top=`${box.bottom+height>innerHeight?Math.max(4,box.top-height):box.bottom}px`;
  },true);
  addEventListener('keydown',event=>{if(event.key==='Escape')close();},true);
});
await page.goto(url,{timeout:120000});await page.waitForFunction(()=>window.__railProbe?.ready,null,{timeout:120000});
const started=Date.now();let step=0;
const log=line=>appendFileSync(join(folder,'actions.log'),`${String(Math.round((Date.now()-started)/1000)).padStart(5)}s ${line}\n`);
const shot=async()=>{const path=join(folder,'shots',`${String(++step).padStart(3,'0')}.png`);await page.screenshot({path});return path;};
const settle=()=>page.waitForTimeout(900);
const number=(query,name,fallback)=>{const value=Number(query.get(name)??fallback);if(!Number.isFinite(value))throw new Error(`${name} must be a number`);return value;};
const actions={
  look:async()=>shot(),
  click:async q=>{await page.mouse.click(number(q,'x'),number(q,'y'));await settle();return shot();},
  drag:async q=>{const button=q.get('button')==='right'?'right':'left';await page.mouse.move(number(q,'x'),number(q,'y'));await page.mouse.down({button});await page.mouse.move(number(q,'x2'),number(q,'y2'),{steps:12});await page.mouse.up({button});await settle();return shot();},
  wheel:async q=>{await page.mouse.move(number(q,'x',720),number(q,'y',450));await page.mouse.wheel(0,number(q,'dy'));await settle();return shot();},
  key:async q=>{await page.keyboard.press(q.get('k')??'');await settle();return shot();},
  type:async q=>{await page.keyboard.type(q.get('t')??'');await settle();return shot();},
  wait:async q=>{await page.waitForTimeout(Math.min(20,Math.max(0,number(q,'s',2)))*1000);return shot();},
  // The one concession to time: years cannot be watched. Refused before a train exists, so it cannot replace playing.
  sleep:async q=>{const days=Math.min(90,Math.max(1,number(q,'days',30)));if(!await page.evaluate(()=>window.__railProbe.snapshot().trains.length))return 'refused: no train is running yet';await page.evaluate(count=>window.__railProbe.advanceDays(count),days);await settle();return shot();}
};
createServer(async(request,response)=>{
  const {pathname,searchParams}=new URL(request.url,'http://x'),name=pathname.slice(1);
  if(name==='quit'){log(`quit · errors on the page: ${errors.length}`);for(const error of errors)log('  page error: '+error);response.end('bye\n');await context.close();process.exit(0);}
  const action=actions[name];if(!action){response.statusCode=404;response.end('unknown action\n');return;}
  try{const result=await action(searchParams);log(`${name} ${searchParams.toString()} -> ${result.split('/').pop()}`);response.end(result+'\n');}
  catch(error){log(`${name} ${searchParams.toString()} !! ${error.message}`);response.statusCode=400;response.end('error: '+error.message+'\n');}
}).listen(Number(port),'127.0.0.1',()=>console.log(`hands ready on ${port}`));
