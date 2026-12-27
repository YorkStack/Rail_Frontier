/** Construction sites as drawn. Everything of all sites of one town is ONE mesh with ONE
 * material and one atlas texture: one draw call per town in view (plus one in the shadow
 * pass). The mesh is rebuilt only when the town state changes, at most once per game day.
 *
 * Movement costs no JavaScript per frame. Crane jibs slew, a new stage rises out of the
 * ground, tarpaulins sway and the topping-out tree appears and goes, all in the vertex
 * shader from the shared time uniform `rfTime` and per-vertex attributes:
 *   aPivot  world point the vertex turns or scales about
 *   aAnim   x kind (0 still, 1 slew, 3 tarpaulin, 4 topping-out) · y phase · z amount · w start time
 *   aRise   x ground height · y start time of the rise (-1e6 = already standing)
 *   aTint   1 = full colour, lower = the grey of a site that waits for material
 * `rfSiteMotion` is 0 at graphics tier low (nothing moves), 1 at medium, 2 at high (tarpaulins too).
 */
import * as THREE from 'three';
import type {GridTerrain} from '../../world/terrain.js';
import type {GraphicsQuality} from '../graphics-quality.js';
import type {TownRegion} from './catalogue.js';
import type {SiteComposition,SiteFallback,SiteItem} from './site-composition.js';

interface CapturedPart {readonly name:string;readonly geometry:THREE.BufferGeometry}
interface CapturedAsset {readonly parts:CapturedPart[];readonly image:CanvasImageSource|null;readonly jibPivot:THREE.Vector3|null;readonly heightM:number}

/** Site models as loaded, before the renderer merges meshes by material: the crane's `jib`
 * must stay apart from its `mast`. */
export class SiteLibrary {
  private readonly assets=new Map<string,CapturedAsset>();
  /** Atlas tile edge per texture: 512 px for stage models, 256 for props and figures, 128 for anything only seen from afar. */
  readonly tileSize=new Map<CanvasImageSource,number>();
  revision=0;
  static wants(id:string):boolean {return id.startsWith('site-')||/^staffage-(builder|surveyor|railway-worker|traveller)/.test(id);}
  capture(id:string,lod:number,group:THREE.Object3D):void {
    group.updateMatrixWorld(true);const parts:CapturedPart[]=[];let image:CanvasImageSource|null=null,jibPivot:THREE.Vector3|null=null,heightM=0;
    group.traverse(object=>{
      if(!(object instanceof THREE.Mesh))return;
      const source=object.geometry as THREE.BufferGeometry,position=source.getAttribute('position'),normal=source.getAttribute('normal'),uv=source.getAttribute('uv');if(!position||!normal)return;
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',position.clone());geometry.setAttribute('normal',normal.clone());geometry.setAttribute('uv',uv?uv.clone():new THREE.BufferAttribute(new Float32Array(position.count*2),2));if(source.index)geometry.setIndex(source.index.clone());
      geometry.applyMatrix4(object.matrixWorld);geometry.computeBoundingBox();heightM=Math.max(heightM,geometry.boundingBox!.max.y);
      parts.push({name:object.name,geometry});
      if(object.name==='jib')jibPivot=object.getWorldPosition(new THREE.Vector3());
      const material=Array.isArray(object.material)?object.material[0]:object.material;image??=((material as THREE.MeshStandardMaterial|undefined)?.map?.image as CanvasImageSource|undefined)??null;
    });
    if(parts.length){this.assets.set(`${id}:${lod}`,{parts,image,jibPivot,heightM});this.revision++;if(image)this.tileSize.set(image,Math.max(this.tileSize.get(image)??0,lod>0?128:/^site-(small|large|rubble)/.test(id)?512:256));}
  }
  get(id:string,lod:number):CapturedAsset|null {return this.assets.get(`${id}:${lod}`)??this.assets.get(`${id}:0`)??null;}
  has(id:string):boolean {return this.assets.has(`${id}:0`);}
  images():CanvasImageSource[] {return [...new Set([...this.assets.values()].map(asset=>asset.image).filter((image):image is CanvasImageSource=>image!==null))];}
  dispose():void {for(const asset of this.assets.values())for(const part of asset.parts)part.geometry.dispose();this.assets.clear();this.tileSize.clear();}
}

