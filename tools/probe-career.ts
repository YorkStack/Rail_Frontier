/**
 * Bot career on the Norwegian fjords, both levels: day of each rank, money, experience, commissions.
 * Usage: node_modules/.bin/tsx tools/probe-career.ts [days=600] [level|rolling|both] [--quiet]
 * A heavy job: take the shared lock before running it for 600 days.
 */
import {careerBot} from './career-bot.js';
import type {DifficultyId} from '../src/domain/career.js';
const days=Number(process.argv[2]??600),which=process.argv[3]??'both',quiet=process.argv.includes('--quiet');
for(const difficulty of (which==='both'?['level','rolling']:[which]) as DifficultyId[]) {
  const started=performance.now(),result=careerBot(difficulty,days,{log:quiet?()=>{}:line=>console.log(`[${difficulty}] ${line}`)});
  console.log(`\n## ${difficulty} (${Math.round((performance.now()-started)/1000)} s)`);
  console.log('| day | rank | cash | experience | profit/30 d | next gate | trains | kept | not kept | running |\n|---|---|---|---|---|---|---|---|---|---|');
  for(const row of result.rows)console.log(`| ${row.day} | R${row.rank} | ${row.cash} | ${row.experience} | ${row.profit30===null?'–':Math.round(row.profit30/100)} | ${row.nextGate} | ${row.trains} | ${row.kept} | ${row.failed} | ${row.running??''} |`);
  console.log('\npromotions: '+result.promotions.map(item=>`R${item.rank} day ${item.day} (profit/30 d ${item.profit30===null?'–':Math.round(item.profit30/100)}, gate ${Math.round(item.gate/100)}${item.gate&&item.profit30?`, ${Math.round(item.gate*100/item.profit30)} %`:''})`).join('; '));
  console.log(`commissions kept ${result.kept}, failed ${result.failed}, abandoned ${result.abandoned}`);
  console.log('record: '+result.state.career!.record.map(entry=>`${entry.id}@${entry.day}${entry.weight>1?`×${entry.weight}`:''}`).join(', '));
  console.log('board: '+result.state.career!.sittings.map(sitting=>`day ${sitting.day} grade ${sitting.grade} (profit/30 d ${Math.round(sitting.profit30/100)} against ${Math.round(sitting.gate/100)}, kept ${sitting.kept}, not kept ${sitting.failed}, waiting ${sitting.waitingPercent} %, target ${sitting.target.kind} ${sitting.target.kind==='profit'?Math.round(sitting.target.value/100):sitting.target.value})`).join('; '));
  for(const line of result.events.filter(item=>item.startsWith('commission')))console.log(line);
}
