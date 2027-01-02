import {trainNumber} from '../domain/names.js';
import {quotePassingLoop} from '../application/construction.js';
import type {CommandResult,GameCommand} from '../application/ports.js';
import {ENGINEERING_RULES_VERSION} from '../content/engineering-rules.js';
import type {GameState,Id,Train,Vec3} from '../domain/model.js';
import type {PassingLoop} from '../domain/operations.js';
import {translate,translateSource} from '../i18n/index.js';
import {compileCurve,type TrackGeometry} from '../rail/geometry.js';
import {lineDelay,passingLoopProposal} from '../simulation/dispatch-stats.js';
import type {Terrain} from '../world/terrain.js';
import {refusalMessage} from './branch-planning.js';

type Proposal=ReturnType<typeof passingLoopProposal>;
const compassOf=(dx:number,dz:number)=>(['e','se','s','sw','w','nw','n','ne'] as const)[((Math.round(Math.atan2(dz,dx)/(Math.PI/4))%8)+8)%8]!;
/** "Granli North": the nearest town and the side of it the loop lies on. */
export function loopName(state:Pick<GameState,'towns'>,loop:Pick<PassingLoop,'townId'|'direction'>):string {
  const town=state.towns.find(item=>item.id===loop.townId);return town?`${town.name} ${translate(`net.compass.${loop.direction}`)}`:translate(`net.compass.${loop.direction}`);
}
/** Trains are called by their running number everywhere: "Train 2", never by the internal id. */
export const trainName=(state:Pick<GameState,'trains'>,trainId:Id<'train'>):string=>translate('net.train',{number:trainNumber(state,trainId)});
/** Where a held train waits and for whom, in one sentence. */
export function holdText(state:Pick<GameState,'towns'|'operations'|'trains'>,train:Pick<Train,'id'>,stationName:(id:string)=>string):string {
  const hold=state.operations.trainServices[train.id]?.hold;if(!hold)return translateSource('Waiting for clear track');
  if(hold.reason==='closure')return translate('hold.closure');
  const other=hold.otherTrainId?trainName(state,hold.otherTrainId):translate('net.hold.someone'),loop=hold.loopKey?state.operations.network.loops.find(item=>item.key===hold.loopKey):undefined;
  if(loop)return translate('net.hold.loop',{loop:loopName(state,loop),train:other});
  if(hold.stationId)return translate(hold.reason==='platform'?'net.hold.station.platform':'net.hold.station.line',{station:stationName(hold.stationId),train:other});
  return translate('net.hold.line',{train:other});
}

export interface PassingLoopHost {
  state():Readonly<GameState>;terrain():Terrain;dispatch(command:GameCommand):CommandResult;toast(message:string):void;money(amount:number):string;
  /** Draws the planned loop on the map and looks at it; null removes the drawing. */
  preview(geometries:readonly TrackGeometry[]|null,focus:Vec3|null):void;
  /** True while the guided first ride runs: the loop is not offered then. */
  guided():boolean;
  /** The route chosen in the railway office, if its form is open. */
  officeRoute():Id<'route'>|null;
  stationName(id:Id<'station'>):string;
}
const make=<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={},text=''):HTMLElementTagNameMap[K]=>{const node=document.createElement(tag);for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);if(text)node.textContent=text;return node;};

/** "Build passing loop": a box in the railway office beside the busy-line note and one in the
 * track planner. First click shows the place and the price on the map; the second builds. */
