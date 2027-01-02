import {test} from 'node:test';
import assert from 'node:assert/strict';
import {climates} from '../src/content/weather.js';
import {forecast,seasonOutlook,weatherAt} from '../src/simulation/weather.js';
import {hash32,unitHash} from '../src/simulation/event-hash.js';
import {surveyHazard,exposure,hazardLines} from '../src/simulation/hazard.js';
import {Heightfield} from '../src/world/terrain.js';
import {straightCurve} from '../src/rail/station-layout.js';

const norway={seed:140919,campaignId:'norwegian-fjords',daysPerYear:360};
test('weather is a pure function of seed, region and day: asking in any order, any number of times, gives the same day',()=>{
  const forward=Array.from({length:720},(_,day)=>JSON.stringify(weatherAt(norway,day))),backward=Array.from({length:720},(_,index)=>JSON.stringify(weatherAt({...norway},719-index))).reverse();
  assert.deepEqual(backward,forward);
  assert.notEqual(JSON.stringify(Array.from({length:360},(_,day)=>weatherAt({...norway,seed:7},day))),JSON.stringify(Array.from({length:360},(_,day)=>weatherAt(norway,day))));
  assert.notEqual(JSON.stringify(Array.from({length:360},(_,day)=>weatherAt({...norway,campaignId:'middle-rhine'},day))),JSON.stringify(Array.from({length:360},(_,day)=>weatherAt(norway,day))));
});
test('indices stay between 0 and 4, move a step at a time, and at most one spell runs at once',()=>{
  for(const campaignId of Object.keys(climates))for(const daysPerYear of [360,60]) {
    let previous=weatherAt({seed:5,campaignId,daysPerYear},0);
    for(let day=1;day<1440;day++) {
      const weather=weatherAt({seed:5,campaignId,daysPerYear},day);
      for(const value of [weather.wetness,weather.snowpack,weather.dryness])assert.ok(Number.isInteger(value)&&value>=0&&value<=4);
      // In the short calendar a season is fifteen days, so an index may move two steps in a day there.
      const step=daysPerYear===360?1:2;assert.ok(Math.abs(weather.wetness-previous.wetness)<=step&&Math.abs(weather.snowpack-previous.snowpack)<=step&&Math.abs(weather.dryness-previous.dryness)<=step,`${campaignId} ${daysPerYear} day ${day}`);
      if(weather.spell){assert.ok(weather.spell.day>=1&&weather.spell.day<=weather.spell.lengthDays&&weather.spell.lengthDays<=4);if(previous.spell&&weather.spell.day>1)assert.equal(previous.spell.kind,weather.spell.kind);}
      previous=weather;
    }
  }
});
test('the regions have their character: snow in the Norwegian winter and none in August, dry Rhine summers, gales on the Tyne in autumn',()=>{
  const share=(campaignId:string,months:number[],test:(weather:ReturnType<typeof weatherAt>)=>boolean)=>{let hits=0,days=0;for(let seed=1;seed<=20;seed++)for(let day=0;day<360;day++){const weather=weatherAt({seed,campaignId,daysPerYear:360},day);if(!months.includes(weather.month))continue;days++;if(test(weather))hits++;}return hits/days;};
  assert.ok(share('norwegian-fjords',[0,1],weather=>weather.snowpack>=2)>.8);assert.ok(share('norwegian-fjords',[6],weather=>weather.snowpack>0)<.01);assert.equal(share('norwegian-fjords',[7],weather=>weather.snowpack>0),0);
  assert.ok(share('middle-rhine',[6,7],weather=>weather.dryness>=3)>share('middle-rhine',[0,1],weather=>weather.dryness>=3)+.2);
  assert.ok(share('tyne-wear-coast',[9,10,11],weather=>weather.spell?.kind==='gale')>3*share('tyne-wear-coast',[5,6],weather=>weather.spell?.kind==='gale'));
  // The top of an index is not an everyday state: the river is at its highest mark in well under a tenth of all days.
  assert.ok(share('middle-rhine',[0,1,2,3,4,5,6,7,8,9,10,11],weather=>weather.wetness===4)<.08);
});
test('the forecast is the same function read ahead: tomorrow exact, further days one step uncertain, and it never invents or hides a spell',()=>{
  for(let today=0;today<400;today+=7) {
    const ahead=forecast(norway,today,3);assert.equal(ahead.length,3);
    for(const [offset,line] of ahead.entries()) {
      const real=weatherAt(norway,today+offset+1);assert.equal(line.day,today+offset+1);assert.equal(line.spell,real.spell?.kind??null);assert.equal(line.exact,offset===0);
      for(const [band,value] of [[line.wetness,real.wetness],[line.snowpack,real.snowpack],[line.dryness,real.dryness]] as const){assert.ok(band[0]<=value&&value<=band[1]);assert.ok(band[1]-band[0]<=(offset===0?0:2));}
    }
  }
  const outlook=seasonOutlook(norway,0);for(const value of Object.values(outlook))assert.ok([-1,0,1].includes(value));
});
test('the hash gives even numbers in [0, 1) that do not depend on each other across days or channels',()=>{
  let low=0,pairs=0;const n=40_000;for(let day=0;day<n;day++){const u=unitHash(11,day,0);assert.ok(u>=0&&u<1);if(u<.1)low++;if(u<.1&&unitHash(11,day+1,0)<.1)pairs++;}
  assert.ok(Math.abs(low/n-.1)<.01);assert.ok(Math.abs(pairs/n-.01)<.003);
  assert.notEqual(hash32(1,2,3,4),hash32(1,2,4,3));assert.equal(hash32(1,2,3,4),hash32(1,2,3,4));
});

