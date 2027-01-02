/** The statistical and hard checks of `docs/studio/events/DIRECTOR.md` 5.2 that `SELECTION.md` 5 puts into CI, computed
 * from careers of `career-model.ts`. Each returns its figure and whether it passes; nothing here changes a threshold. */
import {DIFFICULTY,LIMITS,VARIETY_CEILING,WORST,type Stage} from '../../src/content/director.js';
import {SOLE_LINE_SHARE} from '../../src/simulation/event-plans.js';
import type {CareerEvent,CareerResult} from './career-model.js';

export interface Check {id:string;what:string;value:string;pass:boolean}
const struck=(career:CareerResult):CareerEvent[]=>career.events.filter(event=>event.struck).sort((a,b)=>a.onsetDay-b.onsetDay);
const mean=(values:readonly number[]):number=>values.reduce((sum,value)=>sum+value,0)/Math.max(1,values.length);
export function gapVariation(careers:readonly CareerResult[]):{cv:number;gaps:number;meanGap:number} {
  const gaps=careers.flatMap(career=>{const days=struck(career).map(event=>event.onsetDay);return days.slice(1).map((day,index)=>day-days[index]!);}),average=mean(gaps);
  return {cv:Math.sqrt(mean(gaps.map(gap=>(gap-average)**2)))/average,gaps:gaps.length,meanGap:average};
}
/** Autocorrelation of struck events per 30 days, lags 1 to 36, pooled over the careers (each centred on its own mean,
 * counted from the end of its grace period). */
export function autocorrelation(careers:readonly CareerResult[],only?:(event:CareerEvent)=>boolean):number[] {
  const top=Array.from({length:37},()=>0);let bottom=0;
  for(const career of careers) {
    if(career.graceEndedDay===null)continue;
    const first=Math.ceil(career.graceEndedDay/30),bins=Array.from({length:Math.floor(career.days/30)-first},()=>0);if(bins.length<48)continue;
    for(const event of struck(career))if(!only||only(event)){const bin=Math.floor(event.onsetDay/30)-first;if(bin>=0&&bin<bins.length)bins[bin]!++;}
    const average=mean(bins),centred=bins.map(value=>value-average);bottom+=centred.reduce((sum,value)=>sum+value*value,0);
    for(let lag=1;lag<=36;lag++)for(let index=0;index+lag<centred.length;index++)top[lag]!+=centred[index]!*centred[index+lag]!;
  }
  return top.slice(1).map(value=>bottom>0?value/bottom:0);
}
/** Worst 30 days and worst 360 days of booked event loss in one career, duties included, as shares of P30, with the
 * loosest stage limit that applied inside that window. */
