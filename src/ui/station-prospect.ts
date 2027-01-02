import {industryName} from '../content/industries.js';
import type {GameState,Id} from '../domain/model.js';
import {translate,translateSource} from '../i18n/index.js';
import {stationProspect,type StationProspect} from '../simulation/station-prospect.js';

/** One sentence of the station tool about what a site would serve. `warn` is for what the player loses or gains nothing by. */
export interface ProspectLine {tone:'good'|'plain'|'warn';text:string}
export interface ProspectWords {stationName:(id:Id<'station'>)=>string;money:(amount:number)=>string}

const cargo=(kind:string)=>translate(`advisor.cargo.${kind}`),works=(definitionId:string)=>translateSource(industryName(definitionId)),metres=(value:number)=>Math.round(value/10)*10;
/**
 * What a station at this place would serve and earn, said before it is built (blind test 2: a halt at the forest that
 * Granli's station already loaded, and one at the sawmill that Sundvik's did). Most important first; warnings lead.
 */
export function prospectLines(prospect:StationProspect,words:ProspectWords):ProspectLine[] {
  const lines:ProspectLine[]=[];
  if(prospect.towns.length===0&&prospect.works.length===0)return [{tone:'warn',text:translate('station.prospect.nothing',{town:metres(prospect.townReachM),works:metres(prospect.worksReachM)})}];
  for(const town of prospect.towns) {
    if(town.servedBy===null)lines.push({tone:'good',text:translate('station.prospect.town.new',{town:town.name,people:town.population})});
    else if(town.comesHere)lines.push({tone:'warn',text:translate('station.prospect.town.moves',{town:town.name,station:words.stationName(town.servedBy)})});
    else lines.push({tone:'plain',text:translate('station.prospect.town.stays',{town:town.name,station:words.stationName(town.servedBy)})});
  }
  for(const item of prospect.works) {
    const name=works(item.definitionId),goods=item.sells.map(sale=>cargo(sale.kind)).join(', ')||item.needs.map(cargo).join(', ');
    if(item.servedBy!==null) {
      lines.push({tone:'warn',text:translate(item.comesHere?'station.prospect.works.taken':'station.prospect.works.already',{works:name,station:words.stationName(item.servedBy),cargo:goods,distance:metres(item.distanceM),held:Math.ceil((item.heldAtM??item.distanceM)/10)*10})});continue;
    }
    if(item.sells.length===0){lines.push({tone:'good',text:translate('station.prospect.works.buys',{works:name,cargo:goods})});continue;}
    for(const sale of item.sells) {
      const buyer=sale.buyer===null?'':'townId' in sale.buyer?sale.buyer.name:works(sale.buyer.definitionId),values={works:name,cargo:cargo(sale.kind),buyer};
      if(sale.buyer===null)lines.push({tone:'warn',text:translate('station.prospect.works.no-buyer',values)});
      else if(sale.buyerStation===null)lines.push({tone:'plain',text:translate('station.prospect.works.buyer-far',values)});
      else if(sale.monthly!==null&&sale.monthly>0)lines.push({tone:'good',text:translate('station.prospect.works.earns',{...values,station:words.stationName(sale.buyerStation),amount:words.money(sale.monthly)})});
      else lines.push({tone:'plain',text:translate('station.prospect.works.thin',{...values,station:words.stationName(sale.buyerStation)})});
    }
  }
  if(prospect.nothingNew)lines.unshift({tone:'warn',text:translate('station.prospect.nothing-new')});
  const order={warn:0,good:1,plain:2};
  return lines.map((line,index)=>({line,index})).sort((a,b)=>order[a.line.tone]-order[b.line.tone]||a.index-b.index).map(item=>item.line);
}

let box:HTMLElement|null=null;
/** Shows the lines above the build button; `null` clears them. */
export function renderStationProspect(state:Readonly<GameState>|null,position:{x:number;z:number}|null,classId:string,words:ProspectWords):StationProspect|null {
  const anchor=document.querySelector('#station-valid');if(!anchor)return null;
  // In the scrolling part of the panel: the foot with price and button keeps its room on a small screen.
  if(!box){box=document.createElement('div');box.id='station-prospect';box.dataset.noTranslate='';box.setAttribute('role','status');const body=document.querySelector('.station-planner-body');if(body)body.prepend(box);else anchor.before(box);}
  if(!state||!position){box.hidden=true;box.dataset.text='';box.replaceChildren();return null;}
  const prospect=stationProspect(state,position,classId),lines=prospectLines(prospect,words),title=document.createElement('strong');title.textContent=translate('station.prospect.title');
  const list=document.createElement('ul');list.append(...lines.map(line=>{const item=document.createElement('li');item.className=line.tone;item.textContent=line.text;return item;}));
  const text=lines.map(line=>line.text).join('|'),changed=box.dataset.text!==text;
  box.hidden=false;box.dataset.new=String(!prospect.nothingNew);box.dataset.text=text;box.replaceChildren(title,list);
  // First in the panel, and a new place has a new answer: the panel shows it; the controls below stay a scroll away.
  if(changed&&box.parentElement?.classList.contains('station-planner-body'))box.parentElement.scrollTop=0;return prospect;
}
