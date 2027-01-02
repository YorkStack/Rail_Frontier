import {trackClass} from '../content/track-classes.js';
import type {Vec3} from '../domain/model.js';
import {number as formatNumber,translate} from '../i18n/index.js';
import {draftEstimate,draftPieces,fitToGround,type DraftEstimate,type DraftPiece,type FitResult} from '../rail/draft-ground.js';
import type {Terrain} from '../world/terrain.js';

/**
 * Help while a line is drawn by hand (blind test 2: two tries at 25 and 26 million with kilometres of bridge, and the
 * same advice both times). While drawing, every stretch of the sketch shows what it will be (ground, bridge or
 * tunnel), the stretch to the pointer included, with a running price. A finished sketch that would be much cheaper
 * on the ground beside it gets the button "adapt to the ground". And the advice changes when a second draft is dear.
 */
export interface DrawAidHost {
  enabled():boolean;
  /** The sketch as the planner holds it. */
  draft():{points:readonly Vec3[];complete:boolean};
  pick(x:number,y:number):Vec3|null;project(point:Vec3):{x:number;y:number;visible:boolean;front?:boolean};
  terrain():Terrain;trackClassId():string;money(amount:number):string;
  /** The direction in which a platform end points away from its station, when `point` is one. */
  outward(point:Vec3):{x:number;z:number}|null;
  /** Points along existing track, for the walk to keep off. */
  track():{x:number;z:number}[];
  /** Puts the adapted line in place of the sketch, as one step that "undo" takes back. */
  apply(fit:FitResult):void;
}
export interface DrawAid {
  /** The second half of the sentence about a dear draft: what to do now. Another answer when the advice did not help. */
  advice(points:readonly Vec3[]):string;
  /** Forgets the tries of the last planning session. */
  reset():void;
  /** The game puts a line of its own in place of the sketch: a suggestion, a branch, a second try of either. */
  proposed(points:readonly Vec3[]):void;
  /** False for a line the game proposed or adapted itself: it is not told how to draw better. */
  own(points:readonly Vec3[]):boolean;
  /** True for the line that "adapt to the ground" put in place of the drawing: its card is not called the player's line. */
  adapted(points:readonly Vec3[]):boolean;
}
/** A line's ends and length, the same before and after the planner adds a midpoint to a two-point sketch. */
export const lineSignature=(points:readonly Vec3[]):string=>{if(points.length<2)return '';let length=0;for(let index=1;index<points.length;index++)length+=Math.hypot(points[index]!.x-points[index-1]!.x,points[index]!.z-points[index-1]!.z);const end=(point:Vec3)=>`${Math.round(point.x)},${Math.round(point.z)}`;return `${end(points[0]!)}|${end(points.at(-1)!)}|${Math.round(length/10)}`;};

const KIND_CLASS={ground:'ground',bridge:'bridge',tunnel:'tunnel'} as const;
const roundKm=(metres:number)=>metres>=950?`${formatNumber(Math.round(metres/100)/10,{maximumFractionDigits:1})} km`:`${Math.round(metres/10)*10} m`;
/** A draft whose structures make up this share of its length is not worth drawing on: the hint speaks up. */
export const DRAW_AID_WARN_SHARE=.15;
/** "Adapt to the ground" is offered when the adapted line is estimated at most this share of the drawn one. */
export const FIT_WORTH_SHARE=.8;

/** What the running price line says for an estimate; exported for the tests. */
export function estimateLine(estimate:DraftEstimate,money:(amount:number)=>string):string {
  const parts=[translate('draw.aid.ground',{length:roundKm(estimate.groundM)}),...(estimate.bridgeM>20?[translate('draw.aid.bridge',{length:roundKm(estimate.bridgeM)})]:[]),...(estimate.tunnelM>20?[translate('draw.aid.tunnel',{length:roundKm(estimate.tunnelM)})]:[])];
  return translate('draw.aid.price',{cost:money(Math.round(estimate.cost/1_000_00)*1_000_00),parts:parts.join(' · ')});
}
/** Which advice a dear draft gets: the first time how to draw, from the second time on the button that does it. */
export const adviceKey=(pointCount:number,dearDrafts:number):string=>dearDrafts>=2?'route.why.again':pointCount<=8?'route.why.more-points.fit':'route.why.move-points.fit';

