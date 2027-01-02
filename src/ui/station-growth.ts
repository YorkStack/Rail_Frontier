import {quoteStationExpansion} from '../application/stations.js';
import type {CommandResult,GameCommand} from '../application/ports.js';
import {FREIGHT_PER_STOP} from '../content/station-modules.js';
import type {GameState,Id,Vec3} from '../domain/model.js';
import {translate,translateSource} from '../i18n/index.js';
import {compileCurve,type TrackGeometry} from '../rail/geometry.js';
import {stationHasExternalConnection} from '../rail/station-layout.js';
import {stationSuggestions,type StationSuggestion} from '../simulation/station-advice.js';
import {LEVEL_CROSSING_PRICE,type CrossingCandidate} from '../world/level-crossings.js';
import type {Terrain} from '../world/terrain.js';
import {refusalMessage} from './branch-planning.js';

/** A railway can only cut a town off from its station once the town has a station and track leads out of it (blind test 2: the card came up before anything was built). */
export const crossingConcerns=(state:Readonly<GameState>,townId:string):boolean=>state.stations.some(station=>station.townId===townId&&stationHasExternalConnection(state,station));
export interface StationGrowthHost {
  state():Readonly<GameState>;terrain():Terrain;dispatch(command:GameCommand):CommandResult;toast(message:string):void;money(amount:number):string;
  /** False while a message is on screen. Without it every note is shown at once. */
  toastIdle?():boolean;
  /** Draws planned track on the map and looks at a place; null removes the drawing. */
  preview(geometries:readonly TrackGeometry[]|null,focus:Vec3|null):void;
  guided():boolean;stationName(id:string):string;
  /** Places where a crossing would reopen a street, and doors cut off per town, from the road planner. */
  crossings():{candidates:CrossingCandidate[];blocked:Record<string,number>;
    /** The railway revision these facts were derived for. */
    revision:number};
}
type Card=
  | {key:string;kind:'track'|'goods-shed';stationId:Id<'station'>;cost:number;text:string}
  | {key:string;kind:'crossing';candidate:CrossingCandidate;cost:number;text:string};
const make=<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={},text=''):HTMLElementTagNameMap[K]=>{const node=document.createElement(tag);for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);if(text)node.textContent=text;return node;};
const DAY_TICKS=1200;

/** Suggestion cards for station growth and level crossings, the same offers on the station card,
 * and the crossings that come with a new line through a town. One card at a time; every build
 * needs the player's click, except the crossings of a line the player has just paid for. */
