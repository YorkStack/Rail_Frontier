import {climateFor,SPELL_KINDS,type Climate,type SpellKind} from '../content/weather.js';
import {CHANNEL,textHash,unitHash} from './event-hash.js';

/**
 * Regional weather as a pure function of world seed, region and day. It is fixed for the whole game when the company is
 * founded: no stream is advanced, so saving, loading, building or the order of systems cannot change it, and the forecast is
 * the same function read ahead. Three slow indices from 0 to 4 and at most one short spell at a time.
 */
export type WeatherLevel='calm'|'unsettled'|'severe';
export interface Spell {kind:SpellKind;severe:boolean;/** 1 on its first day. */day:number;lengthDays:number}
export interface WeatherDay {day:number;/** 0 is January. */month:number;wetness:number;snowpack:number;dryness:number;spell:Spell|null;level:WeatherLevel}
export interface WeatherKey {seed:number;campaignId:string;daysPerYear:number}

const SPELL_BLOCK_DAYS=5,SEVERE_SHARE=.25;
const clampIndex=(value:number):number=>Math.max(0,Math.min(4,Math.round(value)));
/** Two uniform numbers summed: between -1 and 1, mostly near 0. */
const anomaly=(seed:number,index:number,channel:number):number=>unitHash(seed,index,CHANNEL.weather,channel)+unitHash(seed,index,CHANNEL.weather,channel+1)-1;

function indexAt(climate:Climate,table:readonly number[],seed:number,day:number,daysPerYear:number,channel:number,yearShiftDays:number):number {
  const monthDays=daysPerYear/12,position=(day%daysPerYear)/monthDays-.5,a=Math.floor(position),fraction=position-a,target=table[(a+12)%12]!*(1-fraction)+table[(a+1+12)%12]!*fraction;
  // One anomaly for the whole year (a hard winter, a dry summer) and a smaller one that drifts from block to block.
  const blockDays=Math.max(1,daysPerYear/60),block=Math.floor(day/blockDays),part=day/blockDays-block;
  const yearly=anomaly(seed,Math.floor((day+yearShiftDays)/daysPerYear),channel)*1.5,drift=(anomaly(seed,block,channel+10)*(1-part)+anomaly(seed,block+1,channel+10)*part)*.8;
  void climate;
  // Where the table says "none", no anomaly makes some: there is no snow in July.
  return clampIndex(target+(yearly+drift)*Math.min(1,.2+target));
}

function spellAt(climate:Climate,seed:number,day:number,daysPerYear:number):Spell|null {
  const block=Math.floor(day/SPELL_BLOCK_DAYS),month=Math.floor(((block*SPELL_BLOCK_DAYS)%daysPerYear)/(daysPerYear/12));
  // A short year has fewer days per season; per day a spell is twice as likely there, so a year still has a character.
  const scale=daysPerYear<360?2:1,pick=unitHash(seed,block,CHANNEL.weather,40);
  let sum=0,kind:SpellKind|null=null;
  for(const candidate of SPELL_KINDS){sum+=Math.min(.6,climate.spells[candidate][month]!*scale);if(pick<sum){kind=candidate;break;}}
  if(!kind)return null;
  const severe=unitHash(seed,block,CHANNEL.weather,41)<SEVERE_SHARE,lengthDays=1+Math.floor(unitHash(seed,block,CHANNEL.weather,42)*3)+(severe?1:0);
  const start=block*SPELL_BLOCK_DAYS+Math.floor(unitHash(seed,block,CHANNEL.weather,43)*(SPELL_BLOCK_DAYS-lengthDays+1));
  return day>=start&&day<start+lengthDays?{kind,severe,day:day-start+1,lengthDays}:null;
}

const regionSeed=(key:WeatherKey):number=>(key.seed^textHash(key.campaignId))>>>0;
const remembered=new Map<string,Map<number,WeatherDay>>();
/** The weather of one day. Results are remembered, since the director reads the same fortnight every day; being a pure
 * function of its arguments, a remembered day is the same day. */
export function weatherAt(key:WeatherKey,day:number):WeatherDay {
  const name=`${key.seed}|${key.campaignId}|${key.daysPerYear}`;let days=remembered.get(name);
  if(!days){if(remembered.size>64)remembered.clear();days=new Map();remembered.set(name,days);}
  let found=days.get(day);
  if(!found){if(days.size>2_048)days.clear();found=Object.freeze(computeWeather(key,day));days.set(day,found);}
  return found;
}
function computeWeather(key:WeatherKey,day:number):WeatherDay {
  const climate=climateFor(key.campaignId),seed=regionSeed(key),{daysPerYear}=key;
  const wetness=indexAt(climate,climate.wetness,seed,day,daysPerYear,0,0),snowpack=indexAt(climate,climate.snowpack,seed,day,daysPerYear,2,daysPerYear/2),dryness=indexAt(climate,climate.dryness,seed,day,daysPerYear,4,0),spell=spellAt(climate,seed,day,daysPerYear);
  const level:WeatherLevel=spell?.severe||wetness===4?'severe':spell||wetness===3||dryness>=3?'unsettled':'calm';
  return {day,month:Math.floor((day%daysPerYear)/(daysPerYear/12)),wetness,snowpack,dryness,spell,level};
}

export interface ForecastDay {day:number;/** Tomorrow is exact; further days are one step uncertain. */exact:boolean;wetness:[number,number];snowpack:[number,number];dryness:[number,number];spell:SpellKind|null;severe:boolean;level:WeatherLevel}
/** The next days as the weather strip shows them: the same function read ahead and blurred on purpose. It never names a spell
 * that will not come, and never hides one that will. */
export function forecast(key:WeatherKey,today:number,days=3):ForecastDay[] {
  return Array.from({length:days},(_,offset)=>{
    const weather=weatherAt(key,today+offset+1),exact=offset===0,band=(value:number):[number,number]=>exact?[value,value]:[Math.max(0,value-1),Math.min(4,value+1)];
    return {day:weather.day,exact,wetness:band(weather.wetness),snowpack:band(weather.snowpack),dryness:band(weather.dryness),spell:weather.spell?.kind??null,severe:weather.spell?.severe??false,level:weather.level};
  });
}
/** One sentence for the quarter: how the coming 90 days compare with the region's table. */
export function seasonOutlook(key:WeatherKey,today:number):{snow:-1|0|1;wet:-1|0|1;dry:-1|0|1} {
  const climate=climateFor(key.campaignId),sum={snow:0,wet:0,dry:0},monthDays=key.daysPerYear/12,days=Math.round(key.daysPerYear/4);
  for(let offset=1;offset<=days;offset+=3){const weather=weatherAt(key,today+offset),month=Math.floor(((today+offset)%key.daysPerYear)/monthDays);sum.snow+=weather.snowpack-climate.snowpack[month]!;sum.wet+=weather.wetness-climate.wetness[month]!;sum.dry+=weather.dryness-climate.dryness[month]!;}
  const sign=(value:number):-1|0|1=>{const mean=value/Math.ceil(days/3);return mean>.5?1:mean<-.5?-1:0;};
  return {snow:sign(sum.snow),wet:sign(sum.wet),dry:sign(sum.dry)};
}
