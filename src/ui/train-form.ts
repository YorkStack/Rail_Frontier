import type {Id} from '../domain/model.js';
import {translate} from '../i18n/index.js';

/** A train put together by hand may be as long as the one the office recommends (blind test 3: three wagons at most
 * by hand, six in the recommended goods train). The list offers every count up to the longest train the adviser
 * builds; a count that does not fit the platform of the chosen station is shown, greyed, with the reason. */
export const MAX_CARS_BY_HAND=10;
export function syncCarCounts(select:HTMLSelectElement,key:string,fits:(count:number)=>boolean):void {
  if(select.dataset.key===key)return;select.dataset.key=key;
  const chosen=Number(select.value)||2,counts=Array.from({length:MAX_CARS_BY_HAND},(_,index)=>index+1),longest=counts.filter(fits).at(-1)??1;
  select.replaceChildren(...counts.map(count=>{const option=document.createElement('option'),short=count===1||fits(count);option.value=String(count);option.disabled=!short;option.dataset.noTranslate='';
    option.textContent=translate(count===2?'form.cars.recommended':'form.cars',{count})+(short?'':` · ${translate('form.cars.too-long')}`);return option;}));
  select.value=String(Math.min(chosen,longest));
}

/**
 * A browser submits a form when Enter is pressed in one of its fields. In the railway office that bought a train
 * for 133,200 Mark while the player was choosing the number of wagons in a drop-down list (blind test 2). Choosing
 * in a list is not buying: a form is sent by a click on its button, or by Enter on that button, and by nothing else.
 */
export const IMPLICIT_SUBMIT_MS=400;
/** True when a key pressed in `tag` may send the form: only buttons do, and text fields whose form is nothing but that field. */
export const keySubmits=(tag:string,type:string|null):boolean=>{const name=tag.toLowerCase();return name==='button'||name==='input'&&['submit','text','search'].includes((type??'text').toLowerCase());};

export interface TrainFormHost {/** The pair of the recommended train, first its starting station; null when nothing is recommended. */recommended():{from:Id<'station'>;to:Id<'station'>}|null}

export function installTrainForm(root:HTMLElement,host:TrainFormHost):void {
  let guarded:HTMLFormElement|null=null,timer=0;
  root.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||!(event.target instanceof HTMLElement))return;const form=event.target.closest('form');
    if(!form||keySubmits(event.target.tagName,event.target.getAttribute('type')))return;
    guarded=form;clearTimeout(timer);timer=window.setTimeout(()=>{guarded=null;},IMPLICIT_SUBMIT_MS);
  },true);
  root.addEventListener('keyup',event=>{if(event.key==='Enter'){clearTimeout(timer);timer=window.setTimeout(()=>{guarded=null;},0);}},true);
  // Before the form's own handler: the submit that a list or a slider set off is dropped.
  root.addEventListener('submit',event=>{if(guarded&&event.target===guarded){event.preventDefault();event.stopImmediatePropagation();}},true);
  // The forms start where the recommended train would: at its station, not at the first one ever built.
  const customize=root.querySelector<HTMLDetailsElement>('#service-customize'),station=root.querySelector<HTMLSelectElement>('#purchase-station');let chosen=false;
  station?.addEventListener('change',event=>{if(event.isTrusted)chosen=true;});
  customize?.addEventListener('toggle',()=>{
    if(!customize.open){chosen=false;return;}const pair=host.recommended();
    if(!pair||chosen||!station||station.value===pair.from||![...station.options].some(option=>option.value===pair.from))return;
    station.value=pair.from;station.dispatchEvent(new Event('change',{bubbles:true}));
  });
}
