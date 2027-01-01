import type {GameState,Id} from '../domain/model.js';
import {translate} from '../i18n/index.js';
import {quickServicePlan} from './quick-service.js';

export interface NextStepHost {
  state():Readonly<GameState>;
  /** False while the menu, a tool panel or a dialog covers the map, or the guided first ride leads. */
  quiet():boolean;
  buildStation(townId:Id<'town'>|null):void;buildTrack():void;buyTrain():void;watchTrain(trainId:Id<'train'>):void;
}

/** What a beginner in free play should do next, until the first train earns money. Null when nothing is owed. */
export function nextStep(state:Readonly<GameState>):{key:string;town:{id:Id<'town'>;name:string}|null;action:'station'|'track'|'train'|'watch';trainId?:Id<'train'>}|null {
  if(state.learning?.status==='active')return null;
  const plan=quickServicePlan(state,[]);
  // The first train is under way but has not earned yet: show it, so that the player sees the railway work.
  if(plan.kind==='served'){const train=state.trains.find(item=>item.routeId!==null),earned=state.company.ledger.some(entry=>entry.category==='passenger'||entry.category==='freight'||entry.category==='mail');return train&&!earned?{key:'next.watch',town:null,action:'watch',trainId:train.id}:null;}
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
    const step=host.quiet()?null:nextStep(host.state());box.hidden=!step;if(!step)return;
    const key=`${step.key}:${step.town?.id??''}:${document.documentElement.lang}`;if(key===shown)return;shown=key;
    text.textContent=translate(step.key,{town:step.town?.name??''});button.textContent=translate(`${step.key}.action`,{town:step.town?.name??''});
    button.onclick=()=>{if(step.action==='station')host.buildStation(step.town?.id??null);else if(step.action==='track')host.buildTrack();else if(step.action==='watch'&&step.trainId)host.watchTrain(step.trainId);else host.buyTrain();};
  };
  // Not at once: the host may still be setting itself up when this is installed.
  setInterval(()=>{try{sync();}catch{box.hidden=true;}},400);
}
