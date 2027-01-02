import { test,expect } from '@playwright/test';
import { mkdirSync,writeFileSync } from 'node:fs';
import type { GameState,Speed,Vec3 } from '../../src/domain/model.js';
import type { AssetReport,RenderStats } from '../../src/rendering/fjord-renderer.js';
declare global {interface Window {__railProbe:{ready:boolean;assets:AssetReport[];snapshot():GameState;adopt(state:GameState):Promise<void>;advanceDays(days:number):number;save():Promise<number>;load():Promise<number>;setSpeed(speed:Speed):void;stats():RenderStats;graphics():RenderStats['realism'];setVisualClock(mode:'wall'|'simulation'):void;setGraphics(quality:unknown):RenderStats['realism']['quality'];settlementPresentation():{era:string;stationAsset:string|null;platforms:string[];streets:string[];stationAssets:string[]};settlementAccess():import('../../src/world/settlement-access.js').SettlementAccess;stationAccessPreview():import('../../src/application/station-access-preview.js').StationAccessPreview|null;setStress(enabled:boolean):void;focusTrain():void;focus(position:Vec3):void;vehicleInspection(view:'front'|'left'|'right'|'roof',assetId?:string):void;regional():void;cameraPreset(id:string):void;cameraSweep(progress:number):void;setTerrainBlockout(enabled:boolean):void;project(position:Vec3):{x:number;y:number;visible:boolean};resetMetrics():void;metrics():RenderStats&{frames:number[];renderMs:number[];tickMs:number[];userAgent:string;viewport:number[];dpr:number};planning():{requests:number;accepted:number;discarded:number;cancelled:number;pending:boolean};pick(x:number,y:number):Vec3|null;lookFrom(target:Vec3,offset:Vec3):void;events:{force(type:import('../../src/domain/events.js').EventTypeId,leadDays?:number):string|null;difficulty(value:import('../../src/domain/events.js').Difficulty):void;wearTrain(condition:number,trainId?:string):void;wearTrack(condition:number):void;cash(amount:number):void;clear():void;render():{calls:number;triangles:number;signs:number;tinted:number;sheds:number};budget:{calls:number;triangles:number};open(id:string):void;worksAt(stationId:string):Vec3|null};dispose():void}}}

test('runtime asset, camera, alignment, pause and durable save validation',async({page})=>{
  const errors:string[]=[],models:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});page.on('request',request=>{if(request.url().includes('/models/'))models.push(request.url());});
  await page.goto('/?skip-menu=1&study-corridors=1');await page.waitForFunction(()=>window.__railProbe?.ready);
  const assets=await page.evaluate(()=>window.__railProbe.assets);expect(assets).toHaveLength(274);expect(assets.find(asset=>asset.name==='nord-2-6-0'&&asset.lod===0)?.triangles).toBe(6802);expect(assets.find(asset=>asset.name==='nord-2-6-0'&&asset.lod===1)?.triangles).toBe(1452);expect(new Set(assets.map(asset=>asset.name)).size).toBe(137);expect(assets.every(asset=>asset.normalsFinite)).toBe(true);expect(models).toHaveLength(274);expect(models.every(url=>/\/models\/(norway|rhine|site|street|works|yard)\//.test(url))).toBe(true);
  const production=await page.evaluate(()=>({world:window.__railProbe.snapshot().world,trains:window.__railProbe.snapshot().trains,stats:window.__railProbe.stats()}));expect(production.world.widthM).toBe(16000);expect(production.world.depthM).toBe(16000);expect(production.trains[0]!.vehicleIds).toHaveLength(2);expect(production.stats.trees).toBe(28000);
  expect(await page.evaluate(()=>window.__railProbe.stats().terrainErrorM)).toBeLessThan(.001);
  await page.waitForFunction(()=>window.__railProbe.snapshot().tick>10);
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  const saved=await page.evaluate(()=>window.__railProbe.snapshot());
  await page.getByRole('button',{name:'Save game',exact:true}).click();await expect(page.getByRole('status')).toContainText('Study saved');
  await page.getByRole('button',{name:'8×',exact:true}).click();await page.waitForFunction(tick=>window.__railProbe.snapshot().tick>tick+50,saved.tick);
  await page.reload();await page.waitForFunction(()=>window.__railProbe?.ready);await page.getByRole('button',{name:'Pause',exact:true}).click();/* The top bar no longer has a load button; the same quick-save is read back through the probe. */await page.evaluate(()=>window.__railProbe.load());
  expect(await page.evaluate(()=>window.__railProbe.snapshot())).toEqual(saved);
  await page.getByRole('button',{name:'Build tracks'}).click();await expect(page.getByRole('region',{name:'Alignment study'})).toBeVisible();
  /* Loading a company returns the planner to free drawing; choose the study corridor again. */await page.getByLabel('Corridor').selectOption('bridge');
  // The fjord corridor crosses open water. Rails keep two metres above the surface: five metres below it the survey refuses and says why, and nothing can be built.
  await page.getByLabel('Track elevation').fill('-5');await expect(page.locator('#quote-valid')).toHaveText('Rail lacks 2 m water clearance');await expect(page.locator('#quote-valid')).toHaveClass(/invalid/);await expect(page.locator('#commit-track')).toBeDisabled();
  // Fifteen metres up the same corridor is a feasible bridge.
  await page.getByLabel('Track elevation').fill('15');await expect(page.locator('#quote-valid')).toContainText('Feasible');await expect(page.locator('#quote-valid')).not.toHaveClass(/invalid/);await expect(page.locator('#quote-kind')).toContainText(/bridge/i);
  // The mountain corridor at its surveyed height is a feasible tunnel.
  await page.getByLabel('Corridor').selectOption('tunnel');await expect(page.locator('#quote-kind')).toContainText('tunnel');await expect(page.locator('#quote-valid')).toContainText('Feasible');
  mkdirSync('artifacts/evidence',{recursive:true});await page.screenshot({path:'artifacts/evidence/tunnel-waterfall.png'});
  await page.getByRole('button',{name:'Close alignment study'}).click();
  await page.getByRole('button',{name:'Follow train'}).click();await page.waitForFunction(()=>window.__railProbe.stats().lod===0);
  mkdirSync('artifacts/evidence',{recursive:true});await page.screenshot({path:'artifacts/evidence/train-close.png'});
  await page.getByRole('button',{name:'Overview'}).click();await page.waitForFunction(()=>window.__railProbe.stats().lod===1);
  await page.screenshot({path:'artifacts/evidence/norway-desktop.png'});
  /* Stations have no map label of their own any more; the settlement list brings the camera to Sundvik and its station. */await page.getByRole('navigation',{name:'Focus a settlement'}).getByRole('button',{name:'Sundvik'}).click();await page.waitForTimeout(600);await page.screenshot({path:'artifacts/evidence/station-close.png'});
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'artifacts/evidence/norway-mobile.png'});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'1×',exact:true}).click();await page.waitForFunction(tick=>window.__railProbe.snapshot().tick>tick+10,saved.tick);
  expect(errors).toEqual([]);
});

