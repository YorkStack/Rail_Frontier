import {icon} from './icons.js';

type Region='norway'|'rhine'|'tyne';
/** Frames captured from this game's own renderer by tools/capture-menu-art.ts. */
const art:Record<Region,string>={
  norway:new URL('./menu-art/norway.webp',import.meta.url).href,
  rhine:new URL('./menu-art/rhine.webp',import.meta.url).href,
  tyne:new URL('./menu-art/tyne.webp',import.meta.url).href
};
const regions=Object.keys(art) as Region[];
const copy=(node:Element|null,key:string)=>{if(node instanceof HTMLElement)node.dataset.i18n=key;};

/**
 * Puts the way into the game first and the region pictures second.
 * Existing buttons are moved, not rebuilt, so their handlers and IDs remain in force.
 */
export function installMenuHero(menu:HTMLElement,localize:(root:ParentNode)=>void):()=>void {
  const campaign=menu.querySelector<HTMLElement>('#menu-campaign')!,picker=campaign.querySelector<HTMLElement>('.region-picker')!;
  const actions=campaign.querySelector<HTMLElement>('.menu-primary-actions')!,choose=menu.querySelector<HTMLElement>('#choose-new-game')!;
  const backdrop=document.createElement('div');backdrop.className='menu-art';backdrop.setAttribute('aria-hidden','true');
  backdrop.innerHTML=regions.map(region=>`<img data-region="${region}" src="${art[region]}" alt="" decoding="async">`).join('');menu.prepend(backdrop);

  const quick=document.createElement('button');quick.id='quick-start';quick.className='primary-action';
  quick.innerHTML=`<span></span><small></small><b>${icon('arrow')}</b>`;choose.before(quick);
  picker.before(actions,campaign.querySelector('#new-game-options')!,campaign.querySelector('#practice-menu')!);

  copy(choose.querySelector('span'),'shell.moreStarts');
  const practice=campaign.querySelector('#choose-practice')!;copy(practice.querySelector('span'),'shell.school');copy(practice.querySelector('small'),'shell.schoolHelp');
  copy(campaign.querySelector('#new-game span'),'shell.firstRide');copy(campaign.querySelector('#new-game small'),'shell.firstRideHelp');
  copy(campaign.querySelector('#free-game small'),'shell.freePlayHelp');
  for(const region of regions){
    const input=picker.querySelector<HTMLInputElement>(`input[value=${region}]`)!,label=input.closest('label')!;
    label.insertAdjacentHTML('afterbegin',`<img src="${art[region]}" alt="" decoding="async">`);copy(label.querySelector('small'),`shell.region.${region}`);
  }

  const selected=()=>(picker.querySelector<HTMLInputElement>('input:checked')?.value??'norway') as Region;
  const sync=()=>{
    const region=selected(),guided=region==='norway',title=campaign.querySelector<HTMLElement>('h2')!,lede=campaign.querySelector<HTMLElement>(':scope>.menu-lede')!;
    menu.dataset.region=region;
    copy(quick.querySelector('span'),guided?'shell.quickGuided':'shell.quickRegion');copy(quick.querySelector('small'),guided?'shell.firstRideHelp':'shell.freePlayHelp');
    copy(choose.querySelector('small'),guided?'shell.moreStartsHelp':'shell.moreStartsRegion');
    if(guided){copy(title,'shell.heroTitle');copy(lede,'shell.heroCopy');}else{delete title.dataset.i18n;copy(lede,`shell.region.${region}`);}
    localize(menu);
  };
  quick.onclick=()=>menu.querySelector<HTMLButtonElement>(selected()==='norway'?'#new-game':'#free-game')!.click();
  picker.addEventListener('change',()=>{menu.classList.add('region-touched');sync();});
  // Once a company is running the menu shows the player's own railway, until another region is chosen.
  const close=menu.querySelector<HTMLElement>('#close-menu')!,live=()=>menu.classList.toggle('has-company',!close.hidden);
  new MutationObserver(live).observe(close,{attributes:true,attributeFilter:['hidden']});
  new MutationObserver(()=>menu.classList.remove('region-touched')).observe(menu,{attributes:true,attributeFilter:['hidden']});
  live();sync();
  return sync;
}
