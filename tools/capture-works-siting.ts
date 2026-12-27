/** Evidence for the siting of the works: every shot looks at a works building from a camera given
 * in the building's own axes (x to its right, y up, z toward its rail side), so the views stay
 * the same when the siting search moves a site.
 * Usage: npx tsx tools/capture-works-siting.ts <baseUrl> [outDir] [only]
 * Needs a test-mode build being served (window.__railProbe). Writes at most ten JPEGs and prints,
 * per view, what the works cost there: main-pass draw calls and triangles with and without them.
 * Look at the images: a floating wall or a table of earth shows in the low views first. */
import {chromium} from '@playwright/test';
import {mkdirSync,statSync} from 'node:fs';

interface Shot {
  readonly id:string;readonly query:string;
  /** Model the camera refers to. */
  readonly model:string;
  /** Camera and the point it looks at, in the model's axes, metres from its origin. */
  readonly eye:readonly [number,number,number];readonly at:readonly [number,number,number];
  /** `brook-head` / `brook-tail` replace the model axes by a point on the course (0 to 1 along it) and look along the water. */
  readonly along?:{readonly part:'head'|'tail';readonly t:number;readonly backM:number;readonly upM:number};
}
const shots:Shot[]=[
  // The owner's two angles on the Sundvik sawmill: from the front right over the wheel, close and from further up.
  {id:'sundvik-sawmill-owner-a',query:'',model:'norway-sawmill-1900-1',eye:[34,14,34],at:[2,3,-2]},
  {id:'sundvik-sawmill-owner-b',query:'',model:'norway-sawmill-1900-1',eye:[58,46,62],at:[0,2,-6]},
  {id:'sundvik-brook-down-to-mill',query:'',model:'norway-sawmill-1900-1',eye:[0,0,0],at:[0,0,0],along:{part:'head',t:.62,backM:26,upM:9}},
  {id:'sundvik-race-and-launder',query:'',model:'norway-mill-race-1900',eye:[-26,7,-10],at:[0,3,-4]},
  {id:'sundvik-tailrace-pond',query:'',model:'norway-sawmill-1900-1',eye:[-6,3.2,44],at:[8,0,12]},
  {id:'sundvik-sawmill-grazing',query:'',model:'norway-sawmill-1900-1',eye:[-52,2.2,30],at:[0,2.5,0]},
  {id:'granli-forest-camp-grazing',query:'',model:'norway-forestry-1900-1',eye:[30,2.4,36],at:[0,2,2]},
  {id:'rhine-brickworks-grazing',query:'&world=rhine',model:'shared-brickworks-1900-1',eye:[70,5,62],at:[0,6,0]},
  {id:'rhine-steelworks-front',query:'&world=rhine',model:'shared-steelworks-1900-1',eye:[40,46,170],at:[-40,6,0]},
  {id:'rhine-steelworks-side',query:'&world=rhine',model:'shared-steelworks-1900-1',eye:[120,10,10],at:[0,8,0]},
  {id:'rhine-steelworks-rear',query:'&world=rhine',model:'shared-steelworks-1900-1',eye:[30,40,-140],at:[-40,6,0]},
  {id:'rhine-steelworks-grazing',query:'&world=rhine',model:'shared-steelworks-1900-1',eye:[-40,5,120],at:[-40,8,0]},
  {id:'tyne-colliery-grazing',query:'&world=tyne',model:'tyne-colliery-1900-1',eye:[-70,4,64],at:[0,8,0]},
  {id:'tyne-steelworks-rolling-mill',query:'&world=tyne',model:'shared-steelworks-1900-1',eye:[50,22,140],at:[-30,8,0]},
  {id:'tyne-staith-harbour',query:'&world=tyne',model:'tyne-staith-1900-1',eye:[-70,16,70],at:[0,9,0]}
];

