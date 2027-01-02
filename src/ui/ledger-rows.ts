import type {GameState,Transaction} from '../domain/model.js';
import {calendarOf} from '../simulation/calendar.js';

export interface LedgerRow {day:number;category:Transaction['category'];title:string;amount:number}
const ticksPerDay=1200;
const titles:Partial<Record<Transaction['category'],string>>={passenger:'Passenger fares',mail:'Mail delivered',freight:'Freight delivered',maintenance:'Running costs',overhaul:'Overhaul',renewal:'Track renewal',incident:'Event costs'};

/** Newest first. Recurring entries are summed per day, and sums that would print as zero are left out. */
export function ledgerRows(ledger:readonly Transaction[],limit=5):LedgerRow[] {
  const rows:LedgerRow[]=[],groups=new Map<string,LedgerRow>();let oldestDay=Infinity;
  for(let index=ledger.length-1;index>=0;index--){
    const entry=ledger[index]!,day=Math.floor(entry.tick/ticksPerDay)+1;
    if(day<oldestDay&&rows.filter(visible).length>=limit)break;
    oldestDay=day;
    const recurring=titles[entry.category],key=`${day}:${entry.category}`,known=recurring?groups.get(key):undefined;
    if(known){known.amount+=entry.amount;continue;}
    const row:LedgerRow={day,category:entry.category,title:recurring??entry.description.replace(/^Station upgrade to .*/,'Station upgrade'),amount:entry.amount};
    rows.push(row);if(recurring)groups.set(key,row);
  }
  return rows.filter(visible).slice(0,limit);
}
/** Amounts are minor units; anything below half a major unit is displayed as 0. */
const visible=(row:LedgerRow)=>Math.abs(row.amount)>=50;

/** A ledger day as the clock shows it: the day of its year and the year, never the count of days since the company was founded. */
export function ledgerDate(state:Pick<GameState,'startingYear'|'daysPerYear'>,day:number):{day:number;year:number} {
  const {daysPerYear}=calendarOf(state),elapsed=Math.max(0,day-1);
  return {day:elapsed%daysPerYear+1,year:state.startingYear+Math.floor(elapsed/daysPerYear)};
}