const CELL=512,COLUMNS=4;
/** Flat colours for shapes made in code, painted into the last atlas cell. */
const palette={earth:'#7b6a4c',timber:'#b08a55',dark:'#5b4a3a',stone:'#8d8a82',brick:'#9a5a41',sand:'#c9b27a',steel:'#6f7478',tarp:'#77858c',cloth:'#c8372d',green:'#2f5d3a',skin:'#c59a7a',string:'#e8e2cf',rubble:'#7d7468'} as const;
type Colour=keyof typeof palette;
const colours=Object.keys(palette) as Colour[];
interface Tile {readonly u:number;readonly v:number;readonly sizeU:number;readonly sizeV:number;readonly inset:number}

/** One box of a code-made shape: centre, size, colour, in the item's own metres. */
type Box=readonly [number,number,number,number,number,number,Colour];
function fallbackBoxes(kind:SiteFallback):Box[] {
  switch(kind){
    case 'pegs':return [[-1,.35,-1,.03,.7,.03,'timber'],[1,.35,-1,.03,.7,.03,'timber'],[-1,.35,1,.03,.7,.03,'timber'],[1,.35,1,.03,.7,.03,'timber'],[0,.55,-1,2,.04,.01,'string'],[0,.55,1,2,.04,.01,'string'],[-1,.55,0,.01,.04,2,'string'],[1,.55,0,.01,.04,2,'string']];
    case 'rubble':return [[-1.5,.5,1,4,1,3.5,'rubble'],[1.8,.35,-2,3.6,.7,4,'brick'],[.4,.9,-.5,2.2,1.8,2,'rubble'],[-2.4,.3,-3.4,2.6,.6,2.4,'stone']];
    case 'foundation':return [[0,.4,-5.8,9,.8,.5,'stone'],[0,.4,5.8,9,.8,.5,'stone'],[-4.3,.4,0,.5,.8,11.6,'stone'],[4.3,.4,0,.5,.8,11.6,'stone'],[0,.1,0,8.4,.2,11.2,'sand']];
    case 'frame':return [...fallbackBoxes('foundation'),...[-4.2,0,4.2].flatMap(x=>[-5.7,0,5.7].map((z):Box=>[x,3,z,.25,5.2,.25,'timber'])),[0,5.5,-5.7,8.8,.25,.25,'timber'],[0,5.5,5.7,8.8,.25,.25,'timber'],[-4.2,5.5,0,.25,.25,11.6,'timber'],[4.2,5.5,0,.25,.25,11.6,'timber']];
    case 'roofing':return [...fallbackBoxes('frame'),[0,7.6,0,.25,.25,11.8,'timber'],[-2.1,6.6,0,4.6,.2,11.8,'dark'],[2.1,6.6,-2.9,4.6,.2,5.8,'dark']];
    case 'fence':return [[1.25,1,0,2.5,1.9,.08,'timber']];
    case 'pile':return [[0,.45,0,1.4,.9,3.2,'timber']];
    case 'heap':return [[0,.35,0,2.4,.7,2.4,'sand'],[0,.8,0,1.2,.5,1.2,'sand']];
    case 'scaffold':return [[.06,1,.5,.1,2,.1,'timber'],[2.44,1,.5,.1,2,.1,'timber'],[1.25,1.95,.5,2.5,.08,.9,'timber']];
    case 'crane':return [[0,4.5,0,.35,9,.35,'timber'],[0,8.7,3,.25,.25,6.2,'timber']];
    case 'vehicle':return [[0,.7,0,1.2,.5,2.4,'timber'],[-.65,.45,.6,.1,.9,.9,'dark'],[.65,.45,.6,.1,.9,.9,'dark']];
    case 'figure':return [[0,.75,0,.4,1.5,.28,'dark'],[0,1.63,0,.24,.26,.24,'skin']];
    // A cover with hanging sides. Scale x and z are the half extents, y the height it hangs from.
    case 'tarp':return [[0,1,0,2.06,.05,2.06,'tarp'],[-1.03,.55,0,.04,.9,2.06,'tarp'],[1.03,.55,0,.04,.9,2.06,'tarp'],[0,.55,-1.03,2.06,.9,.04,'tarp'],[0,.62,1.03,2.06,.76,.04,'tarp']];
    // One scaffold bay wrapped in sheeting.
    case 'sheet':return [[1.25,1,.58,2.5,2,.04,'tarp']];
    default:return [];
  }
}
/** Topping-out: a small fir with ribbons on a pole, set on the ridge. */
const toppingBoxes:Box[]=[[0,.9,0,.08,1.8,.08,'timber'],[0,2.2,0,.9,.5,.9,'green'],[0,2.65,0,.6,.45,.6,'green'],[0,3.05,0,.3,.4,.3,'green'],[.32,1.75,0,.5,.1,.03,'cloth'],[-.3,1.6,.1,.45,.1,.03,'string']];

