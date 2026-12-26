/** Run with npx tsx tools/probe-shifted-sketch.ts [norway|rhine|tyne] [shift,shift,…].
 * Replays the guided opening headlessly: two halts, the suggested straight sketch, then the
 * middle sketch point dragged sideways. Prints what the planner offers; * marks the option the
 * interface selects by default. A diagnostic table, not an acceptance test. */
import {describe,openingWorld,planLikeInterface,shiftedSketch} from '../tests/opening-fixture.js';

const name=(process.argv[2]??'norway') as 'norway'|'rhine'|'tyne',world=openingWorld(name),{from,to}=world;
console.log(`${name}: ${Math.round(Math.hypot(to.x-from.x,to.z-from.z))} m direct, start y ${from.y.toFixed(1)}, end y ${to.y.toFixed(1)}`);
for(const shift of process.argv[3]?process.argv[3].split(',').map(Number):[0,30,-30,60,-60,100,-100,150,-150,250,-250,350,-350,800]){
  const t=performance.now(),plan=planLikeInterface(world,shiftedSketch(world,shift)),ms=Math.round(performance.now()-t);
  console.log(`\nshift ${shift} m · ${plan.wide?'wide 300':'narrow 60'} · ${plan.candidates} candidates · ${ms} ms`);
  for(const item of plan.alternatives)console.log(`  ${item===plan.chosen?'*':' '} ${item.basis!.role.padEnd(21)} ${describe(item,world.game.terrain)}`);
}
