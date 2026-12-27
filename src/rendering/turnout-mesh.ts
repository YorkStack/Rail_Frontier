import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {GameState} from '../domain/model.js';
import type {Placed,SignalVisual,TurnoutVisual} from './turnout-layout.js';
import {signalClear} from './turnout-layout.js';

const box=(matrices:THREE.Matrix4[],material:THREE.Material,name:string,dynamic=false):THREE.InstancedMesh=>{
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,matrices.length);mesh.name=name;matrices.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix));
  if(dynamic)mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.computeBoundingSphere();mesh.receiveShadow=true;return mesh;
};
const place=(item:Placed,width:number,height:number,lift:number,alongTrack:boolean,dummy:THREE.Object3D):THREE.Matrix4=>{
  dummy.position.set(item.x,item.y+lift,item.z);dummy.rotation.set(0,item.yaw,0);
  // A sleeper's long side lies across the track (local x); rails and rods run along it (local z).
  if(alongTrack)dummy.scale.set(width,height,item.lengthM);else dummy.scale.set(item.lengthM,height,width);
  dummy.updateMatrix();return dummy.matrix.clone();
};

/** Turnout parts for the whole railway in three instanced meshes: long timbers, steel (frog,
 * check rails, rods, stand) and the white targets of the switch stands. Rails and ballast come
 * from the two track edges themselves. */
export function createTurnouts(turnouts:readonly TurnoutVisual[],materials:{rail:THREE.Material;sleeper:THREE.Material},detailed:boolean):THREE.Group {
  const group=new THREE.Group();group.name='derived-turnouts';if(!turnouts.length)return group;
  const dummy=new THREE.Object3D(),timbers:THREE.Matrix4[]=[],steel:THREE.Matrix4[]=[],targets:THREE.Matrix4[]=[];
  for(const turnout of turnouts) {
    for(const timber of turnout.timbers)timbers.push(place(timber,detailed?.25:.23,detailed?.2:.16,detailed?-.17:-.13,false,dummy));
    if(turnout.frog){
      // The crossing nose and its two wing rails.
      steel.push(place(turnout.frog,.2,.15,-.085,true,dummy));
      for(const side of [-1,1]){dummy.position.set(turnout.frog.x,turnout.frog.y-.085,turnout.frog.z);dummy.rotation.set(0,turnout.frog.yaw+side*.055,0);dummy.translateX(side*.13);dummy.translateZ(-.9);dummy.scale.set(.07,.15,2.6);dummy.updateMatrix();steel.push(dummy.matrix.clone());}
    }
    for(const rail of turnout.checkRails)steel.push(place(rail,.07,.15,-.085,true,dummy));
    for(const rod of turnout.rods)steel.push(place(rod,.06,.05,-.2,false,dummy));
    const stand=turnout.stand;
    steel.push(place({...stand,lengthM:.5},.5,.12,-.12,true,dummy),place({...stand,lengthM:.08},.08,1.25,.5,true,dummy));
    dummy.position.set(stand.x,stand.y+1.2,stand.z);dummy.rotation.set(0,stand.yaw,0);dummy.scale.set(.04,.42,.42);dummy.updateMatrix();targets.push(dummy.matrix.clone());
  }
  group.add(box(timbers,materials.sleeper,'turnout-timbers'),box(steel,materials.rail,'turnout-steel'));
  const target=box(targets,new THREE.MeshStandardMaterial({color:'#e8e2d0',roughness:.7}),'turnout-targets');target.castShadow=false;group.add(target);
  return group;
}

/** Automatic signals at the exits of passing-loop tracks. Scenery only: an arm before 1960, a
 * lamp after. `sync` moves the arms or recolours the lamps when a reservation changes. */
