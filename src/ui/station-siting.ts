import {stationDefinition,worksReachM} from '../content/stations.js';
import {translate} from '../i18n/index.js';
import {siteCostField,type SiteField} from '../rail/station-siting.js';
import {stationHasExternalConnection,type StationSite} from '../rail/station-layout.js';
import type {Terrain} from '../world/terrain.js';
import {industryName} from '../content/industries.js';
import type {GameState} from '../domain/model.js';
import {translateSource} from '../i18n/index.js';
import {industryCoverage,townCoverage} from '../simulation/coverage.js';

/** The stations that stand, for the signs and white rings of the station tool: each with its name and with the town
 * and works that board and load there today. Worked out again when the railway or the stations change. */
let ownKey='',ownList:{id:string;center:{x:number;y:number;z:number};classId:string;name:string;serves:string}[]=[];
export function ownStations(state:Readonly<GameState>,stationName:(id:string)=>string):typeof ownList {
  const key=`${state.campaignId}|${state.world.seed}|${state.railway.revision}|${state.stations.map(station=>station.id+station.classId).join()}|${document.documentElement.lang}`;if(key===ownKey)return ownList;
  const towns=townCoverage(state),works=industryCoverage(state);ownKey=key;
  ownList=state.stations.flatMap(station=>{const node=state.railway.nodes.find(item=>item.id===station.nodeId);if(!node||station.layout.kind==='works-siding')return [];
    const served=[...state.towns.filter(town=>towns.get(town.id)===station.id).map(town=>town.name),...state.industries.filter(industry=>works.get(industry.id)===station.id).map(industry=>translateSource(industryName(industry.definitionId)))];
    return [{id:station.id,center:node.position,classId:station.classId,name:stationName(station.id),serves:!stationHasExternalConnection(state,station)?translate('station.own.no-track'):served.length?translate('station.own.serves',{places:served.join(', ')}):translate('station.own.idle')}];});
  return ownList;
}

/**
 * Help with choosing a station's place (blind test 2): the ground around the pointer is tinted from cheap to dear,
 * the previewed site shows the rings within which a town boards and a works loads, and a sign stands on the site
 * when the camera is so far away that the gold platform is a speck.
 */
export interface StationSitingHost {
  enabled():boolean;
  /** The previewed site, null while none is chosen or the place cannot be built on. */
  site():StationSite|null;
  /** The chosen place when it cannot be built on, so that the sign still shows where the click went. */
  place():{x:number;z:number}|null;
  classId():string;orientationRad():number;terrain():Terrain;
  pick(x:number,y:number):{x:number;z:number}|null;project(point:{x:number;y:number;z:number}):{x:number;y:number;visible:boolean};
  show(data:{field:SiteField|null;purchaseCost:number;rings:{center:{x:number;z:number};radiusM:number;kind:'town'|'works';existing?:boolean}[]}|null):void;
  /** The stations that stand already, with what each is called and what loads or boards there (blind test 3: a third
   * station was sited blind, every place "took the works" from a station the player could not see). */
  stations?():{id:string;center:{x:number;y:number;z:number};classId:string;name:string;serves:string}[];
}
/** The platform preview is "a speck" when its two ends are closer than this on the screen. */
export const FAR_PREVIEW_PX=46;
const TINT_EVERY_MS=90;

