/** Original single-stroke icon set. 24×24, drawn with currentColor so icons follow the state of their button. */
const paths={
  station:'<path d="M4 11 12 5l8 6M6 10v7h12v-7M10.5 17v-4h3v4M2.5 20.5h19"/>',
  track:'<path d="M9.5 3C9.5 10 8 15.5 4.5 21M14.5 3c0 7 1.5 12.5 5 18M9.3 6h5.4M8.8 10.5h6.4M7.6 15h8.8M5.7 19.2h12.6"/>',
  train:'<path d="M3 5h6.5v4.5H19a2 2 0 0 1 2 2V16H3zM15 9.5V5.5h3v4M3 9.5h6.5"/><circle cx="7" cy="18" r="2"/><circle cx="16.5" cy="18" r="2"/>',
  company:'<path d="M12 6.5C9.5 5 6.5 4.7 3.5 5v13.5c3-.3 6 0 8.5 1.5 2.5-1.5 5.5-1.8 8.5-1.5V5c-3-.3-6 0-8.5 1.5zM12 6.5V20M6 14l3-3M15 13.5l3-3.5"/>',
  overview:'<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20zM9 4v13.5M15 6.5V20"/>',
  follow:'<path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M7.5 14.5v-5h3.5V12h5.5v2.5z"/><path d="M9 17h.01M14.5 17h.01"/>',
  layers:'<path d="m12 3.5 9 4.5-9 4.5L3 8zM3.5 12.2 12 16.5l8.5-4.3M3.5 16.2 12 20.5l8.5-4.3"/>',
  tunnel:'<path d="M2.5 20.5h19M4.5 20.5V12a7.5 7.5 0 0 1 15 0v8.5"/><path d="M9 16.8v-4.3a1.5 1.5 0 0 1 1.5-1.5h3a1.5 1.5 0 0 1 1.5 1.5v4.3zM9 14h6M10 16.8l-1.6 3.7M14 16.8l1.6 3.7"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.3 9.3a2.8 2.8 0 1 1 4 2.6c-.9.5-1.3 1-1.3 2.1M12 17.2h.01"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  pause:'<path d="M8.5 5v14M15.5 5v14"/>',
  zoomIn:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M10.5 7.5v6M7.5 10.5h6"/>',
  zoomOut:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M7.5 10.5h6"/>',
  rotateLeft:'<path d="M4.5 4.5V10H10M4.9 10A8 8 0 1 1 4 14"/>',
  rotateRight:'<path d="M19.5 4.5V10H14M19.1 10A8 8 0 1 0 20 14"/>',
  mouseLeft:'<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 3v7M6 10h12"/><path class="icon-fill" d="M12 3a6 6 0 0 0-6 6v1h6z"/>',
  mouseRight:'<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 3v7M6 10h12"/><path class="icon-fill" d="M12 3a6 6 0 0 1 6 6v1h-6z"/>',
  mouseWheel:'<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 7v4"/><path d="m3 9-1.5 1.5M3 15l-1.5-1.5"/>',
  touch:'<path d="M9 12V5.5a1.5 1.5 0 0 1 3 0V11l5 1.2a2.5 2.5 0 0 1 1.9 2.9L18 20H10l-4.5-5a1.5 1.5 0 0 1 2.2-2z"/>',
  arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  works:'<path d="M3 20.5V11l5 3.2V11l5 3.2V11l3 1.9V4.5h3.5v16zM2 20.5h20M7 17.5h2M12 17.5h2"/>'
} as const;
export type IconName=keyof typeof paths;
export const iconNames=Object.keys(paths) as IconName[];

export function icon(name:IconName):string {
  return `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths[name]}</svg>`;
}

const glyph=(button:Element|null,name:IconName)=>{
  if(!button)return;
  const target=button.matches('.icon-button')?button.querySelector('span'):button.firstChild;
  if(target instanceof HTMLElement&&button.matches('.icon-button')){target.innerHTML=icon(name);return;}
  if(target?.nodeType===Node.TEXT_NODE)target.remove();
  button.insertAdjacentHTML('afterbegin',icon(name));
};

/** Replaces the unicode glyphs of the shell template. IDs, labels and accessible names stay untouched. */
export function installIcons(root:ParentNode):void {
  const buttons:readonly [string,IconName][]=[
    ['#place-station','station'],['#plan','track'],['#operations','train'],['#company-office','company'],
    ['#regional','overview'],['#follow','follow'],['#overlays','layers'],['[data-speed="0"]','pause']
  ];
  for(const [selector,name] of buttons)glyph(root.querySelector(selector),name);
  root.querySelectorAll('.floating-panel .panel-title .square,#game-dialog .dialog-heading button').forEach(button=>glyph(button,'close'));
  root.querySelectorAll('.menu-actions button>b').forEach(node=>{node.innerHTML=icon('arrow');});
  for(const [selector,name,key] of [['#station-turn-left','rotateLeft','shell.turnLeft'],['#station-turn-right','rotateRight','shell.turnRight']] as const){
    const button=root.querySelector(selector);if(button)button.innerHTML=`${icon(name)}<span data-i18n="${key}"></span>`;
  }
}
