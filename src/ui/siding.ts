import {forecastFreightService} from '../simulation/freight-forecast.js';
import {flowLine,resultLine} from './freight-outlook.js';
import {RailNetwork} from '../rail/graph.js';
import type {CommandResult,GameCommand} from '../application/ports.js';
import {sidingEligible,sidingProposal,sidingServiceStops,type SidingProposal,type SidingRefusal} from '../application/siding.js';
import {ENGINEERING_RULES_VERSION} from '../content/engineering-rules.js';
import {industryDefinition,industryName} from '../content/industries.js';
import {SIDING_RULES} from '../content/sidings.js';
import {FREIGHT_PER_STOP} from '../content/station-modules.js';
import {stationDefinition} from '../content/stations.js';
import {availableVehicles,vehicleDefinition} from '../content/vehicles.js';
import type {CargoKind,GameState,Id,Vec3} from '../domain/model.js';
import {translate,translateSource} from '../i18n/index.js';
import {compileCurve,type TrackGeometry} from '../rail/geometry.js';
import {sidingStation} from '../rail/station-layout.js';
import {currentYear} from '../simulation/calendar.js';
import type {Terrain} from '../world/terrain.js';
import {refusalMessage} from './branch-planning.js';

export interface SidingHost {
  state():Readonly<GameState>;terrain():Terrain;dispatch(command:GameCommand):CommandResult;toast(message:string):void;money(amount:number):string;
  /** Draws planned track on the map in gold and looks at a place; null removes the drawing. */
  preview(geometries:readonly TrackGeometry[]|null,focus:Vec3|null):void;
  guided():boolean;stationName(id:string):string;
}
const make=<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={},text=''):HTMLElementTagNameMap[K]=>{const node=document.createElement(tag);for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);if(text)node.textContent=text;return node;};
const ownRefusals=new Set<string>(['no-track','no-route','steep','no-site']);
/** One sentence for a refusal, in the player's language. */
export const sidingRefusalMessage=(reason:SidingRefusal):string=>ownRefusals.has(reason)?translate(`siding.refusal.${reason}`):refusalMessage(reason as Parameters<typeof refusalMessage>[0]);
/** The name of a loading point in stop lists: the works, marked as a siding. */
export const sidingStopName=(state:Readonly<GameState>,stationId:string):string|null=>{
  const station=state.stations.find(item=>item.id===stationId),industry=station?.layout.kind==='works-siding'?state.industries.find(item=>item.id===(station.layout as {industryId:string}).industryId):undefined;
  return industry?translate('siding.stop',{works:translateSource(industryName(industry.definitionId))}):null;
};

export interface SidingFreightPlan {stops:Id<'station'>[];locomotiveId:string;vehicleIds:string[];cost:number}
/** The freight train the works card offers for a loading point: the cheapest engine, two wagons for what the works
 * sells and two for what it takes in, as many of them as the shortest platform of the stops holds. Null when the
 * rails lead to no station the works trades with, or no wagon for its cargo is on sale yet. */
