import * as THREE from 'three';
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