/** After the player has answered a station's card, another station's card keeps quiet for this many days. */
export const CARD_PAUSE_DAYS=20;
export function createStationGrowthUi(host:StationGrowthHost) {
  const card=make('aside',{id:'growth-card',class:'growth-card','data-no-translate':'',hidden:'','aria-live':'polite'}),copy=make('p'),show=make('button',{type:'button',class:'growth-show'}),build=make('button',{type:'button',class:'growth-build'}),later=make('button',{type:'button',class:'growth-later'});
  const actions=make('div',{class:'growth-actions'});actions.append(build,show,later);card.append(copy,actions);document.body.append(card);
  let current:Card|null=null,lastSync=0,cacheKey='',cached:StationSuggestion[]=[],autoFrom=-1,autoLeft=0,known=new Set<string>();
  let answered:{stationId:Id<'station'>|null;day:number}={stationId:null,day:-CARD_PAUSE_DAYS};
  const candidateKey=(candidate:CrossingCandidate)=>`${Math.round(candidate.position.x)}:${Math.round(candidate.position.z)}`;
  const townName=(id:string|null)=>host.state().towns.find(town=>town.id===id)?.name??'';
  const placeName=(suggestion:StationSuggestion)=>townName(suggestion.townId)||host.stationName(suggestion.stationId);
  const suggestions=(state:Readonly<GameState>)=>{
    const key=`${Math.floor(state.tick/DAY_TICKS)}:${state.railway.revision}:${Object.keys(state.operations.advice.dismissedUntilDay).length}:${state.stations.map(station=>station.layout.kind==='single-platform'?`${station.layout.tracks?.length??0}${station.layout.freight?1:0}`:'').join('')}`;
    if(key!==cacheKey){cacheKey=key;cached=stationSuggestions(state,host.terrain());}return cached;
  };
  function pick(state:Readonly<GameState>):Card|null {
    // Before the first line there is nothing to improve; the road plan may still belong to the company shown before.
    if(state.stations.length<2)return null;
    const day=Math.floor(state.tick/DAY_TICKS),silent=(key:string)=>(state.operations.advice.dismissedUntilDay[key]??0)>day,roads=host.crossings();
    // A town cut in two comes first: its houses have no way to the station at all. Not while the crossings of a new line are still being built.
    if(autoLeft<=0&&roads.revision===state.railway.revision)for(const candidate of roads.candidates){const key=`crossing:${candidate.townId}`,cut=roads.blocked[candidate.townId]??0;if(cut>0&&!silent(key)&&crossingConcerns(state,candidate.townId))return {key,kind:'crossing',candidate,cost:LEVEL_CROSSING_PRICE,text:translate('net.crossing.card',{town:townName(candidate.townId),count:cut})};}
    const first=suggestions(state)[0];if(!first)return null;
    // One station at a time: after a card is answered, the next station's card waits (blind test 2: three stations asked for a second track in twenty days).
    if(first.stationId!==answered.stationId&&day<answered.day+CARD_PAUSE_DAYS)return null;
    const text=first.kind==='goods-shed'?translate('net.station.card.shed',{town:placeName(first),units:first.value,limit:FREIGHT_PER_STOP['goods-shed'],base:FREIGHT_PER_STOP.base}):first.cause==='platform-wait'?translate(day<10?'net.station.card.track.young':'net.station.card.track',{town:placeName(first),hours:Math.round(first.value/50)}):translate('net.station.card.track.town',{town:placeName(first)});
    return {key:first.key,kind:first.kind,stationId:first.stationId,cost:first.cost,text:first.monthlyProfit?`${text} ${translate('net.station.card.gain',{amount:host.money(first.monthlyProfit)})}`:text};
  }
  const stationCentre=(stationId:Id<'station'>):Vec3|null=>{const state=host.state(),station=state.stations.find(item=>item.id===stationId);return state.railway.nodes.find(node=>node.id===station?.nodeId)?.position??null;};
  function reveal(item:Card):void {
    if(item.kind==='crossing'){host.preview(null,item.candidate.position);return;}
    const quote=quoteStationExpansion(host.state() as GameState,host.terrain(),item.stationId,item.kind);
    host.preview(quote.ok&&quote.track?quote.track.curves.map(curve=>compileCurve(curve)):null,stationCentre(item.stationId));
  }
  /** Builds what a card or a station button offers. Returns whether it was built. */
  function construct(item:{kind:'track'|'goods-shed';stationId:Id<'station'>}|{kind:'crossing';candidate:CrossingCandidate}):boolean {
    const state=host.state();let result:CommandResult,done:string,cost:number;
    if(item.kind==='crossing'){cost=LEVEL_CROSSING_PRICE;result=host.dispatch({type:'buildLevelCrossing',position:{x:item.candidate.position.x,z:item.candidate.position.z},roadHeadingRad:item.candidate.roadHeadingRad,quotedCost:cost,expectedRevision:state.railway.revision});done=translate('net.crossing.built',{town:townName(item.candidate.townId)});}
    else {
      const quote=quoteStationExpansion(state as GameState,host.terrain(),item.stationId,item.kind);if(!quote.ok){host.toast(quote.reason==='full'||quote.reason==='no-platform'||quote.reason==='unconnected'?translate(`net.station.refusal.${quote.reason}`):refusalMessage(quote.reason));return false;}
      cost=quote.cost;result=host.dispatch({type:'expandStation',stationId:item.stationId,option:item.kind,quotedCost:cost,expectedRevision:state.railway.revision});done=translate(item.kind==='track'?'net.station.built.track':'net.station.built.shed',{station:host.stationName(item.stationId)});
    }
    host.preview(null,null);cacheKey='';
    host.toast(result.ok?done:/Insufficient funds/.test(result.reason)?translate('net.station.cash',{cost:host.money(cost)}):translateSource(result.reason));return result.ok;
  }
  function render():void {
    const state=host.state(),next=host.guided()?null:pick(state);
    if(next?.key!==current?.key&&current)host.preview(null,null);
    current=next;card.hidden=!current;if(!current){copy.textContent='';return;}
    copy.textContent=current.text;build.textContent=translate(current.kind==='crossing'?'net.crossing.build':'net.station.build',{cost:host.money(current.cost)});build.disabled=state.company.cash<current.cost;
    show.textContent=translate('net.station.show');later.textContent=translate('net.station.later');
  }
  const answer=(item:Card)=>{if(item.kind!=='crossing')answered={stationId:item.stationId,day:Math.floor(host.state().tick/DAY_TICKS)};};
  build.onclick=()=>{const item=current;if(item&&construct(item)){answer(item);render();}};
  show.onclick=()=>{if(current)reveal(current);};
  later.onclick=()=>{if(!current)return;answer(current);host.dispatch({type:'dismissAdvice',key:current.key});host.preview(null,null);cacheKey='';render();};
  /** Crossings for a line the player has just built: every street the new track cut gets its crossing, charged one by one. */
  function autoCrossings():void {
    const state=host.state(),roads=host.crossings();
    // Wait until the streets have been derived again for the railway as it is now.
    if(autoLeft<=0||state.railway.revision<autoFrom||roads.revision!==state.railway.revision)return;
    const candidate=roads.candidates.find(item=>!known.has(candidateKey(item)));
    if(!candidate||state.company.cash<LEVEL_CROSSING_PRICE){autoLeft=0;return;}
    const result=host.dispatch({type:'buildLevelCrossing',position:{x:candidate.position.x,z:candidate.position.z},roadHeadingRad:candidate.roadHeadingRad,quotedCost:LEVEL_CROSSING_PRICE,expectedRevision:state.railway.revision});
    known.add(candidateKey(candidate));autoLeft--;if(result.ok)notes.push(translate('net.crossing.auto',{town:townName(candidate.townId),cost:host.money(LEVEL_CROSSING_PRICE)}));
  }
  /** The crossing is built a moment after the line, when the streets are known again. Its note waits until no other message is
   * showing: it must not replace "Track built" or a signed loan, which the player is reading just then. */
  const notes:string[]=[];
  function announce():void {if(notes.length>0&&(host.toastIdle?.()??true))host.toast(notes.shift()!);}
  return {
    sync(force=false):void {const now=performance.now();if(!force&&now-lastSync<500)return;lastSync=now;if(!host.guided())autoCrossings();announce();render();},
    /** Call right after the player has built track: streets the new line cuts get crossings for the next seconds. */
    trackBuilt(before:readonly CrossingCandidate[]):void {known=new Set(before.map(candidateKey));autoFrom=host.state().railway.revision;autoLeft=4;},
    /** Opens the offer for one station, as the adviser and the station card do. */
    open(stationId:Id<'station'>,option:'track'|'goods-shed'):void {const quote=quoteStationExpansion(host.state() as GameState,host.terrain(),stationId,option);host.preview(quote.ok&&quote.track?quote.track.curves.map(curve=>compileCurve(curve)):null,stationCentre(stationId));},
    /** Buttons for the station card: second track and goods shed with their prices, or why not. */
    stationOptions(container:HTMLElement,stationId:Id<'station'>|null):void {
      const state=host.state(),station=stationId?state.stations.find(item=>item.id===stationId):undefined,old=container.querySelector<HTMLElement>('.station-growth-options:not(.siding-options)');
      // The card is refreshed often; the offers are worked out again only when something they depend on has changed.
      const key=!station||!stationId||host.guided()||station.layout.kind!=='single-platform'?'':`${stationId}:${state.railway.revision}:${station.layout.tracks?.length??0}:${station.layout.freight?1:0}:${Math.floor(state.company.cash/1_000_000)}`;
      if(old?.dataset.key===key)return;old?.remove();if(!key||!station||!stationId||station.layout.kind!=='single-platform')return;
      const box=make('div',{class:'station-growth-options','data-no-translate':'','data-key':key}),tracks=1+(station.layout.tracks?.length??0);
      box.append(make('p',{},translate('net.station.facts',{tracks:String(tracks),limit:String(station.layout.freight?FREIGHT_PER_STOP['goods-shed']:FREIGHT_PER_STOP.base)})));
      for(const option of ['track','goods-shed'] as const) {
        const quote=quoteStationExpansion(state as GameState,host.terrain(),stationId,option);
        if(!quote.ok){if(quote.reason!=='full')box.append(make('p',{class:'station-growth-reason'},translate(option==='track'?'net.station.option.track.none':'net.station.option.shed.none',{reason:quote.reason==='no-platform'||quote.reason==='unconnected'?translate(`net.station.refusal.${quote.reason}`):refusalMessage(quote.reason)})));continue;}
        const button=make('button',{type:'button',class:`station-growth-${option}`},translate(option==='track'?'net.station.option.track':'net.station.option.shed',{cost:host.money(quote.cost)}));
        button.disabled=state.company.cash<quote.cost;button.onmouseenter=()=>host.preview(quote.track?quote.track.curves.map(curve=>compileCurve(curve)):null,null);button.onmouseleave=()=>host.preview(null,null);
        button.onclick=()=>{if(construct({kind:option,stationId}))box.remove();};box.append(button);
      }
      container.append(box);
    }
  };
}
