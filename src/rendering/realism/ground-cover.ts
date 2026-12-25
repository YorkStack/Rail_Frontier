// Owner D. Technique 4: instanced grass, flowers and stones near the camera. The same quality
// switch drives the people, animals and boats in staffage.ts.
import * as THREE from 'three';
import {tierLevel} from '../graphics-quality.js';
import {collectBlockedGround,type BlockedGround,type GroundPlot} from './blocked-ground.js';
import {GROUND_COVER_CELL_M as CELL_M,GROUND_COVER_STRIDE as STRIDE,fillGroundCover,groundCoverCandidates,groundCoverKinds,type GroundCoverKind,type GroundCoverRegion,type GroundCoverSite} from './ground-cover-placement.js';
import {Staffage} from './staffage.js';
import {markTranslucent} from './sun-receiver.js';
import type {RealismContext,RealismShared,RealismTechnique,RealismUniforms} from './shared.js';

interface KindBudget {instances:number;rangeM:number}
interface TierBudget {readonly rangeM:number;readonly kinds:Readonly<Record<GroundCoverKind,KindBudget>>}
/** One draw call per kind. Triangles at high: 10,000 × 9 + 1,000 × 9 + 700 × 10 = 106,000. */
const budgets:Readonly<Record<2|3,TierBudget>>={
  2:{rangeM:230,kinds:{grass:{instances:5000,rangeM:230},flower:{instances:500,rangeM:120},stone:{instances:400,rangeM:130}}},
  3:{rangeM:340,kinds:{grass:{instances:10000,rangeM:340},flower:{instances:1000,rangeM:170},stone:{instances:700,rangeM:180}}}
};
/** Within this distance every candidate is shown when the budget allows it. */
const FULL_DENSITY_M=45,FALLOFF=1.9,GENERATE_MS=4,RESELECT_M=2.5,RESELECT_RAD=.012;

interface Patch {data:Float32Array;tried:number;count:number}
interface Cell {readonly x:number;readonly z:number;readonly minY:number;readonly maxY:number;readonly patches:Record<GroundCoverKind,Patch>;distance:number}
interface Layer {readonly kind:GroundCoverKind;readonly mesh:THREE.Mesh<THREE.InstancedBufferGeometry,THREE.MeshStandardMaterial>;readonly buffer:THREE.InstancedInterleavedBuffer;readonly fade:{value:THREE.Vector3}}

const random=(seed:number)=>()=>{seed=Math.imul(seed^seed>>>15,seed|1);seed^=seed+Math.imul(seed^seed>>>7,seed|61);return ((seed^seed>>>14)>>>0)/4294967296;};