export function createSignals(signals:readonly SignalVisual[],year:number):{group:THREE.Group;sync(state:Pick<GameState,'operations'>):void} {
  const group=new THREE.Group();group.name='derived-signals';if(!signals.length)return {group,sync:()=>{}};
  const dummy=new THREE.Object3D(),light=year>=1960,height=light?4.2:5.6;
  const posts=box(signals.map(signal=>{dummy.position.set(signal.x,signal.y+height/2-.3,signal.z);dummy.rotation.set(0,signal.yaw,0);dummy.scale.set(.14,height,.14);dummy.updateMatrix();return dummy.matrix.clone();}),new THREE.MeshStandardMaterial({color:light?'#3b3f40':'#e6e0cf',roughness:.8}),'signal-posts');
  group.add(posts);
  let shown='';
  if(light) {
    const heads=box(signals.map(signal=>{dummy.position.set(signal.x,signal.y+height-.75,signal.z);dummy.rotation.set(0,signal.yaw,0);dummy.scale.set(.42,.95,.3);dummy.updateMatrix();return dummy.matrix.clone();}),new THREE.MeshStandardMaterial({color:'#15181a',roughness:.9}),'signal-heads');
    const lamps=new THREE.InstancedMesh(new THREE.SphereGeometry(.13,10,8),new THREE.MeshBasicMaterial({toneMapped:false}),signals.length);lamps.name='signal-lamps';
    signals.forEach((signal,index)=>{dummy.position.set(signal.x,signal.y+height-.75,signal.z);dummy.rotation.set(0,signal.yaw,0);dummy.scale.set(1,1,1);dummy.translateZ(-.17);dummy.updateMatrix();lamps.setMatrixAt(index,dummy.matrix);lamps.setColorAt(index,new THREE.Color('#ff2a1a'));});
    lamps.computeBoundingSphere();group.add(heads,lamps);
    return {group,sync(state){const key=signals.map(signal=>signalClear(state,signal)?'1':'0').join('');if(key===shown)return;shown=key;signals.forEach((_,index)=>lamps.setColorAt(index,new THREE.Color(key[index]==='1'?'#35ff6a':'#ff2a1a')));lamps.instanceColor!.needsUpdate=true;}};
  }
  const arms=box(signals.map(()=>new THREE.Matrix4()),new THREE.MeshStandardMaterial({color:'#b3261c',roughness:.65}),'signal-arms',true);arms.frustumCulled=false;group.add(arms);
  const sync=(state:Pick<GameState,'operations'>)=>{
    const key=signals.map(signal=>signalClear(state,signal)?'1':'0').join('');if(key===shown)return;shown=key;
    signals.forEach((signal,index)=>{
      // The arm points to the track side of the post: level for stop, raised for clear.
      dummy.position.set(signal.x,signal.y+height-.9,signal.z);dummy.rotation.set(0,signal.yaw,0);dummy.rotateZ(key[index]==='1'?Math.PI/4:0);dummy.translateX(.62);dummy.translateZ(-.1);dummy.scale.set(1.25,.26,.05);dummy.updateMatrix();arms.setMatrixAt(index,dummy.matrix);
    });
    arms.instanceMatrix.needsUpdate=true;
  };
  sync({operations:{reservations:[]} as unknown as GameState['operations']});
  return {group,sync};
}

/** Level crossings for the whole railway: a planked deck between and beside the rails, earth
 * ramps for the street, and a warning cross on each side (with a lamp from 1960). Authored boxes
 * only; three instanced meshes. */
export function createLevelCrossings(crossings:readonly {position:{x:number;y:number;z:number};roadHeadingRad:number;trackHeadingRad:number;builtYear:number}[],year:number,ground:(x:number,z:number)=>number):THREE.Group {
  const group=new THREE.Group();group.name='derived-level-crossings';if(!crossings.length)return group;
  const dummy=new THREE.Object3D(),wood:THREE.Matrix4[]=[],road:THREE.Matrix4[]=[],white:THREE.Matrix4[]=[],dark:THREE.Matrix4[]=[];
  const put=(list:THREE.Matrix4[],x:number,y:number,z:number,yaw:number,sx:number,sy:number,sz:number,tilt=0,roll=0)=>{dummy.position.set(x,y,z);dummy.rotation.set(0,0,0);dummy.rotateY(yaw);if(tilt)dummy.rotateX(tilt);if(roll)dummy.rotateZ(roll);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();list.push(dummy.matrix.clone());};
  for(const crossing of crossings) {
    const {x,y,z}=crossing.position,track=crossing.trackHeadingRad,width=6,rx=Math.cos(track),rz=-Math.sin(track);
    // Planks: one field between the rails and one outside each rail, with a flange gap at the rails. Local z runs along the track.
    for(const [offset,span] of [[0,1.2],[-1.42,1.25],[1.42,1.25]] as const)put(wood,x+rx*offset,y-.035,z+rz*offset,track,span,.07,width);
    // The street climbs to the deck on both sides, across the ballast shoulder.
    for(const side of [-1,1]) {
      const reach=7,from=2.05,mx=x+rx*side*(from+reach/2),mz=z+rz*side*(from+reach/2),outer=ground(x+rx*side*(from+reach),z+rz*side*(from+reach)),drop=y-.05-outer,length=Math.hypot(reach,drop);
      put(road,mx,y-.05-drop/2-.06,mz,track,length,.12,width,0,-side*Math.atan2(drop,reach));
      // Warning cross on the right of the street as it approaches.
      const px=x+rx*side*4.2+Math.sin(track)*side*(width/2+.9),pz=z+rz*side*4.2+Math.cos(track)*side*(width/2+.9),base=ground(px,pz);
      put(dark,px,base+1.5,pz,track,.12,3,.12);
      for(const turn of [-1,1])put(white,px,base+2.75,pz,track+Math.PI/2,.06,.16,1.5,turn*Math.PI/4);
      if(year>=1960)put(dark,px,base+2.05,pz,track+Math.PI/2,.1,.42,.42);
    }
  }
  const make=(list:THREE.Matrix4[],color:string,name:string,roughness=.9)=>{if(list.length)group.add(box(list,new THREE.MeshStandardMaterial({color,roughness}),name));};
  make(wood,'#6b5440','crossing-planks');make(road,'#7d7361','crossing-ramps',1);make(white,'#ece6d6','crossing-signs',.7);make(dark,'#3a3d3c','crossing-posts',.8);
  return group;
}

