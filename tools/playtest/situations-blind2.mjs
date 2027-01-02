/**
 * The situations of the second blind test (playtest/blind2), photographed in a fresh game of the region:
 * a station of one's own at a producer whose buyer is on the rails, the train form with a drop-down list in focus
 * and Enter pressed, a train bought without a line, the station tool seen from far away, and in a valley a line drawn
 * by hand before and after "adapt to the ground". Called by situations.mjs; the key notes what the examiner must know
 * and the judge must not (how many trains existed before and after Enter, for one).
 */
export async function blind2({page,url,region,shoot,key,closeAll}){
  const wait=ms=>page.waitForTimeout(ms),probe=(fn,arg)=>page.evaluate(fn,arg);
  const note=text=>{const last=key.at(-1);if(last)last.note=text;};
  const extra=async(stage,tool,run)=>{try{const told=await run();await shoot(stage,tool);if(told)note(told);}catch(error){key.push({picture:null,region,stage,tool,failed:String(error).slice(0,240)});}};
  await page.goto(url+'?lang=de',{timeout:120000});await page.waitForFunction(()=>window.__railProbe?.ready,null,{timeout:120000});
  if(region!=='norway')await page.locator(`input[name="region"][value="${region}"]`).check({force:true});
  await page.locator('#choose-new-game').click();await page.locator('#free-game').click();await page.waitForFunction(()=>document.querySelector('#main-menu').hidden,null,{timeout:120000});
  const station=async()=>{await closeAll();await page.locator('#place-station').click();await page.waitForFunction(()=>!document.querySelector('#commit-station').disabled,null,{timeout:120000});await page.locator('#commit-station').click();await wait(800);};
  const line=async()=>{await closeAll();await page.locator('#plan').click();await page.waitForFunction(()=>{const button=document.querySelector('#suggest-route');return button&&!button.disabled&&!document.querySelector('#suggest-route-box').hidden;},null,{timeout:60000});await page.locator('#suggest-route').click();await page.waitForFunction(()=>!document.querySelector('#commit-track').disabled,null,{timeout:120000});await page.locator('#commit-track').click();await wait(2500);};
  const train=async()=>{await closeAll();await page.locator('#operations').click();await wait(600);await page.locator('#quick-service-action').click();await wait(1500);};
  /** Where a place on the ground is on the screen, found by picking until the click lands on it. */
  const screen=place=>probe(c=>{const p=window.__railProbe;let guess=p.project({x:c.x,y:c.y??0,z:c.z});for(let i=0;i<6&&guess.visible;i++){const hit=p.pick(guess.x,guess.y);if(!hit)break;guess=p.project({x:c.x,y:hit.y,z:c.z});}return guess;},place);
  const onMap=at=>at.visible&&at.x>200&&at.x<1020&&at.y>110&&at.y<770;
  const trains=()=>probe(()=>window.__railProbe.snapshot().trains.length);
  /** The wheel over the map, as a player zooms: positive steps away from the ground. */
  const wheel=async steps=>{await page.mouse.move(620,450);for(let i=0;i<Math.abs(steps);i++){await page.mouse.wheel(0,Math.sign(steps)*300);await wait(140);}await wait(900);};
  /** Clicks around a place until the station tool accepts one, as a player tries a few spots. Returns the screen point. */
  const placeAround=async(place,offsets)=>{for(const [dx,dz] of offsets){const at=await screen({x:place.x+dx,y:place.y,z:place.z+dz});if(!onMap(at))continue;await page.mouse.click(at.x,at.y);
    if(await page.waitForFunction(()=>!document.querySelector('#commit-station').disabled,null,{timeout:7000}).then(()=>true).catch(()=>false))return at;}return null;};
  const ring=[[0,150],[-300,0],[150,0],[110,110],[-110,110],[0,-150],[110,-110],[220,0],[160,160],[0,220],[-200,200],[0,300]];

  if(region==='norway'){
    // Player A's company: three towns, two lines, a train on each.
    await station();await station();await line();await train();await station();await line();await train();await closeAll();
    const forest=await probe(()=>{const s=window.__railProbe.snapshot(),f=s.industries.find(i=>i.definitionId==='forest');return f?f.position:null;});
    // ---- the station tool ------------------------------------------------------------------------------------
    await extra('station tool, seen from far away: a click beside the forest sign','stations',async()=>{
      await page.locator('#place-station').click();await wait(1200);await page.locator('#regional').click();await wait(2500);
      const at=await placeAround(forest,ring);if(!at)throw new Error('no buildable place beside the forest in the overview');await wait(1200);await page.mouse.move(at.x+30,at.y+40);await wait(600);
    });
    await extra('station tool close to the forest: the same place, what it would serve','stations',async()=>{
      await probe(f=>window.__railProbe.focus(f),forest);await wait(1800);await wheel(4);
      const at=await placeAround(forest,ring);if(!at)throw new Error('no buildable place around the forest');await wait(600);await page.mouse.move(at.x+60,at.y+30);
      await page.locator('#station-prospect').scrollIntoViewIfNeeded().catch(()=>{});
    });
    await extra('station tool: pointer moved over the fields around the place','stations',async()=>{const at=await screen({x:forest.x+40,y:forest.y,z:forest.z+160});await page.mouse.move(at.x,at.y);await wait(900);});
    let built=false;
    await extra('own station at the forest built and joined by the offered branch: the train card','trains',async()=>{
      await page.locator('#commit-station').click();await wait(1200);await closeAll();await page.locator('#plan').click();
      await page.waitForFunction(()=>document.querySelector('#suggest-route')?.dataset.kind==='branch'&&!document.querySelector('#suggest-route').disabled,null,{timeout:90000});await page.locator('#suggest-route').click();
      await page.waitForFunction(()=>!document.querySelector('#commit-track').disabled,null,{timeout:120000});await page.locator('#commit-track').click();await wait(2500);built=true;
      await closeAll();await page.locator('#operations').click();await wait(1500);
    });
    // ---- the train form --------------------------------------------------------------------------------------
    let before=0;
    await extra('train form: the wagon-count list in focus, arrow down and Enter pressed','trains',async()=>{
      await closeAll();await page.locator('#operations').click();await wait(600);
      if(!await page.locator('#service-customize').evaluate(node=>node.open))await page.locator('#service-customize > summary').click();await wait(400);
      before=await trains();const list=page.locator('#coach-count');await list.scrollIntoViewIfNeeded();await list.focus();await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await wait(900);
      return `trains before Enter: ${before}, after: ${await trains()} (must be equal)`;
    });
    await extra('train form: "buy" clicked, a train without a line; the top of the panel','trains',async()=>{
      await page.locator('#purchase-train button.office-action, #purchase-train button[type=submit], #purchase-train button').last().click();await wait(1200);
      await page.locator('#operations-panel').evaluate(node=>{node.scrollTop=0;});await closeAll();await page.locator('#operations').click();await wait(1200);
      return `trains before the click: ${before}, after: ${await trains()} (one more)`;
    });
    await extra('the adviser about the train without a line','company',async()=>{await closeAll();await page.locator('#company-office').click();await wait(1200);});
    await extra('"give it a line" pressed in the adviser','trains',async()=>{const tip=page.locator('#advisor-top-action');await tip.click({timeout:4000});await wait(1200);});
    await extra('the waiting train sent off; seventy days later, the adviser','company',async()=>{
      if(!built)throw new Error('skipped: no station at the forest');
      await page.locator('#quick-service-action').click({timeout:4000}).catch(()=>{});await wait(800);await closeAll();await probe(()=>window.__railProbe.advanceDays(70));await wait(1500);await closeAll();await page.locator('#company-office').click();await wait(1200);
    });
  } else {
    // Player B's company: two towns of his own choosing, then a line drawn by hand along the river.
    await station();await station();await closeAll();
    const ends=await probe(()=>{const s=window.__railProbe.snapshot(),at=st=>s.railway.nodes.find(n=>n.id===st.nodeId).position;return s.stations.slice(0,2).map(at);});
    await extra('station tool, seen from far away: a click on the bank between the towns','stations',async()=>{
      await page.locator('#place-station').click();await wait(1200);
      const middle={x:(ends[0].x+ends[1].x)/2,y:ends[0].y,z:(ends[0].z+ends[1].z)/2};await probe(m=>window.__railProbe.focus(m),middle);await wait(1800);await wheel(9);
      const at=await screen(middle);if(!onMap(at))throw new Error('the middle of the valley is not on screen');await page.mouse.click(at.x,at.y);await wait(2500);await page.mouse.move(at.x+40,at.y+30);await wait(600);
    });
    await closeAll();
    const drawing=async fractions=>{
      await closeAll();await page.locator('#plan').click();await wait(800);await page.locator('#clear-alignment').click().catch(()=>{});await wait(300);
      await page.locator('#route-ports button').first().click();await wait(500);await page.locator('#frame-route').click();await wait(1800);
      // Straight between the stations, as someone does who sees the valley from above: the river lies under some of the points.
      for(const f of fractions){const at=await screen({x:ends[0].x+(ends[1].x-ends[0].x)*f,y:ends[0].y,z:ends[0].z+(ends[1].z-ends[0].z)*f});if(onMap(at)){await page.mouse.click(at.x,at.y);await wait(500);}}
    };
    await extra('own line along the valley: three points clicked, still drawing','track',async()=>{await drawing([.25,.5,.75]);const at=await screen({x:ends[0].x+(ends[1].x-ends[0].x)*.85,y:ends[0].y,z:ends[0].z+(ends[1].z-ends[0].z)*.85});await page.mouse.move(at.x,at.y);await wait(1200);});
    const finished=()=>page.waitForFunction(()=>document.querySelector('#route-choices').getAttribute('aria-busy')!=='true'&&(document.querySelector('#planner').dataset.phase==='review'||document.querySelector('#quote-valid').classList.contains('invalid')),null,{timeout:120000}).catch(()=>{});
    await extra('own line along the valley: the draft with its price','track',async()=>{await page.locator('#route-ports button').last().click();await finished();await wait(1500);});
    await extra('own line: "adapt to the ground" pressed','track',async()=>{await page.locator('#fit-to-ground').click({timeout:5000});await finished();await wait(1800);});
    await extra('own line drawn the same way a second time: the advice','track',async()=>{await drawing([.3,.55,.8]);await page.locator('#route-ports button').last().click();await finished();await wait(1500);});
  }
}