test('scaled scene records honest frame metrics and releases replaced resources',async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/?skip-menu=1&study-corridors=1');await page.waitForFunction(()=>window.__railProbe?.ready);await page.waitForFunction(()=>window.__railProbe.metrics().frames.length>120);
  const initial=await page.evaluate(()=>window.__railProbe.metrics());
  await page.evaluate(()=>{window.__railProbe.setSpeed(8);window.__railProbe.setStress(true);});
  await page.waitForFunction(()=>window.__railProbe.metrics().frames.length>=300,{},{timeout:45000});
  const stress=await page.evaluate(()=>window.__railProbe.metrics());expect(stress.trees).toBe(20000);expect(stress.buildings).toBe(2000);expect(stress.trains).toBe(100);
  await page.screenshot({path:'artifacts/evidence/norway-stress.png'});
  await page.evaluate(()=>window.__railProbe.setStress(false));await page.waitForFunction(()=>window.__railProbe.metrics().frames.length>=20);
  const restored=await page.evaluate(()=>window.__railProbe.stats());expect(restored.geometries).toBeLessThanOrEqual(initial.geometries+25);/* The first stress run creates two textures that stay for the session; the repeat below is the leak check. */expect(restored.textures).toBeLessThanOrEqual(initial.textures+2);
  await page.evaluate(()=>window.__railProbe.setStress(true));await page.waitForFunction(()=>window.__railProbe.metrics().frames.length>=20);await page.evaluate(()=>window.__railProbe.setStress(false));await page.waitForFunction(()=>window.__railProbe.metrics().frames.length>=20);const restoredAgain=await page.evaluate(()=>window.__railProbe.stats());expect(restoredAgain.geometries).toBe(restored.geometries);expect(restoredAgain.textures).toBe(restored.textures);
  await page.evaluate(()=>window.__railProbe.dispose());const disposed=await page.evaluate(()=>window.__railProbe.stats());expect(disposed.geometries).toBe(0);expect(disposed.contextLost).toBe(true);
  const summarize=(values:number[])=>{const sorted=[...values].sort((a,b)=>a-b);return {p50:sorted[Math.floor(sorted.length*.5)],p95:sorted[Math.floor(sorted.length*.95)],samples:sorted.length};};
  mkdirSync('artifacts/evidence',{recursive:true});writeFileSync('artifacts/evidence/browser-benchmark.json',JSON.stringify({date:new Date().toISOString(),environment:{userAgent:stress.userAgent,viewport:stress.viewport,dpr:stress.dpr},normal:{frameMs:summarize(initial.frames),renderSubmitMs:summarize(initial.renderMs),tickBatchMs:summarize(initial.tickMs),calls:initial.calls,triangles:initial.triangles},stress:{frameMs:summarize(stress.frames),renderSubmitMs:summarize(stress.renderMs),tickBatchMs:summarize(stress.tickMs),calls:stress.calls,triangles:stress.triangles,trees:stress.trees,buildings:stress.buildings,trains:stress.trains},restored,errors},null,2));expect(errors).toEqual([]);
});
