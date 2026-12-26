import type { GameState } from '../domain/model.js';
import { ECONOMY_INTERVAL_TICKS } from './clock.js';

export const MONTHS_PER_YEAR=12;
export const DAYS_PER_YEAR=360;
/** Year lengths a company can choose when it is founded. Economic days, and everything counted per day, never change. */
export const CALENDAR_OPTIONS=Object.freeze([360,60] as const);
export type DaysPerYear=typeof CALENDAR_OPTIONS[number];
type Calendar=Partial<Pick<GameState,'daysPerYear'>>;
/** The one place that knows this company's calendar: days in a year and in a month. */
export function calendarOf(state:Calendar):{daysPerYear:number;daysPerMonth:number} {
  const daysPerYear=state.daysPerYear??DAYS_PER_YEAR;return {daysPerYear,daysPerMonth:daysPerYear/MONTHS_PER_YEAR};
}
/** Choose the calendar of a new company. A running one keeps its calendar, because dates of past events depend on it. */
export function chooseCalendar<T extends Pick<GameState,'tick'|'daysPerYear'>>(state:T,daysPerYear:DaysPerYear):T {
  if(state.tick!==0)throw new Error('The calendar is fixed once a company has started');
  if(!CALENDAR_OPTIONS.includes(daysPerYear))throw new Error('Unknown calendar');
  state.daysPerYear=daysPerYear;return state;
}
export const dayAt=(tick:number):number=>Math.floor(tick/ECONOMY_INTERVAL_TICKS);
export const elapsedDays=(state:Pick<GameState,'tick'>):number=>dayAt(state.tick);
export const yearAt=(state:Pick<GameState,'startingYear'>&Calendar,tick:number):number=>state.startingYear+Math.floor(dayAt(tick)/calendarOf(state).daysPerYear);
/** Calendar months since the company was founded. */
export const monthAt=(state:Calendar,tick:number):number=>Math.floor(dayAt(tick)/calendarOf(state).daysPerMonth);
export const currentYear=(state:Pick<GameState,'tick'|'startingYear'>&Calendar):number=>yearAt(state,state.tick);
export const dayOfYear=(state:Pick<GameState,'tick'>&Calendar):number=>elapsedDays(state)%calendarOf(state).daysPerYear+1;