class MeshBuilder {
  readonly position:number[]=[];readonly normal:number[]=[];readonly uv:number[]=[];readonly pivot:number[]=[];readonly anim:number[]=[];readonly rise:number[]=[];readonly tint:number[]=[];readonly index:number[]=[];
  private readonly point=new THREE.Vector3();private readonly direction=new THREE.Vector3();private readonly normalMatrix=new THREE.Matrix3();
  add(geometry:THREE.BufferGeometry,matrix:THREE.Matrix4,tile:Tile,pivot:THREE.Vector3,anim:readonly [number,number,number,number],rise:readonly [number,number],tint:number):void {
    const position=geometry.getAttribute('position'),normal=geometry.getAttribute('normal'),uv=geometry.getAttribute('uv'),base=this.position.length/3,inset=tile.inset;this.normalMatrix.getNormalMatrix(matrix);
    for(let i=0;i<position.count;i++){
      this.point.fromBufferAttribute(position,i).applyMatrix4(matrix);this.direction.fromBufferAttribute(normal,i).applyMatrix3(this.normalMatrix).normalize();
      this.position.push(this.point.x,this.point.y,this.point.z);this.normal.push(this.direction.x,this.direction.y,this.direction.z);
      this.uv.push(tile.u+(inset+Math.max(0,Math.min(1,uv.getX(i)))*(1-2*inset))*tile.sizeU,tile.v+(inset+Math.max(0,Math.min(1,uv.getY(i)))*(1-2*inset))*tile.sizeV);
      this.pivot.push(pivot.x,pivot.y,pivot.z);this.anim.push(...anim);this.rise.push(...rise);this.tint.push(tint);
    }
    if(geometry.index)for(let i=0;i<geometry.index.count;i++)this.index.push(base+geometry.index.getX(i));else for(let i=0;i<position.count;i++)this.index.push(base+i);
  }
  build():THREE.BufferGeometry|null {
    if(!this.index.length)return null;const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(this.position,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(this.normal,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    geometry.setAttribute('aPivot',new THREE.Float32BufferAttribute(this.pivot,3));geometry.setAttribute('aAnim',new THREE.Float32BufferAttribute(this.anim,4));geometry.setAttribute('aRise',new THREE.Float32BufferAttribute(this.rise,2));geometry.setAttribute('aTint',new THREE.Float32BufferAttribute(this.tint,1));
    geometry.setIndex(this.index);geometry.computeBoundingSphere();
    // Slewing jibs and rising walls stay inside a slightly larger sphere.
    geometry.boundingSphere!.radius+=24;return geometry;
  }
}

const vertexHead=`
attribute vec3 aPivot;attribute vec4 aAnim;attribute vec2 aRise;attribute float aTint;
uniform float rfTime;uniform float rfSiteMotion;varying float vSiteTint;
float rfSiteAngle(){return aAnim.x>.5&&aAnim.x<1.5&&rfSiteMotion>.5?aAnim.z*sin(rfTime*.19+aAnim.y):0.;}
vec3 rfSiteTurn(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);}
`;
const vertexMove=`
{
  float angle=rfSiteAngle();
  if(angle!=0.)transformed=aPivot+rfSiteTurn(transformed-aPivot,angle);
  if(rfSiteMotion>.5&&aRise.y>-1e5){float done=clamp((rfTime-aRise.y)/3.,0.,1.);transformed.y=aRise.x+(transformed.y-aRise.x)*done*done*(3.-2.*done);}
  if(aAnim.x>2.5&&aAnim.x<3.5&&rfSiteMotion>1.5)transformed.xz+=aAnim.z*sin(rfTime*1.3+aAnim.y+transformed.y*1.7)*clamp(1.-(transformed.y-aPivot.y)*.2,0.,1.)*vec2(.7,.5);
  if(aAnim.x>3.5){float age=rfTime-aAnim.w,shown=age<0.||age>16.||rfSiteMotion<.5?0.:smoothstep(0.,.7,age)*(1.-smoothstep(13.,16.,age));transformed=aPivot+(transformed-aPivot)*shown;transformed.x+=shown*.05*sin(rfTime*3.+transformed.y*2.);}
}
`;
function animate(material:THREE.Material,uniforms:{rfTime:{value:number};rfSiteMotion:{value:number}},tinted:boolean):void {
  material.onBeforeCompile=shader=>{
    shader.uniforms.rfTime=uniforms.rfTime;shader.uniforms.rfSiteMotion=uniforms.rfSiteMotion;
    shader.vertexShader=shader.vertexShader.replace('void main() {',vertexHead+'void main() {\nvSiteTint=aTint;').replace('#include <begin_vertex>','#include <begin_vertex>'+vertexMove).replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=rfSiteTurn(objectNormal,rfSiteAngle());');
    if(tinted)shader.fragmentShader=shader.fragmentShader.replace('void main() {','varying float vSiteTint;\nvoid main() {').replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.55,.15)))*.82+.04,diffuseColor.rgb,vSiteTint);');
  };
  material.customProgramCacheKey=()=>`town-sites-${tinted?'colour':'depth'}`;
}