/** `rfPart`: x = 0 at the root … 1 at the tip (bending and shading), y = 1 on petals. */
function geometryOf(kind:GroundCoverKind):THREE.BufferGeometry {
  const positions:number[]=[],normals:number[]=[],parts:number[]=[],next=random(kind==='grass'?41:kind==='flower'?97:7);
  const push=(x:number,y:number,z:number,tip:number,petal:number,nx=0,ny=1,nz=0)=>{positions.push(x,y,z);normals.push(nx,ny,nz);parts.push(tip,petal);};
  if(kind==='grass')for(let i=0;i<9;i++){
    // Blades fan out from a loose tuft; one triangle each.
    const angle=i*2.399963,root=.04+.27*Math.sqrt(i/9),lean=.08+next()*.2,height=.2+next()*.34,width=.024+next()*.02,x=Math.cos(angle)*root,z=Math.sin(angle)*root,turn=angle+1.2+next()*.8;
    push(x-Math.cos(turn)*width,-.03,z-Math.sin(turn)*width,0,0);push(x+Math.cos(turn)*width,-.03,z+Math.sin(turn)*width,0,0);push(x+Math.cos(angle)*lean,height,z+Math.sin(angle)*lean,1,0);
  }
  else if(kind==='flower')for(let i=0;i<3;i++){
    const angle=i*2.1+.4,x=Math.cos(angle)*.16,z=Math.sin(angle)*.16,height=.26+next()*.16,size=.036+next()*.018,tilt=.008;
    push(x-.012,0,z,0,0);push(x+.012,0,z,0,0);push(x,height,z,.8,0);
    push(x-size,height+tilt,z,1,1);push(x,height-tilt,z+size,1,1);push(x+size,height+tilt,z,1,1);
    push(x-size,height+tilt,z,1,1);push(x+size,height+tilt,z,1,1);push(x,height-tilt,z-size,1,1);
  }
  else {
    // A squashed five-sided lump, sunk a little into the ground.
    const ring=Array.from({length:5},(_,i)=>{const angle=i/5*Math.PI*2+next()*.5,r=.75+next()*.45;return new THREE.Vector3(Math.cos(angle)*r,-.12,Math.sin(angle)*r);}),middle=ring.map(p=>new THREE.Vector3(p.x*.72,.42+next()*.2,p.z*.72)),a=new THREE.Vector3(),b=new THREE.Vector3();
    const face=(p:THREE.Vector3,q:THREE.Vector3,r:THREE.Vector3)=>{const n=a.copy(q).sub(p).cross(b.copy(r).sub(p)).normalize();if(n.y<-.2||n.dot(p)<0)n.negate();for(const v of [p,q,r])push(v.x,v.y,v.z,0,0,n.x,n.y,n.z);};
    for(let i=0;i<5;i++)face(ring[i]!,middle[(i+1)%5]!,middle[i]!);
    for(let i=1;i<4;i++)face(middle[0]!,middle[i]!,middle[i+1]!);
    for(let i=0;i<5;i+=3)face(ring[i]!,ring[(i+1)%5]!,middle[(i+1)%5]!);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute('rfPart',new THREE.Float32BufferAttribute(parts,2));return geometry;
}

const VERTEX_PARS=`
attribute vec2 rfPart;
attribute vec4 rfPlace;
attribute vec4 rfForm;
attribute vec4 rfTint;
uniform float rfTime;
uniform vec3 rfCoverFade;
varying vec3 vRfCover;
vec2 rfTurn(vec2 p){float c=cos(rfPlace.w),s=sin(rfPlace.w);return vec2(c*p.x+s*p.y,c*p.y-s*p.x);}
`;
/** Every instance fades by growing out of the ground: its rank against the density allowed at
 * its distance. Nothing pops when the camera moves and no transparency is needed. */
const VERTEX_PLACE=`
vec3 transformed=position;
{
  float rfDistance=distance(cameraPosition,rfPlace.xyz);
  float rfAllowed=rfCoverFade.x*pow(min(1.0,${FULL_DENSITY_M.toFixed(1)}/rfDistance),${FALLOFF.toFixed(1)});
  float rfGrown=smoothstep(0.0,.18*rfAllowed+.002,rfAllowed-rfTint.w)*(1.0-smoothstep(rfCoverFade.y*.72,rfCoverFade.y,rfDistance));
  // Fewer but broader plants far away keep the same share of the ground covered.
  float rfWide=rfForm.x*(1.0+(rfCoverFade.z==1.0?1.5:.8)*smoothstep(25.0,220.0,rfDistance));
  transformed.xz=rfTurn(transformed.xz)*rfWide*step(.001,rfGrown);
  transformed.y*=rfForm.y*(rfCoverFade.z>.5?1.0+.35*smoothstep(60.0,260.0,rfDistance):rfForm.x)*rfGrown;
  float rfGust=sin(rfTime*1.7+rfPlace.x*.11+rfPlace.z*.07)+.5*sin(rfTime*3.1+rfPlace.x*.31-rfPlace.z*.23);
  transformed.xz+=vec2(.8,.6)*rfGust*.035*rfPart.x*rfPart.x*rfForm.y*rfGrown;
  // Lay the tuft on the slope.
  transformed.y+=dot(transformed.xz,-rfForm.zw)/max(.4,sqrt(1.0-dot(rfForm.zw,rfForm.zw)));
  transformed+=rfPlace.xyz;
}
`;
function coverMaterial(uniforms:RealismUniforms,fade:{value:THREE.Vector3},kind:GroundCoverKind):THREE.MeshStandardMaterial {
  const material=new THREE.MeshStandardMaterial({roughness:1,metalness:0,side:THREE.DoubleSide});material.name=`ground-cover-${kind}`;if(kind==='grass')markTranslucent(material,'blade');
  material.customProgramCacheKey=()=>'rail-frontier-ground-cover-v1';
  material.onBeforeCompile=shader=>{
    shader.uniforms.rfTime=uniforms.rfTime;shader.uniforms.rfCoverFade=fade;
    shader.vertexShader=shader.vertexShader.replace('void main() {',`${VERTEX_PARS}\nvoid main() {`)
      .replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(rfTurn(normal.xz),normal.y).xzy;objectNormal=normalize(objectNormal+vec3(rfForm.z,0.0,rfForm.w));')
      .replace('#include <begin_vertex>',`${VERTEX_PLACE}\nvec3 rfStem=mix(vec3(.74),vec3(1.32,1.34,1.15),rfPart.x);vRfCover=rfCoverFade.z>.5?rfTint.rgb*mix(rfStem,vec3(1.0),rfPart.y):rfTint.rgb;if(rfCoverFade.z>1.5&&rfPart.y<.5)vRfCover=vec3(.06,.1,.03);`);
    shader.fragmentShader=shader.fragmentShader.replace('void main() {','varying vec3 vRfCover;\nvoid main() {')
      .replace('#include <color_fragment>','diffuseColor.rgb*=vRfCover;')
      // Both sides of a blade are lit like the ground below it, so no flip for back faces.
      .replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;float faceDirection=1.0;');
  };
  return material;
}

/** Mean linear colour of the four terrain atlas tiles, or null for an unknown texture layout. */
function atlasMeans(material:THREE.Material|THREE.Material[]):THREE.Color[]|null {
  const map=Array.isArray(material)?null:(material as THREE.MeshStandardMaterial).map,image=map?.image as {data?:Uint8Array;width:number;height:number}|undefined;if(!image?.data||image.data.length!==image.width*image.height*4)return null;
  const half=image.width/2;
  return [0,1,2,3].map(family=>{
    const sum=[0,0,0];let count=0;for(let y=4;y<half;y+=9)for(let x=4;x<half;x+=9){const at=((y+Math.floor(family/2)*half)*image.width+x+family%2*half)*4;for(let i=0;i<3;i++)sum[i]!+=image.data![at+i]!;count++;}
    const color=new THREE.Color();return map!.colorSpace===THREE.SRGBColorSpace?color.setRGB(sum[0]!/count/255,sum[1]!/count/255,sum[2]!/count/255,THREE.SRGBColorSpace):color.setRGB(sum[0]!/count/255,sum[1]!/count/255,sum[2]!/count/255);
  });
}

/** Reads the drawn terrain, so grass follows the palette of the region and of the season. */
function groundColorReader(context:RealismContext):GroundCoverSite['groundColor'] {
  const landscape=context.landscape(),colors=landscape.geometry.getAttribute('color'),means=atlasMeans(landscape.material),{terrain}=context,{columns,rows,cellM}=terrain;
  return (x,z,out)=>{
    const gx=Math.max(0,Math.min(columns-1.001,x/cellM)),gz=Math.max(0,Math.min(rows-1.001,z/cellM)),ix=Math.floor(gx),iz=Math.floor(gz),fx=gx-ix,fz=gz-iz,at=iz*columns+ix,sample=terrain.sample(x,z);
    const forest=Math.max(0,Math.min(1,(sample.forest-.16)/.52))*.88;
    for(let i=0;i<3;i++){
      const read=(index:number)=>i===0?colors.getX(index):i===1?colors.getY(index):colors.getZ(index);
      const vertex=(read(at)*(1-fx)+read(at+1)*fx)*(1-fz)+(read(at+columns)*(1-fx)+read(at+columns+1)*fx)*fz,channel=(['r','g','b'] as const)[i]!;
      out[i]=vertex*(means?means[0]![channel]*(1-forest)+means[1]![channel]*forest:.8);
    }
  };
}

const regionOf=(id:string):GroundCoverRegion=>id==='southwest'||id==='rhine'||id==='tyne'?id:'norway';

export function createGroundCover(context:RealismContext,shared:RealismShared):RealismTechnique {
  const staffage=new Staffage(context);
  const {scene,camera,terrain,profile}=context,cells=new Map<string,Cell>(),group=new THREE.Group();group.name='ground-cover';group.userData.noReflection=true;
  let layers:Layer[]=[],allocatedTier=0,site:GroundCoverSite|null=null,blocked:BlockedGround|null=null,world:{state:Parameters<NonNullable<RealismTechnique['worldChanged']>>[0];paths:Parameters<NonNullable<RealismTechnique['worldChanged']>>[1]}|null=null,stale=true,pending=true;
  const lastPosition=new THREE.Vector3(Infinity,0,0),lastRotation=new THREE.Quaternion(),frustum=new THREE.Frustum(),box=new THREE.Box3(),matrix=new THREE.Matrix4();let lastAspect=0,instances=0,triangles=0;

  const release=()=>{for(const layer of layers){group.remove(layer.mesh);layer.mesh.geometry.dispose();layer.mesh.material.dispose();}layers=[];allocatedTier=0;cells.clear();scene.remove(group);instances=triangles=0;pending=true;};
  const allocate=(tier:2|3)=>{
    release();allocatedTier=tier;
    layers=groundCoverKinds.map(kind=>{
      const budget=budgets[tier].kinds[kind],source=geometryOf(kind),geometry=new THREE.InstancedBufferGeometry();for(const name of ['position','normal','rfPart'])geometry.setAttribute(name,source.getAttribute(name));
      const buffer=new THREE.InstancedInterleavedBuffer(new Float32Array(budget.instances*STRIDE),STRIDE).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('rfPlace',new THREE.InterleavedBufferAttribute(buffer,4,0));geometry.setAttribute('rfForm',new THREE.InterleavedBufferAttribute(buffer,4,4));geometry.setAttribute('rfTint',new THREE.InterleavedBufferAttribute(buffer,4,8));geometry.instanceCount=0;
      const fade={value:new THREE.Vector3(1,budget.rangeM,kind==='grass'?1:kind==='flower'?2:0)},mesh=new THREE.Mesh(geometry,coverMaterial(shared.uniforms,fade,kind));
      mesh.name=`ground-cover:${kind}`;mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.castShadow=false;mesh.visible=false;mesh.matrixAutoUpdate=false;group.add(mesh);return {kind,mesh,buffer,fade};
    });
    scene.add(group);
  };
  const refreshSite=()=>{
    if(!world)return;stale=false;
    const plots=(scene.children.find(child=>child.userData.roadPlots)?.userData.roadPlots??[]) as GroundPlot[];
    blocked=collectBlockedGround(world.state,world.paths,plots);site={region:regionOf(profile.id),terrain,blocked,snowLineM:profile.surface?.snowLineM??1030,groundColor:groundColorReader(context)};cells.clear();pending=true;
  };
  const createCell=(x:number,z:number):Cell=>{
    let minY=Infinity,maxY=-Infinity;for(const dx of [0,.5,1])for(const dz of [0,.5,1]){const y=terrain.sample(Math.max(0,Math.min(terrain.widthM,(x+dx)*CELL_M)),Math.max(0,Math.min(terrain.depthM,(z+dz)*CELL_M))).elevationM;minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
    const patch=():Patch=>({data:new Float32Array(0),tried:0,count:0});
    return {x,z,minY,maxY,patches:{grass:patch(),flower:patch(),stone:patch()},distance:0};
  };
  const allowed=(distance:number,scale:number)=>scale*Math.min(1,FULL_DENSITY_M/Math.max(1,distance))**FALLOFF;

  const select=(tier:TierBudget)=>{
    pending=false;const started=performance.now();
    camera.updateMatrixWorld();frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const {x:cx,y:cy,z:cz}=camera.position,visible:Cell[]=[],reach=tier.rangeM;
    const x0=Math.max(0,Math.floor((cx-reach)/CELL_M)),x1=Math.min(Math.ceil(terrain.widthM/CELL_M)-1,Math.floor((cx+reach)/CELL_M)),z0=Math.max(0,Math.floor((cz-reach)/CELL_M)),z1=Math.min(Math.ceil(terrain.depthM/CELL_M)-1,Math.floor((cz+reach)/CELL_M));
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      const dx=Math.max(0,x*CELL_M-cx,cx-(x+1)*CELL_M),dz=Math.max(0,z*CELL_M-cz,cz-(z+1)*CELL_M);if(dx*dx+dz*dz>reach*reach)continue;
      const key=`${x}:${z}`;let cell=cells.get(key);if(!cell){cell=createCell(x,z);cells.set(key,cell);}
      const dy=Math.max(0,cell.minY-cy,cy-cell.maxY-1);cell.distance=Math.hypot(dx,dy,dz);if(cell.distance>reach)continue;
      box.min.set(x*CELL_M-4,cell.minY-2,z*CELL_M-4);box.max.set((x+1)*CELL_M+4,cell.maxY+3,(z+1)*CELL_M+4);if(frustum.intersectsBox(box))visible.push(cell);
    }
    // Cells leave memory well outside the range they enter at, so panning back and forth is free.
    if(cells.size>1400)for(const [key,cell] of cells)if(Math.hypot((cell.x+.5)*CELL_M-cx,(cell.z+.5)*CELL_M-cz)>reach*1.25+CELL_M)cells.delete(key);
    visible.sort((a,b)=>a.distance-b.distance);instances=triangles=0;
    // Seen only from afar, a plant is a pixel or two; a third of the budget looks the same.
    const closeness=1-Math.max(0,Math.min(1,((visible[0]?.distance??0)-60)/130)),share=.3+.7*closeness;
    for(const layer of layers){
      const {kind}=layer,budget=tier.kinds[kind],total=groundCoverCandidates[kind],near=visible.filter(cell=>cell.distance<budget.rangeM);
      // Share the budget evenly over what is on screen instead of cutting off the far cells.
      const demand=(scale:number)=>near.reduce((sum,cell)=>sum+Math.min(1,allowed(cell.distance,scale))*total,0),accepted=near.reduce((sum,cell)=>sum+cell.patches[kind].count,0)/Math.max(1,near.reduce((sum,cell)=>sum+cell.patches[kind].tried,0)),scale=Math.min(kind==='stone'?1:3,budget.instances*share*.97/Math.max(1,demand(1)*Math.max(.25,accepted||.6)));
      layer.fade.value.x=scale;let count=0;const target=layer.buffer.array as Float32Array;
      for(const cell of near){
        const patch=cell.patches[kind],wanted=Math.min(total,Math.ceil(allowed(cell.distance,scale)*total));
        if(patch.tried<wanted){
          // Generation is sliced over frames; the picture is complete after a few of them.
          if(performance.now()-started>GENERATE_MS){pending=true;}
          else {
            // Most cells stay far away and need a few candidates only, so buffers grow on demand.
            const needed=(patch.count+wanted-patch.tried)*STRIDE;if(patch.data.length<needed){const grown=new Float32Array(needed);grown.set(patch.data.subarray(0,patch.count*STRIDE));patch.data=grown;}
            patch.count+=fillGroundCover(site!,kind,cell.x,cell.z,patch.tried,wanted,patch.data,patch.count*STRIDE);patch.tried=wanted;}
        }
        let take=patch.count;
        if(patch.tried>wanted){let low=0,high=patch.count;const limit=wanted/total;while(low<high){const middle=low+high>>1;if(patch.data[middle*STRIDE+11]!<limit)low=middle+1;else high=middle;}take=low;}
        take=Math.min(take,Math.floor(budget.instances*share)-count);if(take>0){target.set(patch.data.subarray(0,take*STRIDE),count*STRIDE);count+=take;}
      }
      layer.mesh.geometry.instanceCount=count;layer.mesh.visible=count>0;layer.buffer.clearUpdateRanges();if(count){layer.buffer.addUpdateRange(0,count*STRIDE);layer.buffer.needsUpdate=true;}
      instances+=count;triangles+=count*layer.mesh.geometry.getAttribute('position').count/3;
    }
  };

  return {
    worldChanged(state,paths){world={state,paths};stale=true;staffage.worldChanged(state,paths);},
    qualityChanged(){pending=true;},
    update(){
      const tier=tierLevel(shared.quality.groundCover);if(tier<2){if(layers.length){release();staffage.release();}return;}
      if(allocatedTier!==tier)allocate(tier>=3?3:2);
      if(stale)refreshSite();if(!site)return;staffage.update();
      group.visible=context.landscape().visible;if(!group.visible)return;
      const budget=budgets[tier>=3?3:2],height=camera.position.y-terrain.sample(Math.max(0,Math.min(terrain.widthM,camera.position.x)),Math.max(0,Math.min(terrain.depthM,camera.position.z))).elevationM;
      if(height>budget.rangeM*1.6&&instances===0&&!pending)return;
      if(!pending&&lastAspect===camera.aspect&&lastPosition.distanceToSquared(camera.position)<RESELECT_M*RESELECT_M&&lastRotation.angleTo(camera.quaternion)<RESELECT_RAD)return;
      lastPosition.copy(camera.position);lastRotation.copy(camera.quaternion);lastAspect=camera.aspect;select(budget);
    },
    diagnostics:()=>({instances,triangles,cells:cells.size,calls:layers.filter(layer=>layer.mesh.visible).length,generating:pending,...staffage.diagnostics()}),
    dispose(){release();staffage.release();blocked=null;site=null;world=null;}
  };
}
