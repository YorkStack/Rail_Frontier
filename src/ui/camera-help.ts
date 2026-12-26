import {icon,type IconName} from './icons.js';

export interface CameraControls {nudgeCamera(zoom:number,turnRad:number):void}
const seenKey='rail-frontier:camera-help:v1';
const gestures:readonly {id:'turn'|'pan'|'zoom';icon:IconName;key:string}[]=[
  {id:'turn',icon:'mouseLeft',key:'shell.cameraTurn'},{id:'pan',icon:'mouseRight',key:'shell.cameraPan'},{id:'zoom',icon:'mouseWheel',key:'shell.cameraZoom'}
];
const keys:readonly [string,string][]=[['W A S D','shell.keyMove'],['R','shell.keyOverview'],['F','shell.keyFollow'],['T','shell.keyTunnel'],['','shell.keyPause'],['Esc','shell.keyClose'],['?','shell.keyHelp']];

/** Adds zoom and rotate buttons, the help button and the first-start card. Presentation only. */
export function installCameraHelp(options:{canvas:HTMLElement;menu:HTMLElement;storage:Storage|null;camera:()=>CameraControls;localize:(root:ParentNode)=>void}):void {
  const tools=document.querySelector('.view-controls .camera-tools')!,coarse=matchMedia('(pointer: coarse)').matches;
  const buttons:readonly [string,IconName,string,number,number][]=[
    ['camera-zoom-in','zoomIn','Zoom in',1/1.012,0],['camera-zoom-out','zoomOut','Zoom out',1.012,0],
    ['camera-turn-left','rotateLeft','Rotate view left',1,-.018],['camera-turn-right','rotateRight','Rotate view right',1,.018]
  ];
  for(const [id,name,label,zoom,turn] of buttons){
    const button=document.createElement('button');button.id=id;button.className='camera-step';button.innerHTML=icon(name);
    button.setAttribute('aria-label',label);button.title=label;tools.append(button);holdToMove(button,zoom,turn,options.camera);
  }
  const help=document.createElement('button');help.id='camera-help-button';help.innerHTML=icon('help');help.title='Camera help (?)';
  help.setAttribute('aria-label','Camera help');help.setAttribute('aria-expanded','false');help.setAttribute('aria-controls','camera-help');tools.append(help);

  const card=document.createElement('section');card.id='camera-help';card.className='camera-help';card.hidden=true;card.setAttribute('aria-label','Camera help');
  card.innerHTML=`<h2 data-i18n="shell.cameraTitle"></h2><ul class="camera-gestures">${gestures.map(gesture=>`<li data-gesture="${gesture.id}">${icon(coarse?'touch':gesture.icon)}<span data-i18n="${gesture.key}${coarse?'Touch':''}"></span></li>`).join('')}</ul>
    <dl class="camera-keys" hidden>${keys.map(([key,copy])=>`<div><dt><kbd${key?'':' data-i18n="shell.spaceKey"'}>${key}</kbd></dt><dd data-i18n="${copy}"></dd></div>`).join('')}</dl>
    <button id="camera-help-close" type="button" data-i18n="shell.cameraDone"></button>`;
  document.querySelector('#app')!.append(card);options.localize(tools);options.localize(card);

  const seen=()=>{try{return options.storage?.getItem(seenKey)==='1';}catch{return true;}};
  const remember=()=>{try{options.storage?.setItem(seenKey,'1');}catch{/* The card simply appears again next time. */}};
  const show=(open:boolean,full:boolean)=>{
    card.hidden=!open;help.setAttribute('aria-expanded',String(open));
    card.querySelector<HTMLElement>('.camera-keys')!.hidden=!full||coarse;card.classList.toggle('is-full',full);
    if(open)card.querySelectorAll('.done').forEach(item=>item.classList.remove('done'));else remember();
  };
  const toggle=()=>show(Boolean(card.hidden)||!card.classList.contains('is-full'),true);
  help.onclick=()=>toggle();
  card.querySelector<HTMLButtonElement>('#camera-help-close')!.onclick=()=>{show(false,false);options.canvas.focus({preventScroll:true});};
  const complete=(id:string)=>{
    if(card.hidden||document.querySelector('#planner:not([hidden])'))return;
    card.querySelector(`[data-gesture=${id}]`)?.classList.add('done');
    if(!card.classList.contains('is-full')&&card.querySelectorAll('.done').length===gestures.length)window.setTimeout(()=>{if(!card.classList.contains('is-full'))show(false,false);},900);
  };
  // Opening a tool means the player has moved on: the first-start card gives way for good, the ? button stays.
  const moveOn=new MutationObserver(records=>{if(!card.hidden&&!card.classList.contains('is-full')&&records.some(record=>!(record.target as HTMLElement).hidden))show(false,false);});
  document.querySelectorAll('.floating-panel').forEach(panel=>moveOn.observe(panel,{attributes:true,attributeFilter:['hidden']}));
  let drag:{x:number;y:number;button:number}|null=null;
  options.canvas.addEventListener('pointerdown',event=>{drag={x:event.clientX,y:event.clientY,button:event.button};});
  window.addEventListener('pointermove',event=>{if(drag&&Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>24){complete(drag.button===2?'pan':'turn');drag=null;}});
  window.addEventListener('pointerup',()=>{drag=null;});
  options.canvas.addEventListener('wheel',()=>complete('zoom'),{passive:true});
  window.addEventListener('keydown',event=>{
    if(event.target instanceof HTMLInputElement||event.target instanceof HTMLSelectElement||document.querySelector('dialog[open]')||!options.menu.hidden)return;
    if(event.key==='?'){event.preventDefault();toggle();}
    if(!card.hidden&&['KeyW','KeyA','KeyS','KeyD'].includes(event.code))complete('pan');
  });
  new MutationObserver(()=>{if(!options.menu.hidden)card.hidden=true;else if(!seen())show(true,false);}).observe(options.menu,{attributes:true,attributeFilter:['hidden']});
}

/** One press moves a clear step; holding keeps the camera moving. */
function holdToMove(button:HTMLButtonElement,zoom:number,turn:number,camera:()=>CameraControls):void {
  let frame=0,held=false,remaining=0;
  const still=matchMedia('(prefers-reduced-motion: reduce)');
  const tick=()=>{camera().nudgeCamera(zoom,turn);remaining--;frame=held||remaining>0?requestAnimationFrame(tick):0;};
  const start=()=>{if(still.matches){camera().nudgeCamera(zoom**16,turn*16);return;}remaining=16;if(!frame)frame=requestAnimationFrame(tick);};
  button.addEventListener('pointerdown',event=>{if(event.button!==0)return;held=!still.matches;start();});
  for(const type of ['pointerup','pointerleave','pointercancel','blur'])button.addEventListener(type,()=>{held=false;});
  button.addEventListener('click',event=>{if(event.detail===0)start();});
}
