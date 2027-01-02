import {MEASURE_SHARE,measureQuote} from '../application/events.js';
import type {CommandResult,GameCommand} from '../application/ports.js';
import type {HazardAttributes} from '../domain/events.js';
import type {CubicCurve,GameState,Id} from '../domain/model.js';
import {translate,translateSource} from '../i18n/index.js';
import {exposure,hazardLines,type HazardKind} from '../simulation/hazard.js';

export interface RouteHazardsHost {
  state():Readonly<GameState>;dispatch(command:GameCommand):CommandResult;money(amount:number):string;
  /** The line as it would be built now, or null while there is nothing to build. */
  preview():{curves:readonly CubicCurve[];cost:number;buildable:boolean}|null;
  survey(curves:readonly CubicCurve[]):{hazards:HazardAttributes[];weightedM:number};
}
type Measure='felled-strip'|'snow-fence'|'firebreak'|'raise';
const MEASURE:Readonly<Record<HazardKind,Measure>>={forest:'felled-strip',drift:'snow-fence',fire:'firebreak',flood:'raise'};
const AVOID_KEY:Readonly<Record<Measure,string>>={'felled-strip':'hazard.avoid.felled-strip','snow-fence':'hazard.avoid.snow-fence',firebreak:'hazard.avoid.firebreak',raise:'hazard.avoid.raise'};
export interface HazardOffer {kind:HazardKind;measure:Measure;text:string;/** Kind and length only, for a narrow panel. */short:string;price:number;offer:string}
/** The hazard lines of a planned line, worst first, each with what protecting it costs when it is built with the line.
 * The price follows the rule the ledger uses after building: a share of the ground cost of every curve that is exposed. */
export function hazardOffers(hazards:readonly HazardAttributes[],campaignId:string,groundCostPerM:number,money:(amount:number)=>string):HazardOffer[] {
  return hazardLines(hazards,campaignId,groundCostPerM).map(line=>{
    const measure=MEASURE[line.kind],exposed=hazards.filter(hazard=>exposure(line.kind,hazard,campaignId)>0||(line.kind==='forest'?hazard.forestM:line.kind==='drift'?hazard.openCutM:line.kind==='fire'?hazard.fireM:hazard.lowM)>0);
    const price=Math.max(10_000,Math.round(exposed.reduce((sum,hazard)=>sum+hazard.groundM*groundCostPerM,0)*MEASURE_SHARE[measure]));
    return {kind:line.kind,measure,price,short:`${translate(`badge.${line.kind}`)} · ${translate('hazard.length',{m:Math.round(line.lengthM)})}`,text:translate(`hazard.${line.kind}`,{m:Math.round(line.lengthM),figure:line.figure===null?'':Math.round(line.figure*10)/10}),offer:translate(AVOID_KEY[measure],{cost:money(price)})};
  });
}

/** Hazard lines under the price of a planned line. A ticked line is bought for the new track right after it is built. */
export function createRouteHazardsUi(host:RouteHazardsHost,body:HTMLElement,commit:HTMLElement) {
  // One short line per hazard above the button, where the price is; the whole sentence is the line's tooltip.
  void body;const box=document.createElement('div');box.id='quote-hazards';box.dataset.noTranslate='';box.hidden=true;commit.before(box);
  const total=document.createElement('p');total.id='quote-hazard-total';total.dataset.noTranslate='';total.hidden=true;commit.before(total);
  const chosen=new Set<HazardKind>();let seen:object|null=null,offers:HazardOffer[]=[],key='';
  function render():void {
    const preview=host.preview(),state=host.state();
    if(!preview||!preview.buildable||state.operations.events.difficulty==='off'||state.learning?.status==='active'){if(!box.hidden){box.hidden=true;box.replaceChildren();}total.hidden=true;seen=null;offers=[];key='';if(!preview)chosen.clear();return;}
    if(seen!==preview){seen=preview;const survey=host.survey(preview.curves);offers=survey.weightedM>0?hazardOffers(survey.hazards,state.campaignId,preview.cost/survey.weightedM,host.money):[];for(const kind of [...chosen])if(!offers.some(offer=>offer.kind===kind))chosen.delete(kind);}
    const next=JSON.stringify([offers,[...chosen],document.documentElement.lang,preview.cost]);if(next===key)return;key=next;
    box.hidden=offers.length===0;if(box.hidden){box.replaceChildren();total.hidden=true;return;}
    const heading=document.createElement('strong');heading.textContent=translate('hazard.heading');
    const rows=offers.map(offer=>{const row=document.createElement('label'),input=document.createElement('input'),text=document.createElement('span'),price=document.createElement('b');row.className='hazard-line';row.dataset.kind=offer.kind;
      input.type='checkbox';input.checked=chosen.has(offer.kind);input.onchange=()=>{if(input.checked)chosen.add(offer.kind);else chosen.delete(offer.kind);key='';render();};
      row.title=offer.text;text.textContent=offer.short;price.textContent=`${offer.offer} · ${translate('hazard.apply')}`;row.append(input,text,price);return row;});
    const extra=offers.filter(offer=>chosen.has(offer.kind)).reduce((sum,offer)=>sum+offer.price,0);total.textContent=translate('hazard.total',{cost:host.money(preview.cost+extra)});total.hidden=extra===0;
    box.replaceChildren(heading,...rows);
  }
  return {
    sync:render,
    /** What is ticked, to be remembered across the build. */
    chosen:()=>offers.filter(offer=>chosen.has(offer.kind)),
    /** Buys the ticked protection for the track that was just built. Returns one sentence per measure for the message. */
    apply(before:Readonly<GameState>,picked:readonly HazardOffer[]):string[] {
      const known=new Set(before.railway.edges.map(edge=>edge.id)),notes:string[]=[];
      for(const offer of picked){
        let state=host.state() as GameState,spent=0,refused='';const covered=new Set<Id<'edge'>>();
        for(const edge of state.railway.edges.filter(item=>!known.has(item.id))){
          if(covered.has(edge.id))continue;const quote=measureQuote(state,offer.measure,edge.id);if(quote.edgeIds.length===0)continue;
          const result=host.dispatch({type:'buyMeasure',measure:offer.measure,edgeId:edge.id,expectedCost:quote.cost});
          if(result.ok){spent+=quote.cost;for(const id of quote.edgeIds)covered.add(id);state=host.state() as GameState;}else refused=result.reason;
        }
        const name=`${translate(`measure.name.${offer.measure}`)}${spent?` (${host.money(spent)})`:''}`;
        if(spent)notes.push(translate('hazard.applied',{measure:name}));else if(refused)notes.push(translate('hazard.apply.failed',{measure:name,reason:/Insufficient funds/.test(refused)?translate('event.cash-short'):translateSource(refused)}));
      }
      chosen.clear();key='';return notes;
    }
  };
}