export function installDrawAid(host:DrawAidHost):DrawAid {
  const make=<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={}):HTMLElementTagNameMap[K]=>{const node=document.createElement(tag);for(const [name,value] of Object.entries(attributes))node.setAttribute(name,value);return node;};
  const layer=make('div',{id:'draw-aid','data-no-translate':'',hidden:''}),svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),legend=make('p',{id:'draw-aid-legend',role:'status'});
  svg.setAttribute('aria-hidden','true');layer.append(svg,legend);document.querySelector('#app')!.append(layer);
  // The button stands under the sentence that calls the draft dear, over the map: the panel has no room to spare beside the prices.
  const fitBox=make('div',{id:'fit-to-ground-box','data-no-translate':'',hidden:''}),fitWhy=make('p',{id:'fit-to-ground-why'}),fitButton=make('button',{id:'fit-to-ground',type:'button',class:'gold'}),fitNote=make('p',{id:'fit-to-ground-note',role:'status'});
  fitBox.append(fitWhy,fitButton,fitNote);document.querySelector('#app')!.append(fitBox);
  let pointer:{x:number;y:number}|null=null;
  addEventListener('pointermove',event=>{pointer=event.target instanceof HTMLCanvasElement?{x:event.clientX,y:event.clientY}:null;},true);
  let key='',pieces:DraftPiece[]=[],estimate:DraftEstimate|null=null,underKey='',under:Vec3|null=null;
  // The adapted line of the finished sketch, worked out once per sketch.
  let fitKey='',fit:FitResult|null=null,appliedKey='',appliedOff=0;const given=new Set<string>(),adaptedLines=new Set<string>();
  /** Drafts that turned out dear in this planning session, by their points. */
  const dear=new Set<string>();
  const keyOf=(points:readonly Vec3[])=>points.map(point=>`${Math.round(point.x)},${Math.round(point.z)}`).join(';');
  function paint():void {
    requestAnimationFrame(paint);
    const open=host.enabled();if(!open&&(dear.size||given.size)){dear.clear();given.clear();adaptedLines.clear();appliedKey='';}
    const draft=open?host.draft():null,drawing=draft!==null&&!draft.complete&&draft.points.length>=1;
    layer.hidden=!drawing;
    if(drawing){
      const terrain=host.terrain(),probe=host.project({x:0,y:0,z:0}),lookKey=pointer?`${pointer.x},${pointer.y},${Math.round(probe.x)},${Math.round(probe.y)}`:'';if(lookKey!==underKey){underKey=lookKey;under=pointer?host.pick(pointer.x,pointer.y):null;}
      const points=under?[...draft.points,under]:[...draft.points];
      const next=`${keyOf(draft.points)}|${under?`${Math.round(under.x/10)},${Math.round(under.z/10)}`:''}|${host.trackClassId()}`;
      if(next!==key){key=next;pieces=draftPieces(points,terrain,{start:points[0]!.y});estimate=pieces.length?draftEstimate(pieces,trackClass(host.trackClassId()).costMultiplier):null;}
      svg.setAttribute('viewBox',`0 0 ${innerWidth} ${innerHeight}`);
      while(svg.children.length>pieces.length)svg.lastElementChild!.remove();while(svg.children.length<pieces.length)svg.append(document.createElementNS('http://www.w3.org/2000/svg','path'));
      pieces.forEach((piece,index)=>{const path=svg.children[index]!,screens=piece.points.map(point=>host.project({x:point.x,y:terrain.sample(Math.max(0,Math.min(terrain.widthM,point.x)),Math.max(0,Math.min(terrain.depthM,point.z))).elevationM,z:point.z}));
        path.setAttribute('class',KIND_CLASS[piece.kind]);path.setAttribute('d',screens.map((screen,at)=>`${at&&(screens[at-1]!.front??screens[at-1]!.visible)&&(screen.front??screen.visible)?'L':'M'}${Math.round(screen.x)},${Math.round(screen.y)}`).join(' '));});
      legend.hidden=!estimate;
      if(estimate){const structures=estimate.bridgeM+estimate.tunnelM,total=structures+estimate.groundM,warn=structures>=Math.max(150,total*DRAW_AID_WARN_SHARE);
        const line=estimateLine(estimate,host.money),text=line+(warn?'|'+translate('draw.aid.warn'):'');if(legend.dataset.text!==text){legend.dataset.text=text;const hint=make('span');hint.textContent=warn?translate('draw.aid.warn'):'';legend.replaceChildren(...['ground','bridge','tunnel'].map(kind=>{const swatch=make('i',{class:kind});swatch.title=translate(`draw.aid.key.${kind}`);return swatch;}),document.createTextNode(line),...(warn?[hint]:[]));legend.classList.toggle('warn',warn);}}
    }
    // The sentence about the dear draft moves into the box with the button, so that the two are read together.
    if(!fitBox.hidden){const why=document.querySelector<HTMLElement>('#route-why'),text=why&&!why.hidden?why.textContent??'':'';if(fitWhy.textContent!==text)fitWhy.textContent=text;fitWhy.hidden=!text;}
    // The finished sketch: offer the adapted line when it is clearly cheaper than what was drawn.
    const complete=draft!==null&&draft.complete&&draft.points.length>=2?draft.points:null,pointsKey=complete?keyOf(complete):'';
    if(pointsKey!==fitKey){fitKey=pointsKey;fit=null;
      if(complete&&pointsKey!==appliedKey&&!given.has(lineSignature(complete))){const standard=trackClass(host.trackClassId()),start=host.outward(complete[0]!),end=host.outward(complete.at(-1)!);
        fit=fitToGround({points:complete,terrain:host.terrain(),maxGrade:standard.constraints.maxGrade,minRadiusM:standard.constraints.minRadiusM,...(start?{startDirection:start}:{}),...(end?{endDirection:{x:-end.x,z:-end.z}}:{}),track:host.track()});
        if(fit&&!(fit.after.cost<=fit.before.cost*FIT_WORTH_SHARE&&fit.before.cost-fit.after.cost>5_000_000))fit=null;}
      const applied=complete!==null&&pointsKey===appliedKey;fitBox.hidden=!fit&&!applied;fitButton.hidden=!fit;
      if(fit){const multiplier=trackClass(host.trackClassId()).costMultiplier,round=(cost:number)=>host.money(Math.round(cost*multiplier/1_000_00)*1_000_00);fitButton.textContent=translate('draw.fit.action');fitNote.textContent=translate('draw.fit.offer',{before:round(fit.before.cost),after:round(fit.after.cost)});}
      else if(applied)fitNote.textContent=translate('draw.fit.done',{off:Math.round(appliedOff/10)*10});
    }
  }
  fitButton.onclick=()=>{if(!fit)return;const result=fit;appliedKey=keyOf(result.points);appliedOff=result.offM;given.add(lineSignature(result.points));adaptedLines.add(lineSignature(result.points));host.apply(result);};
  requestAnimationFrame(paint);
  return {
    advice(points){dear.add(keyOf(points));return translate(adviceKey(points.length,dear.size));},
    reset(){dear.clear();appliedKey='';given.clear();adaptedLines.clear();},
    proposed(points){given.add(lineSignature(points));},
    own(points){return !given.has(lineSignature(points));},
    adapted(points){return adaptedLines.has(lineSignature(points));}
  };
}
