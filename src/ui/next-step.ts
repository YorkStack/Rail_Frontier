import type {GameState,Id} from '../domain/model.js';
import {translate} from '../i18n/index.js';
import {quickServicePlan} from './quick-service.js';

export interface NextStepHost {
  state():Readonly<GameState>;
  /** False while the menu, a tool panel or a dialog covers the map, or the guided first ride leads. */
  quiet():boolean;
  buildStation(townId:Id<'town'>|null):void;buildTrack():void;buyTrain():void;
}

/** What a beginner in free play should do next, until the first train earns money. Null when nothing is owed. */
export function nextStep(state:Readonly<GameState>):{key:string;town:{id:Id<'town'>;name:string}|null;action:'station'|'track'|'train'}|null {
  if(state.learning?.status==='active')return null;
  const plan=quickServicePlan(state,[]);
  if(plan.kind==='served')return null;
  const open=state.towns.find(town=>!state.stations.some(station=>station.townId===town.id))??null;
  if(plan.kind==='need-stations')return {key:state.stations.length?'next.station.second':'next.station.first',town:open,action:'station'};
  if(plan.kind==='need-track')return {key:'next.track',town:null,action:'track'};
  return {key:'next.train',town:null,action:'train'};
}

/** One line and one button at the top of the map: the step that is due, in the order station, station, track, train. */
export function installNextStep(host:NextStepHost):void {
  const box=document.createElement('div');box.id='next-step';box.dataset.noTranslate='';box.hidden=true;box.setAttribute('role','status');
  const text=document.createElement('span'),button=document.createElement('button');button.type='button';box.append(text,button);document.body.append(box);
  let shown='';
  const sync=()=>{
    const step=host.quiet()?null:nextStep(host.state());box.hidden=!step;if(!step)return;
    const key=`${step.key}:${step.town?.id??''}:${document.documentElement.lang}`;if(key===shown)return;shown=key;
    text.textContent=translate(step.key,{town:step.town?.name??''});button.textContent=translate(`${step.key}.action`,{town:step.town?.name??''});
    button.onclick=()=>{if(step.action==='station')host.buildStation(step.town?.id??null);else if(step.action==='track')host.buildTrack();else host.buyTrain();};
  };
  setInterval(sync,400);sync();
}