export function sidingFreightPlan(state:Readonly<GameState>,stationId:Id<'station'>):SidingFreightPlan|null {
  const station=state.stations.find(item=>item.id===stationId),industry=station?.layout.kind==='works-siding'?state.industries.find(item=>item.id===(station.layout as {industryId:string}).industryId):undefined,recipe=industry&&industryDefinition(industry.definitionId);
  const stops=sidingServiceStops(state,stationId);if(!recipe||!stops)return null;
  const year=currentYear(state),engine=[...availableVehicles(year,'locomotive',state.campaignId)].filter(item=>item.traction!=='electric').sort((a,b)=>a.purchaseCost-b.purchaseCost||a.id.localeCompare(b.id))[0];if(!engine)return null;
  const wagonFor=(kind:CargoKind)=>[...availableVehicles(year,'wagon',state.campaignId)].filter(item=>(item.capacity[kind]??0)>0).sort((a,b)=>a.purchaseCost/a.capacity[kind]!-b.purchaseCost/b.capacity[kind]!||a.id.localeCompare(b.id))[0];
  const wanted=[...Object.keys(recipe.outputs),...Object.keys(recipe.inputs)] as CargoKind[],types:string[]=[];
  for(const kind of wanted){const wagon=wagonFor(kind);if(wagon&&!types.includes(wagon.id)&&!types.some(id=>(vehicleDefinition(id)?.capacity[kind]??0)>0))types.push(wagon.id);}
  if(!types.length)return null;
  const platform=Math.min(...stops.map(id=>stationDefinition(state.stations.find(item=>item.id===id)?.classId??'')?.platformLengthM??0)),vehicleIds:string[]=[];let length=engine.lengthM;
  // Two of each kind in turn while they fit, four wagons at most.
  for(let round=0;round<2;round++)for(const id of types){const wagon=vehicleDefinition(id)!;if(vehicleIds.length<4&&length+wagon.lengthM<=platform){vehicleIds.push(id);length+=wagon.lengthM;}}
  if(!vehicleIds.length)return null;
  return {stops,locomotiveId:engine.id,vehicleIds:vehicleIds.sort(),cost:engine.purchaseCost+vehicleIds.reduce((sum,id)=>sum+vehicleDefinition(id)!.purchaseCost,0)};
}
/** Buys the train at the loading point, makes the shuttle and sends the train off. */
export function runSidingFreight(plan:SidingFreightPlan,dispatch:(command:GameCommand)=>CommandResult):{ok:true;trainId:Id<'train'>;routeId:Id<'route'>}|{ok:false;reason:string} {
  const bought=dispatch({type:'purchaseTrain',locomotiveId:plan.locomotiveId,vehicleIds:plan.vehicleIds,stationId:plan.stops[0]!});if(!bought.ok)return bought;
  const route=dispatch({type:'createRoute',stops:plan.stops,mode:'shuttle'});if(!route.ok)return route;
  const trainId=bought.createdIds[0] as Id<'train'>,routeId=route.createdIds[0] as Id<'route'>,assigned=dispatch({type:'assignRoute',trainId,routeId});
  return assigned.ok?{ok:true,trainId,routeId}:assigned;
}

/** The private siding on the industry card: one button with the price, a gold preview on the map,
 * a second click that builds, and afterwards the freight train for the works. */
