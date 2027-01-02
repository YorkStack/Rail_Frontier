/**
 * Dead-end audit: one picture of every situation a beginner can stand in.
 *
 * For each stage of a first game (nothing built, one station, two stations, a line, a running train) every
 * tool is opened once and photographed. The pictures get neutral numbers; `key.json` says what each one is
 * and stays with the examiner. Judges see a picture only and answer "what would you do next?".
 *
 *   node tools/playtest/situations.mjs <folder> <norway|rhine|tyne> [game url] [blind2]
 *
 * With `blind2` as the last word only the situations of the second blind test are photographed.
 */
import {createRequire} from 'node:module';import {mkdirSync,writeFileSync} from 'node:fs';import {join} from 'node:path';
const {chromium}=createRequire(process.cwd()+'/')('@playwright/test');
const [folder,region='norway',url='http://127.0.0.1:5193/',only='']=process.argv.slice(2);mkdirSync(folder,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:900}});
await page.goto(url+'?lang=de',{timeout:120000});await page.waitForFunction(()=>window.__railProbe?.ready,null,{timeout:120000});
const key=[];let n=0;
const shoot=async(stage,tool)=>{await page.waitForTimeout(1500);const name=`${region}-${String(++n).padStart(2,'0')}.png`;await page.screenshot({path:join(folder,name)});key.push({picture:name,region,stage,tool});};
const closeAll=async()=>{for(const selector of ['#close-station','#close-planner','#close-operations','#close-context'])if(await page.locator(selector).isVisible().catch(()=>false))await page.locator(selector).click().catch(()=>{});await page.keyboard.press('Escape');await page.waitForTimeout(300);};
const tools=[['none',null],['stations','#place-station'],['track','#plan'],['trains','#operations'],['company','#company-office']];
const round=async stage=>{for(const [tool,selector] of tools){await closeAll();if(selector){if(!await page.locator(selector).isVisible().catch(()=>false))continue;await page.locator(selector).click();}await shoot(stage,tool);}await closeAll();};
if(!only){
await shoot('main menu','none');
if(region!=='norway')await page.locator(`input[name="region"][value="${region}"]`).check({force:true});
await page.locator('#choose-new-game').click();await shoot('main menu, new game opened','none');
await page.locator('#free-game').click();await page.waitForFunction(()=>document.querySelector('#main-menu').hidden,null,{timeout:120000});
await round('free play, nothing built');
const station=async()=>{await closeAll();await page.locator('#place-station').click();await page.waitForFunction(()=>!document.querySelector('#commit-station').disabled,null,{timeout:120000});await page.locator('#commit-station').click();await page.waitForTimeout(800);};
await station();await round('one station built');
await station();await round('two stations built, no track');
await closeAll();await page.locator('#plan').click();await page.locator('#suggest-route').click();await page.waitForFunction(()=>!document.querySelector('#commit-track').disabled,null,{timeout:120000});await shoot('two stations, suggested line shown, not built','track');
await page.locator('#commit-track').click();await page.waitForTimeout(2500);await round('line built, no train');
await closeAll();await page.locator('#operations').click();await page.locator('#quick-service-action').click();await page.waitForTimeout(2500);await shoot('train just bought','trains');
await round('one train exists');
await page.evaluate(()=>window.__railProbe.advanceDays(40));await round('forty days later');
// ---- situations the first blind players met (blind1) that the stages above do not reach --------------------
const probe=fn=>page.evaluate(fn),ground=async(x,z)=>page.evaluate(([x,z])=>{const p=window.__railProbe,y=p.snapshot().railway.nodes[0]?.position.y??0;return p.project({x,y,z});},[x,z]);
const extra=async(stage,tool,run)=>{try{await run();await shoot(stage,tool);}catch(error){key.push({picture:null,region,stage,tool,failed:String(error).slice(0,200)});}};
// A works label on the map is clicked: what does it make, who buys it?
await extra('works label on the map clicked','none',async()=>{await closeAll();await page.locator('#regional').first().click().catch(()=>{});await page.waitForTimeout(1200);const label=page.locator('.map-label.industry:visible').first();await label.click();});
// A line drawn by hand with a few clicks across the country, as a newcomer does: the start sign, three clicks, the end sign.
await extra('own line drawn with three clicks between two towns','track',async()=>{
  await closeAll();
  const third=await probe(()=>{const s=window.__railProbe.snapshot();return s.towns.find(town=>!s.stations.some(station=>station.townId===town.id))?.id??null;});
  if(third){await page.locator('#place-station').click();await page.waitForFunction(()=>!document.querySelector('#commit-station').disabled,null,{timeout:120000});await page.locator('#commit-station').click();await page.waitForTimeout(800);await closeAll();}
  await page.locator('#plan').click();await page.waitForTimeout(600);
  const ends=await probe(()=>{const s=window.__railProbe.snapshot(),last=s.stations.at(-1),before=s.stations.at(-2),at=st=>s.railway.nodes.find(n=>n.id===st.nodeId).position;return [at(before),at(last)];});
  await page.locator('#route-ports button').nth(-2).click().catch(()=>{});await page.waitForTimeout(500);
  await page.locator('#frame-route').click();await page.waitForTimeout(1500);
  for(const f of [.25,.5,.75]){const side=f===.5?260:-120,dx=ends[1].x-ends[0].x,dz=ends[1].z-ends[0].z,h=Math.hypot(dx,dz),at=await ground(ends[0].x+dx*f-dz/h*side,ends[0].z+dz*f+dx/h*side);if(at.visible&&at.x>80&&at.x<980&&at.y>120&&at.y<760){await page.mouse.click(at.x,at.y);await page.waitForTimeout(400);}}
  await page.locator('#route-ports button').last().click();
  await page.waitForFunction(()=>document.querySelector('#planner').dataset.phase==='review'&&document.querySelector('#route-choices').getAttribute('aria-busy')!=='true',null,{timeout:90000}).catch(()=>{});await page.waitForTimeout(1500);
});
await extra('own line: pointer on a structure tag','track',async()=>{const tag=page.locator('.engineering-marker.compact:visible').first();await tag.hover({timeout:3000});});
await page.locator('#clear-alignment').click().catch(()=>{});
await extra('station tool opened when every town has a station','stations',async()=>{await closeAll();await page.locator('#place-station').click();await page.waitForTimeout(2500);});
// A fourth station of the player's own, beside the existing line and without track.
let fourth=false;const needFourth=()=>{if(!fourth)throw new Error('skipped: no fourth station');};
await extra('fourth station beside the line, station tool before building','stations',async()=>{
  await closeAll();
  const spot=await probe(()=>{const p=window.__railProbe,s=p.snapshot(),internal=new Set(s.stations.flatMap(st=>st.layout.kind==='single-platform'?[st.layout.stopNodeId,...st.layout.ports.map(port=>port.nodeId)]:[]));
    const edges=s.railway.edges.filter(e=>!(internal.has(e.from)&&internal.has(e.to))),found=[];
    for(const e of edges)for(const t of [.15,.3,.45,.6,.75,.9]){const c=e.curve,u=1-t,x=u*u*u*c.p0.x+3*u*u*t*c.p1.x+3*u*t*t*c.p2.x+t*t*t*c.p3.x,y=u*u*u*c.p0.y+3*u*u*t*c.p1.y+3*u*t*t*c.p2.y+t*t*t*c.p3.y,z=u*u*u*c.p0.z+3*u*u*t*c.p1.z+3*u*t*t*c.p2.z+t*t*t*c.p3.z,dx=c.p3.x-c.p0.x,dz=c.p3.z-c.p0.z,h=Math.hypot(dx,dz)||1;
      if(h<200)continue;for(const side of [1,-1])for(const off of [130,170,220]){const px=x-dz/h*off*side,pz=z+dx/h*off*side;if(s.stations.some(st=>{const n=s.railway.nodes.find(n=>n.id===st.nodeId).position;return Math.hypot(n.x-px,n.z-pz)<400;}))continue;found.push({x:px,y,z:pz,line:{x,y,z},degrees:((Math.atan2(dz,dx)*180/Math.PI)%360+360)%360});}}
    // Spread over the whole line, not the first edge only.
    return found.map((item,i)=>[(i*37)%found.length,item]).sort((a,b)=>a[0]-b[0]).map(pair=>pair[1]);});
  if(!spot.length)throw new Error('no spot beside the line');
  await page.locator('#place-station').click();await page.waitForTimeout(1500);
  // From the overview, where the whole line is in the picture.
  await page.locator('#regional').click();await page.waitForTimeout(2500);
  let placed=false;
  for(const candidate of spot.slice(0,120)){// The click has to land on the ground at that place, not where the line's height would put it on screen.
    const at=await page.evaluate(c=>{const p=window.__railProbe;let guess=p.project({x:c.x,y:c.y,z:c.z});for(let i=0;i<5&&guess.visible;i++){const hit=p.pick(guess.x,guess.y);if(!hit)break;guess=p.project({x:c.x,y:hit.y,z:c.z});}return guess;},candidate);if(!at.visible||at.x<80||at.x>980||at.y<120||at.y>760)continue;await page.mouse.click(at.x,at.y);
    // The platform along the line, as a player turns it with the two buttons.
    await page.evaluate(degrees=>{const input=document.querySelector('#station-orientation');input.value=String(Math.round(degrees));input.dispatchEvent(new Event('input'));},candidate.degrees);
    placed=await page.waitForFunction(()=>!document.querySelector('#commit-station').disabled,null,{timeout:4000}).then(()=>true).catch(()=>false);
    // A newcomer takes flat ground: a site the tool itself calls dear is passed over while others are left.
    if(placed){const price=Number(((await page.locator('#station-valid').textContent()??'').match(/Baubereit · ([\d.]+)/)?.[1]??'0').replaceAll('.',''));if(price>340000){placed=false;continue;}}
    if(placed)break;}
  if(!placed)throw new Error('no buildable spot beside the line');fourth=true;
});
await extra('fourth station beside the line, just built','none',async()=>{needFourth();await page.locator('#commit-station').click();await page.waitForTimeout(1200);});
await extra('fourth station without track, track tool opened','track',async()=>{needFourth();await closeAll();await page.locator('#plan').click();await page.waitForFunction(()=>!document.querySelector('#suggest-route')?.disabled,null,{timeout:30000}).catch(()=>{});await page.waitForTimeout(800);});
await extra('fourth station without track, suggestion taken','track',async()=>{needFourth();await page.locator('#suggest-route').click();await page.waitForFunction(()=>document.querySelector('#planner').dataset.phase==='review'&&document.querySelector('#route-choices').getAttribute('aria-busy')!=='true',null,{timeout:90000}).catch(()=>{});await page.waitForTimeout(1500);});
// The player's own try instead: from the new station straight to the nearest point of the line.
await extra('fourth station, own line drawn square onto the track: no route','track',async()=>{needFourth();
  await page.locator('#clear-alignment').click();await page.waitForTimeout(400);
  const goal=await probe(()=>{const p=window.__railProbe,s=p.snapshot(),st=s.stations.at(-1),c=st.layout.pad.center;let best=null;for(const e of s.railway.edges){if(s.stations.some(x=>x.layout.kind==='single-platform'&&(x.layout.stopNodeId===e.from||x.layout.stopNodeId===e.to)))continue;for(let t=0;t<=1;t+=.02){const k=e.curve,u=1-t,x=u*u*u*k.p0.x+3*u*u*t*k.p1.x+3*u*t*t*k.p2.x+t*t*t*k.p3.x,y=u*u*u*k.p0.y+3*u*u*t*k.p1.y+3*u*t*t*k.p2.y+t*t*t*k.p3.y,z=u*u*u*k.p0.z+3*u*u*t*k.p1.z+3*u*t*t*k.p2.z+t*t*t*k.p3.z,d=Math.hypot(x-c.x,z-c.z);if(!best||d<best.d)best={x,y,z,d};}}return best;});
  await page.locator('#route-ports button').last().click();await page.waitForTimeout(600);
  await page.evaluate(g=>window.__railProbe.focus(g),goal);await page.waitForTimeout(900);const at=await page.evaluate(g=>window.__railProbe.project(g),goal);await page.mouse.click(at.x,at.y);
  await page.waitForFunction(()=>document.querySelector('#route-choices').getAttribute('aria-busy')!=='true'&&(document.querySelector('#planner').dataset.phase==='review'||!document.querySelector('#route-help').hidden||document.querySelector('#quote-valid').classList.contains('invalid')),null,{timeout:90000}).catch(()=>{});await page.waitForTimeout(1500);
});
// The turn of the year, and every goal reached: trains on all pairs, the adviser's wagon tips taken, then time.
const tap=async selector=>page.locator(selector).click({timeout:4000}).catch(()=>{});
await extra('new year: the first January after the railway runs','none',async()=>{
  await closeAll();
  for(let i=0;i<3;i++){await tap('#operations');await page.waitForTimeout(500);if(await page.locator('#quick-service-action').isVisible().catch(()=>false))await tap('#quick-service-action');await page.waitForTimeout(1200);await closeAll();}
  const left=await probe(()=>{const s=window.__railProbe.snapshot();return s.daysPerYear-Math.floor(s.tick/1200)%s.daysPerYear+2;});
  await page.evaluate(days=>window.__railProbe.advanceDays(days),left);await page.waitForTimeout(1500);
});
// One full train can meet the whole charter within the first year: then the goals card comes first and the year's note waits behind it.
let goalsSeen=await page.locator('#company-event:visible').count()>0;
const closeCard=async()=>{await page.locator('#company-event-actions button').last().click({timeout:4000});await page.waitForTimeout(1000);};
if(goalsSeen)await extra('goals card closed: the year\'s note','none',closeCard);
await extra('new year: company report opened from the note','company',async()=>{await page.locator('#year-note-report').click({timeout:4000});await page.waitForTimeout(800);});
if(!goalsSeen){
  await extra('all goals reached, or two more years, whichever comes first','none',async()=>{
    await closeAll();
    for(let turn=0;turn<5;turn++){
      await tap('#company-office');await page.waitForTimeout(600);const tip=page.locator('#advisor-top-action');if(await tip.isVisible().catch(()=>false)&&/anhängen|Güterwagen/.test(await tip.textContent()??''))await tip.click({timeout:4000}).catch(()=>{});await page.waitForTimeout(600);await closeAll();
      await page.evaluate(()=>window.__railProbe.advanceDays(90));await page.waitForTimeout(1500);
      if(await page.locator('#company-event:visible').count()){goalsSeen=true;break;}
    }
  });
  if(goalsSeen)await extra('after the goals card is closed','none',closeCard);
}
}
await (await import('./situations-blind2.mjs')).blind2({page,url,region,shoot,key,closeAll});
writeFileSync(join(folder,`${region}-key.json`),JSON.stringify(key,null,1));console.log(region,key.length,'pictures');await browser.close();
