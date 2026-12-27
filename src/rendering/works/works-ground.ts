/* What lies on the ground at the works: worn earth around the buildings, and the brook of a
 * water mill with its banks, launder and pond.
 *
 * Nothing here is level. The worn patches and the banks are a decal a hand above the terrain,
 * sampled every 3 m, with an uneven outline that fades into the grass: no raised edge, no table.
 * The water is a ribbon on the ground that follows the course `brook.ts` derived; where that
 * course crosses air it lies in a timber launder on trestles.
 *
 * COST. Two meshes for all sites of a region: the decal (standard material, vertex colours) and
 * the water with its timber (one small shader). No textures, no per-frame JavaScript: the water
 * moves with the shared work clock and stands still on the low tier.
 */
import * as THREE from 'three';
import type {GridTerrain} from '../../world/terrain.js';
import type {RealismShared} from '../realism/shared.js';
import {BROOK_LIFT_M,type Brook,type BrookPoint} from './brook.js';
import type {WorksApproach,WorksGround} from './works-placement.js';
import type {WorkUniforms} from './work-motion.js';

/** Height of the decal above the terrain; the roads lie at 0.16. */
const DECAL_LIFT_M=.09,PATCH_STEP_M=3,BANK_M=1.5;
export interface WorksGroundMeshes {readonly decal:THREE.Mesh|null;readonly water:THREE.Mesh|null}

const hash=(a:number,b:number)=>((Math.sin(a*12.9898+b*78.233)*43758.5453)%1+1)%1;
/** Width of the brook at a distance along its course: 1.5 to 2.1 m, never regular. */
export const brookWidth=(alongM:number):number=>1.8+.3*Math.sin(alongM*.13)+.12*Math.sin(alongM*.41+1.7);

/** Builds both meshes for a plan. Either is null when the plan has nothing for it. */
export function buildWorksGround(grounds:readonly WorksGround[],brooks:readonly Brook[],terrain:GridTerrain,colours:{ground:string;soil:string},shared:RealismShared,uniforms:WorkUniforms,approaches:readonly WorksApproach[]=[]):WorksGroundMeshes {
  const height=(x:number,z:number)=>terrain.sample(Math.max(0,Math.min(terrain.widthM,x)),Math.max(0,Math.min(terrain.depthM,z))).elevationM;
  return {decal:buildDecal(grounds,brooks,height,colours),water:brooks.length||approaches.length||grounds.some(ground=>ground.plinthM>0)?buildWater(brooks,approaches,grounds,height,shared,uniforms):null};
}

