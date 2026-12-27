import type {GameState,Id,Vec3} from '../domain/model.js';
import type {LevelCrossing} from '../domain/operations.js';
import type {TrackGeometry} from '../rail/geometry.js';

/** Price of one managed level crossing, minor currency units. */
export const LEVEL_CROSSING_PRICE=150_000;
/** Rails are open to streets and paths this far to each side of a crossing's centre. */
export const CROSSING_HALF_GAP_M=8;
export const CROSSING_RULES=Object.freeze({townRadiusM:1_400,spacingM:60,turnoutDistanceM:60,stationDistanceM:6,maxPerTown:4,maxGrade:.03,minAngleRad:Math.PI/5});
export type CrossingRefusal='no-track'|'station'|'bridge'|'tunnel'|'turnout'|'too-close'|'no-town'|'grade';
type Point={x:number;z:number};
type Geometry=ReadonlyMap<Id<'edge'>,TrackGeometry>;
type View=Pick<GameState,'railway'|'stations'|'towns'|'operations'>;

/** Rail polylines with an opening at every crossing, for the road and path planner. */
export function gapRails(rails:readonly Point[][],crossings:readonly Pick<LevelCrossing,'position'>[],halfGapM=CROSSING_HALF_GAP_M):Point[][] {
  if(!crossings.length)return rails.map(line=>[...line]);
  const open=(p:Point)=>crossings.some(crossing=>Math.hypot(p.x-crossing.position.x,p.z-crossing.position.z)<halfGapM),result:Point[][]=[];
  for(const line of rails) {
    if(!line.some(p=>crossings.some(crossing=>Math.hypot(p.x-crossing.position.x,p.z-crossing.position.z)<halfGapM+12))){result.push([...line]);continue;}
    // Near a crossing the line is cut at 1 m steps so the opening has clean edges.
    let current:Point[]=[];
    const push=(p:Point)=>{if(open(p)){if(current.length>1)result.push(current);current=[];}else current.push(p);};
    for(let index=0;index<line.length;index++) {
      const p=line[index]!;if(index===0){push(p);continue;}
      const a=line[index-1]!,length=Math.hypot(p.x-a.x,p.z-a.z),steps=Math.max(1,Math.ceil(length));
      for(let step=1;step<=steps;step++)push({x:a.x+(p.x-a.x)*step/steps,z:a.z+(p.z-a.z)*step/steps});
    }
    if(current.length>1)result.push(current);
  }
  return result;
}

/** The track point under a map position, when a crossing may be built there; otherwise the reason. */
export function crossingSite(state:View,geometry:Geometry,position:Point):{ok:true;position:Vec3;trackHeadingRad:number;townId:Id<'town'>|null;edgeId:Id<'edge'>}|{ok:false;reason:CrossingRefusal} {
  const internal=new Set<Id<'edge'>>();for(const station of state.stations)if(station.layout.kind==='single-platform'){station.layout.internalEdgeIds.forEach(id=>internal.add(id));for(const track of station.layout.tracks??[])track.edgeIds.forEach(id=>internal.add(id));}else if(station.layout.kind==='works-siding')station.layout.edgeIds.forEach(id=>internal.add(id));
  let best:{edgeId:Id<'edge'>;distanceM:number;position:Vec3;heading:number;grade:number;gap:number}|null=null;
  for(const edge of state.railway.edges) {
    const track=geometry.get(edge.id);if(!track)continue;
    for(let index=1;index<track.samples.length;index++) {
      const a=track.samples[index-1]!,b=track.samples[index]!,dx=b.position.x-a.position.x,dz=b.position.z-a.position.z,f=Math.max(0,Math.min(1,((position.x-a.position.x)*dx+(position.z-a.position.z)*dz)/(dx*dx+dz*dz||1)));
      const x=a.position.x+dx*f,z=a.position.z+dz*f,gap=Math.hypot(position.x-x,position.z-z);
      if(gap<=3&&(!best||gap<best.gap))best={edgeId:edge.id,distanceM:a.distanceM+(b.distanceM-a.distanceM)*f,position:{x,y:a.position.y+(b.position.y-a.position.y)*f,z},heading:Math.atan2(dx,dz),grade:(b.position.y-a.position.y)/(Math.hypot(dx,dz)||1),gap};
    }
  }
  if(!best)return {ok:false,reason:'no-track'};
  if(internal.has(best.edgeId))return {ok:false,reason:'station'};
  const at=best,span=(state.operations.infrastructure[at.edgeId]?.spans??[]).find(item=>item.startM<=at.distanceM+1e-6&&item.endM>=at.distanceM-1e-6);
  if(span&&span.kind!=='ground')return {ok:false,reason:span.kind};
  if(Math.abs(at.grade)>CROSSING_RULES.maxGrade)return {ok:false,reason:'grade'};
  const near=(p:Point,limit:number)=>Math.hypot(p.x-at.position.x,p.z-at.position.z)<limit;
  if(state.railway.nodes.some(node=>node.turnout&&near(node.position,CROSSING_RULES.turnoutDistanceM)))return {ok:false,reason:'turnout'};
  if(state.stations.some(station=>station.layout.kind==='single-platform'&&station.layout.ports.some(port=>{const node=state.railway.nodes.find(item=>item.id===port.nodeId);return node!==undefined&&near(node.position,CROSSING_RULES.stationDistanceM);})))return {ok:false,reason:'station'};
  if(state.operations.network.crossings.some(crossing=>near(crossing.position,CROSSING_RULES.spacingM)))return {ok:false,reason:'too-close'};
  const town=[...state.towns].map(item=>({item,d:Math.hypot(item.position.x-at.position.x,item.position.z-at.position.z)})).filter(entry=>entry.d<=CROSSING_RULES.townRadiusM).sort((a,b)=>a.d-b.d||a.item.id.localeCompare(b.item.id))[0];
  if(!town)return {ok:false,reason:'no-town'};
  if(state.operations.network.crossings.filter(crossing=>crossing.townId===town.item.id).length>=CROSSING_RULES.maxPerTown)return {ok:false,reason:'too-close'};
  return {ok:true,position:at.position,trackHeadingRad:at.heading,townId:town.item.id,edgeId:at.edgeId};
}

