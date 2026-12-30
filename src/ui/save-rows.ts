import type {SaveSummary} from '../application/ports.js';
import {currencyOf,translate,translateSource} from '../i18n/index.js';
import {currentYear,dayOfYear} from '../simulation/calendar.js';

const REGIONS:Readonly<Record<string,string>>={'norwegian-fjords':'Norwegian Fjords','middle-rhine':'Middle Rhine','tyne-wear-coast':'Tyne & Wear Coast'};

/** Names the game gave a save are shown in the player's language; names the player typed stay as they are. */
export function slotTitle(name:string):string {
  if(name==='Autosave')return translate('saves.autosave');
  const company=/^(.+) company$/.exec(name);if(company&&Object.values(REGIONS).includes(company[1]!))return translate('saves.company',{region:translateSource(company[1]!)});
  const day=/^(.+) · Day (\d+)$/.exec(name);if(day)return `${translateSource(day[1]!)} · ${translate('shell.ledgerDay',{day:day[2]!})}`;
  return name;
}
/** "Norwegian Fjords · Day 28 · 1901 · NOK 2,551,363" */
export function slotFacts(summary:SaveSummary):string {
  const state={...summary},year=currentYear(state),region=REGIONS[summary.campaignId];
  return [...(region?[translateSource(region)]:[]),translate('Day {day} · {year}',{day:dayOfYear(state),year:String(year)}),currencyOf(summary.campaignId,year,summary.cash)].join(' · ');
}