function buildDecal(grounds:readonly WorksGround[],brooks:readonly Brook[],height:(x:number,z:number)=>number,colours:{ground:string;soil:string}):THREE.Mesh|null {
  if(!grounds.length&&!brooks.length)return null;
  const positions:number[]=[],rgba:number[]=[],index:number[]=[];
  const worn=new THREE.Color(colours.soil).lerp(new THREE.Color('#7d776b'),.4),gravel=new THREE.Color('#4a463c'),mud=new THREE.Color(colours.soil).lerp(new THREE.Color('#3b3a30'),.55);
  const push=(x:number,z:number,colour:THREE.Color,alpha:number)=>{positions.push(x,height(x,z)+DECAL_LIFT_M,z);rgba.push(colour.r,colour.g,colour.b,alpha);return positions.length/3-1;};
  for(const ground of grounds){
    // The patch reaches further on the rail side, where carts turn and the stock lies.
    const cos=Math.cos(ground.yaw),sin=Math.sin(ground.yaw),halfX=ground.halfX+5.5,back=ground.halfZ+4,front=ground.halfZ+9.5,nx=Math.max(4,Math.round(2*halfX/PATCH_STEP_M)),nz=Math.max(4,Math.round((back+front)/PATCH_STEP_M)),base=positions.length/3;
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
      const u=i/nx*2-1,v=j/nz*2-1,lx=u*halfX,lz=-back+(v+1)/2*(back+front),x=ground.x+cos*lx+sin*lz,z=ground.z-sin*lx+cos*lz;
      // A rounded outline pushed in and out by up to a sixth, fading to nothing at the edge.
      const reach=Math.pow(Math.pow(Math.abs(u),3.2)+Math.pow(Math.abs(v),3.2),1/3.2)+(hash(x*.31,z*.27)-.5)*.34,edge=i===0||j===0||i===nx||j===nz?0:Math.max(0,Math.min(1,(1-reach)/.3));
      push(x,z,worn,edge*edge*(3-2*edge)*.92);
    }
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=base+j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;index.push(a,c,b,b,c,d);}
  }
  for(const brook of brooks){
    for(const course of [brook.head.filter(point=>!point.raisedM),brook.tail]){
      let along=0,previous=-1;
      course.forEach((point,at)=>{
        const before=course[Math.max(0,at-1)]!,after=course[Math.min(course.length-1,at+1)]!,length=Math.hypot(after.x-before.x,after.z-before.z)||1,nx=-(after.z-before.z)/length,nz=(after.x-before.x)/length;
        if(at>0)along+=Math.hypot(point.x-before.x,point.z-before.z);
        const half=brookWidth(along)/2,row=positions.length/3,wobble=(hash(point.x,point.z)-.5)*.5;
        for(const [offset,alpha] of [[-half-BANK_M-wobble,0],[-half-.25,.95],[half+.25,.95],[half+BANK_M-wobble,0]] as const)push(point.x+nx*offset,point.z+nz*offset,gravel,alpha);
        if(previous>=0)for(let k=0;k<3;k++)index.push(previous+k,previous+k+1,row+k,previous+k+1,row+k+1,row+k);
        previous=row;
      });
    }
    if(brook.pond){
      const {x,z,radiusM}=brook.pond,base=positions.length/3,segments=18,centre=push(x,z,mud,.95);
      for(let k=0;k<segments;k++){const angle=k/segments*Math.PI*2,r=radiusM*(1+.14*Math.sin(angle*3+x)+.08*Math.sin(angle*5+z));push(x+Math.cos(angle)*(r+.3),z+Math.sin(angle)*(r+.3),mud,.95);push(x+Math.cos(angle)*(r+2.1),z+Math.sin(angle)*(r+2.1),mud,0);}
      for(let k=0;k<segments;k++){const a=base+1+k*2,b=base+1+((k+1)%segments)*2;index.push(centre,b,a,a,b,a+1,b,b+1,a+1);}
    }
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgba,4));geometry.setIndex(index);geometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});material.name='works-ground';
  // Grain without a texture: three octaves of value noise over the world position, which also frays the outline.
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('void main() {','varying vec2 vRfGround;\nvoid main() {').replace('#include <begin_vertex>','#include <begin_vertex>\n\tvRfGround=(modelMatrix*vec4(transformed,1.0)).xz;');
    shader.fragmentShader=shader.fragmentShader.replace('void main() {',`varying vec2 vRfGround;
float rfGroundHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float rfGroundNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(rfGroundHash(i),rfGroundHash(i+vec2(1.0,0.0)),f.x),mix(rfGroundHash(i+vec2(0.0,1.0)),rfGroundHash(i+vec2(1.0,1.0)),f.x),f.y);}
void main() {`).replace('#include <color_fragment>',`#include <color_fragment>
	float rfGrain=rfGroundNoise(vRfGround*.22),rfFine=rfGroundNoise(vRfGround*1.9);
	diffuseColor.rgb*=.72+.3*rfGrain+.22*rfFine+.1*rfGroundNoise(vRfGround*7.0);
	// Grass comes through in tufts where the ground is less walked on.
	diffuseColor.a*=smoothstep(.12,.5,diffuseColor.a*(.55+.9*rfFine))*(.82+.18*rfGrain);`);
  };
  material.customProgramCacheKey=()=>'rf-works-ground-v2';
  const mesh=new THREE.Mesh(geometry,material);mesh.name='works-ground';mesh.receiveShadow=true;mesh.castShadow=false;mesh.matrixAutoUpdate=false;mesh.renderOrder=1;mesh.userData.noReflection=true;return mesh;
}