export function createPassingLoopUi(host:PassingLoopHost) {
  // In the office the box appears when a line is full; in the planner it is always at hand.
  const boxes=[{selector:'#assign-route .office-action',office:true},{selector:'#route-ports',office:false}].flatMap(({selector,office})=>{
    const anchor=document.querySelector(selector);if(!anchor)return [];
    const box=make('div',{class:'loop-offer','data-no-translate':'',hidden:''}),copy=make('p',{role:'status'}),build=make('button',{type:'button',class:'loop-build'}),cancel=make('button',{type:'button',class:'loop-cancel',hidden:''});
    box.append(copy,build,cancel);anchor.before(box);return [{box,copy,build,cancel,office}];
  });
  let cache:{key:string;routeId:Id<'route'>;proposal:Proposal;at:number}|null=null,confirming:{routeId:Id<'route'>;command:Extract<GameCommand,{type:'buildPassingLoop'}>;name:string;lengthM:number}|null=null,lastSync=0;
  let asked:Id<'route'>|null=null;
  const stationName=(id:Id<'station'>)=>host.stationName(id);
  const routeFor=(state:Readonly<GameState>):Id<'route'>|null=>{
    if(asked&&state.routes.some(route=>route.id===asked))return asked;
    const office=host.officeRoute();if(office&&state.routes.some(route=>route.id===office))return office;
    const delays=lineDelay(state).sort((a,b)=>b.trains/b.capacity-a.trains/a.capacity||b.heldTrainHours30d-a.heldTrainHours30d||a.routeId.localeCompare(b.routeId));
    return delays[0]?.routeId??state.routes[0]?.id??null;
  };
  const proposalFor=(state:Readonly<GameState>,routeId:Id<'route'>):Proposal=>{
    const key=`${routeId}:${state.railway.revision}:${state.operations.terrain.revision}`,now=performance.now();
    if(cache?.key===key&&(!('reason' in cache.proposal)||cache.proposal.reason!=='train'||now-cache.at<2_000))return cache.proposal;
    const proposal=passingLoopProposal(state,host.terrain(),routeId);cache={key,routeId,proposal,at:now};return proposal;
  };
  const stopConfirming=()=>{asked=null;if(confirming){confirming=null;host.preview(null,null);}};
  const shown=(selector:string)=>{const panel=document.querySelector<HTMLElement>(selector);return Boolean(panel&&!panel.hidden);};
  const render=()=>{
    // Nothing to work out while both panels are closed.
    if(!confirming&&!shown('#planner')&&!shown('#operations-panel'))return;
    const state=host.state(),routeId=host.guided()?null:routeFor(state);
    if(confirming&&(confirming.command.expectedRevision!==state.railway.revision||confirming.routeId!==routeId))stopConfirming();
    for(const item of boxes) {
      const facts=routeId?lineDelay(state).find(entry=>entry.routeId===routeId):undefined,planning=document.querySelector<HTMLElement>('#planner')?.dataset.phase,wanted=routeId!==null&&(item.office?Boolean(facts&&facts.trains>=facts.capacity):confirming!==null||(planning===undefined||planning==='start')&&(state.trains.length>=2||Boolean(facts&&facts.recentHours10d>0)));
      item.box.hidden=!wanted;if(!wanted||!routeId)continue;
      const proposal=proposalFor(state,routeId),route=state.routes.find(entry=>entry.id===routeId),line=route?`${stationName(route.stops[0]!)}–${stationName(route.stops.at(-1)!)}`:'';
      // Which line, how many trains it holds and runs, and whether the waiting has grown or fallen since the last loop.
      const capacity=facts?translate('net.loop.state',{line,count:facts.capacity,trains:facts.trains})+' '+(facts.loops>0?translate('net.loop.trend',{recent:facts.recentHours10d,earlier:facts.earlierHours10d})+' ':''):'',room=Boolean(facts&&facts.loops>0&&facts.trains<facts.capacity&&facts.recentHours10d<12),offer=translate(!facts||facts.loops===0?'net.loop.offer':facts.trains>=facts.capacity?'net.loop.offer.more':room?'net.loop.offer.room':'net.loop.offer.wait');
      // The line has room and its trains hardly wait: nothing is for sale. The planner stays quiet, the office says why.
      if(room&&!confirming&&!item.office){item.box.hidden=true;continue;}item.box.classList.toggle('pending',confirming!==null);
      if(confirming){
        item.copy.textContent=translate('net.loop.confirm',{name:confirming.name,length:String(Math.round(confirming.lengthM)),cost:host.money(confirming.command.quotedCost)});
        item.build.textContent=translate('net.loop.buildNow',{cost:host.money(confirming.command.quotedCost)});item.build.hidden=false;item.build.disabled=state.company.cash<confirming.command.quotedCost;
        item.cancel.textContent=translate('net.loop.cancel');item.cancel.hidden=false;
      } else if('cost' in proposal){
        item.copy.textContent=capacity+offer;item.build.textContent=translate('net.loop.build',{cost:host.money(proposal.cost)});item.build.hidden=room;item.build.disabled=false;item.cancel.hidden=true;
      } else {item.copy.textContent=capacity+translate('net.loop.none',{reason:refusalMessage(proposal.reason)});item.build.hidden=true;item.cancel.hidden=true;}
    }
  };
  const press=()=>{
    const state=host.state(),routeId=routeFor(state);if(!routeId)return;
    if(confirming){
      const pending=confirming,result=host.dispatch(pending.command);confirming=null;host.preview(null,null);cache=null;
      host.toast(result.ok?translate('net.loop.built',{name:pending.name}):/Insufficient funds/.test(result.reason)?translate('net.loop.cash',{cost:host.money(pending.command.quotedCost)}):translateSource(result.reason));render();return;
    }
    const proposal=proposalFor(state,routeId);if(!('cost' in proposal))return;
    const plan=quotePassingLoop(state as GameState,host.terrain(),{edgeId:proposal.edgeId,edgeDistanceM:proposal.edgeDistanceM,side:proposal.side,usableLengthM:proposal.usableLengthM});
    if(!plan.ok){cache=null;host.toast(refusalMessage(plan.reason));render();return;}
    const town=[...state.towns].sort((a,b)=>Math.hypot(a.position.x-plan.centre.x,a.position.z-plan.centre.z)-Math.hypot(b.position.x-plan.centre.x,b.position.z-plan.centre.z)||a.id.localeCompare(b.id))[0];
    confirming={routeId,name:loopName(state,{townId:town?.id??null,direction:town?compassOf(plan.centre.x-town.position.x,plan.centre.z-town.position.z):'n'}),lengthM:plan.usableLengthM,
      command:{type:'buildPassingLoop',edgeId:proposal.edgeId,edgeDistanceM:proposal.edgeDistanceM,side:proposal.side,usableLengthM:proposal.usableLengthM,quotedCost:plan.cost,expectedRevision:state.railway.revision,rulesVersion:ENGINEERING_RULES_VERSION}};
    host.preview(plan.curves.map(curve=>compileCurve(curve)),plan.centre);host.toast(translate('net.loop.shown',{cost:host.money(plan.cost)}));render();
  };
  for(const item of boxes){item.build.onclick=press;item.cancel.onclick=()=>{stopConfirming();render();};}
  return {
    /** Call often; the boxes are refreshed at most twice a second. */
    sync(force=false):void {const now=performance.now();if(!force&&now-lastSync<500)return;lastSync=now;render();},
    cancel:stopConfirming,
    /** Shows the proposed loop for one route on the map, ready to confirm: the adviser's "show passing loop". */
    open(routeId:Id<'route'>):void {stopConfirming();asked=routeId;press();asked=confirming?routeId:null;render();}
  };
}