export interface CrossingCandidate {position:Vec3;roadHeadingRad:number;townId:string;streetId:string;main:boolean}
/** Where the wished streets of the towns meet open ground-level track: the places a crossing
 * would join a town again. Main streets first, at most `maxPerTown` per town, well apart. */
export function crossingCandidates(state:View,geometry:Geometry,streets:readonly {townId?:string|undefined;id?:string|undefined;role?:string|undefined;points:readonly Point[]}[],planned=false):CrossingCandidate[] {
  const found:CrossingCandidate[]=[];
  const ordered=[...streets].map((street,index)=>({street,index})).sort((a,b)=>Number(b.street.role==='main')-Number(a.street.role==='main')||a.index-b.index);
  for(const {street,index} of ordered) {
    for(let i=1;i<street.points.length;i++) {
      const a=street.points[i-1]!,b=street.points[i]!;
      for(const track of geometry.values())for(let k=1;k<track.samples.length;k++) {
        const c=track.samples[k-1]!.position,d=track.samples[k]!.position,rx=b.x-a.x,rz=b.z-a.z,sx=d.x-c.x,sz=d.z-c.z,denominator=rx*sz-rz*sx;if(Math.abs(denominator)<1e-9)continue;
        const t=((c.x-a.x)*sz-(c.z-a.z)*sx)/denominator,u=((c.x-a.x)*rz-(c.z-a.z)*rx)/denominator;if(t<0||t>1||u<0||u>1)continue;
        const point={x:a.x+rx*t,z:a.z+rz*t},road=Math.atan2(rx,rz),rail=Math.atan2(sx,sz),angle=Math.abs(Math.atan2(Math.sin(road-rail),Math.cos(road-rail))),acute=Math.min(angle,Math.PI-angle);
        if(acute<CROSSING_RULES.minAngleRad)continue;
        // For a line that is only planned, the track rules are checked against the planned geometry alone.
        const site=crossingSite(planned?{...state,railway:{...state.railway,edges:[...geometry.keys()].map(id=>({id}))} as View['railway']}:state,geometry,point);if(!site.ok||!site.townId)continue;
        if(found.some(other=>Math.hypot(other.position.x-site.position.x,other.position.z-site.position.z)<CROSSING_RULES.spacingM))continue;
        if(found.filter(other=>other.townId===site.townId).length+state.operations.network.crossings.filter(crossing=>crossing.townId===site.townId).length>=CROSSING_RULES.maxPerTown)continue;
        found.push({position:site.position,roadHeadingRad:road,townId:site.townId,streetId:street.id??`street:${index}`,main:street.role==='main'});
      }
    }
  }
  return found;
}