export interface SiteTown {readonly townId:string;readonly centre:THREE.Vector3;readonly compositions:readonly SiteComposition[]}
export interface Topping {readonly x:number;readonly y:number;readonly z:number;readonly startS:number;readonly townId:string}
interface TownMeshes {near:THREE.Mesh|null;far:THREE.Mesh|null;centre:THREE.Vector3;isNear:boolean;/** Visual time after which nothing of this town is left to draw (only a topping-out tree was). */expiresS:number}
const NEAR_ON_M=430,NEAR_OFF_M=510,FAR_M=2400;
export const siteMotionLevel=(quality:GraphicsQuality):0|1|2=>quality.preset==='low'?0:quality.preset==='medium'?1:quality.preset==='high'?2:quality.shadows==='low'||quality.shadows==='off'?0:quality.shadows==='medium'?1:2;

export class ConstructionSites {
  readonly group=new THREE.Group();
  readonly library=new SiteLibrary();
  private readonly uniforms:{rfTime:{value:number};rfSiteMotion:{value:number}};
  private material:THREE.MeshStandardMaterial|null=null;private depth:THREE.MeshDepthMaterial|null=null;private atlas:THREE.CanvasTexture|null=null;
  private tiles=new Map<CanvasImageSource,Tile>();private swatches=new Map<Colour,Tile>();private atlasRevision=-1;
  private readonly box=new THREE.BoxGeometry(1,1,1);
  private towns=new Map<string,TownMeshes>();
  private stages=new Map<string,string>();
  private toppings:Topping[]=[];
  private counts={sites:0,idle:0,items:0,triangles:0};
  constructor(private readonly terrain:GridTerrain,time:{value:number},private readonly region:TownRegion){
    this.uniforms={rfTime:time,rfSiteMotion:{value:2}};this.group.name='construction-sites';this.group.userData.noReflection=true;
  }
  setQuality(quality:GraphicsQuality):boolean {const level=siteMotionLevel(quality),changed=(level===0)!==(this.uniforms.rfSiteMotion.value===0);this.uniforms.rfSiteMotion.value=level;return changed;}
  diagnostics():{sites:number;idle:number;items:number;triangles:number;meshes:number;drawn:number;motion:number;models:number} {let meshes=0,drawn=0;for(const town of this.towns.values())for(const mesh of [town.near,town.far])if(mesh){meshes++;if(mesh.visible)drawn++;}return {...this.counts,meshes,drawn,motion:this.uniforms.rfSiteMotion.value,models:this.library.images().length};}