const land=(height:(x:number,z:number)=>number,waterLevelM:number|null,forest:(x:number,z:number)=>number=()=>0)=>{const size=81,spacing=25,heights=new Float64Array(size*size),trees=new Float32Array(size*size);for(let z=0;z<size;z++)for(let x=0;x<size;x++){heights[z*size+x]=height(x*spacing,z*spacing);trees[z*size+x]=forest(x*spacing,z*spacing);}return new Heightfield(size,size,spacing,heights,waterLevelM,{forest:trees});};
test('hazards are measured on the natural ground: forest beside the line, an open cutting, track low above the water, a bank that can burn',()=>{
  const ground=(lengthM:number)=>[{startM:0,endM:lengthM,kind:'ground' as const}];
  // Level line through forest on the western half only.
  const forest=surveyHazard(straightCurve({x:200,y:50,z:500},{x:1200,y:50,z:500}),ground(1000),land(()=>50,null,x=>x<700?1:0),'norwegian-fjords');
  assert.ok(Math.abs(forest.forestM-500)<40,`${forest.forestM}`);assert.equal(forest.openCutM,0);assert.equal(forest.aboveWaterM,null);assert.equal(forest.lowM,0);assert.ok(exposure('forest',forest,'norwegian-fjords')>1);
  // The same line 5 m below open ground at 400 m: a cutting that drifts shut in Norway, too low for drifts on the Rhine.
  const cutting=surveyHazard(straightCurve({x:200,y:400,z:500},{x:1200,y:400,z:500}),ground(1000),land(()=>405,null),'norwegian-fjords');
  assert.ok(cutting.openCutM>950);assert.ok(Math.abs(cutting.cutDepthM-5)<.2);assert.ok(exposure('drift',cutting,'norwegian-fjords')>0);assert.equal(exposure('drift',cutting,'middle-rhine')>0,true);
  assert.equal(exposure('drift',{...cutting,elevationM:100},'norwegian-fjords'),0);
  // Rail 1.2 m above the river: floods on the Rhine (bench 3 m); 4 m above it does not.
  const low=surveyHazard(straightCurve({x:200,y:61.2,z:500},{x:1200,y:61.2,z:500}),ground(1000),land(()=>61,60),'middle-rhine'),high=surveyHazard(straightCurve({x:200,y:64,z:500},{x:1200,y:64,z:500}),ground(1000),land(()=>63,60),'middle-rhine');
  assert.ok(Math.abs(low.aboveWaterM!-1.2)<.05);assert.ok(low.lowM>950);assert.ok(exposure('flood',low,'middle-rhine')>1);assert.equal(high.lowM,0);assert.equal(exposure('flood',high,'middle-rhine'),0);
  // A 2 % grade over grass can be set alight; a bridge span is not counted.
  const climb=surveyHazard(straightCurve({x:200,y:50,z:500},{x:1200,y:70,z:500}),[{startM:0,endM:500,kind:'ground'},{startM:500,endM:1000.2,kind:'bridge'}],land(x=>50+(x-200)*.02,null),'middle-rhine');
  assert.ok(Math.abs(climb.gradePermille-20)<1);assert.ok(Math.abs(climb.fireM-500)<30);assert.ok(Math.abs(climb.groundM-500)<30);
  // The quote names each hazard with the price of avoiding it, worst first.
  const lines=hazardLines([forest,low],'middle-rhine',17_500);assert.deepEqual(lines.map(line=>line.kind).sort(),['flood','forest']);
  const flood=lines.find(line=>line.kind==='flood')!;assert.equal(flood.avoid.measure,'raise');assert.equal(flood.avoid.cost,Math.round(low.lowM*17_500*.25));assert.ok(Math.abs(flood.figure!-1.2)<.05);
  assert.equal(lines.find(line=>line.kind==='forest')!.avoid.cost,Math.round(forest.forestM*17_500*.03));
  assert.deepEqual(hazardLines([high],'middle-rhine',17_500),[]);
});
