/** Review gallery: every building, works, harbour and site model of all packs on one page, each in a small
 * orbitable 3D view, with a verdict and a note per model kept in localStorage. Development tool, not part of the game. */
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {applyWorkMotion,hasWorkMotion,type WorkUniforms} from '../rendering/works/work-motion.js';

interface PackLod {path:string;maxTriangles?:number}
interface PackAsset {id:string;kind:string;lods:PackLod[]}
interface PackTexture {id:string;path:string;role:string;colorSpace?:string}
interface PackBinding {materialPrefix:string;map:string;normalMap?:string;roughnessMap?:string;repeat?:[number,number]}
interface Pack {assets:PackAsset[];textures:PackTexture[];materialBindings:PackBinding[]}
interface Entry {id:string;asset:PackAsset;packs:string[];pack:string;group:string;era:string;region:string}
interface Loaded {root:THREE.Object3D;triangles:number;size:THREE.Vector3;radius:number}
interface Verdict {state:''|'ok'|'bad';note:string}

const packs=['norway','rhine','tyne','arizona'] as const;
const regionName:Record<string,string>={norway:'Norwegen',rhine:'Mittelrhein',tyne:'Tyne & Wear',arizona:'Arizona',shared:'Mehrere Regionen'};
const groups=['Wohnhäuser','Geschäfte','Bahnhöfe','Industrie und Gewerbe','Landwirtschaft und Forst','Hafen und Schiffe','Baustellen','Bahnhofs- und Streckenzubehör','Lager und Stapel','Straßenfahrzeuge und Straßenbahn','Sonstige Gebäude'] as const;
const sources=[{label:'Spiel (aktueller Stand)',base:''},{label:'Überarbeitung (in Arbeit)',base:'http://127.0.0.1:5174'}];
const $=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
const storageKey='rail-frontier:gallery-verdicts:v1';
const verdicts:Record<string,Verdict>=JSON.parse(localStorage.getItem(storageKey)??'{}') as Record<string,Verdict>;
const saveVerdicts=()=>localStorage.setItem(storageKey,JSON.stringify(verdicts));

function classify(asset:PackAsset):string|null {
  const id=asset.id,path=asset.lods[0]?.path??'';
  if(/^(street|tram)-/.test(id))return 'Straßenfahrzeuge und Straßenbahn';
  if(asset.kind==='vehicle'||asset.kind==='vegetation'||asset.kind==='rock')return null;
  if(/^staffage-|porter|labourer|feller|horse-team|plough-team|-boat$|rowing|launch|steamer|tug/.test(id)&&!/fishing-boat|ship-/.test(id))return null;
  if(asset.kind==='station'||/station/.test(id))return 'Bahnhöfe';
  if(/^site-/.test(id))return 'Baustellen';
  if(/harbour|quay|staith|ship-|fishing-boat|fish-crates|lighthouse|boathouse|freight-port|port/.test(id))return 'Hafen und Schiffe';
  if(/signal|switch-stand|buffer-stop|goods-shed|yard-|bridge|tunnel|portal|retaining|abutment|platform/.test(id))return 'Bahnhofs- und Streckenzubehör';
  if(/pile|stack|stockpile|sheaves|stumps|heap/.test(id))return 'Lager und Stapel';
  if(/farm|barn|stabbur|cooperative|forestry|dairy|windpump|fence|hay/.test(id))return 'Landwirtschaft und Forst';
  if(/sawmill|timber|mill|brickworks|mine|colliery|steel|quarry|cement|factory|workshop|warehouse|crane|headframe|oil|freight-shed|water-tower|depot|works/.test(id)||path.includes('/works/'))return 'Industrie und Gewerbe';
  if(/shop|awning|false-front/.test(id))return 'Geschäfte';
  if(/house|villa|terrace|half-timber|adobe|brick|timber/.test(id))return 'Wohnhäuser';
  if(asset.kind==='building')return 'Sonstige Gebäude';
  return null;
}
const eraOf=(id:string)=>/-(1930|1960|1990)(-|$)/.exec(id)?.[1]??(/-1905(-|$)/.test(id)?'1900':undefined)??(/interwar/.test(id)?'1930':/modern/.test(id)?'1960':'1900');

