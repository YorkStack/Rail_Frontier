import {localizeTree} from '../i18n/dom.js';
import {language,translate} from '../i18n/index.js';
import {nextTunnelViewMode,resolveTunnelViewMode,roundedRemainingM,type TunnelViewMode} from '../rendering/tunnel-cover.js';
import {icon,installIcons} from './icons.js';
import {installMenuHero} from './menu-hero.js';

/** Presentation-only adjustments to the shell template. Runs once, before event handlers are attached. */
export function installStudioShell(app:HTMLElement):void {
  installIcons(app);
  const find=<T extends HTMLElement=HTMLElement>(selector:string)=>app.querySelector<T>(selector)!;
  // Cash stays in the top bar, visible with every panel.
  find('.session-tools').prepend(find('.company-strip'));
  // Results first in the company view; engineering options follow.
  const advanced=find('#advanced-operations'),firstSection=advanced.querySelector('.office-section')!;
  for(const selector of ['#company-report','#month-heading'])firstSection.before(find(selector).closest('.office-section')!);
  // The two office views share one scroll container; the company view always opens on its results.
  find('#company-office').addEventListener('click',()=>requestAnimationFrame(()=>{find('#operations-panel').scrollTop=0;}));
  // Developer diagnostics live in the settings instead of the play view.
  const row=document.createElement('div');row.className='setting-row';
  row.innerHTML='<span><b data-i18n="shell.diagnostics"></b><small data-i18n="shell.diagnosticsHelp"></small></span>';
  const details=find('#details');details.className='';details.innerHTML='<span data-i18n="shell.diagnosticsOpen"></span>';row.append(details);find('#menu-settings').append(row);
  const close=document.createElement('button');close.className='square diagnostics-close';close.setAttribute('aria-label','Close diagnostics');close.innerHTML=icon('close');
  close.onclick=()=>details.click();find('#diagnostics').prepend(close);
  const deck=find('.control-deck');new ResizeObserver(()=>document.documentElement.style.setProperty('--control-deck-width',`${deck.getBoundingClientRect().width}px`)).observe(deck);
  localizeTree(app);
}
/** Returns the function that writes heading and buttons for the chosen region again. */
export function installMenu(menu:HTMLElement):()=>void {return installMenuHero(menu,localizeTree);}

const tunnelViewKey='rail-frontier:tunnel-view:v1';
export interface TunnelViewTarget {setTunnelViewMode(mode:TunnelViewMode):void;tunnelStatus():{remainingM:number}|null}
/** Adds the tunnel-view button (Auto, Always, Off) and the status chip of the followed train.
 * The choice is a device preference like the graphics quality and never enters a save. */
export function installTunnelView(options:{storage:Pick<Storage,'getItem'|'setItem'>|null;announce:(message:string)=>void}):{cycle():void;sync(view:TunnelViewTarget):void} {
  const read=()=>{try{return resolveTunnelViewMode(options.storage?.getItem(tunnelViewKey));}catch{return 'auto' as const;}};
  let mode=read(),labelled='',shown='';
  const button=document.createElement('button');button.id='tunnel-view';button.type='button';button.dataset.noTranslate='';button.innerHTML=`${icon('tunnel')}<i aria-hidden="true"></i>`;
  document.querySelector('#overlays')!.after(button);
  const chip=document.createElement('output');chip.id='tunnel-status';chip.className='tunnel-status';chip.dataset.noTranslate='';chip.hidden=true;document.querySelector('.view-controls')!.prepend(chip);
  const label=()=>{const key=`${language()}:${mode}`;if(key===labelled)return;labelled=key;const copy=translate(`tunnel.view.${mode}`);button.dataset.mode=mode;button.setAttribute('aria-label',copy);button.title=`${copy} ${translate(`tunnel.help.${mode}`)} (T)`;};
  const cycle=()=>{mode=nextTunnelViewMode(mode);try{options.storage?.setItem(tunnelViewKey,mode);}catch{/* The choice then lasts for this visit only. */}label();options.announce(`${translate(`tunnel.view.${mode}`)} ${translate(`tunnel.help.${mode}`)}`);};
  button.onclick=cycle;label();
  return {cycle,sync(view){
    label();view.setTunnelViewMode(mode);const status=view.tunnelStatus(),text=status?translate('tunnel.status',{metres:roundedRemainingM(status.remainingM)}):'';
    if(text===shown)return;shown=text;chip.hidden=!text;if(text)chip.innerHTML=`${icon('tunnel')}<span></span>`,chip.querySelector('span')!.textContent=text;
  }};
}