const WATER_VERTEX=`
attribute vec4 aFlow;
varying vec4 vFlow;
varying vec2 vGround;
varying float vHeight;
#include <fog_pars_vertex>
void main(){
  vFlow=aFlow;vGround=position.xz;vHeight=position.y;
  vec4 mvPosition=modelViewMatrix*vec4(position,1.0);
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`;
const WATER_FRAGMENT=`
uniform float rfWorkTime;
uniform float rfWorkMotion;
uniform vec3 rfSunColor;
uniform vec3 rfSunDirection;
varying vec4 vFlow;
varying vec2 vGround;
varying float vHeight;
#include <fog_pars_fragment>
float rfHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float rfNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(rfHash(i),rfHash(i+vec2(1.0,0.0)),f.x),mix(rfHash(i+vec2(0.0,1.0)),rfHash(i+vec2(1.0,1.0)),f.x),f.y);}
void main(){
  float kind=vFlow.z,t=rfWorkTime*rfWorkMotion;
  // Sun and sky on a level surface, as the terrain receives them.
  vec3 light=(rfSunColor*max(rfSunDirection.y,0.0)+vec3(1.1,1.3,1.6))*.3183,colour;
  if(kind>.5&&kind<1.5){
    // Timber of the launder: the shade of each face is baked.
    colour=vec3(.15,.105,.065)*vFlow.w*(.8+.4*rfNoise(vGround*3.0+vHeight));
  }else if(kind>2.5){
    // Rubble masonry: courses 40 cm high, stones of uneven length and tone, dark joints.
    float course=vHeight*2.5,row=floor(course),along=(vGround.x+vGround.y)*.9+row*.37,stone=rfHash(vec2(floor(along),row));
    float joint=smoothstep(.0,.08,fract(course))*smoothstep(.0,.06,fract(along));
    colour=mix(vec3(.2,.19,.17),vec3(.36,.33,.29),stone)*(.45+.55*joint)*vFlow.w;
    // Its top is trodden earth and cinders, not coursed stone.
    if(vFlow.w>.99)colour=vec3(.2,.185,.16)*(.75+.35*rfNoise(vGround*.6)+.2*rfNoise(vGround*4.0));
  }else{
    float across=abs(vFlow.x),pond=step(1.5,kind),speed=mix(1.6+2.4*vFlow.w,.12,pond);
    vec2 flow=vec2(vFlow.x*1.6,vFlow.y*.55-t*speed);
    float streak=rfNoise(flow*vec2(2.2,1.0))*.6+rfNoise(flow*vec2(5.0,2.4)+7.3)*.4;
    // Still and dark in the pond; lighter and broken where the brook is steep.
    vec3 deep=vec3(.035,.1,.12),shallow=vec3(.13,.3,.34),white=vec3(.6,.68,.7);
    colour=mix(deep,shallow,streak*.75+.15*(1.0-pond));
    colour=mix(colour,white,smoothstep(.66,.92,streak+.2*vFlow.w*(1.0-pond))*(.2+.4*vFlow.w)*(1.0-pond));
    // The edge is wet gravel showing through shallow water, so the ribbon has no hard rim.
    colour=mix(colour,vec3(.1,.095,.08),smoothstep(.55,1.0,across+.25*(rfNoise(vec2(vFlow.y*.8,vFlow.x*2.0))-.5)));
  }
  colour*=light;
  gl_FragColor=vec4(colour,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

function buildWater(brooks:readonly Brook[],approaches:readonly WorksApproach[],grounds:readonly WorksGround[],height:(x:number,z:number)=>number,shared:RealismShared,uniforms:WorkUniforms):THREE.Mesh {
  const positions:number[]=[],flow:number[]=[],index:number[]=[];
  const vertex=(x:number,y:number,z:number,u:number,v:number,kind:number,w:number)=>{positions.push(x,y,z);flow.push(u,v,kind,w);return positions.length/3-1;};
  const quad=(a:number,b:number,c:number,d:number)=>{index.push(a,b,c,b,d,c);};
  /** A timber of the launder: a box between two points with a square section, each face with its own shade. */
  const beam=(ax:number,ay:number,az:number,bx:number,by:number,bz:number,size:number)=>{
    const dir=new THREE.Vector3(bx-ax,by-ay,bz-az),length=dir.length();if(length<1e-3)return;dir.multiplyScalar(1/length);
    const side=Math.abs(dir.y)>.9?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0).cross(dir).normalize(),up=dir.clone().cross(side).normalize(),h=size/2;
    for(const [n,m,shade] of [[side,up,.8],[up,side,1.05],[side.clone().negate(),up,.62],[up.clone().negate(),side,.5]] as const){
      const corners=[[-1,0],[1,0],[-1,1],[1,1]].map(([i,j])=>vertex(ax+dir.x*length*j!+n.x*h+m.x*h*i!,ay+dir.y*length*j!+n.y*h+m.y*h*i!,az+dir.z*length*j!+n.z*h+m.z*h*i!,0,0,1,shade));
      quad(corners[0]!,corners[1]!,corners[2]!,corners[3]!);
    }
  };
  for(const brook of brooks){
    for(const course of [brook.head,brook.tail]){
      let along=0,previous=-1,previousPoint:BrookPoint|null=null,bent=0;const rows:{left:THREE.Vector3;right:THREE.Vector3;raised:boolean}[]=[];
      course.forEach((point,at)=>{
        const before=course[Math.max(0,at-1)]!,after=course[Math.min(course.length-1,at+1)]!,length=Math.hypot(after.x-before.x,after.z-before.z)||1,nx=-(after.z-before.z)/length,nz=(after.x-before.x)/length;
        if(at>0)along+=Math.hypot(point.x-before.x,point.z-before.z);
        // Steep water is white water: the fall over the neighbouring points, 0 on the flat, 1 at 30 %.
        const steep=Math.max(0,Math.min(1,Math.abs(before.y-after.y)/length/.3)),raised=Boolean(point.raisedM),half=raised?.42:brookWidth(along)/2;
        const left=vertex(point.x-nx*half,point.y,point.z-nz*half,-1,along,0,steep),right=vertex(point.x+nx*half,point.y,point.z+nz*half,1,along,0,steep);
        if(previous>=0)quad(previous,previous+1,left,right);
        previous=left;rows.push({left:new THREE.Vector3(point.x-nx*.6,point.y,point.z-nz*.6),right:new THREE.Vector3(point.x+nx*.6,point.y,point.z+nz*.6),raised});
        // The launder: two side planks and a floor from point to point, and a trestle bent under every second point.
        if(previousPoint&&(raised||previousPoint.raisedM)){
          const a=rows[rows.length-2]!,b=rows[rows.length-1]!;
          for(const [p,q] of [[a.left,b.left],[a.right,b.right]] as const)beam(p.x,p.y+.02,p.z,q.x,q.y+.02,q.z,.34);
          quad(vertex(a.left.x,a.left.y-.13,a.left.z,0,0,1,.5),vertex(a.right.x,a.right.y-.13,a.right.z,0,0,1,.5),vertex(b.left.x,b.left.y-.13,b.left.z,0,0,1,.5),vertex(b.right.x,b.right.y-.13,b.right.z,0,0,1,.5));
        }
        if(raised&&(point.raisedM??0)>.5&&bent++%2===0){
          const row=rows[rows.length-1]!;
          for(const post of [row.left,row.right]){const foot=height(post.x,post.z)-.3;beam(post.x,foot,post.z,post.x,post.y-.25,post.z,.22);}
          beam(row.left.x-nx*.25,row.left.y-.36,row.left.z-nz*.25,row.right.x+nx*.25,row.right.y-.36,row.right.z+nz*.25,.22);
        }
        previousPoint=point;
      });
    }
    if(brook.pond){
      const {x,y,z,radiusM}=brook.pond,segments=18,centre=vertex(x,y,z,0,0,2,0),first=positions.length/3;
      for(let k=0;k<segments;k++){const angle=k/segments*Math.PI*2,r=radiusM*(1+.14*Math.sin(angle*3+x)+.08*Math.sin(angle*5+z))+.2;vertex(x+Math.cos(angle)*r,y,z+Math.sin(angle)*r,1,angle*radiusM,2,0);}
      for(let k=0;k<segments;k++)index.push(centre,first+(k+1)%segments,first+k);
    }
  }
  // Plinths: rubble masonry under a building whose ground falls further than its skirt reaches. The wall follows the
  // ground at its foot, so it is tall on the valley side and runs out to nothing uphill.
  for(const ground of grounds){
    if(!(ground.plinthM>0))continue;
    const cos=Math.cos(ground.yaw),sin=Math.sin(ground.yaw),hx=ground.halfX+.9,hz=ground.halfZ+.9,top=ground.y-.04,world=(lx:number,lz:number):[number,number]=>[ground.x+cos*lx+sin*lz,ground.z-sin*lx+cos*lz];
    const ring:[number,number][]=[];for(const [ax,az,bx,bz] of [[-hx,-hz,hx,-hz],[hx,-hz,hx,hz],[hx,hz,-hx,hz],[-hx,hz,-hx,-hz]] as const){const steps=Math.max(2,Math.round(Math.hypot(bx-ax,bz-az)/4));for(let k=0;k<steps;k++)ring.push([ax+(bx-ax)*k/steps,az+(bz-az)*k/steps]);}
    const rows=ring.map(([lx,lz],at)=>{const [x,z]=world(lx,lz),foot=Math.min(top,height(x,z)-.4),shade=.62+.3*Math.abs(Math.cos(at/ring.length*Math.PI*2+ground.yaw));return {upper:vertex(x,top,z,at*4,top,3,shade),lower:vertex(x,foot,z,at*4,foot,3,shade)};});
    for(let k=0;k<rows.length;k++){const a=rows[k]!,b=rows[(k+1)%rows.length]!;quad(a.upper,b.upper,a.lower,b.lower);}
    const corners=[[-hx,-hz],[hx,-hz],[-hx,hz],[hx,hz]].map(([lx,lz])=>{const [x,z]=world(lx!,lz!);return vertex(x,top,z,0,top,3,1);});quad(corners[0]!,corners[1]!,corners[2]!,corners[3]!);
  }
  // Approach trestles: a plank deck on two stringers, a bent of two raked posts and a cap every 6 m, two rails.
  for(const approach of approaches){
    const half=approach.widthM/2,points=approach.points;
    points.forEach((point,at)=>{
      const before=points[Math.max(0,at-1)]!,after=points[Math.min(points.length-1,at+1)]!,length=Math.hypot(after.x-before.x,after.z-before.z)||1,nx=-(after.z-before.z)/length,nz=(after.x-before.x)/length;
      if(point.aboveM>.6){
        for(const side of [-1,1]){const foot=point.y-point.aboveM-.4;beam(point.x+nx*side*(half+.12*point.aboveM),foot,point.z+nz*side*(half+.12*point.aboveM),point.x+nx*side*(half-.5),point.y-.55,point.z+nz*side*(half-.5),.3);}
        beam(point.x-nx*(half+.2),point.y-.6,point.z-nz*(half+.2),point.x+nx*(half+.2),point.y-.6,point.z+nz*(half+.2),.3);
        if(point.aboveM>3)beam(point.x-nx*(half+.12*point.aboveM)*.8,point.y-point.aboveM*.75,point.z-nz*(half+.12*point.aboveM)*.8,point.x+nx*(half-.5),point.y-.9,point.z+nz*(half-.5),.16);
      }
      if(at===0)return;
      for(const side of [-1,1]){beam(before.x+nx*side*(half-.5),before.y-.3,before.z+nz*side*(half-.5),point.x+nx*side*(half-.5),point.y-.3,point.z+nz*side*(half-.5),.34);beam(before.x+nx*side*.72,before.y+.08,before.z+nz*side*.72,point.x+nx*side*.72,point.y+.08,point.z+nz*side*.72,.12);}
      quad(vertex(before.x-nx*half,before.y,before.z-nz*half,0,0,1,.95),vertex(before.x+nx*half,before.y,before.z+nz*half,0,0,1,.95),vertex(point.x-nx*half,point.y,point.z-nz*half,0,0,1,.95),vertex(point.x+nx*half,point.y,point.z+nz*half,0,0,1,.95));
    });
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('aFlow',new THREE.Float32BufferAttribute(flow,4));geometry.setIndex(index);
  const material=new THREE.ShaderMaterial({name:'rf-works-brook',vertexShader:WATER_VERTEX,fragmentShader:WATER_FRAGMENT,fog:true,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,
    uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),rfWorkTime:uniforms.rfWorkTime,rfWorkMotion:uniforms.rfWorkMotion,rfSunColor:shared.uniforms.rfSunColor,rfSunDirection:shared.uniforms.rfSunDirection}});
  const mesh=new THREE.Mesh(geometry,material);mesh.name='works-brook';mesh.castShadow=false;mesh.receiveShadow=false;mesh.matrixAutoUpdate=false;mesh.renderOrder=2;mesh.userData.noReflection=true;return mesh;
}

/** Lowest height of the water above the ground along a course, for tests: never below the lift on the ground. */
export const brookClearance=(points:readonly BrookPoint[],ground:(x:number,z:number)=>number):number=>Math.min(...points.map(point=>point.y-ground(point.x,point.z)))-BROOK_LIFT_M;
