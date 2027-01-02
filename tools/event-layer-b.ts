/**
 * Layer B of the event proof (`docs/studio/events/DIRECTOR.md` 5.1, gate 8 of `CORE_REVIEW.md`): full careers in the real
 * simulation on the beginner's network, with the card of every event checked against the ledger.
 *   node_modules/.bin/tsx tools/event-layer-b.ts run <norway|rhine|tyne> <absent|ordinary> <normal|harsh|gentle> [years=10]   one career, one JSON line
 *   node_modules/.bin/tsx tools/event-layer-b.ts report <file with JSON lines>                                                 the table for CAREER_RESULTS.md
 * A career takes four to eight minutes; the twelve are run side by side from a shell loop.
 */
import {readFileSync} from 'node:fs';
import {firstNetwork,type Region} from '../tests/first-network-fixture.js';
import {quickServicePlan,runQuickService} from '../src/ui/quick-service.js';
import type {Difficulty,EventRecord} from '../src/domain/events.js';
import type {GameState} from '../src/domain/model.js';
import {defaultCourse,lostRevenue,preLoss,riskLoss} from '../src/simulation/event-plans.js';
import {contextOf,eventCourses,sizingProfit} from '../src/simulation/events.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {trainCondition} from '../src/simulation/wear.js';
import {worksVisit} from '../src/simulation/works.js';

interface EventRow {type:string;class:number;onsetDay:number;endDay:number;struck:boolean;choice:string|null;
  /** The card: what the default course said it would book and lose. */
  cardCost:number;cardLost:number;
  /** The ledger: incident entries between warning and end, and the revenue missing against the 60 days before. */
  booked:number;lost:number;p30:number}
interface CareerRow {region:string;bot:string;difficulty:string;years:number;trains:number;graceEndedDay:number|null;events:EventRow[];cards:number;p30:number;worst30:number;worstYear:number;cash:number;seconds:number}