export function createSidingUi(host:SidingHost) {
  let armed:{industryId:Id<'industry'>;proposal:SidingProposal}|null=null;
  const worksName=(industryId:Id<'industry'>)=>translateSource(industryName(host.state().industries.find(item=>item.id===industryId)?.definitionId??''));
  const middle=(proposal:SidingProposal):Vec3=>{const curve=proposal.curves[Math.floor(proposal.curves.length/2)]!;return curve.p0;};
  const show=(industryId:Id<'industry'>,proposal:SidingProposal)=>{armed={industryId,proposal};host.preview(proposal.curves.map(curve=>compileCurve(curve)),middle(proposal));};
  const cancel=()=>{if(armed){armed=null;host.preview(null,null);}};
  const build=():boolean=>{
    if(!armed)return false;const {industryId,proposal}=armed,state=host.state();
    if(state.company.cash<proposal.cost){host.toast(translate('siding.cash',{cost:host.money(proposal.cost)}));return false;}
    const result=host.dispatch({type:'connectSiding',industryId,curves:proposal.curves,from:proposal.from,quotedCost:proposal.cost,expectedRevision:state.railway.revision,rulesVersion:ENGINEERING_RULES_VERSION});
    armed=null;host.preview(null,null);
    if(!result.ok){host.toast(translateSource(result.reason));return false;}
    host.toast(translate('siding.built',{works:worksName(industryId)}));return true;
  };
  return {
    /** Shows the proposed siding of a works with its price, as the adviser's button does. */
    open(industryId:Id<'industry'>):void {const proposal=sidingProposal(host.state(),host.terrain(),industryId);if(proposal.ok)show(industryId,proposal);else host.toast(translate('siding.none',{reason:sidingRefusalMessage(proposal.reason)}));},
    /** Removes a preview that is still on the map, when the card closes. */
    close():void {cancel();},
    armed:():Id<'industry'>|null=>armed?.industryId??null,
    /** The siding block of the industry card. */
    industryOptions(container:HTMLElement,industryId:Id<'industry'>|null):void {
      const state=host.state(),industry=industryId?state.industries.find(item=>item.id===industryId):undefined,old=container.querySelector<HTMLElement>('.siding-options');
      if(armed&&armed.industryId!==industryId)cancel();
      const siding=industry?sidingStation(state,industry.id):undefined,served=siding?state.routes.some(route=>route.stops.includes(siding.id)&&state.trains.some(train=>train.routeId===route.id)):false;
      const key=!industry||!sidingEligible(industry)||host.guided()?'':`${industry.id}:${state.railway.revision}:${siding?.id??'-'}:${served?1:0}:${armed?1:0}:${Math.floor(state.company.cash/1_000_000)}:${state.trains.length}`;
      if(old?.dataset.key===key)return;old?.remove();if(!key||!industry)return;
      const box=make('div',{class:'station-growth-options siding-options','data-no-translate':'','data-key':key}),id=industry.id,refresh=()=>{box.dataset.key='';this.industryOptions(container,id);};
      if(siding) {
        box.append(make('p',{class:'siding-connected'},translate('siding.connected',{limit:String(FREIGHT_PER_STOP.siding)})));
        if(served)box.append(make('p',{},translate('siding.freight.running')));
        else {
          const plan=sidingFreightPlan(state,siding.id);
          if(!plan)box.append(make('p',{class:'station-growth-reason'},translate('siding.freight.none')));
          else {
            const names=plan.stops.map(stop=>sidingStopName(state,stop)??host.stationName(stop)).join(' – '),button=make('button',{type:'button',class:'siding-freight'},translate('siding.freight',{cost:host.money(plan.cost)}));
            box.append(make('p',{},translate('siding.freight.plan',{count:String(plan.vehicleIds.length),stops:names})));
            // The same forecast as every other freight train: what it carries and what it earns, before the purchase.
            const forecast=forecastFreightService(state,new RailNetwork(state.railway),{stops:plan.stops,consist:{locomotiveId:plan.locomotiveId,vehicleIds:plan.vehicleIds}});
            if(forecast){for(const flow of forecast.flows)box.append(make('p',{class:'siding-flow'},flowLine(state,flow)));box.append(make('p',{class:forecast.problem||forecast.profit<=0?'siding-forecast station-growth-reason':'siding-forecast'},resultLine(forecast,host.money)));}
            button.onclick=()=>{if(host.state().company.cash<plan.cost){host.toast(translate('siding.freight.cash',{cost:host.money(plan.cost)}));return;}const result=runSidingFreight(plan,host.dispatch);host.toast(result.ok?translate('siding.freight.done',{stops:names}):translateSource(result.reason));refresh();};
            box.append(button);
          }
        }
        container.append(box);return;
      }
      if(armed) {
        const {proposal}=armed,buildNow=make('button',{type:'button',class:'siding-build'},translate('siding.buildNow',{cost:host.money(proposal.cost)})),back=make('button',{type:'button',class:'siding-cancel'},translate('siding.cancel'));
        box.append(make('p',{class:'siding-confirm'},translate('siding.confirm',{works:worksName(id)})));
        buildNow.onclick=()=>{build();refresh();};back.onclick=()=>{cancel();refresh();};box.append(buildNow,back);container.append(box);return;
      }
      const proposal=sidingProposal(state,host.terrain(),id);
      if(!proposal.ok){box.append(make('p',{class:'station-growth-reason siding-reason'},translate('siding.none',{reason:sidingRefusalMessage(proposal.reason)})));container.append(box);return;}
      const offer=make('button',{type:'button',class:'siding-offer'},translate('siding.offer',{cost:host.money(proposal.cost)}));
      offer.onclick=()=>{show(id,proposal);refresh();};
      box.append(offer,make('p',{class:'siding-facts'},translate(proposal.turnouts?'siding.facts':'siding.facts.end',{length:String(Math.round(proposal.lengthM)),loading:String(SIDING_RULES.loadingLengthM),limit:String(proposal.limitPerStop),base:String(FREIGHT_PER_STOP.base)})),
        make('p',{class:'siding-reaches'},proposal.reaches.length?translate('siding.reaches',{stations:proposal.reaches.map(stop=>host.stationName(stop)).join(', ')}):translate('siding.reaches.none')));
      container.append(box);
    }
  };
}