  private ensureAtlas():void {
    if(this.atlasRevision===this.library.revision&&this.material)return;this.atlasRevision=this.library.revision;
    // Tiles of one size share 512 px cells: 1, 4 or 16 to a cell. One more cell holds the colour swatches.
    const images=this.library.images().sort((a,b)=>(this.library.tileSize.get(b)??256)-(this.library.tileSize.get(a)??256)),slots:{image:CanvasImageSource;size:number;cell:number;index:number}[]=[];
    let cell=-1,size=0,used=0;
    for(const image of images){const edge=this.library.tileSize.get(image)??256,per=(CELL/edge)**2;if(edge!==size||used>=per){cell++;size=edge;used=0;}slots.push({image,size:edge,cell,index:used++});}
    const cells=cell+2,rows=Math.max(1,Math.ceil(cells/COLUMNS)),canvas=document.createElement('canvas');canvas.width=COLUMNS*CELL;canvas.height=rows*CELL;
    const paint=canvas.getContext('2d')!;paint.fillStyle='#808080';paint.fillRect(0,0,canvas.width,canvas.height);
    this.tiles.clear();this.swatches.clear();
    const origin=(index:number)=>({x:(index%COLUMNS)*CELL,y:Math.floor(index/COLUMNS)*CELL});
    for(const slot of slots){const {x,y}=origin(slot.cell),across=CELL/slot.size,px=x+(slot.index%across)*slot.size,py=y+Math.floor(slot.index/across)*slot.size;paint.drawImage(slot.image,px,py,slot.size,slot.size);this.tiles.set(slot.image,{u:px/canvas.width,v:py/canvas.height,sizeU:slot.size/canvas.width,sizeV:slot.size/canvas.height,inset:2/slot.size});}
    const {x,y}=origin(cells-1),swatch=64;colours.forEach((colour,index)=>{const px=x+(index%8)*swatch,py=y+Math.floor(index/8)*swatch;paint.fillStyle=palette[colour];paint.fillRect(px,py,swatch,swatch);this.swatches.set(colour,{u:(px+32)/canvas.width,v:(py+32)/canvas.height,sizeU:0,sizeV:0,inset:0});});
    const atlas=new THREE.CanvasTexture(canvas);atlas.flipY=false;atlas.colorSpace=THREE.SRGBColorSpace;atlas.anisotropy=4;atlas.name='town-sites-atlas';
    this.atlas?.dispose();this.atlas=atlas;
    if(!this.material){this.material=new THREE.MeshStandardMaterial({roughness:.92,metalness:0});this.material.name='town-sites';animate(this.material,this.uniforms,true);this.depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});animate(this.depth,this.uniforms,false);}
    this.material.map=atlas;this.material.needsUpdate=true;
  }

  /** Rebuilds the meshes of the towns given. `nowS` is the visual time; a stage that is new
   * since the last call rises from now, unless `animateChanges` is false (first build, reduced motion). */
  sync(towns:readonly SiteTown[],finished:readonly Omit<Topping,'startS'>[],nowS:number,animateChanges:boolean):void {
    const stages=new Map<string,string>(),still=animateChanges?nowS:-1e6;
    this.toppings=this.toppings.filter(item=>nowS-item.startS<20&&nowS>=item.startS);if(animateChanges)for(const item of finished)this.toppings.push({...item,startS:nowS});
    // The atlas is only painted once a town has something to show.
    if(towns.length||this.toppings.length)this.ensureAtlas();
    for(const town of this.towns.values())this.release(town);this.towns.clear();
    this.counts={sites:0,idle:0,items:0,triangles:0};
    const ids=new Set([...towns.map(town=>town.townId),...this.toppings.map(item=>item.townId)]);
    for(const townId of ids){
      const town=towns.find(item=>item.townId===townId),toppings=this.toppings.filter(item=>item.townId===townId),near=new MeshBuilder(),far=new MeshBuilder(),low=this.uniforms.rfSiteMotion.value===0;
      const centre=town?.centre??new THREE.Vector3(toppings[0]!.x,toppings[0]!.y,toppings[0]!.z);
      for(const composition of town?.compositions??[]){
        const key=`${composition.stage}`,rising=this.stages.has(composition.id)&&this.stages.get(composition.id)!==key?still:this.stages.has(composition.id)||!animateChanges?-1e6:still;
        stages.set(composition.id,key);this.counts.sites++;if(composition.idle)this.counts.idle++;
        for(const builder of [near,far])this.pad(builder,composition);
        for(const item of composition.items){
          this.counts.items++;
          this.place(near,composition,item,0,rising);
          if(!item.detail&&!(low&&(item.fallback==='crane'||item.fallback==='scaffold')))this.place(far,composition,item,1,rising);
        }
      }
      for(const topping of toppings)for(const builder of [near,far])this.boxes(builder,toppingBoxes,new THREE.Matrix4().makeTranslation(topping.x,topping.y,topping.z),new THREE.Vector3(topping.x,topping.y,topping.z),[4,0,0,topping.startS],[topping.y,-1e6],1);
      const meshes:TownMeshes={near:low?null:this.mesh(near,`${townId}:near`,true),far:this.mesh(far,`${townId}:far`,low),centre:centre.clone(),isNear:false,expiresS:town?.compositions.length?Infinity:Math.max(...toppings.map(item=>item.startS))+17};
      this.counts.triangles+=((meshes.near??meshes.far)?.geometry.index?.count??0)/3;
      this.towns.set(townId,meshes);
    }
    this.stages=stages;this.lastCamera.set(Infinity,0,0);
  }
  private mesh(builder:MeshBuilder,name:string,castShadow:boolean):THREE.Mesh|null {
    const geometry=builder.build();if(!geometry||!this.material)return null;
    const mesh=new THREE.Mesh(geometry,this.material);mesh.name=`sites:${name}`;mesh.castShadow=castShadow;mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;mesh.customDepthMaterial=this.depth!;mesh.visible=false;mesh.userData.noReflection=true;this.group.add(mesh);return mesh;
  }
  private boxes(builder:MeshBuilder,boxes:readonly Box[],matrix:THREE.Matrix4,pivot:THREE.Vector3,anim:readonly [number,number,number,number],rise:readonly [number,number],tint:number):void {
    const local=new THREE.Matrix4(),full=new THREE.Matrix4();
    for(const [cx,cy,cz,sx,sy,sz,colour] of boxes){local.makeScale(sx,sy,sz).setPosition(cx,cy,cz);full.multiplyMatrices(matrix,local);builder.add(this.box,full,this.swatchTile(colour),pivot,anim,rise,tint);}
  }
  /** Trodden earth under the site, following the ground like a road does. */
  private pad(builder:MeshBuilder,site:SiteComposition):void {
    const cos=Math.cos(site.yaw),sin=Math.sin(site.yaw),halfX=site.halfX+2.4,halfZ=site.halfZ+2.6,nx=Math.max(3,Math.round(halfX/1.4)),nz=Math.max(3,Math.round(halfZ/1.4)),tile=this.swatchTile('earth'),base=builder.position.length/3;
    for(let iz=0;iz<=nz;iz++)for(let ix=0;ix<=nx;ix++){
      // Corners are pulled in so the patch is not a rectangle.
      const u=ix/nx*2-1,v=iz/nz*2-1,round=1-.16*Math.abs(u*v),lx=u*halfX*round,lz=v*halfZ*round,x=site.x+cos*lx+sin*lz,z=site.z-sin*lx+cos*lz,y=this.terrain.sample(Math.max(0,Math.min(this.terrain.widthM,x)),Math.max(0,Math.min(this.terrain.depthM,z))).elevationM+.1;
      builder.position.push(x,y,z);builder.normal.push(0,1,0);builder.uv.push(tile.u,tile.v);builder.pivot.push(x,y,z);builder.anim.push(0,0,0,0);builder.rise.push(y,-1e6);builder.tint.push(site.idle?.6:1);
    }
    for(let iz=0;iz<nz;iz++)for(let ix=0;ix<nx;ix++){const a=base+iz*(nx+1)+ix,b=a+1,c=a+nx+1,d=c+1;builder.index.push(a,c,b,b,c,d);}
  }
  private swatchTile(colour:Colour):Tile {return this.swatches.get(colour)!;}
  private place(builder:MeshBuilder,site:SiteComposition,item:SiteItem,lod:0|1,riseStart:number):void {
    const cos=Math.cos(site.yaw),sin=Math.sin(site.yaw),x=site.x+cos*item.x+sin*item.z,z=site.z-sin*item.x+cos*item.z;
    const ground=item.body||item.radius===0?site.y:this.terrain.sample(Math.max(0,Math.min(this.terrain.widthM,x)),Math.max(0,Math.min(this.terrain.depthM,z))).elevationM,y=ground+item.lift;
    const matrix=new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),site.yaw+item.yaw),new THREE.Vector3(...item.scale));
    const tint=site.idle?.38:1,rise:[number,number]=[ground,item.body?riseStart:-1e6],origin=new THREE.Vector3(x,y,z);
    const id=item.assets.find(candidate=>this.library.has(candidate)),asset=id?this.library.get(id,lod):null;
    if(asset){
      const tile=asset.image?this.tiles.get(asset.image):undefined;
      for(const part of asset.parts){
        const slewing=item.motion==='slew'&&part.name==='jib'&&asset.jibPivot!==null,pivot=slewing?asset.jibPivot!.clone().applyMatrix4(matrix):origin;
        builder.add(part.geometry,matrix,tile??this.swatchTile('stone'),pivot,slewing?[1,item.phase,.55,0]:[0,0,0,0],rise,tint);
      }
      return;
    }
    const boxes=fallbackBoxes(item.fallback);if(!boxes.length)return;
    if(item.fallback==='crane'){this.boxes(builder,boxes.slice(0,1),matrix,origin,[0,0,0,0],rise,tint);this.boxes(builder,boxes.slice(1),matrix,new THREE.Vector3(0,8.7,0).applyMatrix4(matrix),item.motion==='slew'?[1,item.phase,.55,0]:[0,0,0,0],rise,tint);return;}
    this.boxes(builder,boxes,matrix,origin,item.motion==='tarp'?[3,item.phase,.07,0]:[0,0,0,0],rise,item.fallback==='tarp'||item.fallback==='sheet'?1:tint);
  }

  private readonly lastCamera=new THREE.Vector3(Infinity,0,0);
  /** Picks the near or the far mesh per town. Cheap, and skipped while the camera rests. */
  update(camera:THREE.Camera,visible:boolean):void {
    this.group.visible=visible;if(!visible)return;
    for(const town of this.towns.values())if(this.uniforms.rfTime.value>town.expiresS){if(town.near)town.near.visible=false;if(town.far)town.far.visible=false;}
    if(this.lastCamera.distanceToSquared(camera.position)<16)return;this.lastCamera.copy(camera.position);
    for(const town of this.towns.values()){
      const distance=town.centre.distanceTo(camera.position);town.isNear=distance<(town.isNear?NEAR_OFF_M:NEAR_ON_M);
      const live=this.uniforms.rfTime.value<=town.expiresS,near=live&&town.isNear&&town.near!==null;if(town.near)town.near.visible=near;if(town.far)town.far.visible=live&&!near&&distance<FAR_M;
    }
  }
  private release(town:TownMeshes):void {for(const mesh of [town.near,town.far])if(mesh){this.group.remove(mesh);mesh.geometry.dispose();}}
  dispose():void {for(const town of this.towns.values())this.release(town);this.towns.clear();this.material?.dispose();this.depth?.dispose();this.atlas?.dispose();this.box.dispose();this.library.dispose();this.group.removeFromParent();}
}
