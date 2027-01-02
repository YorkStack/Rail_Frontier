import {measureQuote} from '../application/events.js';
import type {CommandResult,GameCommand} from '../application/ports.js';
import {WORKS} from '../content/wear.js';
import {UPKEEP_LEVELS,type ConditionBand} from '../domain/events.js';
import type {GameState,Id} from '../domain/model.js';
import {translate,translateSource} from '../i18n/index.js';
import {riskBadges} from '../simulation/events.js';
import {bandOf,dayOf,gangDays,homeWorks,renewalQuote,sectionOf,trainCondition,wearRuns} from '../simulation/wear.js';
import {worksVisit} from '../simulation/works.js';
import {eventDate,spanLine,trainConditionLine} from './event-texts.js';

export interface ConditionUiHost {
  state():Readonly<GameState>;dispatch(command:GameCommand):CommandResult;money(amount:number):string;toast(message:string):void;
  trainLabel(id:string):string;stationName(id:string):string;selectTrain(id:string):void;
  /** Marks on the map the track a works reaches; null removes the marking. */
  showReach(stationId:Id<'station'>|null):void;
}
const make=<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={},...children:(Node|string)[]):HTMLElementTagNameMap[K]=>{const node=document.createElement(tag);for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);node.append(...children);return node;};
/** A bar in the colour of its band, with the band in words for those who cannot tell the colours apart. */
export function conditionBar(value:number,band:ConditionBand=bandOf(value)):HTMLElement {
  const percent=Math.round(Math.max(0,Math.min(1,value))*100),bar=make('div',{class:'condition-bar','data-band':band,role:'img','aria-label':translate('condition.bar',{band:translate(`condition.${band}`),percent:String(percent)})},make('i'));
  (bar.firstElementChild as HTMLElement).style.width=`${Math.max(4,percent)}%`;
  return make('div',{class:'condition-head'},make('span',{},translate('condition.bar',{band:translate(`condition.${band}`),percent:String(percent)})),bar);
}