const [baseUrl='http://127.0.0.1:5195',outDir='docs/art/realism/works-siting',only='']=process.argv.slice(2),wanted=only?new Set(only.split(',')):null;
mkdirSync(outDir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true}),report:Record<string,unknown>={},errors:string[]=[];
for(const query of [...new Set(shots.map(shot=>shot.query))]){
  const list=shots.filter(shot=>shot.query===query&&(!wanted||wanted.has(shot.id)));if(!list.length)continue;
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'en-US'});
  page.on('pageerror',error=>errors.push(`${query||'norway'}: ${error.message}`));page.on('console',message=>{if(message.type()==='error'||message.type()==='warning')errors.push(`${query||'norway'}: ${message.text()}`);});
  await page.goto(`${baseUrl}/?skip-menu=1&gfx=high${query}`);await page.waitForFunction('window.__railProbe?.ready===true&&(window.__railProbe.works?.diagnostics().instances??0)>0',null,{timeout:120_000});
  await page.evaluate('(()=>{const works=window.__railProbe.works;window.__railProbe.setSpeed(1);for(const site of works.sites())works.force(site.id,"active");})()');
  report[query||'norway']=await page.evaluate('({grounds:window.__railProbe.works.grounds(),brooks:window.__railProbe.works.brooks().map(b=>({head:b.head.length,launder:b.head.filter(p=>p.raisedM).length,tail:b.tail.length,end:b.end,pond:b.pond})),diagnostics:window.__railProbe.works.diagnostics()})');
  for(const shot of list){
    const found=await page.evaluate(`(()=>{
      const shot=${JSON.stringify(shot)},works=window.__railProbe.works,ground=works.grounds().find(item=>item.model===shot.model),instance=works.instances().find(item=>item.model===shot.model);if(!instance)return false;
      const yaw=ground?ground.yaw:(works.grounds()[0]?.yaw??0),turn=(x,z)=>({x:x*Math.cos(yaw)+z*Math.sin(yaw),z:-x*Math.sin(yaw)+z*Math.cos(yaw)});
      let target,offset;
      if(shot.along){
        const course=works.brooks()[0]?.[shot.along.part];if(!course)return false;const index=Math.min(course.length-2,Math.floor(shot.along.t*(course.length-1))),here=course[index],next=course[Math.min(course.length-1,index+6)],length=Math.hypot(next.x-here.x,next.z-here.z)||1;
        target={x:next.x,y:next.y+1,z:next.z};offset={x:-(next.x-here.x)/length*shot.along.backM,y:shot.along.upM+here.y-next.y,z:-(next.z-here.z)/length*shot.along.backM};
      }else{
        const at=turn(shot.at[0],shot.at[2]),eye=turn(shot.eye[0],shot.eye[2]);target={x:instance.x+at.x,y:instance.y+shot.at[1],z:instance.z+at.z};offset={x:eye.x-at.x,y:shot.eye[1]-shot.at[1],z:eye.z-at.z};
      }
      works.look(target,offset);return true;})()`);
    if(!found){errors.push(`${shot.id}: ${shot.model} is not placed`);continue;}
    await page.waitForTimeout(2600);
    const cost=await page.evaluate(`(async()=>{const probe=window.__railProbe,works=probe.works,frames=count=>new Promise(resolve=>{const step=()=>{if(--count<=0)resolve();else requestAnimationFrame(step);};requestAnimationFrame(step);});
      await frames(6);const shown=probe.stats();works.show(false);await frames(4);const hidden=probe.stats();works.show(true);await frames(4);
      return {mainCalls:shown.realism.calls.main,worksCalls:shown.realism.calls.main-hidden.realism.calls.main,mainTriangles:shown.realism.triangles.main,worksTriangles:shown.realism.triangles.main-hidden.realism.triangles.main};})()`);
    // Quality steps down until the file fits the 350 KB the evidence folder allows.
    for(const quality of [78,68,58,48]){await page.locator('#world').screenshot({path:`${outDir}/${shot.id}.jpg`,type:'jpeg',quality});if(statSync(`${outDir}/${shot.id}.jpg`).size<=350_000)break;}
    report[shot.id]={...cost as object,bytes:statSync(`${outDir}/${shot.id}.jpg`).size};
  }
  await page.close();
}
report.errors=errors;await browser.close();console.log(JSON.stringify(report,null,1));if(errors.length)process.exitCode=1;
