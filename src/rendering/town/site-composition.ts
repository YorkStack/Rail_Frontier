/** What stands on a construction site: stage model, fence, material, crane, people.
 * Pure and deterministic per site id, so the same save always shows the same site.
 * Coordinates are local to the plot: +z points to the street side (the door), +x to the
 * right when looking from the building to the street, metres. */
import {siteStageAssets,sitePropAsset,siteWorkerAssets,surveyorAssets,type SiteStage,type TownRegion} from './catalogue.js';
import type {SitePlacement} from './layout.js';

/** Shapes made in code when a model is missing from the pack. */
export type SiteFallback='pegs'|'rubble'|'foundation'|'frame'|'roofing'|'fence'|'pile'|'heap'|'scaffold'|'crane'|'vehicle'|'figure'|'tarp'|'sheet'|'none';
export type SiteMotion='static'|'slew'|'tarp';
export interface SiteItem {
  /** Model ids, best first; `fallback` is drawn when none is loaded. */
  readonly assets:readonly string[];readonly fallback:SiteFallback;
  readonly x:number;readonly z:number;readonly lift:number;readonly yaw:number;readonly scale:readonly [number,number,number];
  readonly motion:SiteMotion;readonly phase:number;
  /** The stage model itself: it rises when the stage begins. */
  readonly body:boolean;
  /** Small things drawn only near the camera, and never at graphics tier low. */
  readonly detail:boolean;
  /** Free radius the item needs on the ground, for the road check. 0 = stands inside the footprint. */
  readonly radius:number;
}
export interface SiteComposition {readonly id:string;readonly x:number;readonly y:number;readonly z:number;readonly yaw:number;readonly idle:boolean;readonly stage:SiteStage;readonly halfX:number;readonly halfZ:number;readonly items:SiteItem[]}

const seedOf=(text:string)=>{let h=0x811c9dc5;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),0x01000193);return h>>>0;};
const generator=(seed:number)=>()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
export const siteStageOf=(step:SitePlacement['site']['step']):SiteStage=>step==='demolition'?'rubble':step==='shell'?'frame':step==='roof'?'roofing':step;
/** Footprint of the stage models: 9 x 12 m and 18 x 10 m, door on the 9 m and the 18 m side. */
export const siteHalfExtents=(large:boolean,scale:number):[number,number]=>large?[9*scale,5*scale]:[4.5*scale,6*scale];

/** `blocked(x, z, radius)` is asked in world metres for everything that stands on the ground
 * outside the footprint; such an item is moved to another spot or left out, so nothing of a
 * site ever stands on a road or another plot. */
