/**
 * The guided ride calls the place it chooses "the right one" (blind test 2: and the panel beside it said three houses
 * would be torn down). A place the game itself proposes takes no houses: the proposal is moved the shortest way to
 * ground where the platform stands free, and only when no such ground is near does the first place stay.
 */
export interface SiteLook {/** Houses the platform would take. */houses:number;/** Earthworks in minor units. */cost:number}
export const KIND_SITE_REACH_M=240;
const STEP_M=40,DIRECTIONS=12;
/** `look` surveys a place and returns null where no station can stand. The result costs at most `dearer` times the first place's earthworks plus a small allowance. */
export function kindSite(position:{x:number;z:number},look:(place:{x:number;z:number})=>SiteLook|null,dearer=2,allowance=2_500_000):{x:number;z:number} {
  const first=look(position);if(first!==null&&first.houses===0)return position;
  const limit=first?first.cost*dearer+allowance:Infinity;
  for(let ring=STEP_M;ring<=KIND_SITE_REACH_M;ring+=STEP_M) {
    let best:{x:number;z:number;cost:number}|null=null;
    for(let index=0;index<DIRECTIONS;index++){const angle=index/DIRECTIONS*Math.PI*2,place={x:position.x+Math.cos(angle)*ring,z:position.z+Math.sin(angle)*ring},seen=look(place);if(seen&&seen.houses===0&&seen.cost<=limit&&(!best||seen.cost<best.cost))best={...place,cost:seen.cost};}
    if(best)return {x:best.x,z:best.z};
  }
  return position;
}
