import {test,expect} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';

test('Arizona V2 terrain study renders its geology and authored architecture inside the composition budget',async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',event=>{if(event.type()==='error'||event.type()==='warning')errors.push(event.text());});
  await page.goto('/?skip-menu=1&world=arizona');await page.waitForFunction(()=>window.__railProbe?.ready);await page.evaluate(()=>window.__railProbe.setSpeed(0));
  await expect(page.getByRole('complementary',{name:'Arizona terrain study controls'})).toBeVisible();await expect(page.getByText('This is a scenery preview.')).toBeVisible();
  const study=await page.evaluate(()=>({state:window.__railProbe.snapshot(),assets:window.__railProbe.assets,stats:window.__railProbe.stats()}));
  expect(study.state.campaignId).toBe('arizona-terrain-study');expect(study.state.campaignVersion).toBe(2);expect(study.state.world.generatorVersion).toBe(2);expect(study.state.world.widthM).toBe(24000);expect(study.state.world.depthM).toBe(24000);// Two LODs per asset type; the pack has grown beyond the first ten architecture types.
  const assetTypes=new Set(study.assets.map(asset=>asset.name)).size;expect(assetTypes).toBeGreaterThanOrEqual(10);expect(study.assets).toHaveLength(assetTypes*2);expect(study.assets.every(asset=>asset.normalsFinite)).toBe(true);expect(study.stats.trees).toBeGreaterThan(3000);expect(study.stats.detailedTrees+study.stats.simplifiedTrees).toBeGreaterThan(3000);expect(study.stats.buildings).toBeGreaterThanOrEqual(180);expect(study.stats.triangles).toBeLessThan(2_000_000);expect(study.stats.realism.calls.shadowAndMain).toBeLessThan(220);expect(study.stats.realism.calls.post).toBeLessThanOrEqual(20);expect(study.stats.terrainErrorM).toBeLessThan(.001);
  mkdirSync('artifacts/evidence/gfx-r07',{recursive:true});writeFileSync('artifacts/evidence/gfx-r07/metrics.json',JSON.stringify(study,null,2));
  await page.screenshot({path:'artifacts/evidence/gfx-r07/arizona-entry.png'});
  for(const preset of ['regional','canyon','escarpment','wash','settlement','street','house-close','vegetation','industry','train']){await page.evaluate(id=>window.__railProbe.cameraPreset(id),preset);await page.waitForTimeout(220);await page.locator('#world').screenshot({path:`artifacts/evidence/gfx-r07/arizona-${preset}.png`});}await page.evaluate(()=>window.__railProbe.cameraPreset('vegetation'));await page.waitForTimeout(220);const close=await page.evaluate(()=>window.__railProbe.stats());expect(close.detailedTrees).toBeGreaterThan(0);expect(close.detailedTrees+close.simplifiedTrees).toBeGreaterThan(3000);
  expect(errors).toEqual([]);
});