export function composeSite(placement:SitePlacement,region:TownRegion,blocked:(x:number,z:number,radius:number)=>boolean=()=>false):SiteComposition {
  const {plot,site,era,large}=placement,random=generator(seedOf(placement.id)),frontage=plot.frontage??{x:Math.sin(plot.rotationY),z:Math.cos(plot.rotationY)},yaw=Math.atan2(frontage.x,frontage.z),cos=Math.cos(yaw),sin=Math.sin(yaw);
  // Stage models are one size; a small Norwegian plot scales them like its house.
  const scale=large?1:Math.min(1,Math.max(.8,plot.scale)),[halfX,halfZ]=siteHalfExtents(large,scale),stage=siteStageOf(site.step),idle=site.waiting,items:SiteItem[]=[],modern=era==='motor'||era==='modern';
  const world=(x:number,z:number)=>({x:plot.x+cos*x+sin*z,z:plot.z-sin*x+cos*z});
  const free=(x:number,z:number,radius:number)=>{const p=world(x,z);return !blocked(p.x,p.z,radius);};
  type Options=Partial<Pick<SiteItem,'lift'|'scale'|'motion'|'phase'|'body'|'detail'|'radius'>>;
  const add=(assets:readonly string[],fallback:SiteFallback,x:number,z:number,turn:number,options:Options={})=>{items.push({assets,fallback,x,z,lift:0,yaw:turn,scale:[1,1,1],motion:'static',phase:0,body:false,detail:false,radius:0,...options});};
  const done=():SiteComposition=>({id:placement.id,x:plot.x,y:plot.y,z:plot.z,yaw,idle,stage,halfX,halfZ,items});
  /** Spots around the building, in an order that differs per site. Each is used once. */
  const spots:{x:number;z:number;turn:number}[]=[];
  for(const side of [-1,1]){for(const along of [-.55,0,.55])spots.push({x:side*(halfX+2.1),z:along*halfZ,turn:side>0?Math.PI/2:-Math.PI/2});spots.push({x:side*.5*halfX,z:-(halfZ+2.1),turn:Math.PI});spots.push({x:side*(halfX*.75),z:halfZ+2.6,turn:0});}
  for(let i=spots.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[spots[i],spots[j]]=[spots[j]!,spots[i]!];}
  const take=(radius:number)=>{const index=spots.findIndex(spot=>free(spot.x,spot.z,radius));return index<0?null:spots.splice(index,1)[0]!;};
  const prop=(assets:readonly string[],fallback:SiteFallback,radius:number,options:Options={})=>{const spot=take(radius);if(spot)add(assets,fallback,spot.x,spot.z,spot.turn+(random()-.5)*.5,{detail:true,radius,...options});return spot;};
  const pile=(assets:readonly string[],fallback:SiteFallback,radius:number)=>{const spot=prop(assets,fallback,radius);if(spot&&idle)add([],'tarp',spot.x,spot.z,spot.turn,{detail:true,motion:'tarp',phase:random()*6.28,scale:[radius*.9,1.25,radius*.9]});};
  const workers=(count:number)=>{for(let i=0;i<count;i++){const spot=take(.6);if(spot)add(siteWorkerAssets(era),'figure',spot.x*(.84+random()*.1),spot.z*(.84+random()*.1),random()*6.28,{detail:true,radius:.6});}};

  if(stage==='staked'){
    add([],'pegs',0,0,0,{scale:[halfX,1,halfZ]});
    if(random()<.6){const spot=take(.6);if(spot)add(surveyorAssets,'figure',spot.x,spot.z,spot.turn+Math.PI,{detail:true,radius:.6});}
    return done();
  }
  add(siteStageAssets(stage,large,era),stage==='rubble'?'rubble':stage,0,0,0,{body:true,scale:[scale,scale,scale]});
  // Hoarding along the street side, with a gap for the door path.
  const fenceZ=halfZ+1.1;for(let x=-halfX-.6;x<halfX+.6-1e-6;x+=2.5){if(x<1.9&&x+2.5>-1.9)continue;if(free(x+1.25,fenceZ,1.1))add([sitePropAsset.hoarding],'fence',x,fenceZ,0,{radius:1.1});}
  if(stage==='rubble'){
    if(!idle){prop([modern?sitePropAsset.lorry:sitePropAsset.handcart,sitePropAsset.handcart],'vehicle',modern?3.2:1.5);workers(1);}
    return done();
  }
  // Material: boards in Norway and Arizona, bricks and sand elsewhere.
  const timber=region==='norway'||region==='arizona';
  pile(timber?[sitePropAsset['timber-stack']]:[sitePropAsset['brick-pile']],'pile',timber?2.3:1.3);
  if(!timber||stage!=='foundation')pile(timber?[sitePropAsset['brick-pile']]:[sitePropAsset['timber-stack']],'pile',timber?1.3:2.3);
  if(stage==='foundation'||!timber)prop([sitePropAsset['sand-heap']],'heap',1.6);
  if(era!=='steam'&&!idle)prop([sitePropAsset.mixer],'none',.9);
  if(stage!=='foundation'){
    // Scaffold along one long side, two or three lifts high; modules repeat every 2.5 m.
    const side=random()<.5?-1:1,longAlongZ=!large,length=longAlongZ?halfZ*2:halfX*2,count=Math.max(2,Math.floor(length/2.5)),levels=stage==='roofing'?3:2;
    for(const tried of longAlongZ?[side,-side]:[1]){
      if(!(longAlongZ?free(tried*(halfX+.9),0,1.2):free(0,-(halfZ+.9),1.2)))continue;
      for(let level=0;level<levels;level++)for(let i=0;i<count;i++){
        const offset=-count*1.25+i*2.5;
        const x=longAlongZ?tried*(halfX+.3):-offset,z=longAlongZ?(tried>0?-offset:offset):-(halfZ+.3),turn=longAlongZ?(tried>0?Math.PI/2:-Math.PI/2):Math.PI;
        add([sitePropAsset.scaffold],'scaffold',x,z,turn,{lift:level*2,radius:level===0?.9:0});
        // A site without material is wrapped up: sheeting on the scaffold is what the player reads from afar.
        if(idle)add([],'sheet',x,z,turn,{lift:level*2,motion:'tarp',phase:random()*6.28});
      }
      break;
    }
    const corners=[[-1,-1],[1,-1]].map(([a,b])=>({x:a!*(halfX+2.6),z:b!*(halfZ+2.6)}));if(random()<.5)corners.reverse();
    const corner=corners.find(point=>free(point.x,point.z,1.6));
    // The jib reaches from a rear corner over the building; an idle crane is parked along the wall.
    if(corner){const toward=Math.atan2(-corner.x,-corner.z);add([modern?sitePropAsset['tower-crane']:sitePropAsset.derrick,sitePropAsset.derrick],'crane',corner.x,corner.z,idle?toward+1.25:toward,{motion:idle?'static':'slew',phase:random()*6.28,radius:1.6});}
  }
  if(idle&&stage==='foundation')add([],'tarp',0,0,0,{motion:'tarp',phase:random()*6.28,scale:[halfX*.96,1.25*scale,halfZ*.96]});
  if(!idle){prop([modern?sitePropAsset.lorry:sitePropAsset.handcart,sitePropAsset.handcart],'vehicle',modern?3.2:1.5);workers(stage==='foundation'?2:1+Math.floor(random()*2));}
  return done();
}
