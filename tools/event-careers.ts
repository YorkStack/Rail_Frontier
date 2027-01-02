/**
 * Seeded event careers, headless: the proof of `docs/studio/events/DIRECTOR.md` 5.
 *   node_modules/.bin/tsx tools/event-careers.ts [seeds=40] [years=20] [difficulty=normal] [--write]
 * The CI form is 40 seeds, three sizes, 20 years, two bots (tests/event-director.test.ts runs it). The release form is
 * 200 seeds and 50 years: `tools/event-careers.ts 200 50 all --write` writes its tables into docs/studio/events/CAREER_RESULTS.md.
 */
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import type {Difficulty} from '../src/domain/events.js';
import {runCareer,type Bot,type CareerResult,type CompanySize} from './events/career-model.js';
import {runChecks} from './events/checks.js';

export function careers(seeds:number,years:number,difficulty:Difficulty,sizes:readonly CompanySize[]=['small','medium','large'],bots:readonly Bot[]=['absent','ordinary','prudent']):CareerResult[] {
  const list:CareerResult[]=[];
  for(let seed=1;seed<=seeds;seed++)for(const size of sizes)for(const bot of bots)list.push(runCareer({seed:seed*7919,size,bot,years,difficulty}));
  return list;
}
if(process.argv[1]?.endsWith('event-careers.ts')) {
  const seeds=Number(process.argv[2]??40),years=Number(process.argv[3]??20),difficulty=(process.argv[4]??'normal') as Difficulty,write=process.argv.includes('--write'),started=performance.now();
  const sections:string[]=[];
  for(const level of difficulty==='all' as string?['gentle','normal','harsh'] as Difficulty[]:[difficulty]) {
    const list=careers(seeds,years,level,['small','medium','large','growing']),checks=runChecks(list),struck=list.flatMap(career=>career.events.filter(event=>event.struck));
    const perYear=(size:CompanySize,bot:Bot)=>{const own=list.filter(career=>career.options.size===size&&career.options.bot===bot);return (own.reduce((sum,career)=>sum+career.events.filter(event=>event.struck).length,0)/own.reduce((sum,career)=>sum+(career.days-(career.graceEndedDay??career.days))/360,0)).toFixed(2);};
    const lines=[`## ${level}: ${seeds} seeds × 4 sizes × 3 bots × ${years} years (${list.length} careers, ${struck.length} struck events, ${list.reduce((sum,career)=>sum+career.events.length-career.events.filter(event=>event.struck).length,0)} false alarms, ${list.reduce((sum,career)=>sum+career.good.length,0)} opportunities)`,'','| Check | Result | Figure | What is measured |','|---|---|---|---|',...checks.map(check=>`| ${check.id} | ${check.pass?'pass':'FAIL'} | ${check.value} | ${check.what} |`),'',`Struck negative events per 360 days after grace: ${(['small','medium','large','growing'] as const).map(size=>`${size} absent ${perYear(size,'absent')}, ordinary ${perYear(size,'ordinary')}, prudent ${perYear(size,'prudent')}`).join('; ')}.`,''];
    console.log(lines.join('\n'));sections.push(...lines);
  }
  console.log(`${Math.round(performance.now()-started)} ms`);
  // The tables replace everything below the marker; the account of what was changed above it is written by hand.
  if(write){const file=new URL('../docs/studio/events/CAREER_RESULTS.md',import.meta.url),marker='<!-- tables below are written by tools/event-careers.ts -->',old=existsSync(file)?readFileSync(file,'utf8'):'',head=old.includes(marker)?old.slice(0,old.indexOf(marker)):'# Event careers: results\n\n';writeFileSync(file,`${head}${marker}\n\n${sections.join('\n')}`);}
}
