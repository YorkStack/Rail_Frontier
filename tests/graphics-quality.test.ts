import test from 'node:test';
import assert from 'node:assert/strict';
import {graphicsPresets,graphicsTechniques,resolveGraphicsQuality,tierAtLeast,tierLevel} from '../src/rendering/graphics-quality.js';
import {graphicsQualityFromQuery,readGraphicsQuality,writeGraphicsQuality} from '../src/ui/preferences.js';
import {resolveAtmosphere,sunOffsetFor} from '../src/rendering/realism/atmosphere.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {norway} from '../src/content/norway.js';

test('graphics presets cover every technique and low keeps the optional techniques off',()=>{
  for(const id of ['low','medium','high'] as const){assert.equal(graphicsPresets[id].preset,id);for(const key of graphicsTechniques)assert.ok(graphicsPresets[id][key]);}
  assert.deepEqual([graphicsPresets.low.groundCover,graphicsPresets.low.reflection,graphicsPresets.low.bloom],['off','off','off']);
  assert.equal(graphicsPresets.low.water,'low');assert.equal(graphicsPresets.high.reflection,'high');
  assert.equal(tierLevel('off'),0);assert.equal(tierLevel('high'),3);assert.equal(tierAtLeast('medium','medium'),true);assert.equal(tierAtLeast('low','medium'),false);
});

test('graphics quality resolves presets, custom objects and invalid input',()=>{
  assert.equal(resolveGraphicsQuality('medium'),graphicsPresets.medium);
  assert.equal(resolveGraphicsQuality({preset:'low',water:'high'}),graphicsPresets.low);
  assert.equal(resolveGraphicsQuality(null),graphicsPresets.high);assert.equal(resolveGraphicsQuality('ultra'),graphicsPresets.high);assert.equal(resolveGraphicsQuality(7,'low'),graphicsPresets.low);
  const custom=resolveGraphicsQuality({preset:'custom',water:'low',bloom:'off',shadows:'sharp'});
  assert.equal(custom.preset,'custom');assert.equal(custom.water,'low');assert.equal(custom.bloom,'off');assert.equal(custom.shadows,'high');
});

test('graphics quality is a device preference with a query override',()=>{
  const values=new Map<string,string>(),storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);}};
  assert.equal(readGraphicsQuality(storage),graphicsPresets.high);assert.equal(readGraphicsQuality(null),graphicsPresets.high);
  assert.equal(writeGraphicsQuality(storage,graphicsPresets.medium),true);assert.equal(readGraphicsQuality(storage),graphicsPresets.medium);
  assert.deepEqual([...values.keys()],['rail-frontier:graphics:v1']);
  values.set('rail-frontier:graphics:v1','{broken');assert.equal(readGraphicsQuality(storage),graphicsPresets.high);
  const blocked={getItem:()=>{throw new Error('blocked');},setItem:()=>{throw new Error('quota');}};
  assert.equal(readGraphicsQuality(blocked),graphicsPresets.high);assert.equal(writeGraphicsQuality(blocked,graphicsPresets.low),false);
  assert.equal(graphicsQualityFromQuery('?gfx=low&world=arizona',graphicsPresets.high),graphicsPresets.low);assert.equal(graphicsQualityFromQuery('?gfx=cinema',graphicsPresets.medium),graphicsPresets.medium);
});

test('a presentation without an atmosphere block keeps the classic sun and colours',()=>{
  const content=campaignContentRegistry.resolve({campaignId:norway.id,campaignVersion:norway.version,world:norway.world}),profile=content.presentation.biome;
  assert.equal(content.presentation.atmosphere,undefined);
  const sun=sunOffsetFor(content.presentation,profile,4);assert.deepEqual([sun.x,sun.y,sun.z],[-4800,10400,5600]);
  const classic=resolveAtmosphere(content.presentation,profile,1);
  assert.equal(classic.sunColor,profile.lighting.sunColor);assert.equal(classic.sunIntensity,profile.lighting.sunIntensity);assert.equal(classic.hazeColor,profile.palette.haze);assert.equal(classic.windowGlow,0);assert.equal(classic.timeOfDay,'day');
  const evening=resolveAtmosphere({...content.presentation,atmosphere:{timeOfDay:'golden-hour',sunAzimuthDeg:90,sunElevationDeg:30,windowGlow:.8}},profile,1),length=Math.hypot(1200,2600,1400);
  assert.ok(Math.abs(evening.sunOffset.x-Math.cos(Math.PI/6)*length)<1e-6);assert.ok(Math.abs(evening.sunOffset.y-length/2)<1e-6);assert.ok(Math.abs(evening.sunOffset.z)<1e-6);assert.equal(evening.windowGlow,.8);
});
