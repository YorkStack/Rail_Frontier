/**
 * Bot career on the Norwegian fjords: day of each rank, money, loans, experience, offers per round, stakes, commissions.
 * Usage: node_modules/.bin/tsx tools/probe-career.ts [days=600] [level|rolling|both] [profile=competent] [--quiet] [--no-unit]
 *        [--save=file] writes the last career as a save; [--resume=file] goes on from such a save instead of a new company.
 * Profiles (tools/career-bot.ts): competent, wager, county-line, year-contract, signs-all, wasteful.
 * A heavy job: take the shared lock before running it, and run one at a time.
 */
import {readFileSync,writeFileSync} from 'node:fs';
import {deserialize,serialize} from '../src/persistence/save.js';
import {careerBot,measureFirstLine,type BotOffer,type BotProfile} from './career-bot.js';
import {difficultyLevels,firstLineProfit30,rankGates} from '../src/content/career.js';
import type {DifficultyId,RiskClass} from '../src/domain/career.js';
const flags=process.argv.slice(2).filter(item=>item.startsWith('--')),plain=process.argv.slice(2).filter(item=>!item.startsWith('--'));
const days=Number(plain[0]??600),which=plain[1]??'both',profile=(plain[2]??'competent') as BotProfile,quiet=flags.includes('--quiet');
if(!flags.includes('--no-unit')){const measured=measureFirstLine();console.log(`first line alone: ${Math.round(measured.first30/100)} in the first 30 days, ${Math.round(measured.steady30/100)} per 30 days over days 30 to 150; P₀ in content/career.ts is ${firstLineProfit30('norwegian-fjords')/100}; gates ${JSON.stringify(rankGates)}`);}
const percent=(value:number)=>`${Math.round(value*1000)/10} %`;
for(const difficulty of (which==='both'?['level','rolling']:[which]) as DifficultyId[]) {
  const value=(name:string)=>flags.find(item=>item.startsWith(`--${name}=`))?.split('=')[1],resume=value('resume'),save=value('save');
  const started=performance.now(),result=careerBot(difficulty,days,{profile,feed:!flags.includes('--no-feed'),...(resume?{resume:deserialize(readFileSync(resume,'utf8'))}:{}),log:quiet?()=>{}:line=>console.log(`[${difficulty}] ${line}`)});
  if(save)writeFileSync(save,serialize(result.state));
  console.log(`\n## ${difficulty}, ${profile} (${Math.round((performance.now()-started)/1000)} s)`);
  console.log('| day | rank | cash | experience | profit/30 d | next gate | trains | kept | not kept | running |\n|---|---|---|---|---|---|---|---|---|---|');
  for(const row of result.rows)console.log(`| ${row.day} | R${row.rank} | ${row.cash} | ${row.experience} | ${row.profit30===null?'–':Math.round(row.profit30/100)} | ${row.nextGate} | ${row.trains} | ${row.kept} | ${row.failed} | ${row.running??''} |`);
  console.log('\npromotions: '+result.promotions.map(item=>`R${item.rank} day ${item.day} (gate ${Math.round(item.gate/100)}; average of three periods ${item.profit30===null?'–':Math.round(item.profit30/100)}; last 30 days ${item.latest30===null?'–':Math.round(item.latest30/100)}${item.gate&&item.latest30?`, gate is ${Math.round(item.gate*100/item.latest30)} % of it`:''})`).join('; '));
  console.log(`commissions kept ${result.kept}, failed ${result.failed}, abandoned ${result.abandoned}`);
  const opening=result.state.company.openingCash,capital=difficultyLevels[difficulty].startingCash.norway??500_000_000;
  console.log(`starting capital ${capital/100} (opening cash in the books ${opening/100}); lowest cash ${Math.round(result.lowestCash.cash/100)} on day ${result.lowestCash.day}: ${percent(result.lowestCash.cash/capital)} of the starting capital; cash at the end ${Math.round(result.state.company.cash/100)}`);
  console.log(`loans: ${result.loans.length?result.loans.map(loan=>`day ${loan.day} ${Math.round(loan.amount/100)}`).join(', '):'none'}; open debt at the end ${Math.round(result.state.company.bank.loans.reduce((sum,loan)=>sum+loan.balance,0)/100)}; loans repaid ${result.state.company.bank.loansRepaid}; missed instalments ${result.state.company.bank.lastMissedMonth===null?'never':`last in month ${result.state.company.bank.lastMissedMonth}`}`);
  const counts=result.rounds.map(round=>round.offers.length);
  console.log(`offers per round: ${result.rounds.map(round=>`${round.day}:${round.offers.length}`).join(' ')}; least ${Math.min(...counts)}, mean ${Math.round(counts.reduce((sum,value)=>sum+value,0)*10/Math.max(1,counts.length))/10}, rounds with three ${counts.filter(value=>value>=3).length} of ${counts.length}`);
  console.log(`templates offered: ${[...new Set(result.rounds.flatMap(round=>round.offers.map(offer=>offer.templateId)))].sort().join(' ')}`);
  const shares=(list:readonly BotOffer[],riskClass:RiskClass)=>{const values=list.filter(offer=>offer.riskClass===riskClass).map(offer=>offer.share);return values.length?`${percent(Math.min(...values))} to ${percent(Math.max(...values))}, mean ${percent(values.reduce((sum,value)=>sum+value,0)/values.length)} (${values.length})`:'none';};
  const offered=result.rounds.flatMap(round=>round.offers);
  console.log(`at risk as a share of liquid means, offers as drawn: B ${shares(offered,'B')}; C ${shares(offered,'C')}; W ${shares(offered,'W')}`);
  console.log(`at risk as a share of liquid means, commissions as signed: B ${shares(result.signed,'B')}; C ${shares(result.signed,'C')}; W ${shares(result.signed,'W')}`);
  const day=(rank:number)=>result.promotions.find(item=>item.rank===rank)?.day??null,r1=day(1),r3=day(3),within=(value:number|null,from:number,to:number)=>value!==null&&value>=from&&value<=to;
  console.log(`targets: R1 between day 40 and 120: ${within(r1,40,120)?'yes':'NO'} (${r1}); R3 between day 400 and 600${difficulty==='rolling'?'':' (asked of Rolling Line only)'}: ${within(r3,400,600)?'yes':'NO'} (${r3}); no gate above 80 % of the last 30 days' profit at promotion: ${result.promotions.every(item=>!item.gate||item.latest30!==null&&item.gate<=item.latest30*.8)?'yes':'NO'}; lowest cash between 5 and 15 % of the starting capital: ${result.lowestCash.cash>=capital*.05&&result.lowestCash.cash<=capital*.15?'yes':'NO'}; three offers in every round: ${counts.every(value=>value>=3)?'yes':'NO'}`);
  console.log('record: '+result.state.career!.record.map(entry=>`${entry.id}@${entry.day}${entry.weight>1?`×${entry.weight}`:''}`).join(', '));
  console.log('board: '+result.state.career!.sittings.map(sitting=>`day ${sitting.day} grade ${sitting.grade} (profit/30 d ${Math.round(sitting.profit30/100)} against ${Math.round(sitting.gate/100)}, kept ${sitting.kept}, not kept ${sitting.failed}, waiting ${sitting.waitingPercent} %, target ${sitting.target.kind} ${sitting.target.kind==='profit'?Math.round(sitting.target.value/100):sitting.target.value})`).join('; '));
  console.log('lines: '+result.state.career!.lines.map(line=>`day ${line.day} ${Math.round(line.lengthM)} m for ${Math.round(line.cost/100)}, planner's own quote ${line.estimate?Math.round(line.estimate/100):'not taken'}`).join('; '));
  for(const line of result.events.filter(item=>item.startsWith('commission')))console.log(line);
}