/** Station furniture for further platform tracks: a narrow side platform and, for a bay, a buffer stop. Local +z follows the track. */
export function createTrackTwoFurniture(lengthM:number,offsetM:number,buffer:null|1|-1):THREE.Group {
  const group=new THREE.Group(),stone=new THREE.MeshStandardMaterial({color:'#8d8778',roughness:.95}),steel=new THREE.MeshStandardMaterial({color:'#4a3b32',roughness:.8});group.name='station-track-two';
  const slab=new THREE.Mesh(new THREE.BoxGeometry(2.6,1.1,lengthM),stone);slab.name='side-platform';slab.position.set(-(offsetM+1.75+1.3),0,0);slab.receiveShadow=true;slab.castShadow=true;group.add(slab);
  if(buffer){const z=buffer*(lengthM/2-.6),parts=new THREE.Group();parts.name='buffer-stop';
    for(const x of [-.72,.72]){const post=new THREE.Mesh(new THREE.BoxGeometry(.18,1.2,.18),steel);post.position.set(-offsetM+x,.6,z);parts.add(post);const brace=new THREE.Mesh(new THREE.BoxGeometry(.14,1.5,.14),steel);brace.position.set(-offsetM+x,.55,z+buffer*.55);brace.rotation.x=-buffer*.75;parts.add(brace);}
    const beam=new THREE.Mesh(new THREE.BoxGeometry(2.3,.3,.3),new THREE.MeshStandardMaterial({color:'#b3261c',roughness:.7}));beam.position.set(-offsetM,1.05,z);parts.add(beam);group.add(parts);}
  return group;
}

/** A timber buffer stop across the end of a track, as one mesh. Origin at rail level on the track's end, +z beyond it. */
export function createBufferStop():THREE.Mesh {
  const parts:THREE.BufferGeometry[]=[],colours:number[]=[],add=(indexed:THREE.BufferGeometry,colour:string,place:(geometry:THREE.BufferGeometry)=>void)=>{place(indexed);const geometry=indexed.toNonIndexed(),c=new THREE.Color(colour),count=geometry.getAttribute('position').count;for(let index=0;index<count;index++)colours.push(c.r,c.g,c.b);parts.push(geometry);indexed.dispose();};
  for(const x of [-.72,.72]){add(new THREE.BoxGeometry(.2,1.25,.2),'#4a3b32',geometry=>geometry.translate(x,.62,-.3));add(new THREE.BoxGeometry(.16,1.6,.16),'#4a3b32',geometry=>{geometry.rotateX(-.75);geometry.translate(x,.56,.3);});}
  add(new THREE.BoxGeometry(2.5,.34,.32),'#b3261c',geometry=>geometry.translate(0,1.08,-.34));
  // A heap of ballast behind the beam, as on any siding.
  add(new THREE.ConeGeometry(1.5,.9,8),'#6f6a61',geometry=>geometry.translate(0,.45,1.6));
  const merged=mergeGeometries(parts)!;merged.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  const mesh=new THREE.Mesh(merged,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85}));mesh.name='buffer-stop';mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}