const loader=new GLTFLoader(),textureLoader=new THREE.TextureLoader(),cache=new Map<string,Promise<Loaded>>(),textures=new Map<string,THREE.Texture>();
const workUniforms:WorkUniforms={rfWorkTime:{value:0},rfWorkMotion:{value:1},rfWorkGlow:{value:1}} as WorkUniforms;
let base='',packData=new Map<string,Pack>(),entries:Entry[]=[];

function texture(pack:string,id:string,color:boolean):THREE.Texture|null {
  const record=packData.get(pack)?.textures.find(item=>item.id===id);if(!record)return null;
  const key=base+record.path;let map=textures.get(key);
  if(!map){map=textureLoader.load(key);map.flipY=false;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;textures.set(key,map);}
  return map;
}
function load(entry:Entry,lod:number):Promise<Loaded> {
  const path=entry.asset.lods[Math.min(lod,entry.asset.lods.length-1)]!.path,key=base+path;let pending=cache.get(key);
  if(!pending){
    pending=loader.loadAsync(key).then(gltf=>{
      const root=gltf.scene;let triangles=0;
      root.traverse(object=>{
        if(!(object instanceof THREE.Mesh))return;
        const geometry=object.geometry as THREE.BufferGeometry;triangles+=(geometry.index?geometry.index.count:geometry.getAttribute('position').count)/3;
        const materials=Array.isArray(object.material)?object.material:[object.material];
        for(const material of materials as THREE.MeshStandardMaterial[]){
          const binding=packData.get(entry.pack)?.materialBindings.find(item=>material.name.startsWith(item.materialPrefix));
          if(binding){const map=texture(entry.pack,binding.map,true);if(map){material.map=map;material.color.set(0xffffff);}if(binding.normalMap)material.normalMap=texture(entry.pack,binding.normalMap,false);if(binding.roughnessMap)material.roughnessMap=texture(entry.pack,binding.roughnessMap,false);material.needsUpdate=true;}
          if(/glass/i.test(material.name)){material.emissive=new THREE.Color(0xffd89a);material.emissiveIntensity=.35;}
          if(hasWorkMotion(geometry))applyWorkMotion(material,workUniforms);
        }
      });
      const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3()),centre=box.getCenter(new THREE.Vector3());
      root.position.x-=centre.x;root.position.z-=centre.z;root.position.y-=box.min.y;
      return {root,triangles:Math.round(triangles),size,radius:Math.max(size.x,size.z,size.y*1.2)/2||1};
    });
    cache.set(key,pending);
  }
  return pending;
}

function lights(scene:THREE.Scene):void {
  scene.add(new THREE.HemisphereLight(0xdfe8f0,0x4a4a3a,1.15));
  const sun=new THREE.DirectionalLight(0xfff0d8,2.2);sun.position.set(-6,10,7);scene.add(sun);
  const fill=new THREE.DirectionalLight(0xbcd0ff,.5);fill.position.set(7,4,-6);scene.add(fill);
}
function ground(radius:number):THREE.Mesh {
  const mesh=new THREE.Mesh(new THREE.CircleGeometry(radius*1.5,48),new THREE.MeshStandardMaterial({color:0x6f7f5a,roughness:1}));mesh.rotation.x=-Math.PI/2;mesh.position.y=-.02;return mesh;
}
function person():THREE.Group {
  const group=new THREE.Group(),material=new THREE.MeshStandardMaterial({color:0xf2e2b0,roughness:.9});
  const body=new THREE.Mesh(new THREE.CylinderGeometry(.22,.26,1.5,10),material);body.position.y=.75;const head=new THREE.Mesh(new THREE.SphereGeometry(.15,10,8),material);head.position.y=1.65;group.add(body,head);return group;
}

