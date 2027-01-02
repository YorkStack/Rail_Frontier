import {expect,test,type Page} from '@playwright/test';

// What the second blind playtests (playtest/blind2) ran into, in the browser.
const start=async(page:Page,region:'norway'|'rhine')=>{
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready===true,null,{timeout:120_000});
  if(region!=='norway')await page.locator(`input[name="region"][value="${region}"]`).check({force:true});
  await page.locator('#choose-new-game').click();await page.locator('#free-game').click();await page.waitForFunction(()=>document.querySelector<HTMLElement>('#main-menu')!.hidden,null,{timeout:120_000});
  await page.keyboard.press('Escape');
};
const station=async(page:Page)=>{await page.locator('#place-station').click();await page.waitForFunction(()=>!document.querySelector<HTMLButtonElement>('#commit-station')!.disabled,null,{timeout:120_000});await page.locator('#commit-station').click();await expect(page.locator('#station-planner')).toBeHidden();};
const line=async(page:Page)=>{await page.locator('#plan').click();await page.locator('#suggest-route').click();await page.waitForFunction(()=>!document.querySelector<HTMLButtonElement>('#commit-track')!.disabled,null,{timeout:120_000});await page.locator('#commit-track').click();await page.waitForTimeout(1500);await page.keyboard.press('Escape');};
const trains=(page:Page)=>page.evaluate(()=>window.__railProbe.snapshot().trains.length);
const cash=(page:Page)=>page.evaluate(()=>window.__railProbe.snapshot().company.cash);

test('Enter in a list of the train form buys nothing; the button does, and the waiting train is offered at once',async({page})=>{
  test.setTimeout(300_000);await start(page,'norway');await station(page);await station(page);await line(page);
  await page.locator('#operations').click();await expect(page.locator('#quick-service')).toBeVisible();
  await page.locator('#service-customize > summary').click();
  const before=await trains(page),money=await cash(page);
  // Every list of the form: focus, choose with the keyboard, Enter. A player did this and paid 133,200 Mark.
  for(const id of ['#coach-count','#wagon-id','#consist-kind','#locomotive-id','#purchase-station']){const list=page.locator(id);await list.scrollIntoViewIfNeeded();await list.focus();await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await page.waitForTimeout(150);}
  expect(await trains(page)).toBe(before);expect(await cash(page)).toBe(money);
  // Enter on the button is a purchase, as is a click.
  const buy=page.locator('#purchase-train button').last();await buy.focus();await page.keyboard.press('Enter');
  await expect.poll(()=>trains(page)).toBe(before+1);expect(await cash(page)).toBeLessThan(money);
  // The train stands without a line: the card at the top offers to send exactly this one off, for nothing.
  await page.locator('#operations-panel').evaluate(node=>{node.scrollTop=0;});
  await expect(page.locator('#quick-service .quick-eyebrow')).toHaveText('DEIN ZUG WARTET');await expect(page.locator('#quick-service-price')).toContainText('Das Losschicken kostet nichts');
  const paid=await cash(page);await page.locator('#quick-service-action').click();
  await expect.poll(()=>page.evaluate(()=>window.__railProbe.snapshot().trains.every(train=>train.routeId!==null))).toBe(true);expect(await trains(page)).toBe(before+1);expect(await cash(page)).toBe(paid);
  // Nothing was bought by that click, and the card says so.
  await expect(page.locator('#quick-service .quick-eyebrow')).toHaveText('✓ LOSGESCHICKT');
  // On the next visit the forms speak of a further train, not of "your train" that left long ago.
  await page.keyboard.press('Escape');await expect(page.locator('#operations-panel')).toBeHidden();await page.locator('#operations').click();
  if(!await page.locator('#service-customize').evaluate(node=>(node as HTMLDetailsElement).open))await page.locator('#service-customize > summary').click();
  await expect(page.locator('#service-guidance')).toContainText('Für einen weiteren Zug');await expect(page.locator('#service-guidance')).not.toContainText('Dein Zug fährt');
});

