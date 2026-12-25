import {localizeTree} from '../i18n/dom.js';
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
export function installMenu(menu:HTMLElement):void {installMenuHero(menu,localizeTree);}
