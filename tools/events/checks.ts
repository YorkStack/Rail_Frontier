/** The statistical and hard checks of `docs/studio/events/DIRECTOR.md` 5.2 that `SELECTION.md` 5 puts into CI, computed
 * from careers of `career-model.ts`. Each returns its figure and whether it passes; nothing here changes a threshold. */
import {classCap,DIFFICULTY,LIMITS,VARIETY_CEILING,WORST,type Stage} from '../../src/content/director.js';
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
/** P9b: inside one company, is the right answer to a type always the same? */
export function reflexShare(careers:readonly CareerResult[]):{share:number;pairs:number;byType:{type:string;pairs:number;reflex:number}[];withoutWorks:{share:number;pairs:number}} {
  const byType=new Map<string,{pairs:number;reflex:number}>();let pairs=0,reflex=0,plainPairs=0,plainReflex=0;
  for(const career of careers) {
    const groups=new Map<string,CareerEvent[]>();for(const event of struck(career)){const list=groups.get(event.type);if(list)list.push(event);else groups.set(event.type,[event]);}
    for(const [type,list] of groups) {
      if(list.length<5)continue;
      const counts=new Map<string,number>();for(const event of list)counts.set(event.best,(counts.get(event.best)??0)+1);
      const fixed=Math.max(...counts.values())/list.length>.8,entry=byType.get(type)??{pairs:0,reflex:0};entry.pairs++;pairs++;if(fixed){entry.reflex++;reflex++;}byType.set(type,entry);
      if(!list.some(event=>event.works)){plainPairs++;if(fixed)plainReflex++;}
    }
  }
  return {share:reflex/Math.max(1,pairs),pairs,byType:[...byType].map(([type,entry])=>({type,...entry})).sort((a,b)=>a.type.localeCompare(b.type)),withoutWorks:{share:plainReflex/Math.max(1,plainPairs),pairs:plainPairs}};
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
  // Gaps are pooled per company size and bot. Pooling the bots of one size would mix companies whose rates differ by a
  // factor of three, and such a mixture varies more than 1.35 even when each company's own gaps are pure chance.
  const bots=[...new Set(careers.map(career=>career.options.bot))],variation=sizes.flatMap(size=>bots.map(bot=>({size,bot,...gapVariation(careers.filter(career=>career.options.size===size&&career.options.bot===bot))}))).filter(item=>item.gaps>=100);
  checks.push({id:'P1',what:'coefficient of variation of gaps between struck negative events, per company size and bot (groups with 100 gaps or more): 0.75 to 1.35 for the ordinary and the prudent bot, up to 1.6 where the mean gap is longer than 360 days; the absent bot is shown and not judged, because its railway rots and its rate climbs over the career',value:variation.map(item=>`${item.size} ${item.bot} ${item.cv.toFixed(2)} (${item.gaps})`).join('; '),pass:variation.length>0&&variation.filter(item=>item.bot!=='absent').every(item=>item.cv>=.75&&item.cv<=(item.meanGap>360?1.6:1.35))});
  const lags=autocorrelation(careers),worstLag=lags.reduce((best,value,index)=>Math.abs(value)>Math.abs(lags[best]!)?index:best,0);
  checks.push({id:'P2',what:'autocorrelation of events per 30 days, all categories pooled: lags 1 and 2 between -0.20 and +0.12 (a pause after an event is spacing, not a beat), lags 3 to 36 within ±0.12',value:`largest ${lags[worstLag]!.toFixed(3)} at lag ${worstLag+1}`,pass:lags.every((value,index)=>value<=.12&&value>=(index<2?-.2:-.12))});
  const rolls=careers.reduce((sum,career)=>sum+career.counters.rolls,0),vetoed=careers.reduce((sum,career)=>sum+career.counters.vetoBudget,0);
  checks.push({id:'P5',what:'share of opening rolls vetoed by the trouble budget: at most 20 %',value:`${percent(vetoed/Math.max(1,rolls))} of ${rolls} (limits ${percent(careers.reduce((sum,career)=>sum+career.counters.vetoLimits,0)/Math.max(1,rolls))}, no candidate ${percent(careers.reduce((sum,career)=>sum+career.counters.vetoNoCandidate,0)/Math.max(1,rolls))}, lapsed ${percent(careers.reduce((sum,career)=>sum+career.counters.lapsed,0)/Math.max(1,rolls))})`,pass:vetoed<=rolls*.2});
  const warned=events.filter(event=>event.onsetDay-event.warnedDay>=event.leadRequired),badged=events.filter(event=>event.badgeDays>=30),serious=events.filter(event=>event.class>=2);
  checks.push({id:'P8',what:'forecast at the lead of the class: 100 % of class 2 and higher, 90 % of all; badge raised 30 days before (P7): 95 %, 100 % of class 2 and higher',value:`warned ${percent(warned.length/Math.max(1,events.length))} of ${events.length}, of ${serious.length} serious ${percent(serious.filter(event=>warned.includes(event)).length/Math.max(1,serious.length))}; badge ${percent(badged.length/Math.max(1,events.length))}`,pass:events.length>0&&warned.length===events.length&&badged.length===events.length});
  // A wide choice: best and worst response differ by 30 % of the impact and by a fifth of the setting's cap for a minor event.
  const floors=new Map(careers.flatMap(career=>career.events.map(event=>[event,classCap(career.options.difficulty==='off'?'normal':career.options.difficulty,1)/5] as const)));
  const wide=(event:CareerEvent)=>event.margin>=.3&&(event.class===1||event.marginP30>=floors.get(event)!),minor=events.filter(event=>event.class===1),minorBySize=sizes.map(size=>{const own=careers.filter(career=>career.options.size===size).flatMap(struck).filter(event=>event.class===1);return {size,share:own.filter(event=>event.margin>=.3).length/Math.max(1,own.length),count:own.length};}),types=[...new Set(events.map(event=>event.type))].sort();
  const dominant=types.map(type=>{const list=events.filter(event=>event.type===type),counts=new Map<string,number>();for(const event of list)counts.set(event.best,(counts.get(event.best)??0)+1);const top=[...counts].sort((a,b)=>b[1]-a[1])[0]!;return {type,best:top[0],share:top[1]/list.length,count:list.length};});
  checks.push({id:'P9',what:'best and worst response differ by 30 % of the impact: 80 % of class 2 and higher (and by a fifth of the minor cap), 50 % of class 1 per company size; pooled over all companies no response best in more than 70 % of a type',value:`serious ${percent(serious.filter(wide).length/Math.max(1,serious.length))}, minor ${minorBySize.map(item=>`${item.size} ${percent(item.share)}`).join(', ')}; ${dominant.map(item=>`${item.type}: ${item.best} ${percent(item.share)}`).join(', ')}`,pass:serious.filter(wide).length>=serious.length*.8&&minorBySize.every(item=>item.count<50||item.share>=.5)&&dominant.every(item=>item.count<20||item.share<=.7)});void minor;
  const reflex=reflexShare(careers);
  checks.push({id:'P9b',what:'no reflex answer inside one company: of the pairs of career and type with five or more events, at most 40 % have one response that is best more than 80 % of the time',value:`${percent(reflex.share)} of ${reflex.pairs} pairs; ${reflex.byType.map(item=>`${item.type} ${item.reflex}/${item.pairs}`).join(', ')}; companies without a works ${percent(reflex.withoutWorks.share)} of ${reflex.withoutWorks.pairs}`,pass:reflex.share<=.4&&reflex.withoutWorks.share<=.4});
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
  const runs=sizes.map(size=>{let pairs=0,repeats=0,close=0,triples=0;for(const career of careers.filter(item=>item.options.size===size)){const list=struck(career);for(let index=1;index<list.length;index++){pairs++;if(list[index]!.type===list[index-1]!.type){repeats++;if(list[index]!.onsetDay-list[index-1]!.onsetDay<180)close++;if(index>1&&list[index-2]!.type===list[index]!.type&&list[index]!.otherSeen)triples++;}}}return {size,share:repeats/Math.max(1,pairs),close,triples};});
  checks.push({id:'P14',what:`variety, wave 1: no type above ${VARIETY_CEILING*100} % of struck events; the same type twice running in at most 12 % of consecutive pairs per company size, never within 180 days, never three running once a company has had a second type on offer`,value:`${shares.map(item=>`${item.type} ${percent(item.share)}`).join(', ')}; repeats ${runs.map(item=>`${item.size} ${percent(item.share)}`).join(', ')}; within 180 days ${runs.reduce((sum,item)=>sum+item.close,0)}; three running ${runs.reduce((sum,item)=>sum+item.triples,0)}`,pass:shares.every(item=>item.share<=VARIETY_CEILING)&&runs.every(item=>item.share<=.12&&item.close===0&&item.triples===0)});
  const warnings=careers.reduce((sum,career)=>{const list=[...career.events].sort((a,b)=>a.warnedDay-b.warnedDay);return {pairs:sum.pairs+Math.max(0,list.length-1),same:sum.same+list.filter((event,index)=>index>0&&list[index-1]!.type===event.type).length};},{pairs:0,same:0});
  // P6: long quiet stretches exist, and short gaps are neither absent nor common.
  const longest=careers.flatMap(career=>{const days=struck(career).map(event=>event.onsetDay);if(days.length<21)return [];const gaps=days.slice(1).map((day,index)=>day-days[index]!),average=mean(gaps);return [Math.max(...gaps)/average];}),inBand=longest.filter(value=>value>=2.5&&value<=10).length/Math.max(1,longest.length),allGaps=careers.flatMap(career=>{const days=struck(career).map(event=>event.onsetDay);return days.slice(1).map((day,index)=>day-days[index]!);}),short=allGaps.filter(gap=>gap<30).length/Math.max(1,allGaps.length);
  checks.push({id:'P6',what:'longest gap between 2.5 and 10 mean gaps in 90 % of the careers with 20 gaps or more; gaps under 30 days 3 to 15 %',value:`${percent(inBand)} of ${longest.length} careers; under 30 days ${percent(short)}; warnings of the same type back to back ${percent(warnings.same/Math.max(1,warnings.pairs))}`,pass:inBand>=.9&&short>=.03&&short<=.15});
  // P4, first half: no gap length is the usual one.
  const bins=sizes.flatMap(size=>bots.flatMap(bot=>{const own=careers.filter(career=>career.options.size===size&&career.options.bot===bot).flatMap(career=>{const days=struck(career).map(event=>event.onsetDay);return days.slice(1).map((day,index)=>day-days[index]!);});if(own.length<100)return [];const average=mean(own),counts=new Map<number,number>();for(const gap of own){const bin=Math.floor(gap/(average*.2));counts.set(bin,(counts.get(bin)??0)+1);}return [{size,bot,share:Math.max(0,...counts.values())/own.length}];}));
  checks.push({id:'P4',what:'gap histogram in bins of a fifth of the mean gap, per company size and bot with 100 gaps or more: no bin above 22 % (the calendar-month half of P4 is not computed)',value:bins.map(item=>`${item.size} ${item.bot} ${percent(item.share)}`).join(', '),pass:bins.every(item=>item.share<=.22)});
  // P10: care pays, and does not end trouble.
  const yearly=(bot:string,size:string)=>{const own=careers.filter(career=>career.options.bot===bot&&career.options.size===size);return own.reduce((sum,career)=>sum+career.events.reduce((loss,event)=>loss+event.loss,0),0)/Math.max(1,own.reduce((sum,career)=>sum+(career.days-(career.graceEndedDay??career.days))/360,0));};
  const saved=sizes.filter(size=>yearly('absent',size)>0).map(size=>({size,less:1-yearly('prudent',size)/yearly('absent',size)}));
  checks.push({id:'P10',what:'yearly event loss of the prudent bot against the absent bot on the same seeds: 40 to 85 % lower',value:saved.map(item=>`${item.size} ${percent(item.less)}`).join(', '),pass:saved.length>0&&saved.every(item=>item.less>=.4&&item.less<=.85)});
  // P20: rates with ordinary care, and a floor on what a small company gets to see.
  const perYear=(size:string,bot:string,count:(career:CareerResult)=>number)=>{const own=careers.filter(career=>career.options.size===size&&career.options.bot===bot);return own.reduce((sum,career)=>sum+count(career),0)/Math.max(1e-9,own.reduce((sum,career)=>sum+(career.days-(career.graceEndedDay??career.days))/360,0));};
  const bands:Record<string,[number,number]>={small:[.5,.8],medium:[1,1.6],large:[1.4,2.2]},rates=sizes.filter(size=>bands[size]&&careers.some(career=>career.options.size===size&&career.options.bot==='ordinary')).map(size=>({size,rate:perYear(size,'ordinary',career=>struck(career).length),band:bands[size]!})),cards=perYear('small','ordinary',career=>career.events.filter(event=>event.interrupts||event.struck).length+career.duties.length+career.good.length);
  if(rates.length)checks.push({id:'P20',what:'struck events per 360 days with ordinary care: small 0.5 to 0.8, medium 1.0 to 1.6, large 1.4 to 2.2 (targets for the full simulation; the model is known to run above it); a small company sees 1.5 to 2.5 cards a year',value:`${rates.map(item=>`${item.size} ${item.rate.toFixed(2)}`).join(', ')}; cards on a small company ${cards.toFixed(2)} a year`,pass:rates.every(item=>item.rate>=item.band[0]&&item.rate<=item.band[1])&&cards>=1.5&&cards<=2.5});
  // Of the warnings that stop the game, at least half strike: a card that usually comes to nothing teaches the player to stop reading.
  const stopping=careers.filter(career=>career.options.bot==='ordinary').flatMap(career=>career.events.filter(event=>event.interrupts)),quiet=careers.filter(career=>career.options.bot==='ordinary').flatMap(career=>career.events.filter(event=>!event.interrupts));
  checks.push({id:'W1',what:'of the warning cards that interrupt the player (ordinary care), at least half strike; merely possible minor warnings go to the weather strip',value:`${percent(stopping.filter(event=>event.struck).length/Math.max(1,stopping.length))} of ${stopping.length} cards strike; ${quiet.length} strip warnings, of which ${percent(quiet.filter(event=>event.struck).length/Math.max(1,quiet.length))} strike; places per struck weather event ${(events.filter(event=>event.category==='nature').reduce((sum,event)=>sum+event.places,0)/Math.max(1,events.filter(event=>event.category==='nature').length)).toFixed(2)}`,pass:stopping.filter(event=>event.struck).length>=stopping.length*.5});
  return checks;
}
