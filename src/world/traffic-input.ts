/** Reads what the traffic planner needs from the game state and the planned streets.
 * Nothing here is saved; the plan is derived again whenever one of these inputs changes. */
import type {GameState} from '../domain/model.js';
import {townPhaseFor} from '../domain/operations.js';
import {compileGraph} from '../rail/graph.js';
import {currentYear} from '../simulation/calendar.js';
import type {PathPoint,SettlementPath} from './settlement-paths.js';
import {isFarmTown,roadRegion} from './village-road-seeds.js';
import {tramTowns,type TrafficTownInput} from './traffic-plan.js';

type TrafficState=Pick<GameState,'world'|'towns'|'railway'|'operations'|'tick'|'startingYear'|'daysPerYear'>;
export interface TrafficWorld {
  readonly state:Readonly<TrafficState>;
  readonly paths:readonly SettlementPath[];readonly hubs:Readonly<Record<string,PathPoint>>;
  readonly obstacles:readonly {readonly x:number;readonly z:number;readonly radiusM:number}[];
  readonly southwest:boolean;
  /** Overrides the game year (tests and the probe). */
  readonly year?:number|undefined;
  readonly density:number;
  /** Height of the ground; the street surface lies a little above it. */
  readonly groundAt?:(x:number,z:number)=>number;
  readonly rails?:readonly (readonly PathPoint[])[];
  /** Phase of each town as it is drawn; the state decides where a town is missing. */
  readonly phases?:Readonly<Record<string,1|2|3|4>>|undefined;
}
/** Streets lie this far above the terrain (rendering/town/roads-mesh.ts). */
export const STREET_LIFT_M=.16;

/** Centre lines of all tracks, as sampled for drawing. */
export function trafficRails(state:Pick<GameState,'railway'>):PathPoint[][] {
  return [...compileGraph(structuredClone(state.railway) as GameState['railway']).values()].map(track=>track.samples.map(sample=>({x:sample.position.x,z:sample.position.z})));
}
/** Height of the street surface: the ground, and the ramps and deck of a level crossing
 * where the street climbs to the rails (the shape of rendering/turnout-mesh.ts). */
export function streetHeight(groundAt:(x:number,z:number)=>number,crossings:readonly {readonly position:{x:number;y:number;z:number}}[],rails:readonly (readonly PathPoint[])[]):(x:number,z:number)=>number {
  const decks=crossings.map(crossing=>{
    const c=crossing.position;let tx=0,tz=1,gap=Infinity;
    for(const rail of rails)for(let i=1;i<rail.length;i++){const a=rail[i-1]!,b=rail[i]!,dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((c.x-a.x)*dx+(c.z-a.z)*dz)/l)),d=Math.hypot(c.x-a.x-dx*t,c.z-a.z-dz*t);if(d<gap){gap=d;const n=Math.sqrt(l);tx=dx/n;tz=dz/n;}}
    return {x:c.x,y:c.y,z:c.z,tx,tz};
  });
  const plain=(x:number,z:number)=>groundAt(x,z)+STREET_LIFT_M;
  if(!decks.length)return plain;
  return (x,z)=>{
    for(const deck of decks){
      const dx=x-deck.x,dz=z-deck.z;if(Math.abs(dx)>14||Math.abs(dz)>14)continue;
      const along=Math.abs(dx*deck.tx+dz*deck.tz),across=dx*-deck.tz+dz*deck.tx,reach=Math.abs(across);if(along>4.2||reach>9.05)continue;
      if(reach<=2.05)return deck.y;
      const side=Math.sign(across),outer=plain(deck.x-deck.tz*side*9.05,deck.z+deck.tx*side*9.05),f=(reach-2.05)/7;
      return deck.y-.05+(outer-(deck.y-.05))*f;
    }
    return plain(x,z);
  };
}

/** The planner's input for one town. */
export function townTrafficInput(world:TrafficWorld,townId:string):TrafficTownInput|null {
  const {state}=world,index=state.towns.findIndex(town=>town.id===townId),town=state.towns[index];if(!town)return null;
  const region=roadRegion(state.world.biomeId,world.southwest),year=world.year??currentYear(state),phaseOf=(id:string,population:number)=>world.phases?.[id]??(state.operations?.townDevelopment as Record<string,{phase:1|2|3|4}>|undefined)?.[id]?.phase??townPhaseFor(population);
  const rails=world.rails??trafficRails(state),crossings=state.operations?.network?.crossings??[],groundAt=world.groundAt;
  const near=(p:{x:number;z:number})=>Math.hypot(p.x-town.position.x,p.z-town.position.z)<1600;
  return {townId,seed:state.world.seed,year,phase:phaseOf(town.id,town.population),region,farm:isFarmTown(region,index),leftHand:region==='tyne',density:world.density,
    paths:world.paths.filter(path=>path.townId===townId),hub:world.hubs[townId],rails,crossings:crossings.map(crossing=>({key:crossing.key,x:crossing.position.x,z:crossing.position.z})),
    obstacles:world.obstacles.filter(near),tram:tramTowns(state.towns.map(item=>({id:item.id,phase:phaseOf(item.id,item.population),population:item.population})),year).includes(townId),
    ...(groundAt?{heightAt:streetHeight(groundAt,crossings.filter(crossing=>near(crossing.position)),rails)}:{})};
}
/** Changes when the plan of a town has to be made again: a new year or phase. Streets and railway are compared by the caller. */
export function trafficKey(world:Pick<TrafficWorld,'state'|'year'|'density'|'phases'>,townId:string):string {
  const {state}=world,year=world.year??currentYear(state);
  return `${townId}|${year}|${world.density}|${state.towns.map(town=>world.phases?.[town.id]??state.operations?.townDevelopment?.[town.id]?.phase??townPhaseFor(town.population)).join('')}|${state.operations?.network?.crossings.length??0}`;
}
