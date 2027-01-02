import type {GameState,Id} from '../domain/model.js';
import {translate} from '../i18n/index.js';
import {consistFigures} from '../simulation/forecast.js';
import {quickServicePlan} from './quick-service.js';

export interface NextStepHost {
  state():Readonly<GameState>;
  /** False while the menu, a tool panel or a dialog covers the map, or the guided first ride leads. */
  quiet():boolean;
  buildStation(townId:Id<'town'>|null):void;buildTrack():void;buyTrain():void;watchTrain(trainId:Id<'train'>):void;
}

/** True from the first fare, freight or mail payment on; monthly ledger summaries keep the category. */
export const hasEarned=(state:Readonly<GameState>):boolean=>state.company.ledger.some(entry=>entry.amount>0&&(entry.category==='passenger'||entry.category==='freight'||entry.category==='mail'));

/** What a beginner in free play should do next, until the first train earns money. Null when nothing is owed. */
export function nextStep(state:Readonly<GameState>):{key:string;town:{id:Id<'town'>;name:string}|null;action:'station'|'track'|'train'|'watch';trainId?:Id<'train'>}|null {
  if(state.learning?.status==='active')return null;
  // Once a train has earned money the beginner's line has done its work for good: a later station pair without
  // a through train is the adviser's business, not a "your line lacks a train" that stays for years.
  if(hasEarned(state))return null;
  const plan=quickServicePlan(state,[]),running=state.trains.find(item=>item.routeId!==null);
  // The first train is under way but has not earned yet: show it, so that the player sees the railway work.
  // That holds as well while a second pair of stations waits for its own train.
  if(running)return {key:consistFigures(running).seats>0?'next.watch':'next.watch.freight',town:null,action:'watch',trainId:running.id};
  if(plan.kind==='served')return null;
  const open=state.towns.find(town=>!state.stations.some(station=>station.townId===town.id))??null;
  if(plan.kind==='need-stations')return {key:state.stations.length?'next.station.second':'next.station.first',town:open,action:'station'};
  if(plan.kind==='need-track')return {key:'next.track',town:null,action:'track'};
  return {key:'next.train',town:null,action:'train'};
}

/** One line and one button at the top of the map: the step that is due, in the order station, station, track, train. */
export function installNextStep(host:NextStepHost):void {
  const box=document.createElement('div');box.id='next-step';box.dataset.noTranslate='';box.hidden=true;box.setAttribute('aria-live','polite');
  const text=document.createElement('span'),button=document.createElement('button');button.type='button';box.append(text,button);document.body.append(box);
  let shown='';
  const sync=()=>{
    // The camera help explains the mouse first; the line would lie across it.
    const help=document.querySelector<HTMLElement>('#camera-help'),step=host.quiet()||help&&!help.hidden?null:nextStep(host.state());box.hidden=!step;if(!step)return;
    const key=`${step.key}:${step.town?.id??''}:${document.documentElement.lang}`;if(key===shown)return;shown=key;
    text.textContent=translate(step.key,{town:step.town?.name??''});button.textContent=translate(`${step.key}.action`,{town:step.town?.name??''});
    button.onclick=()=>{if(step.action==='station')host.buildStation(step.town?.id??null);else if(step.action==='track')host.buildTrack();else if(step.action==='watch'&&step.trainId)host.watchTrain(step.trainId);else host.buyTrain();};
  };
  // Not at once: the host may still be setting itself up when this is installed.
  setInterval(()=>{try{sync();}catch{box.hidden=true;}},400);
}
