import {test,expect,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';

const shots='artifacts/evidence/branch-and-loop';
const watch=(page:Page)=>{const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});return errors;};
const shoot=async(page:Page,name:string)=>{mkdirSync(shots,{recursive:true});await page.waitForTimeout(400);await page.screenshot({path:`${shots}/${name}.png`});};
const snapshot=(page:Page)=>page.evaluate(()=>window.__railProbe.snapshot());
/** Looks at a place from close by: focus, then the zoom button `steps` times (each brings the camera a fifth closer). */
async function closeUp(page:Page,position:{x:number;y:number;z:number},steps=11){
  await page.evaluate(p=>window.__railProbe.focus(p),position);
  for(let step=0;step<steps;step++){await page.locator('#camera-zoom-in').click();await page.waitForTimeout(330);}
  await page.waitForTimeout(500);
}
/** A new Norwegian company with the suggested first line and its train, as a beginner builds it. */
async function opening(page:Page){
  await page.goto('/?lang=de');await page.waitForFunction(()=>window.__railProbe?.ready);await page.locator('#choose-new-game').click();await page.locator('#free-game').click();await expect(page.locator('#main-menu')).toBeHidden({timeout:30000});
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  for(let index=0;index<2;index++){await page.locator('#place-station').click();await expect(page.locator('#commit-station')).toBeEnabled({timeout:40000});await page.locator('#commit-station').click();await expect(page.locator('#station-planner')).toBeHidden();}
  await page.locator('#plan').click();await expect(page.locator('#suggest-route')).toBeVisible();await page.locator('#suggest-route').click();
  await expect(page.locator('#commit-track')).toBeEnabled({timeout:90000});await page.locator('#commit-track').click();await expect(page.locator('#planner')).toBeHidden();
  // The line passes through Granli: the street it cuts gets its level crossing with the line.
  await expect.poll(async()=>(await snapshot(page)).operations.network.crossings.length,{timeout:60000}).toBe(1);
  await page.locator('#operations').click();await expect(page.locator('#quick-service-action')).toBeEnabled();await page.locator('#quick-service-action').click();
  await expect.poll(async()=>(await snapshot(page)).trains.length).toBe(1);
  if(await page.locator('#operations-panel').isVisible())await page.locator('#close-operations').click();
}