function run(region:Region,bot:'absent'|'ordinary',difficulty:Difficulty,years:number):CareerRow {
  const started=performance.now(),{game}=firstNetwork(region,'suggested',2);
  for(let index=0;index<3;index++){const plan=quickServicePlan(game.snapshot() as GameState,[]);if(plan.kind!=='ready')break;runQuickService(plan,command=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command}));}
  const state=structuredClone(game.snapshot()) as GameState,step=createSimulationSystems();state.operations.events.difficulty=difficulty;
  const days=years*360,revenue=new Float64Array(days+1),incident=new Float64Array(days+1),cards=new Map<string,{record:EventRecord;cardCost:number;cardLost:number}>(),rows:EventRow[]=[],seen=new Set<string>();let ledgerAt=state.company.ledger.length,seenChronicle=0,cardCount=0;
  for(let day=1;day<=days;day++) {
    for(let tick=0;tick<1200;tick++){state.tick++;step(state);}
    // Compaction merges only entries older than the current month, so today's entries are still at the end.
    const fresh=state.company.ledger.filter(entry=>Math.floor(entry.tick/1200)===day||Math.floor(entry.tick/1200)===day-1&&entry.tick>(day-1)*1200);void ledgerAt;ledgerAt=state.company.ledger.length;
    for(const entry of fresh){const at=Math.min(days,Math.floor((entry.tick-1)/1200)+1);if(at!==day)continue;if(entry.category==='passenger'||entry.category==='mail'||entry.category==='freight')revenue[day]=revenue[day]!+entry.amount;else if(entry.category==='incident')incident[day]=incident[day]!-entry.amount;}
    // Ordinary care: an overhaul by contract once a train is in the orange band.
    if(bot==='ordinary')for(const train of state.trains){const service=state.operations.trainServices[train.id]!;if(service.status===undefined&&!service.overhaulOrdered&&trainCondition(service)<.45&&state.company.cash>worksVisit(state,train).cost)service.overhaulOrdered=worksVisit(state,train).by;}
    for(const record of state.operations.events.records) {
      if(seen.has(record.id))continue;seen.add(record.id);cardCount++;if(record.kind!=='negative')continue;
      const list=eventCourses(state,record),context=contextOf(record,difficulty),warning=defaultCourse(list,record.type,'warning'),onset=defaultCourse(list,record.type,'onset'),struck=onset??warning;if(!struck)continue;
      const risk=struck.risk!==null&&record.riskU<struck.risk.chance;
      cards.set(record.id,{record:structuredClone(record),cardCost:struck.cost+(struck.provisional?struck.provisional.days*struck.provisional.feePerDay:0)+(risk?struck.risk!.cost:0),cardLost:(warning?preLoss(warning,context):0)+lostRevenue(struck,context)-(struck.provisional?struck.provisional.days*struck.provisional.feePerDay:0)+(risk?riskLoss(struck,context)-struck.risk!.cost:0)});
    }
    for(const entry of state.operations.events.chronicle.slice(seenChronicle)) {
      const card=cards.get(entry.id);if(!card||entry.kind!=='negative')continue;
      // Revenue really lost: the 60 days before the warning set the rate; the event's days and the ten after are held against it.
      const from=Math.max(1,entry.warnedDay-60),before=entry.warnedDay-from,rate=before>0?revenue.slice(from,entry.warnedDay).reduce((sum,value)=>sum+value,0)/before:0,until=Math.min(day,entry.endDay+10);let got=0;for(let at=entry.warnedDay;at<=until;at++)got+=revenue[at]!;
      rows.push({type:entry.type,class:entry.class,onsetDay:entry.onsetDay,endDay:entry.endDay,struck:entry.struck,choice:entry.choice,cardCost:entry.struck?card.cardCost:0,cardLost:entry.struck?card.cardLost:0,booked:entry.costBooked,lost:entry.struck?Math.max(0,rate*(until-entry.warnedDay+1)-got):0,p30:card.record.p30});
    }
    seenChronicle=state.operations.events.chronicle.length;
  }
  // Worst 30 days and worst 360 days of event loss on the ledger: incident costs plus the revenue the struck events really lost, booked on their onset day.
  const loss=new Float64Array(days+1);for(let day=1;day<=days;day++)loss[day]=incident[day]!;for(const row of rows)if(row.struck){const at=Math.min(days,row.onsetDay);loss[at]=loss[at]!+row.lost;}
  const worst=(window:number)=>{let best=0,sum=0;for(let day=1;day<=days;day++){sum+=loss[day]!;if(day>window)sum-=loss[day-window]!;best=Math.max(best,sum);}return best;},p30=sizingProfit(state);
  return {region,bot,difficulty,years,trains:state.trains.length,graceEndedDay:state.operations.events.director.graceEndedDay,events:rows,cards:cardCount,p30,worst30:worst(30)/p30,worstYear:worst(360)/p30,cash:state.company.cash,seconds:Math.round((performance.now()-started)/1000)};
}
const within=(card:number,real:number):boolean=>Math.abs(card-real)<=.15*Math.max(card,real,1);
function report(rows:CareerRow[]):string {
  const lines=['| Region | Bot | Setting | Trains | Struck per year | Cards per year | Booked cost within 15 % of the card | Card total / ledger total | Lost revenue within 15 % | Card lost / measured lost | Worst 30 days | Worst year |','|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for(const row of rows) {
    const struck=row.events.filter(event=>event.struck),after=(row.years*360-(row.graceEndedDay??row.years*360))/360,sum=(pick:(event:EventRow)=>number)=>struck.reduce((total,event)=>total+pick(event),0);
    lines.push(`| ${row.region} | ${row.bot} | ${row.difficulty} | ${row.trains} | ${after>0?(struck.length/after).toFixed(2):'n/a'} (${struck.length}) | ${(row.cards/row.years).toFixed(2)} | ${struck.filter(event=>within(event.cardCost,event.booked)).length} of ${struck.length} | ${Math.round(sum(event=>event.cardCost)/100).toLocaleString('en')} / ${Math.round(sum(event=>event.booked)/100).toLocaleString('en')} | ${struck.filter(event=>within(event.cardLost,event.lost)).length} of ${struck.length} | ${Math.round(sum(event=>event.cardLost)/100).toLocaleString('en')} / ${Math.round(sum(event=>event.lost)/100).toLocaleString('en')} | ${row.worst30.toFixed(2)} P30 | ${(row.worstYear/12*100).toFixed(1)} % |`);
  }
  const all=rows.flatMap(row=>row.events.filter(event=>event.struck)),types=[...new Set(all.map(event=>event.type))].sort();
  lines.push('',`All ${rows.length} careers: ${all.length} struck events (${types.map(type=>`${type} ${all.filter(event=>event.type===type).length}`).join(', ')}). Booked cost within 15 % of the card: ${all.filter(event=>within(event.cardCost,event.booked)).length} of ${all.length}. Measured lost revenue within 15 % of the card: ${all.filter(event=>within(event.cardLost,event.lost)).length} of ${all.length}.`);
  return lines.join('\n');
}
const [mode,...rest]=process.argv.slice(2);
if(mode==='run')console.log(JSON.stringify(run(rest[0] as Region,rest[1] as 'absent'|'ordinary',(rest[2]??'normal') as Difficulty,Number(rest[3]??10))));
else if(mode==='report')console.log(report(readFileSync(rest[0]!,'utf8').split('\n').filter(line=>line.startsWith('{')).map(line=>JSON.parse(line) as CareerRow)));
