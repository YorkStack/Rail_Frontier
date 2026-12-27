import {test,expect} from '@playwright/test';

// Changing the graphics quality while water is in view used to make the reflection pass read the texture it was drawing into for
// a few frames: about fifty "GL_INVALID_OPERATION: Feedback loop formed between Framebuffer and active Texture" per change.
for(const world of ['norway','tyne'] as const)test(`changing graphics quality beside water raises no WebGL warning (${world})`,async({page})=>{
  test.setTimeout(120_000);const messages:string[]=[];page.on('pageerror',error=>messages.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')messages.push(event.text());});
  await page.goto(`/?skip-menu=1&visual-clock=sim&gfx=low${world==='norway'?'':'&world='+world}`);await page.waitForFunction(()=>window.__railProbe?.ready,null,{timeout:120_000});
  const places=await page.evaluate(()=>{const state=window.__railProbe.snapshot();return [...state.towns.map(town=>town.position),...state.industries.map(industry=>industry.position)].slice(0,4);});
  let reflected=0;
  for(const place of places)for(const offset of [{x:-60,y:25,z:-60},{x:-400,y:150,z:-400},{x:30,y:8,z:30}]){
    await page.evaluate(([target,from])=>{const probe=window.__railProbe as unknown as {setGraphics(value:string):void;setSpeed(speed:number):void;lookFrom(target:unknown,offset:unknown):void};probe.setGraphics('low');probe.setSpeed(1);probe.lookFrom(target,from);},[place,offset] as const);await page.waitForTimeout(350);
    for(const tier of ['medium','high'] as const){
      await page.evaluate(value=>window.__railProbe.setGraphics(value),tier);await page.waitForTimeout(450);
      if(await page.evaluate(()=>(window.__railProbe.graphics() as unknown as {techniques:{reflection?:{active?:boolean}}}).techniques.reflection?.active===true))reflected++;
    }
  }
  expect(reflected,'the reflection pass ran in some of the views').toBeGreaterThan(0);expect(messages).toEqual([]);
});