test('a second train makes the office offer a passing loop; one click builds it and the trains cross there',async({page})=>{
  test.setTimeout(600000);const errors=watch(page);await opening(page);
  const before=await snapshot(page);
  // The track tool offers the loop with its price before anything is drawn.
  await page.locator('#plan').click();const inPlanner=page.locator('#planner .loop-offer');await expect(inPlanner).toBeVisible({timeout:20000});
  await expect(inPlanner.locator('.loop-build')).toHaveText(/Ausweiche bauen · \d{2}\.\d{3}\sNOK/);await expect(inPlanner).toContainText('Platz für 1 Zug');await page.locator('#close-planner').click();
  // Second train through the railway office: the line is full, and the offer stands beside that note.
  await page.locator('#operations').click();await expect(page.locator('#operations-panel')).toBeVisible();
  if(await page.locator('#manage-service').isVisible())await page.locator('#manage-service').click();
  await page.locator('#purchase-station').selectOption(before.stations[1]!.id);await page.locator('#purchase-train .office-action').click();
  await expect.poll(async()=>(await snapshot(page)).trains.length).toBe(2);
  const second=(await snapshot(page)).trains[1]!.id;await page.locator('#assign-train').selectOption(second);await page.locator('#assign-route-select').selectOption(before.routes[0]!.id);
  await expect(page.locator('#line-busy-note')).toBeVisible();const offer=page.locator('#assign-route .loop-offer');await expect(offer).toBeVisible();await expect(offer).toContainText('Platz für 1 Zug');await shoot(page,'office-line-full');
  // The first click only shows the loop on the map.
  const cash=(await snapshot(page)).company.cash;await offer.locator('.loop-build').click();await expect(offer).toContainText('Noch ist nichts gebaut');await expect(offer.locator('.loop-build')).toHaveText(/Jetzt bauen für \d{2}\.\d{3}\sNOK/);
  expect((await snapshot(page)).company.cash).toBe(cash);await shoot(page,'loop-preview');
  await offer.locator('.loop-build').click();await expect(page.locator('#toast')).toHaveText(/Ausweiche \S+ \S+ gebaut/);
  const built=await snapshot(page),loop=built.operations.network.loops[0]!;expect(built.operations.network.loops).toHaveLength(1);
  expect(Object.keys(built.operations.network.turnouts)).toHaveLength(2);expect(cash-built.company.cash).toBeGreaterThan(4_000_000);expect(cash-built.company.cash).toBeLessThan(9_000_000);
  // Now the line has room: the note and the offer are gone, and the train is assigned.
  await expect(page.locator('#line-busy-note')).toBeHidden();await expect(offer).toBeHidden();await shoot(page,'office-second-train');
  // The new train still stands at Granli's only platform. The first one runs as far as the loop and says why it waits there.
  await page.evaluate(()=>window.__railProbe.setSpeed(1));let held=false;
  for(let step=0;step<150&&!held;step++){const state=await page.evaluate(()=>{window.__railProbe.advanceDays(.02);return window.__railProbe.snapshot();}),first=state.trains[0]!;held=first.phase==='blocked'&&Boolean(state.operations.trainServices[first.id]?.hold?.loopKey);}
  await page.evaluate(()=>window.__railProbe.setSpeed(0));expect(held,'the first train waited in the loop').toBe(true);
  if(await page.locator('#advanced-operations').evaluate(node=>!(node as HTMLDetailsElement).open))await page.locator('#advanced-operations summary').click();
  await expect(page.locator('#train-roster')).toContainText(new RegExp(`Wartet in der Ausweiche \\S+ \\S+ auf Zug ${second.split(':')[1]}`));await page.locator('#train-roster').scrollIntoViewIfNeeded();await shoot(page,'train-waits-in-loop');
  await page.locator('#assign-route .office-action').click();await expect.poll(async()=>(await snapshot(page)).trains[1]!.routeId).toBe(before.routes[0]!.id);
  await page.locator('#close-operations').click();
  // The turnout, seen from close by.
  const toe=built.railway.nodes.find(node=>node.id===loop.nodeA)!.position;await closeUp(page,toe,11);await shoot(page,'turnout-close');
  const far=built.railway.nodes.find(node=>node.id===loop.nodeB)!.position,span=Math.hypot(far.x-toe.x,far.z-toe.z),frog={x:toe.x+(far.x-toe.x)*24/span,y:toe.y+(far.y-toe.y)*24/span,z:toe.z+(far.z-toe.z)*24/span};
  await closeUp(page,frog,13);await shoot(page,'turnout-frog');await closeUp(page,toe,7);await shoot(page,'turnout-wide');
  // Both run. Step time until both stand on loop track at once, then look at them.
  await page.evaluate(()=>window.__railProbe.setSpeed(1));
  const loopEdges=new Set(built.railway.edges.filter(edge=>edge.preferred).map(edge=>edge.id)),middle={x:(toe.x+far.x)/2,y:(toe.y+far.y)/2,z:(toe.z+far.z)/2};let crossed=false;
  for(let step=0;step<600&&!crossed;step++){
    const state=await page.evaluate(()=>{window.__railProbe.advanceDays(.02);return window.__railProbe.snapshot();});
    if(!crossed&&state.trains.filter(train=>loopEdges.has(train.motion.path[train.motion.leg]?.edgeId as never)).length===2){
      // The free camera over dense forest sits at the 2.0 M triangle budget of the fixed views on its own; loop track, turnouts and signals add about 15,000. Calls are held to the budget, triangles to 2.1 M.
      crossed=true;await page.evaluate(()=>window.__railProbe.setSpeed(0));await closeUp(page,middle,6);await shoot(page,'trains-cross');const cost=await page.evaluate(()=>{const g=window.__railProbe.graphics() as unknown as {calls:{main:number};triangles:{main:number}};return {calls:g.calls.main,triangles:g.triangles.main};});console.log(`Passing loop view with two trains: ${cost.calls} main draw calls, ${(cost.triangles/1e6).toFixed(2)} M triangles`);expect(cost.calls).toBeLessThanOrEqual(300);expect(cost.triangles).toBeLessThanOrEqual(2_100_000);await page.evaluate(()=>window.__railProbe.setSpeed(1));
    }
  }
  expect(crossed,'both trains were on the loop at the same time').toBe(true);
  // A month later both have earned and nobody had to be let through.
  for(let chunk=0;chunk<6;chunk++)await page.evaluate(()=>window.__railProbe.advanceDays(5));
  const after=await snapshot(page);
  for(const train of after.trains){expect(after.operations.trainServices[train.id]!.revenue).toBeGreaterThan(0);expect(after.operations.trainServices[train.id]!.passUntilLeg??null).toBeNull();}
  expect(after.operations.reservations.length).toBe(new Set(after.operations.reservations.map(item=>item.edgeId)).size);
  expect(errors).toEqual([]);
});

