/** The fixed views every frame-time measurement uses: the eleven review cameras of Norway and
 * Arizona and six views of what was added since (a grown town, a two-track station, a passing
 * loop, a level crossing, the Tyne colliery, the Rhine steelworks). Shared by
 * tools/capture-realism.ts, tools/perf/attribute-gpu.ts and graphics-frame-time.spec.ts.
 * No imports from the game: tools and specs both load this file. */
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import type {Page} from '@playwright/test';

type Vec={x:number;y:number;z:number};
export interface PerfView {
  id:string;
  /** Appended to `/?skip-menu=1&visual-clock=sim&gfx=<tier>`. Views with the same query share a page, in list order. */
  query:string;
  /** Brings the paused page to the view. May change the game state: such views come last for their query. */
  prepare(page:Page):Promise<void>;
}

interface SceneFile {states:Record<string,unknown>;views:Record<string,{state:string;target:Vec;offset:Vec}>}
let sceneFile:SceneFile|null=null;
const scenes=():SceneFile=>sceneFile??=JSON.parse(readFileSync(fileURLToPath(new URL('../fixtures/perf-scenes.json',import.meta.url)),'utf8')) as SceneFile;
const run=(page:Page,script:string):Promise<unknown>=>page.evaluate(script);
const preset=(id:string,query:string,camera:string):PerfView=>({id,query,prepare:async page=>{await run(page,camera==='@train'?'window.__railProbe.focusTrain()':`window.__railProbe.cameraPreset(${JSON.stringify(camera)})`);}});
/** A railway scene recorded by tools/perf/make-scenes.ts. The page adopts the state once per state id. */
const recorded=(id:string,key:string):PerfView=>({id,query:'',prepare:async page=>{
  const view=scenes().views[key]!,adopted=await run(page,'window.__perfSceneState??null');
  if(adopted!==view.state){await page.evaluate(async state=>{await (window as unknown as {__railProbe:{adopt(state:unknown):Promise<void>}}).__railProbe.adopt(state);},scenes().states[view.state]);await run(page,`window.__perfSceneState=${JSON.stringify(view.state)};window.__railProbe.setSpeed(0)`);}
  await run(page,`window.__railProbe.lookFrom(${JSON.stringify(view.target)},${JSON.stringify(view.offset)})`);
}});
/** Looks at the first industry of one kind from close by. */
const works=(id:string,query:string,definition:string,offset:Vec):PerfView=>({id,query,prepare:async page=>{
  await run(page,`(()=>{const probe=window.__railProbe,industry=probe.snapshot().industries.find(item=>item.definitionId===${JSON.stringify(definition)});if(!industry)throw new Error('No ${definition} in this region');probe.lookFrom(industry.position,${JSON.stringify(offset)});})()`);
}});

export const perfViews:readonly PerfView[]=[
  preset('norway-entry','','entry'),preset('norway-settlement','','village'),preset('norway-landmark','','waterfall'),preset('norway-regional','','regional'),preset('norway-train','','@train'),preset('norway-shore','','shore'),
  // Sundvik after 1,500 days of supplied growth, seen from the shore camera. Changes the towns of the page.
  {id:'norway-sundvik-grown',query:'',prepare:async page=>{await run(page,`window.__railProbe.townFastForward(1500);window.__railProbe.cameraPreset('shore')`);}},
  recorded('norway-two-track-station','two-track-station'),recorded('norway-level-crossing','level-crossing'),recorded('norway-passing-loop','passing-loop'),
  preset('arizona-entry','&world=arizona','entry'),preset('arizona-settlement','&world=arizona','settlement'),preset('arizona-landmark','&world=arizona','canyon'),preset('arizona-regional','&world=arizona','regional'),preset('arizona-train','&world=arizona','train'),
  works('tyne-colliery','&world=tyne','coal-mine',{x:105,y:72,z:124}),works('rhine-steelworks','&world=rhine','steelworks',{x:105,y:72,z:124})
];
/** Views grouped by page query, in list order. */
export function perfViewsByQuery(only?:ReadonlySet<string>|null):Map<string,PerfView[]> {
  const groups=new Map<string,PerfView[]>();for(const view of perfViews){if(only&&!only.has(view.id))continue;const group=groups.get(view.query)??[];group.push(view);groups.set(view.query,group);}return groups;
}
export const percentile=(values:readonly number[],fraction:number):number=>[...values].sort((a,b)=>a-b)[Math.min(values.length-1,Math.floor(values.length*fraction))]??0;