interface Card {entry:Entry;element:HTMLElement;view:HTMLElement;scene:THREE.Scene;camera:THREE.PerspectiveCamera;loaded:Loaded|null;requested:boolean;visible:boolean;azimuth:number;polar:number;distance:number;dragging:boolean;info:HTMLElement}
const stage=$<HTMLCanvasElement>('stage'),renderer=new THREE.WebGLRenderer({canvas:stage,antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;renderer.setScissorTest(true);
let cards:Card[]=[];
const observer=new IntersectionObserver(items=>{for(const item of items){const card=cards.find(candidate=>candidate.view===item.target);if(!card)continue;card.visible=item.isIntersecting;if(item.isIntersecting&&!card.requested)request(card);}},{rootMargin:'300px'});

function request(card:Card):void {
  card.requested=true;
  load(card.entry,0).then(loaded=>{
    const root=loaded.root.clone(true);card.loaded=loaded;card.scene.add(root,ground(loaded.radius));const figure=person();figure.position.set(loaded.size.x/2+1.2,0,loaded.size.z/2+.6);card.scene.add(figure);
    card.distance=loaded.radius*4.1+3;
    const far=card.entry.asset.lods[1]?' · mit Fernstufe':'';
    card.info.textContent=`${loaded.size.x.toFixed(1)} × ${loaded.size.z.toFixed(1)} × ${loaded.size.y.toFixed(1)} m · ${loaded.triangles} Dreiecke${far}`;
  }).catch(()=>{card.info.textContent='Modell konnte nicht geladen werden';});
}
function place(card:Card):void {
  const height=(card.loaded?.size.y??4)*.42,horizontal=Math.sin(card.polar)*card.distance;
  card.camera.position.set(Math.sin(card.azimuth)*horizontal,height+Math.cos(card.polar)*card.distance,Math.cos(card.azimuth)*horizontal);card.camera.lookAt(0,height,0);
}

function verdictOf(id:string):Verdict {return verdicts[id]??(verdicts[id]={state:'',note:''});}
function makeCard(entry:Entry):Card {
  const element=document.createElement('div'),view=document.createElement('div'),meta=document.createElement('div'),title=document.createElement('b'),sub=document.createElement('span'),info=document.createElement('span'),row=document.createElement('div'),ok=document.createElement('button'),bad=document.createElement('button'),open=document.createElement('button'),note=document.createElement('textarea'),hint=document.createElement('span');
  element.className='card';view.className='view';meta.className='meta';row.className='row';hint.className='hint';hint.textContent='ziehen: drehen · Rad: zoomen';view.append(hint);
  title.textContent=entry.id;sub.textContent=`${entry.group} · ${entry.era} · ${entry.packs.map(pack=>regionName[pack]).join(', ')}`;info.textContent='lädt …';
  ok.textContent='in Ordnung';bad.textContent='Mangel';open.textContent='Groß ansehen';note.placeholder='Was stimmt nicht?';
  const verdict=verdictOf(entry.id);note.value=verdict.note;
  const paint=()=>{element.classList.toggle('ok',verdict.state==='ok');element.classList.toggle('bad',verdict.state==='bad');ok.className=verdict.state==='ok'?'on ok':'';bad.className=verdict.state==='bad'?'on bad':'';};
  ok.onclick=()=>{verdict.state=verdict.state==='ok'?'':'ok';saveVerdicts();paint();count();};
  bad.onclick=()=>{verdict.state=verdict.state==='bad'?'':'bad';saveVerdicts();paint();count();if(verdict.state==='bad')note.focus();};
  note.oninput=()=>{verdict.note=note.value;if(note.value&&verdict.state==='')verdict.state='bad';saveVerdicts();paint();};
  open.onclick=()=>openDetail(entry);
  row.append(ok,bad,open);meta.append(title,sub,info,row,note);element.append(view,meta);paint();
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(32,1.2,.2,2000);lights(scene);
  const card:Card={entry,element,view,scene,camera,loaded:null,requested:false,visible:false,azimuth:.7,polar:1.12,distance:30,dragging:false,info};
  view.addEventListener('pointerdown',event=>{card.dragging=true;view.setPointerCapture(event.pointerId);});
  view.addEventListener('pointerup',event=>{card.dragging=false;view.releasePointerCapture(event.pointerId);});
  view.addEventListener('pointermove',event=>{if(!card.dragging)return;card.azimuth-=event.movementX*.01;card.polar=Math.min(1.5,Math.max(.25,card.polar-event.movementY*.008));});
  view.addEventListener('wheel',event=>{event.preventDefault();card.distance=Math.min(600,Math.max(3,card.distance*(event.deltaY>0?1.1:.9)));},{passive:false});
  view.addEventListener('dblclick',()=>openDetail(entry));
  observer.observe(view);return card;
}

function fill(select:HTMLSelectElement,values:readonly string[],labels?:Record<string,string>):void {for(const value of values){const option=document.createElement('option');option.value=value;option.textContent=labels?.[value]??value;select.append(option);}}
function count():void {const shown=cards.length,bad=cards.filter(card=>verdictOf(card.entry.id).state==='bad').length,ok=cards.filter(card=>verdictOf(card.entry.id).state==='ok').length;$('count').textContent=`${shown} Modelle · ${ok} in Ordnung · ${bad} mit Mangel · ${shown-ok-bad} offen`;}

function render():void {
  const main=$('main'),region=$<HTMLSelectElement>('region').value,group=$<HTMLSelectElement>('group').value,era=$<HTMLSelectElement>('era').value,verdict=$<HTMLSelectElement>('verdict').value,search=$<HTMLInputElement>('search').value.trim().toLowerCase();
  observer.disconnect();main.replaceChildren();cards=[];
  const shown=entries.filter(entry=>(!region||entry.packs.includes(region))&&(!group||entry.group===group)&&(!era||entry.era===era)&&(!search||entry.id.includes(search))&&(!verdict||(verdict==='open'?verdictOf(entry.id).state==='':verdictOf(entry.id).state===verdict)));
  if(shown.length===0){const empty=document.createElement('p');empty.className='empty';empty.textContent='Kein Modell passt zu diesen Filtern.';main.append(empty);count();return;}
  for(const name of groups){
    const inGroup=shown.filter(entry=>entry.group===name);if(inGroup.length===0)continue;
    for(const eraName of ['1900','1930','1960','1990']){
      const list=inGroup.filter(entry=>entry.era===eraName).sort((a,b)=>a.region.localeCompare(b.region)||a.id.localeCompare(b.id));if(list.length===0)continue;
      const heading=document.createElement('h2'),small=document.createElement('small'),grid=document.createElement('div');heading.textContent=`${name} · um ${eraName}`;small.textContent=`${list.length} Modelle`;heading.append(small);grid.className='grid';
      for(const entry of list){const card=makeCard(entry);cards.push(card);grid.append(card.element);}
      main.append(heading,grid);
    }
  }
  count();
}

async function loadSource():Promise<void> {
  base=sources[Number($<HTMLSelectElement>('source').value)]!.base;cache.clear();textures.clear();packData=new Map();const byId=new Map<string,Entry>();
  for(const pack of packs){
    const response=await fetch(`${base}/packs/${pack}.json`);if(!response.ok)throw new Error(`Paket ${pack} nicht erreichbar`);const data=await response.json() as Pack;packData.set(pack,data);
    for(const asset of data.assets){const group=classify(asset);if(!group)continue;const existing=byId.get(asset.id);if(existing){existing.packs.push(pack);existing.region='shared';continue;}byId.set(asset.id,{id:asset.id,asset,packs:[pack],pack,group,era:eraOf(asset.id),region:pack});}
  }
  entries=[...byId.values()];render();
}

const clock=new THREE.Clock();
function frame():void {
  const width=stage.clientWidth,height=stage.clientHeight;if(stage.width!==Math.round(width*renderer.getPixelRatio())||stage.height!==Math.round(height*renderer.getPixelRatio()))renderer.setSize(width,height,false);
  const delta=clock.getDelta(),spin=$<HTMLInputElement>('spin').checked;workUniforms.rfWorkMotion.value=$<HTMLInputElement>('motion').checked?1:0;workUniforms.rfWorkTime.value+=delta;
  renderer.setScissor(0,0,width,height);renderer.setViewport(0,0,width,height);renderer.setClearColor(0,0);renderer.clear();
  if(!$<HTMLDialogElement>('detail').open)for(const card of cards){
    if(!card.visible||!card.loaded)continue;const rect=card.view.getBoundingClientRect();if(rect.bottom<0||rect.top>height||rect.width<2)continue;
    if(spin&&!card.dragging)card.azimuth+=delta*.25;place(card);card.camera.aspect=rect.width/rect.height;card.camera.updateProjectionMatrix();
    const y=height-rect.bottom;renderer.setScissor(rect.left,y,rect.width,rect.height);renderer.setViewport(rect.left,y,rect.width,rect.height);renderer.render(card.scene,card.camera);
  }
  if(detail)detail.draw();
  requestAnimationFrame(frame);
}

interface Detail {draw():void;dispose():void}
let detail:Detail|null=null;
function openDetail(entry:Entry):void {
  const dialog=$<HTMLDialogElement>('detail'),canvas=$<HTMLCanvasElement>('detail-canvas'),lodBox=$<HTMLInputElement>('detail-lod'),personBox=$<HTMLInputElement>('detail-person');
  detail?.dispose();dialog.showModal();$('detail-title').textContent=entry.id;lodBox.checked=false;lodBox.disabled=entry.asset.lods.length<2;
  const big=new THREE.WebGLRenderer({canvas,antialias:true});big.setPixelRatio(Math.min(devicePixelRatio,2));big.outputColorSpace=THREE.SRGBColorSpace;big.toneMapping=THREE.ACESFilmicToneMapping;big.setClearColor(0x8fa3a8);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(36,1.5,.1,4000),controls=new OrbitControls(camera,canvas),holder=new THREE.Group(),figure=person();lights(scene);scene.add(holder,figure);controls.enableDamping=true;
  let token=0;
  const show=(lod:number,reframe:boolean)=>{const mine=++token;load(entry,lod).then(loaded=>{if(mine!==token)return;holder.clear();holder.add(loaded.root.clone(true),ground(loaded.radius));figure.position.set(loaded.size.x/2+1.2,0,loaded.size.z/2+.6);
    $('detail-info').textContent=`${loaded.size.x.toFixed(1)} × ${loaded.size.z.toFixed(1)} × ${loaded.size.y.toFixed(1)} m · ${loaded.triangles} Dreiecke`;
    if(reframe){const distance=loaded.radius*2.6+3;controls.target.set(0,loaded.size.y*.4,0);camera.position.set(distance*.75,loaded.size.y*.4+distance*.5,distance*.8);controls.update();}});};
  show(0,true);lodBox.onchange=()=>show(lodBox.checked?1:0,false);personBox.onchange=()=>{figure.visible=personBox.checked;};figure.visible=personBox.checked;
  detail={draw(){const width=canvas.clientWidth,height=canvas.clientHeight;if(width<2)return;if(canvas.width!==Math.round(width*big.getPixelRatio())||canvas.height!==Math.round(height*big.getPixelRatio())){big.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();}controls.update();big.render(scene,camera);},dispose(){token++;controls.dispose();big.dispose();}};
}
$('detail-close').onclick=()=>{$<HTMLDialogElement>('detail').close();};
$<HTMLDialogElement>('detail').addEventListener('close',()=>{detail?.dispose();detail=null;});

$('export').onclick=()=>{
  const lines=Object.entries(verdicts).filter(([,verdict])=>verdict.state==='bad'||verdict.note).sort(([a],[b])=>a.localeCompare(b)).map(([id,verdict])=>`${verdict.state==='bad'?'MANGEL':verdict.state==='ok'?'ok':'offen'} · ${id}${verdict.note?`: ${verdict.note}`:''}`);
  const okCount=Object.values(verdicts).filter(verdict=>verdict.state==='ok').length;
  $<HTMLTextAreaElement>('notes-out').value=`${lines.length} Einträge mit Mangel oder Notiz, ${okCount} als in Ordnung markiert.\n\n${lines.join('\n')}`;$<HTMLDialogElement>('notes').showModal();
};
$('notes-copy').onclick=()=>{void navigator.clipboard.writeText($<HTMLTextAreaElement>('notes-out').value);};
$('notes-close').onclick=()=>{$<HTMLDialogElement>('notes').close();};

sources.forEach((source,index)=>{const option=document.createElement('option');option.value=String(index);option.textContent=source.label;$<HTMLSelectElement>('source').append(option);});
fill($<HTMLSelectElement>('region'),packs,regionName);fill($<HTMLSelectElement>('group'),groups);fill($<HTMLSelectElement>('era'),['1900','1930','1960','1990']);
for(const id of ['region','group','era','verdict'])$(id).addEventListener('change',render);
$('search').addEventListener('input',render);
$('source').addEventListener('change',()=>{loadSource().catch(error=>{$('main').textContent=`Dieser Stand ist gerade nicht erreichbar (${String(error)}).`;});});
loadSource().then(()=>requestAnimationFrame(frame)).catch(error=>{$('main').textContent=String(error);});