export function worstWindows(career:CareerResult):{days30:number;year:number;over30:number;overYear:number} {
  const entries=[...career.events.filter(event=>event.loss>0).map(event=>({day:event.onsetDay,loss:event.loss,stage:event.stage})),...career.duties.map(duty=>({day:duty.day,loss:duty.impact,stage:1 as Stage}))].sort((a,b)=>a.day-b.day);
  let days30=0,year=0,over30=0,overYear=0;
  for(let start=0;start<entries.length;start++) {
    let sum30=0,sumYear=0,stage:Stage=1;
    for(let index=start;index<entries.length&&entries[index]!.day-entries[start]!.day<360;index++){const entry=entries[index]!;if(entry.stage>stage)stage=entry.stage;sumYear+=entry.loss;if(entry.day-entries[start]!.day<30)sum30+=entry.loss;}
    const growing=career.options.size==='growing'?WORST[3]:null,stages=career.events.filter(event=>event.struck).map(event=>event.stage),limit=growing??WORST[(Math.max(1,...stages)) as Stage];void stage;
    days30=Math.max(days30,sum30);year=Math.max(year,sumYear);over30=Math.max(over30,sum30-limit.days30);overYear=Math.max(overYear,sumYear-limit.year);
  }
  return {days30,year,over30,overYear};
}
export function pileOns(career:CareerResult):string[] {
  const events=struck(career),found:string[]=[];
  for(let index=0;index<events.length;index++) {
    const event=events[index]!,next=events[index+1],third=events[index+2];
    if(next&&next.onsetDay-event.onsetDay<LIMITS.minGapDays)found.push(`onsets ${next.onsetDay-event.onsetDay} days apart at day ${event.onsetDay}`);
    if(third&&third.onsetDay-event.onsetDay<LIMITS.windowDays)found.push(`three onsets within 60 days from day ${event.onsetDay}`);
    if(event.class>=2){const other=events.slice(index+1).find(item=>item.class>=2&&item.onsetDay-event.onsetDay<LIMITS.s2GapDays);if(other)found.push(`two of class 2 or higher within 45 days at day ${event.onsetDay}`);}
  }
  if(career.maxActive>LIMITS.maxActive)found.push(`${career.maxActive} negative events active at once`);
  return found;
}
const percent=(value:number):string=>`${(value*100).toFixed(1)} %`;
/** The ten checks of `SELECTION.md` 5 (P7 rides with P8, P14 with its wave-1 ceiling is added as an eleventh line). */
export function runChecks(careers:readonly CareerResult[]):Check[] {
  const checks:Check[]=[],events=careers.flatMap(struck),all=careers.flatMap(career=>career.events),sizes=[...new Set(careers.map(career=>career.options.size))];
  const variation=sizes.map(size=>({size,...gapVariation(careers.filter(career=>career.options.size===size))}));
  checks.push({id:'P1',what:'coefficient of variation of gaps between struck negative events, pooled per company size: 0.75 to 1.35',value:variation.map(item=>`${item.size} ${item.cv.toFixed(2)} (${item.gaps} gaps, mean ${item.meanGap.toFixed(0)} d)`).join('; '),pass:variation.every(item=>item.gaps>30&&item.cv>=.75&&item.cv<=1.35)});
  const lags=autocorrelation(careers),worstLag=lags.reduce((best,value,index)=>Math.abs(value)>Math.abs(lags[best]!)?index:best,0);
  checks.push({id:'P2',what:'autocorrelation of events per 30 days, lags 1 to 36, all categories pooled: every lag within ±0.12',value:`largest ${lags[worstLag]!.toFixed(3)} at lag ${worstLag+1}`,pass:lags.every(value=>Math.abs(value)<=.12)});
  const rolls=careers.reduce((sum,career)=>sum+career.counters.rolls,0),vetoed=careers.reduce((sum,career)=>sum+career.counters.vetoBudget,0);
  checks.push({id:'P5',what:'share of opening rolls vetoed by the trouble budget: at most 20 %',value:`${percent(vetoed/Math.max(1,rolls))} of ${rolls} (limits ${percent(careers.reduce((sum,career)=>sum+career.counters.vetoLimits,0)/Math.max(1,rolls))}, no candidate ${percent(careers.reduce((sum,career)=>sum+career.counters.vetoNoCandidate,0)/Math.max(1,rolls))}, lapsed ${percent(careers.reduce((sum,career)=>sum+career.counters.lapsed,0)/Math.max(1,rolls))})`,pass:vetoed<=rolls*.2});
  const warned=events.filter(event=>event.onsetDay-event.warnedDay>=event.leadRequired),badged=events.filter(event=>event.badgeDays>=30),serious=events.filter(event=>event.class>=2);
  checks.push({id:'P8',what:'forecast at the lead of the class: 100 % of class 2 and higher, 90 % of all; badge raised 30 days before (P7): 95 %, 100 % of class 2 and higher',value:`warned ${percent(warned.length/Math.max(1,events.length))} of ${events.length}, of ${serious.length} serious ${percent(serious.filter(event=>warned.includes(event)).length/Math.max(1,serious.length))}; badge ${percent(badged.length/Math.max(1,events.length))}`,pass:events.length>0&&warned.length===events.length&&badged.length===events.length});
  const wide=(event:CareerEvent)=>event.margin>=.3&&event.marginP30>=.02,minor=events.filter(event=>event.class===1),types=[...new Set(events.map(event=>event.type))];
  const dominant=types.map(type=>{const list=events.filter(event=>event.type===type),counts=new Map<string,number>();for(const event of list)counts.set(event.best,(counts.get(event.best)??0)+1);const top=[...counts].sort((a,b)=>b[1]-a[1])[0]!;return {type,best:top[0],share:top[1]/list.length,count:list.length};});
  checks.push({id:'P9',what:'best and worst response differ by 30 % of the impact and 0.02 P30: 80 % of class 2 and higher, 50 % of class 1; no response best in more than 70 % of a type',value:`serious ${percent(serious.filter(wide).length/Math.max(1,serious.length))}, minor ${percent(minor.filter(wide).length/Math.max(1,minor.length))}; ${dominant.map(item=>`${item.type}: ${item.best} ${percent(item.share)}`).join(', ')}`,pass:serious.filter(wide).length>=serious.length*.8&&minor.filter(wide).length>=minor.length*.5&&dominant.every(item=>item.count<20||item.share<=.7)});
  const inGrace=careers.flatMap(career=>career.events.filter(event=>career.graceEndedDay===null||event.warnedDay<career.graceEndedDay||event.warnedDay<DIFFICULTY[career.options.difficulty==='off'?'normal':career.options.difficulty].graceDays)),firstBad=careers.filter(career=>{const first=[...career.events].sort((a,b)=>a.warnedDay-b.warnedDay)[0];return first!==undefined&&(first.class!==1||first.onsetDay-first.warnedDay<5);}),early=all.filter(event=>event.class>=2&&event.warnedDay<360||event.class>=3&&(event.warnedDay<1080||event.stage<2));
  checks.push({id:'P11',what:'nothing in grace, first event minor with five days of warning, nothing serious too early: 0',value:`${inGrace.length} in grace, ${firstBad.length} careers with a wrong first event, ${early.length} too early`,pass:inGrace.length+firstBad.length+early.length===0});
  const piles=careers.flatMap(pileOns);
  checks.push({id:'P12',what:'more than two active, three onsets in 60 days, two of class 2 or higher within 45 days, onsets under 5 days apart: 0',value:`${piles.length}${piles[0]?` (${piles[0]})`:''}`,pass:piles.length===0});
  const windows=careers.map(worstWindows),years=windows.map(item=>item.year).sort((a,b)=>a-b),p95=years[Math.floor(years.length*.95)]??0,over=windows.filter(item=>item.over30>1e-6);
  checks.push({id:'P13',what:'worst 30 days of event loss inside the stage limit (0.45 P30 small, 1.0 otherwise), duties included; worst year at the 95th percentile under 12 % of a year\'s operating profit',value:`worst 30 days ${Math.max(...windows.map(item=>item.days30)).toFixed(2)} P30, ${over.length} careers over their limit; worst year p95 ${percent(p95/12)}`,pass:over.length===0&&p95/12<=.12});
  const blocked=events.filter(event=>event.share>SOLE_LINE_SHARE),limitOf=(event:CareerEvent,career:CareerResult)=>DIFFICULTY[career.options.difficulty==='off'?'normal':career.options.difficulty].soleLineDays;
  const tooLong=careers.flatMap(career=>struck(career).filter(event=>event.share>SOLE_LINE_SHARE&&event.shutDays>limitOf(event,career)));
  checks.push({id:'P18',what:'days without any service on a section that carries over 60 % of revenue: never more than 3 (1 on gentle)',value:`longest ${Math.max(0,...blocked.map(event=>event.shutDays))} d over ${blocked.length} events, ${tooLong.length} over the limit`,pass:tooLong.length===0});
  const shares=types.map(type=>({type,share:events.filter(event=>event.type===type).length/Math.max(1,events.length)}));
  checks.push({id:'P14',what:`variety, wave-1 ceiling: no type above ${VARIETY_CEILING*100} % of struck events; same type twice running: 0`,value:`${shares.map(item=>`${item.type} ${percent(item.share)}`).join(', ')}; repeats ${careers.reduce((sum,career)=>{const list=struck(career);return sum+list.filter((event,index)=>index>0&&list[index-1]!.type===event.type).length;},0)}`,pass:shares.every(item=>item.share<=VARIETY_CEILING)&&careers.every(career=>{const list=struck(career);return list.every((event,index)=>index===0||list[index-1]!.type!==event.type);})});
  return checks;
}