test('the station tool says what a place would serve, tints the ground and shows the reach; from far away a sign marks the place',async({page})=>{
  test.setTimeout(300_000);await start(page,'norway');await station(page);await station(page);await line(page);
  await page.locator('#place-station').click();await page.waitForFunction(()=>!document.querySelector<HTMLButtonElement>('#commit-station')!.disabled,null,{timeout:120_000});
  // The proposal for the third town: it has no station, and the panel says who would board.
  const prospect=page.locator('#station-prospect');await expect(prospect).toBeVisible();await expect(prospect).toContainText('Was dieser Platz bedient');await expect(prospect.locator('li.good').first()).toContainText(/Einwohner\) steigt hier ein/);
  await expect(page.locator('#station-tint-key')).toContainText('Baugrund auf der Karte');await expect(page.locator('#station-tint-key')).toBeInViewport();
  // A place that serves a town is ready, with the gold button; the rings around it are explained.
  await expect(page.locator('#station-valid')).toContainText('✓ Baubereit');await expect(page.locator('#commit-station')).toHaveText('Bahnhof bauen');await expect(page.locator('#commit-station')).not.toHaveClass(/pointless/);
  await expect(page.locator('#station-rings-key')).toContainText(/Ringe auf der Karte: Orte im goldenen Ring \([\d.]+ m\) steigen hier ein/);
  // Beside Granli's own station: nothing new, and the forest that already loads there is named.
  const forest=await page.evaluate(()=>{const p=window.__railProbe,s=p.snapshot(),f=s.industries.find(item=>item.definitionId==='forest')!.position;p.focus(f);return f;});await page.waitForTimeout(1500);
  await page.mouse.move(620,450);for(let step=0;step<4;step++){await page.mouse.wheel(0,300);await page.waitForTimeout(140);}await page.waitForTimeout(900);
  const at=await page.evaluate(c=>{const p=window.__railProbe;let guess=p.project(c);for(let i=0;i<6&&guess.visible;i++){const hit=p.pick(guess.x,guess.y);if(!hit)break;guess=p.project({x:c.x,y:hit.y,z:c.z});}return guess;},{x:forest.x,y:forest.y,z:forest.z+150});
  await page.mouse.click(at.x,at.y);
  await expect(prospect).toContainText(/Forst Granli lädt schon am Bahnhof Granli/);await expect(prospect).toHaveAttribute('data-new','false');await expect(prospect.locator('li.warn').first()).toContainText('nichts Neues');
  // Such a place is not called ready beside that warning, and its button is not the one the panel recommends.
  await expect(page.locator('#station-valid')).toContainText(/^Baubar für [\d.]+\sNOK/);await expect(page.locator('#station-valid')).not.toContainText('✓');
  await page.waitForFunction(()=>!document.querySelector<HTMLButtonElement>('#commit-station')!.disabled,null,{timeout:120_000});
  await expect(page.locator('#commit-station')).toHaveText('Trotzdem hier bauen');await expect(prospect.locator('li.warn').first()).toBeInViewport();await expect(page.locator('#commit-station')).toHaveClass(/pointless/);
  await expect.poll(()=>page.locator('#commit-station').evaluate(node=>getComputedStyle(node).backgroundColor),{timeout:4000}).toBe('rgba(0, 0, 0, 0)');
  // Far away the gold platform is a speck: a sign stands on the place.
  await expect(page.locator('#station-site-pin span')).toBeHidden();
  for(let step=0;step<14;step++){await page.mouse.wheel(0,400);await page.waitForTimeout(120);}await page.waitForTimeout(1200);
  await expect(page.locator('#station-site-pin span')).toBeVisible();await expect(page.locator('#station-site-pin span')).toHaveText(/Bahnhof hier|Hier geht es nicht/);
  // Leaving the tool takes sign and tint with it.
  await page.locator('#close-station').click();await expect(page.locator('#station-site-pin span')).toBeHidden();
});