/** Condition on the train card, and on the station card the lines from there and the railway works. */
export function createConditionUi(host:ConditionUiHost) {
  const mutable=()=>host.state() as GameState;
  const act=(command:GameCommand,done:string):boolean=>{const result=host.dispatch(command);host.toast(result.ok?done:/Insufficient funds/.test(result.reason)?translate('event.cash-short'):translate('event.refused',{reason:translateSource(result.reason)}));return result.ok;};
  const button=(label:string,run:()=>void,disabled=false,kind='')=>{const node=make('button',{type:'button',...(kind?{class:kind}:{})},label);node.disabled=disabled;node.onclick=run;return node;};
  const replace=(container:HTMLElement,name:string,key:string,build:()=>HTMLElement|null):void=>{
    const old=container.querySelector<HTMLElement>(`.${name}`);if(old?.dataset.key===key)return;
    const next=key?build():null;if(next){next.classList.add(name,'condition-box');next.dataset.key=key;next.dataset.noTranslate='';}
    if(old&&next)old.replaceWith(next);else{old?.remove();if(next)container.insertBefore(next,container.querySelector('#context-focus'));}
  };

  function trainBox(container:HTMLElement,trainId:Id<'train'>|null):void {
    const state=mutable(),train=trainId?state.trains.find(item=>item.id===trainId):undefined,service=train?state.operations.trainServices[train.id]:undefined;
    const shown=train&&service&&wearRuns(state),visit=shown?worksVisit(state,train):null;
    const key=shown?[train.id,Math.round(trainCondition(service)*100),service.status,service.outUntilDay,service.overhaulOrdered,service.hold?.reason,visit!.cost,visit!.by,visit!.stallsFull,state.company.cash>=visit!.cost,document.documentElement.lang].join('|'):'';
    replace(container,'train-condition',key,()=>{
      const box=make('div'),line=trainConditionLine(state,train!.id);box.append(conditionBar(trainCondition(service!),line.band),make('p',{class:'condition-line'},line.line));
      if(service!.status){box.append(make('p',{class:'condition-state'},service!.status==='overhaul'?(service!.outUntilDay!==undefined?translate('train.status.overhaul',{day:eventDate(state,service!.outUntilDay,false)}):translate('train.status.overhaul.open')):translate(`train.status.${service!.status}`)));return box;}
      if(service!.hold?.reason==='closure')box.append(make('p',{class:'condition-state'},translate('hold.closure')));
      if(service!.overhaulOrdered){box.append(make('p',{class:'condition-state'},translate('overhaul.ordered')),button(translate('overhaul.cancel'),()=>act({type:'overhaulTrain',trainId:train!.id,by:'cancel',expectedCost:0},translate('overhaul.cancel')),false,'quiet'));return box;}
      if(line.band==='good')return box;
      const offer=visit!,label=offer.by==='works'?translate('overhaul.works',{station:host.stationName(offer.worksId!),cost:host.money(offer.cost),days:String(offer.days)}):translate('overhaul.contract',{cost:host.money(offer.cost),days:String(offer.days)});
      if(offer.stallsFull)box.append(make('p',{class:'condition-state'},translate('overhaul.stalls-full')));
      box.append(button(label,()=>act({type:'overhaulTrain',trainId:train!.id,by:offer.by,expectedCost:offer.cost},translate('overhaul.done',{train:host.trainLabel(train!.id)})),state.company.cash<offer.cost));
      if(state.company.cash<offer.cost)box.append(make('p',{class:'condition-state'},translate('event.cash-short')));
      return box;
    });
  }

  /** The sections that begin at a station: each is the track to the next station or junction. */
  function sectionsAt(state:GameState,station:GameState['stations'][number]):{edgeIds:Id<'edge'>[];far:string|null}[] {
    if(station.layout.kind!=='single-platform')return [];
    const own=new Set<Id<'node'>>(station.layout.ports.map(port=>port.nodeId)),found:{edgeIds:Id<'edge'>[];far:string|null}[]=[],taken=new Set<string>();
    for(const edge of state.railway.edges){if(!own.has(edge.from)&&!own.has(edge.to))continue;const section=sectionOf(state,edge.id);if(section.length===0||taken.has(section[0]!))continue;taken.add(section[0]!);
      const nodes=new Set(section.flatMap(id=>{const item=state.railway.edges.find(candidate=>candidate.id===id);return item?[item.from,item.to]:[];}));
      const other=state.stations.find(item=>item.id!==station.id&&item.layout.kind==='single-platform'&&item.layout.ports.some(port=>nodes.has(port.nodeId)));
      found.push({edgeIds:section,far:other?host.stationName(other.id):null});}
    return found;
  }
  function stationBox(container:HTMLElement,stationId:Id<'station'>|null):void {
    const state=mutable(),station=stationId?state.stations.find(item=>item.id===stationId):undefined,running=station!==undefined&&station.layout.kind==='single-platform'&&wearRuns(state);
    const works=station?state.operations.wear.works[station.id]:undefined,day=dayOf(state);
    const sections=running?sectionsAt(state,station!):[];
    const based=works?state.trains.filter(train=>homeWorks(state,train)===station!.id):[];
    const key=running||works?[station!.id,state.railway.revision,state.operations.events.revision,day,works?`${works.stalls.join(',')}:${works.reliefTrainId}`:'none',Math.floor(state.company.cash/100_000),based.map(train=>train.id+bandOf(trainCondition(state.operations.trainServices[train.id]!))).join(','),
      sections.map(section=>section.edgeIds.map(id=>{const wear=state.operations.wear.edges[id];return `${Math.round((wear?.condition??1)*100)}${wear?.upkeep}${wear?.felledDay}${wear?.snowFence}${wear?.firebreak}${wear?.raised}`;}).join('.')).join('/'),document.documentElement.lang].join('|'):'';
    replace(container,'station-condition',key,()=>{
      const box=make('div'),badges=running?riskBadges(state).edges:new Map();
      // ---- the railway works ----
      const module=make('section',{class:'works-module'},make('h3',{},translate('works.title')));
      if(works) {
        module.append(make('p',{},translate('works.about')),make('p',{class:'condition-state'},translate('works.stalls',{used:String(works.stalls.length)})),make('p',{class:'works-reach-note'},translate('works.reach')));
        const list=make('div',{class:'works-trains'});
        if(based.length===0)list.append(make('p',{},translate('works.based.none')));
        else{list.append(make('p',{},translate('works.based',{trains:''}).replace(/[:：]\s*$/,':')));for(const train of based){const service=state.operations.trainServices[train.id]!,line=trainConditionLine(state,train.id),row=button(`${host.trainLabel(train.id)} · ${translate(`condition.${line.band}`)}${works.stalls.includes(train.id)?' · '+translate('train.status.overhaul.open'):''}`,()=>host.selectTrain(train.id),false,'works-train');row.dataset.band=line.band;row.dataset.train=train.id;void service;list.append(row);}}
        module.append(list);
        if(works.reliefTrainId)module.append(make('p',{class:'condition-state'},translate('works.relief.held',{train:host.trainLabel(works.reliefTrainId)})),button(translate('works.relief.release'),()=>act({type:'assignReliefEngine',stationId:station!.id,trainId:null},translate('works.relief.release')),false,'quiet'));
        else{module.append(make('p',{class:'condition-state'},`${translate('works.relief')}: ${translate('works.relief.none')}`));for(const train of based.slice(0,3))module.append(button(translate('works.relief.assign',{train:host.trainLabel(train.id)}),()=>act({type:'assignReliefEngine',stationId:station!.id,trainId:train.id},translate('works.relief.held',{train:host.trainLabel(train.id)})),false,'quiet'));}
      } else if(running) {
        module.append(make('p',{},translate('works.about')),make('p',{class:'works-when'},translate('works.when')),
          button(translate('works.build',{cost:host.money(WORKS.price),upkeep:host.money(WORKS.maintenancePerDay)}),()=>{if(act({type:'buildWorks',stationId:station!.id,quotedCost:WORKS.price},translate('works.built',{station:host.stationName(station!.id)})))host.showReach(station!.id);},state.company.cash<WORKS.price,'works-build'));
        if(state.company.cash<WORKS.price)module.append(make('p',{class:'condition-state'},translate('event.cash-short')));
      }
      if(works||running)box.append(module);
      // ---- the lines from here ----
      if(running&&sections.length){
        box.append(make('h3',{},translate('condition.sections')));
        for(const section of sections){
          const first=section.edgeIds[0]!,worst=Math.min(...section.edgeIds.map(id=>{const wear=state.operations.wear.edges[id];return wear?Math.min(wear.condition,...wear.structures):1;})),band=bandOf(worst),part=make('section',{class:'section-condition','data-edge':first},make('h4',{},section.far?translate('condition.section',{station:section.far}):translate('condition.section.plain')));
          part.append(conditionBar(worst,band),make('p',{class:'condition-line'},translate(`condition.track.${band}`)));
          const spans=section.edgeIds.map(id=>spanLine(state,id)).filter(item=>item!==null);if(spans[0])part.append(make('p',{class:'condition-state','data-span':spans[0].kind},spans[0].text));
          const gang=gangDays(state,first);part.append(make('p',{class:'condition-gang'},gang.byWorks?translate('works.gang',{days:String(gang.days)}):translate('works.contractor')));
          if(band!=='good'){for(const mode of ['closed','traffic'] as const){const quote=renewalQuote(state,first,mode);part.append(button(translate(`renewal.${mode}`,{cost:host.money(quote.cost),days:String(quote.days)}),()=>act({type:'renewSection',edgeId:first,mode,expectedCost:quote.cost},translate('renewal.done')),state.company.cash<quote.cost));}}
          const level=state.operations.wear.edges[first]?.upkeep??'standard',select=make('select',{'aria-label':translate('upkeep.title')},...UPKEEP_LEVELS.map(value=>make('option',{value},translate(`upkeep.short.${value}`))));select.value=level;
          select.onchange=()=>{act({type:'setUpkeepLevel',edgeId:first,level:select.value as typeof level},translate(`upkeep.short.${select.value}`));};
          part.append(make('label',{class:'upkeep-level'},make('span',{},translate('upkeep.title')),select,make('small',{},translate(level==='standard'?'upkeep.standard.note':`upkeep.${level}`))));
          // Standing risks of this section, each with the one measure that halves it.
          const kinds=new Map<string,'raised'|'high'>();const protectedKinds=new Set<string>();for(const id of section.edgeIds)for(const badge of (badges.get(id)??[]) as {kind:string;level:'raised'|'high';measure?:number}[]){if(badge.level==='high'||!kinds.has(badge.kind))kinds.set(badge.kind,badge.level);if((badge.measure??1)<1)protectedKinds.add(badge.kind);}
          for(const [kind,level] of kinds){const measure=kind==='forest'?'felled-strip':kind==='drift'?'snow-fence':kind==='fire'?'firebreak':'raise',quote=measureQuote(state,measure,first);
            part.append(make('p',{class:'condition-badge','data-level':level},translate('badge.line',{level:translate(`badge.${level}`),kind:translate(`badge.${kind}`)})));
            if(protectedKinds.has(kind))part.append(make('p',{class:'condition-gang'},translate('measure.in-place')));
            if(quote.edgeIds.length)part.append(button(translate(`measure.${measure}`,{cost:host.money(quote.cost)}),()=>act({type:'buyMeasure',measure,edgeId:first,expectedCost:quote.cost},translate(`measure.name.${measure}`)),state.company.cash<quote.cost,'quiet'));}
          box.append(part);
        }
      }
      return box.childElementCount?box:null;
    });
    host.showReach(works&&station?station.id:null);
  }
  return {trainBox,stationBox};
}
