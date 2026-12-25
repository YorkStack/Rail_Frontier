import type {GameState,Id,Town} from '../domain/model.js';
import {lessonTownIds,nextLessonTown,strayLessonStations,type TutorialPrompt} from './tutorial.js';
import {stationBearingDegrees} from './station-direction.js';

/** Which tool panel the player has open; only the matching tool makes the card compact. */
export type FirstRideTool='station'|'track'|'office'|null;

export interface FirstRideContext {
  tool:FirstRideTool;
  /** Position of the gold station preview while the station tool is open. */
  ghost:{x:number;z:number}|null;
  /** Catchment radius of the station class currently selected in the station tool. */
  ghostRadiusM:number;
  /** A finished sketch exists in the track tool (it may still be checked or rejected). */
  draftComplete:boolean;
  speed:number;
}

export interface FirstRideCard {
  step:number;total:number;stage:TutorialPrompt['stage'];
  titleKey:string;textKey:string;params:Record<string,string|number>;
  /** The single gold button of the card. Null while the open tool holds the gold button. */
  actionKey:string|null;action:TutorialPrompt['action'];
  /** Small secondary button that repairs a wrong station preview. */
  recovery:{key:string;townId:Id<'town'>}|null;
  compact:boolean;
}

const toolFor:Record<TutorialPrompt['action'],FirstRideTool>={station:'station',track:'track',operations:'office',observe:null};
const horizontal=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);

/** True when a station preview at this spot would serve the town (same rule as the build command, with a little margin). */
export function ghostServesTown(ghost:{x:number;z:number},town:Pick<Town,'position'>,radiusM:number):boolean {
  return horizontal(ghost,town.position)<=radiusM*.95;
}

/** Platform direction that points along the line to the other lesson town, 0–175° in 5° steps. */
export function lessonStationDegrees(state:Pick<GameState,'towns'>,townId:Id<'town'>):number|null {
  const ids=lessonTownIds(state),town=state.towns.find(item=>item.id===townId),other=state.towns.find(item=>item.id!==townId&&ids.includes(item.id));
  if(!town||!other)return null;
  const degrees=stationBearingDegrees(town.position,other.position);return degrees===null?null:degrees%180;
}

/** Chooses the one instruction the guided card shows for the current stage and open tool. */
export function firstRideCard(state:Readonly<GameState>,prompt:TutorialPrompt,context:FirstRideContext):FirstRideCard {
  const [fromId,toId]=lessonTownIds(state),name=(id:Id<'town'>|null|undefined)=>state.towns.find(town=>town.id===id)?.name??'',from=name(fromId),to=name(toId);
  const matching=toolFor[prompt.action]!==null&&context.tool===toolFor[prompt.action];
  const base={step:prompt.step,total:prompt.total,stage:prompt.stage,action:prompt.action,recovery:null,compact:matching} satisfies Partial<FirstRideCard>;
  const card=(titleKey:string,textKey:string,actionKey:string,params:Record<string,string|number>={},extra:Partial<FirstRideCard>={}):FirstRideCard=>({...base,titleKey,textKey,params:{from,to,...params},actionKey:matching?null:actionKey,...extra});
  if(prompt.stage==='station-one'||prompt.stage==='station-two') {
    const townId=nextLessonTown(state)??fromId!,town=state.towns.find(item=>item.id===townId),title=`ride.${prompt.stage}.title`,params={town:name(townId)};
    if(matching&&town&&context.ghost&&!ghostServesTown(context.ghost,town,context.ghostRadiusM))return card(title,'ride.station.far','ride.action.station',params,{recovery:{key:'ride.station.reset',townId}});
    if(matching)return card(title,'ride.station.open','ride.action.station',params);
    const stray=strayLessonStations(state).length>0;
    return card(title,stray?'ride.station.stray':`ride.${prompt.stage}.text`,'ride.action.station',params);
  }
  if(prompt.stage==='track-planned')return card('ride.track-planned.title',matching?context.draftComplete?'ride.track.drawn':'ride.track.open':'ride.track.closed','ride.action.track');
  if(prompt.stage==='track-built')return card('ride.track-built.title','ride.track-built.text','ride.action.track');
  if(prompt.stage==='train-bought')return card('ride.train-bought.title',matching?'ride.train.open':'ride.train.closed','ride.action.office');
  if(prompt.stage==='service-started')return card('ride.service-started.title',matching?'ride.service.open':'ride.service.closed','ride.action.send');
  const train=state.trains.find(item=>item.id===state.learning?.bound.trainId),route=state.routes.find(item=>item.id===train?.routeId),next=route&&train?route.stops[state.operations.trainServices[train.id]?.nextStopIndex??0]:undefined;
  const destination=name(state.stations.find(station=>station.id===next)?.townId)||to;
  return card('ride.first-revenue.title',context.speed===0?'ride.revenue.paused':'ride.revenue.running','ride.action.follow',{destination});
}