test('a line drawn by hand down the Rhine valley shows its price while drawing and can be adapted to the ground',async({page})=>{
  test.setTimeout(420_000);await start(page,'rhine');await station(page);await station(page);
  const ends=await page.evaluate(()=>{const s=window.__railProbe.snapshot(),at=(st:typeof s.stations[number])=>s.railway.nodes.find(n=>n.id===st.nodeId)!.position;return s.stations.slice(0,2).map(at);});
  await page.locator('#plan').click();await page.locator('#route-ports button').first().click();await page.locator('#frame-route').click();await page.waitForTimeout(1800);
  const screen=(f:number)=>page.evaluate(([a,b,t])=>{const p=window.__railProbe,c={x:a.x+(b.x-a.x)*t,y:a.y,z:a.z+(b.z-a.z)*t};let guess=p.project(c);for(let i=0;i<6&&guess.visible;i++){const hit=p.pick(guess.x,guess.y);if(!hit)break;guess=p.project({x:c.x,y:hit.y,z:c.z});}return guess;},[ends[0]!,ends[1]!,f] as const);
  for(const f of [.3,.6]){const at=await screen(f);await page.mouse.click(at.x,at.y);await page.waitForTimeout(400);}
  const pointer=await screen(.8);await page.mouse.move(pointer.x,pointer.y);
  // While drawing: coloured stretches and a running price that names bridge and tunnel.
  const legend=page.locator('#draw-aid-legend');await expect(legend).toBeVisible();await expect(legend).toContainText(/Bisher grob [\d.]+\sMark/);await expect(legend).toContainText(/Brücke|Tunnel/);
  expect(await page.locator('#draw-aid svg path').count()).toBeGreaterThan(1);
  expect(await page.locator('#draw-aid svg path.bridge, #draw-aid svg path.tunnel').count()).toBeGreaterThan(0);
  await page.locator('#route-ports button').last().click();
  const priced=()=>page.waitForFunction(()=>document.querySelector('#route-choices')!.getAttribute('aria-busy')!=='true'&&document.querySelector<HTMLElement>('#planner')!.dataset.phase==='review'&&/\d/.test(document.querySelector('#quote-cost')!.textContent??''),null,{timeout:150_000});
  await priced();await expect(page.locator('#draw-aid')).toBeHidden();
  const price=async()=>Number((await page.locator('#quote-cost').textContent())!.replace(/\D/g,''));const drawn=await price();
  // Fix round 3: the offer waits for the planner's own price of the adapted line and names it.
  const fit=page.locator('#fit-to-ground');await expect(fit).toBeVisible({timeout:120_000});await expect(page.locator('#fit-to-ground-note')).toContainText(/danach [\d.]+\sMark statt [\d.]+\sMark/);await expect(page.locator('#fit-to-ground-note')).not.toContainText('grob');
  const quoted=Number(await page.locator('#fit-to-ground-box').getAttribute('data-cost'));
  // The sentence that calls the draft dear and the button that mends it stand together over the map.
  await expect(page.locator('#fit-to-ground-why')).toContainText(/machen den Entwurf teuer|macht den Entwurf teuer/);await expect(page.locator('#fit-to-ground-why')).toContainText('An das Gelände anpassen');await expect(page.locator('#route-why')).toBeHidden();
  await expect(page.locator('.route-choice').first().locator('.route-choice-price')).toBeInViewport();
  // While the adapted line is on offer, a loan for the dear draft is not the gold button.
  const loan=page.locator('#ask-bank');if(await loan.isVisible())await expect.poll(()=>loan.evaluate(node=>getComputedStyle(node).backgroundColor),{timeout:4000}).toBe('rgba(0, 0, 0, 0)');
  await expect(page.locator('#quote-valid')).not.toContainText('günstigere Variante');
  await fit.click();await page.waitForTimeout(600);await priced();
  await expect(page.locator('.route-choice').first().locator('strong')).toContainText('An das Gelände angepasst');
  const adapted=await price();expect(adapted).toBeLessThan(drawn*.8);
  // The price named on the offer is the price on the build button, to the last unit.
  expect(Number(await page.locator('#quote-cost').getAttribute('data-cost'))).toBe(quoted);
  await expect(page.locator('#fit-to-ground-note')).toContainText('An das Gelände angepasst');await expect(fit).toBeHidden();
  // The adapted line is not scolded for its bridges; undo brings the drawing and its button back.
  await expect(page.locator('#route-why')).toBeHidden();
  await page.locator('#undo-waypoint').click();await priced();await expect(fit).toBeVisible();expect(await price()).toBe(drawn);
});
