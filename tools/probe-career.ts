/**
 * Bot career on the Norwegian fjords, both levels: day of each rank, money, experience, commissions.
 * Usage: node_modules/.bin/tsx tools/probe-career.ts [days=600] [level|rolling|both] [--quiet]
 * A heavy job: take the shared lock before running it for 600 days.
 */
import {careerBot,measureFirstLine} from './career-bot.js';
import {firstLineProfit30,rankGates} from '../src/content/career.js';
import type {DifficultyId} from '../src/domain/career.js';
const days=Number(process.argv[2]??600),which=process.argv[3]??'both',quiet=process.argv.includes('--quiet');
{const measured=measureFirstLine();console.log(`first line alone: ${Math.round(measured.first30/100)} in the first 30 days, ${Math.round(measured.steady30/100)} per 30 days over days 30 to 150; P₀ in content/career.ts is ${firstLineProfit30('norwegian-fjords')/100}; gates ${JSON.stringify(rankGates)}`);}
for(const difficulty of (which==='both'?['level','rolling']:[which]) as DifficultyId[]) {
  const started=performance.now(),result=careerBot(difficulty,days,{log:quiet?()=>{}:line=>console.log(`[${difficulty}] ${line}`)});
  console.log(`\n## ${difficulty} (${Math.round((performance.now()-started)/1000)} s)`);
  console.log('| day | rank | cash | experience | profit/30 d | next gate | trains | kept | not kept | running |\n|---|---|---|---|---|---|---|---|---|---|');
  for(const row of result.rows)console.log(`| ${row.day} | R${row.rank} | ${row.cash} | ${row.experience} | ${row.profit30===null?'–':Math.round(row.profit30/100)} | ${row.nextGate} | ${row.trains} | ${row.kept} | ${row.failed} | ${row.running??''} |`);
  console.log('\npromotions: '+result.promotions.map(item=>`R${item.rank} day ${item.day} (gate ${Math.round(item.gate/100)}; average of three periods ${item.profit30===null?'–':Math.round(item.profit30/100)}; last 30 days ${item.latest30===null?'–':Math.round(item.latest30/100)}${item.gate&&item.latest30?`, gate is ${Math.round(item.gate*100/item.latest30)} % of it`:''})`).join('; '));
  console.log(`commissions kept ${result.kept}, failed ${result.failed}, abandoned ${result.abandoned}`);
  const day=(rank:number)=>result.promotions.find(item=>item.rank===rank)?.day??null,r1=day(1),r3=day(3),within=(value:number|null,from:number,to:number)=>value!==null&&value>=from&&value<=to;
  console.log(`targets: R1 between day 40 and 120: ${within(r1,40,120)?'yes':'NO'} (${r1}); R3 between day 400 and 600${difficulty==='rolling'?'':' (asked of Rolling Line only)'}: ${within(r3,400,600)?'yes':'NO'} (${r3}); no gate above 80 % of the last 30 days' profit at promotion: ${result.promotions.every(item=>!item.gate||item.latest30!==null&&item.gate<=item.latest30*.8)?'yes':'NO'}`);
  console.log('record: '+result.state.career!.record.map(entry=>`${entry.id}@${entry.day}${entry.weight>1?`×${entry.weight}`:''}`).join(', '));
  console.log('board: '+result.state.career!.sittings.map(sitting=>`day ${sitting.day} grade ${sitting.grade} (profit/30 d ${Math.round(sitting.profit30/100)} against ${Math.round(sitting.gate/100)}, kept ${sitting.kept}, not kept ${sitting.failed}, waiting ${sitting.waitingPercent} %, target ${sitting.target.kind} ${sitting.target.kind==='profit'?Math.round(sitting.target.value/100):sitting.target.value})`).join('; '));
  for(const line of result.events.filter(item=>item.startsWith('commission')))console.log(line);
}