export function installStationSiting(host:StationSitingHost):void {
  const pin=document.createElement('div');pin.id='station-site-pin';pin.dataset.noTranslate='';pin.hidden=true;pin.append(document.createElement('span'));document.querySelector('#app')!.append(pin);
  const key=document.createElement('p');key.id='station-tint-key';key.dataset.noTranslate='';key.hidden=true;
  /** Under the key to the tint: what the rings around the previewed site mean (blind test 2: "thin circle lines on the ground - catchment? unexplained"). */
  const ringsKey=document.createElement('p');ringsKey.id='station-rings-key';ringsKey.dataset.noTranslate='';ringsKey.hidden=true;
  /** Under both keys: what the white rings are. */
  const ownNote=document.createElement('p');ownNote.id='station-own-key';ownNote.dataset.noTranslate='';ownNote.hidden=true;
  const signs=document.createElement('div');signs.id='station-own-signs';signs.dataset.noTranslate='';signs.hidden=true;document.querySelector('#app')!.append(signs);
  let pointer:{x:number;y:number}|null=null,last='',lastAt=0,shown=false;
  /** The ground under the pointer is looked up when the pointer or the camera has moved, not on every frame. */
  let underKey='',under:{x:number;z:number}|null=null;
  addEventListener('pointermove',event=>{pointer=event.target instanceof HTMLCanvasElement?{x:event.clientX,y:event.clientY}:null;},true);
  function frame(now:number):void {
    requestAnimationFrame(frame);
    if(!host.enabled()){if(shown){host.show(null);shown=false;last='';}pin.hidden=true;key.hidden=true;ringsKey.hidden=true;ownNote.hidden=true;signs.hidden=true;return;}
    if(!key.isConnected){const box=document.querySelector('#station-prospect'),anchor=box??document.querySelector('.station-planner-body')??document.querySelector('#station-valid');if(anchor){if(anchor===box)box.before(key);else if(anchor.id==='station-valid')anchor.before(key);else anchor.prepend(key);key.append(document.createTextNode(translate('station.tint.label')+' '));for(const kind of ['cheap','dear','blocked']){const swatch=document.createElement('i');swatch.className=kind;key.append(swatch,document.createTextNode(translate(`station.tint.${kind}`)+' '));}}}
    // Below what the place serves: that answer keeps the first lines of the panel.
    if(!ringsKey.isConnected)document.querySelector('#station-prospect')?.after(ringsKey);
    if(!ownNote.isConnected&&ringsKey.isConnected)ringsKey.after(ownNote);
    key.hidden=false;
    const site=host.site(),definition=stationDefinition(host.classId()),terrain=host.terrain(),own=host.stations?.()??[];
    {const text=own.length?translate('station.rings.own'):'';if(ownNote.textContent!==text)ownNote.textContent=text;ownNote.hidden=!text;}
    // A sign on every station that stands: its name and what it serves, so that "takes the works from station X" has a place on the map.
    signs.hidden=own.length===0;
    while(signs.children.length>own.length)signs.lastElementChild!.remove();while(signs.children.length<own.length){const sign=document.createElement('div');sign.className='station-own-sign';sign.append(document.createElement('b'),document.createElement('span'));signs.append(sign);}
    own.forEach((station,index)=>{const sign=signs.children[index] as HTMLElement,at=host.project(station.center);sign.hidden=!at.visible;if(sign.hidden)return;sign.style.transform=`translate(${Math.round(at.x)}px,${Math.round(at.y)}px)`;const name=sign.firstElementChild!,serves=sign.lastElementChild!;if(name.textContent!==station.name)name.textContent=station.name;if(serves.textContent!==station.serves)serves.textContent=station.serves;});
    {const two=definition!==undefined&&worksReachM(definition)>definition.coverageRadiusM,text=site&&definition?translate(two?'station.rings':'station.rings.one',{town:definition.coverageRadiusM,works:worksReachM(definition)}):'';if(ringsKey.textContent!==text)ringsKey.textContent=text;ringsKey.hidden=!text;}
    if(definition&&now-lastAt>=TINT_EVERY_MS) {
      lastAt=now;const probe=host.project({x:0,y:0,z:0}),lookKey=pointer?`${pointer.x},${pointer.y},${Math.round(probe.x)},${Math.round(probe.y)}`:'';if(lookKey!==underKey){underKey=lookKey;under=pointer?host.pick(pointer.x,pointer.y):null;}
      const around=under??site?.center??host.place(),orientation=host.orientationRad();
      const ownRings=own.flatMap(station=>{const standing=stationDefinition(station.classId);return standing?[{center:station.center,radiusM:standing.coverageRadiusM,kind:'town' as const,existing:true},...(worksReachM(standing)>standing.coverageRadiusM?[{center:station.center,radiusM:worksReachM(standing),kind:'works' as const,existing:true}]:[])]:[];});
      const next=`${own.map(station=>station.id).join()}|${around?`${Math.round(around.x/30)},${Math.round(around.z/30)},${Math.round((host.project({x:around.x,y:0,z:around.z}).x-host.project({x:around.x+100,y:0,z:around.z}).x)/2)}`:''}|${site?`${Math.round(site.center.x)},${Math.round(site.center.z)}`:''}|${orientation.toFixed(3)}|${definition.id}`;
      if(next!==last){last=next;shown=true;
        // From far away the cells grow, so that one stays about a finger wide on the screen.
        let cellM=60;if(around){const y=terrain.sample(around.x,around.z).elevationM,a=host.project({x:around.x,y,z:around.z}),b=host.project({x:around.x+100,y,z:around.z}),c=host.project({x:around.x,y,z:around.z+100}),px=Math.max(Math.hypot(a.x-b.x,a.y-b.y),Math.hypot(a.x-c.x,a.y-c.y))/100;if(px>0)cellM=Math.max(60,Math.min(480,Math.round(18/px/60)*60));}
        host.show({field:around?siteCostField(terrain,around,orientation,definition.platformLengthM,cellM):null,purchaseCost:definition.purchaseCost,
          rings:[...ownRings,...(site?[{center:site.center,radiusM:definition.coverageRadiusM,kind:'town' as const},...(worksReachM(definition)>definition.coverageRadiusM?[{center:site.center,radiusM:worksReachM(definition),kind:'works' as const}]:[])]:[])]});}
    }
    // From far away the preview is a few pixels long: a sign says where the station would stand.
    const spot=site?.center??(()=>{const place=host.place();return place?{...place,y:terrain.sample(place.x,place.z).elevationM}:null;})();
    if(!spot){pin.hidden=true;return;}
    const at=host.project(spot),ends=site?[host.project(site.portA),host.project(site.portB)]:null,small=!ends||Math.hypot(ends[0]!.x-ends[1]!.x,ends[0]!.y-ends[1]!.y)<FAR_PREVIEW_PX;
    pin.hidden=!at.visible||!small;if(pin.hidden)return;
    pin.classList.toggle('invalid',!site);pin.style.transform=`translate(${Math.round(at.x)}px,${Math.round(at.y)}px)`;
    const label=translate(site?'station.pin.here':'station.pin.blocked'),text=pin.firstElementChild!;if(text.textContent!==label)text.textContent=label;
  }
  requestAnimationFrame(frame);
}
