/** The CI form of the event proof (`docs/studio/events/SELECTION.md` 5): 40 seeds, three company sizes, 20 operating years,
 * the absent and the prudent bot, director only. The release form is `tools/event-careers.ts 200 50 all --write`. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyDirector} from '../src/domain/events.js';
import {stepDirector,type RiskCandidate,type RiskSnapshot} from '../src/simulation/director.js';
import {unitHash} from '../src/simulation/event-hash.js';
import {careers} from '../tools/event-careers.js';
import {runCareer} from '../tools/events/career-model.js';
import {autocorrelation,gapVariation,pileOns,runChecks,worstWindows} from '../tools/events/checks.js';

const normal=careers(40,20,'normal');
const checks=new Map(runChecks(normal).map(check=>[check.id,check]));
const passes=(id:string)=>{const check=checks.get(id)!;assert.ok(check.pass,`${id}: ${check.value}\n${check.what}`);};

test('P1: gaps between struck events vary like chance, not like a timetable (coefficient of variation 0.75 to 1.35 per company size)',()=>{
  passes('P1');
  for(const size of ['small','medium','large'] as const){const {cv,gaps}=gapVariation(normal.filter(career=>career.options.size===size));assert.ok(gaps>100,`${size}: only ${gaps} gaps`);assert.ok(cv>=.75&&cv<=1.35,`${size}: ${cv}`);}
});
test('P2: no beat in the monthly counts (autocorrelation within ±0.12 at lags 1 to 36, all categories pooled)',()=>{
  passes('P2');
  const lags=autocorrelation(normal);assert.equal(lags.length,36);for(const [index,value] of lags.entries())assert.ok(Math.abs(value)<=.12,`lag ${index+1}: ${value}`);
  // Nature alone may follow the seasons up to 0.25 at the lag of a year. Machine events alone stay within ±0.10 from lag 4:
  // SELECTION.md 4.5 keeps two machine incidents 90 days apart, which by itself empties the three months after one, so
  // the first three lags are negative by rule and are only held to the pooled bound of the ten checks.
  const nature=autocorrelation(normal,event=>event.category==='nature'),machine=autocorrelation(normal,event=>event.category==='machine');
  for(const [index,value] of nature.entries())assert.ok(Math.abs(value)<=(index===11?.25:.12),`nature lag ${index+1}: ${value}`);
  for(const [index,value] of machine.entries())assert.ok(index<3?value<=.1&&value>=-.2:Math.abs(value)<=.1,`machine lag ${index+1}: ${value}`);
});
test('P5: the trouble budget is a ceiling, not a clock (it vetoes at most 20 % of rolls)',()=>passes('P5'));
test('P8 and P7: every struck event was warned at the lead of its class, at a site whose badge had stood for 30 days',()=>{
  passes('P8');
  const struck=normal.flatMap(career=>career.events.filter(event=>event.struck));
  assert.ok(struck.length>2_000);assert.ok(struck.every(event=>event.onsetDay-event.warnedDay>=event.leadRequired&&event.badgeDays>=30));
  assert.ok(struck.filter(event=>event.class>=2).every(event=>event.onsetDay-event.warnedDay>=3));
});
test('P9: responses differ by 30 % of the impact, and no response is the right one more than 70 % of the time',()=>passes('P9'));
test('P11: nothing during grace, the first event is minor and warned five days ahead, nothing serious in the first year',()=>{
  passes('P11');
  for(const career of normal){assert.ok(career.graceEndedDay!==null&&career.graceEndedDay>=180);const first=[...career.events].sort((a,b)=>a.warnedDay-b.warnedDay)[0];if(first){assert.equal(first.class,1);assert.ok(first.warnedDay>=career.graceEndedDay);assert.ok(first.onsetDay-first.warnedDay>=5);}}
});
test('P12: no pile-on in any career: never three in 60 days, never two serious within 45, never two within 5, never three running',()=>{
  passes('P12');assert.deepEqual(normal.flatMap(pileOns),[]);
});
test('P13: the worst 30 days stay inside the stage limit with boiler duties counted, and the worst year under 12 % of a year\'s profit at the 95th percentile',()=>{
  passes('P13');
  for(const career of normal){const worst=worstWindows(career);assert.ok(worst.over30<=1e-6,`${career.options.size} ${career.options.seed}: ${worst.days30}`);}
});
test('P18: a section that carries over 60 % of the revenue is never without any service for more than 3 days',()=>passes('P18'));
test('P14, wave-1 ceiling: no type supplies more than 30 % of the struck events',()=>{
  const struck=normal.flatMap(career=>career.events.filter(event=>event.struck));
  for(const type of ['tree','snowdrift','flood','grassfire','failed','brokenrail'] as const){const share=struck.filter(event=>event.type===type).length/struck.length;assert.ok(share>.02&&share<=.3,`${type}: ${share}`);}
});
test('P15: the same seed gives the same career, and saving and loading at any point changes nothing',()=>{
  for(const size of ['small','medium','large'] as const)for(const bot of ['absent','prudent'] as const) {
    const options={seed:7919*3,size,bot,years:12,difficulty:'normal' as const},once=runCareer(options),twice=runCareer(options);
    assert.equal(JSON.stringify(twice.events),JSON.stringify(once.events));assert.ok(once.events.length>3);
    // A reload every 7, 37 and 101 days lands inside warnings, inside running events and between them.
    for(const reloadEvery of [7,37,101])assert.equal(JSON.stringify(runCareer({...options,reloadEvery}).events),JSON.stringify(once.events),`${size} ${bot} reload every ${reloadEvery}`);
  }
});
test('P15: what the player does cannot shift a draw: the director asks for a number by day and channel, never the next one',()=>{
  const candidate:RiskCandidate={type:'tree',category:'nature',class:1,siteId:'edge:5',lineId:'route:1',hazard:2,measure:1,badge:true,badgeDays:400,leadDays:1,impactMin:.04,impactMax:.1,band:'likely',closure:true};
  const snapshot=(day:number,extra:Partial<RiskSnapshot>={}):RiskSnapshot=>({day,difficulty:'normal',seed:99,lines:1,trains:2,earningTrains:2,profitPositive:true,tutorialDone:true,rescuePlan:false,missedTwo:false,p30:7_000_000,risk:1,cardOpen:false,hasWorks:false,candidates:()=>[candidate],tracked:[],active:[],duties:[],goodCandidates:[],...extra});
  const run=(noise:boolean)=>{const director=emptyDirector(),found:string[]=[];for(let day=0;day<1500;day++){if(noise)for(let index=0;index<day%7;index++)unitHash(99,day,index);const output=stepDirector(director,snapshot(day));if(output.commitment)found.push(`${day}:${output.commitment.onsetDay}:${output.commitment.strikeU}`);}return found;};
  const quiet=run(false);assert.ok(quiet.length>0);assert.deepEqual(run(true),quiet);
  // An open decision card holds everything back; afterwards the same days decide as before.
  const director=emptyDirector();for(let day=0;day<1500;day++)assert.equal(stepDirector(director,snapshot(day,{cardOpen:true})).commitment,null);
});
test('difficulty "off" yields no events of any kind, and gentle and harsh keep every hard rule',()=>{
  for(const size of ['small','medium','large'] as const){const career=runCareer({seed:7919*5,size,bot:'absent',years:15,difficulty:'off'});assert.equal(career.events.length,0);assert.equal(career.good.length,0);assert.equal(career.counters.rolls,0);}
  for(const difficulty of ['gentle','harsh'] as const) {
    const list=careers(12,20,difficulty),results=new Map(runChecks(list).map(check=>[check.id,check]));
    for(const id of ['P8','P11','P12','P13','P18'])assert.ok(results.get(id)!.pass,`${difficulty} ${id}: ${results.get(id)!.value}`);
    assert.ok(list.every(career=>career.graceEndedDay!==null&&career.graceEndedDay>=(difficulty==='gentle'?360:120)));
  }
  // Gentle is rarer and milder than harsh on the same seeds.
  const count=(difficulty:'gentle'|'harsh')=>careers(12,20,difficulty).reduce((sum,career)=>sum+career.events.filter(event=>event.struck).length,0);
  assert.ok(count('gentle')<count('harsh')*.7);
});