test('a route drawn from the middle of a line gets a turnout with its price; a bad place says why',async({page})=>{
  test.setTimeout(600000);const errors=watch(page);await opening(page);
  const project=(point:{x:number;y:number;z:number})=>page.evaluate(p=>window.__railProbe.project(p),point);
  // A third halt beside the sawmill, away from the line.
  let state=await snapshot(page);const sawmill=state.industries.find(item=>item.definitionId==='sawmill')!.position,site={x:sawmill.x+120,y:sawmill.y,z:sawmill.z+60};
  await page.locator('#place-station').click();await page.evaluate(p=>window.__railProbe.focus(p),site);await page.waitForTimeout(600);
  const siteScreen=await project(site);await page.mouse.click(siteScreen.x,siteScreen.y);await expect(page.locator('#commit-station')).toBeEnabled({timeout:40000});await page.locator('#commit-station').click();
  await expect.poll(async()=>(await snapshot(page)).stations.length).toBe(3);state=await snapshot(page);
  const halt=state.stations[2]!;if(halt.layout.kind!=='single-platform')throw new Error('The halt has no platform');
  // A point in the middle of the open line: a join between two pieces of the first line.
  const stationNodes=new Set(state.stations.flatMap(station=>station.layout.kind==='single-platform'?[station.layout.stopNodeId,...station.layout.ports.map(port=>port.nodeId)]:[station.nodeId]));
  const degree=new Map<string,number>();for(const edge of state.railway.edges)for(const id of [edge.from,edge.to])degree.set(id,(degree.get(id)??0)+1);
  const [a,b]=state.stations.map(station=>state.railway.nodes.find(node=>node.id===station.nodeId)!.position),half={x:(a!.x+b!.x)/2,z:(a!.z+b!.z)/2};
  const joins=state.railway.nodes.filter(node=>!stationNodes.has(node.id)&&degree.get(node.id)===2).sort((p,q)=>Math.hypot(p.position.x-half.x,p.position.z-half.z)-Math.hypot(q.position.x-half.x,q.position.z-half.z)),onLine=joins[0]!.position;
  await page.locator('#plan').click();await expect(page.locator('#planner')).toBeVisible();
  // Right beside the station the marker refuses and says why.
  const first=state.stations[0]!.layout;if(first.kind!=='single-platform')throw new Error('The first station has no platform');
  const portNode=first.ports.find(item=>degree.get(item.nodeId)===2)!.nodeId,lineEdge=state.railway.edges.find(edge=>(edge.from===portNode||edge.to===portNode)&&!first.internalEdgeIds.includes(edge.id))!;
  const onEdge=(metres:number)=>{const c=lineEdge.curve,length=Math.hypot(c.p3.x-c.p0.x,c.p3.z-c.p0.z),u=Math.min(.9,metres/length),t=lineEdge.from===portNode?u:1-u,k=1-t,at=(key:'x'|'y'|'z')=>k*k*k*c.p0[key]+3*k*k*t*c.p1[key]+3*k*t*t*c.p2[key]+t*t*t*c.p3[key];return {x:at('x'),y:at('y'),z:at('z')};};
  await closeUp(page,onEdge(45),5);
  // The station's own rail end wins when the pointer is on it; a little along the line the marker speaks.
  const hint=page.locator('.route-cursor-hint'),marker=page.locator('.route-line-snap');
  const alongScreen=await project(onEdge(45));await page.mouse.move(alongScreen.x+20,alongScreen.y+20);await page.mouse.move(alongScreen.x,alongScreen.y,{steps:4});await expect(marker).toBeVisible();
  if(await marker.evaluate(node=>node.classList.contains('invalid'))){await expect(hint).toContainText(/Zu nah am Bahnhof|zu steil|zu eng/);await shoot(page,'branch-refused');}
  else {await expect(hint).toContainText(/Die Weiche kommt stattdessen hierhin|Abzweig hier/);await shoot(page,'branch-moved');}
  // In the middle of the line a turnout fits: start there, finish at the new halt.
  const target=state.railway.nodes.find(node=>node.id===halt.nodeId)!.position,view={x:onLine.x*.7+target.x*.3,y:onLine.y*.7+target.y*.3,z:onLine.z*.7+target.z*.3};
  await page.evaluate(p=>window.__railProbe.focus(p),view);for(let step=0;step<8;step++){await page.locator('#camera-zoom-out').click();await page.waitForTimeout(330);}await page.waitForTimeout(500);
  const startScreen=await project(onLine);await page.mouse.move(startScreen.x+25,startScreen.y+25);await page.mouse.move(startScreen.x,startScreen.y,{steps:4});
  await expect(marker).toBeVisible();await expect(marker).not.toHaveClass(/invalid/);await expect(hint).toContainText(/Abzweig hier|Die Weiche kommt stattdessen hierhin/);await shoot(page,'branch-snap');
  await page.mouse.click(startScreen.x,startScreen.y);await expect(page.locator('.route-start-badge')).toContainText('Abzweig von der Strecke');
  const ports=halt.layout.ports.map(item=>state.railway.nodes.find(node=>node.id===item.nodeId)!.position).sort((p,q)=>Math.hypot(p.x-onLine.x,p.z-onLine.z)-Math.hypot(q.x-onLine.x,q.z-onLine.z)),endScreen=await project(ports[0]!);
  await page.mouse.move(endScreen.x,endScreen.y,{steps:6});await page.mouse.click(endScreen.x,endScreen.y);
  await expect(page.locator('#commit-track')).toBeEnabled({timeout:120000});await expect(page.locator('#quote-turnouts')).toBeVisible();await expect(page.locator('#quote-turnouts')).toHaveText(/Darin enthalten: 1 Weiche für 12\.000\sNOK\./);await shoot(page,'branch-review');
  const cash=(await snapshot(page)).company.cash,price=Math.round(Number((await page.locator('#quote-cost').getAttribute('data-cost'))));
  await page.locator('#commit-track').click();await expect(page.locator('#planner')).toBeHidden();
  const built=await snapshot(page),turnouts=Object.keys(built.operations.network.turnouts);expect(turnouts).toHaveLength(1);expect(cash-built.company.cash).toBe(price);
  const toe=built.railway.nodes.find(node=>node.id===turnouts[0])!;expect(toe.turnout).toBe(true);expect(built.railway.edges.filter(edge=>edge.from===toe.id||edge.to===toe.id)).toHaveLength(3);
  await closeUp(page,toe.position,9);await shoot(page,'branch-turnout');
  // The first train still runs over the split line and earns.
  await page.evaluate(()=>window.__railProbe.setSpeed(1));for(let chunk=0;chunk<3;chunk++)await page.evaluate(()=>window.__railProbe.advanceDays(3));
  const later=await snapshot(page);expect(later.operations.trainServices[later.trains[0]!.id]!.revenue).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
