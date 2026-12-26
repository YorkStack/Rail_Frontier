/** Run with npx tsx tools/probe-terrain-sketch.ts [norway|rhine|tyne].
 * Plans the straight suggestion and the suggested sketch through the same request the interface sends. */
import {trackClasses} from '../src/content/track-classes.js';
import {straightLineNeedsStructure} from '../src/rail/terrain-sketch.js';
import {suggestSketch} from '../src/ui/suggest-route.js';
import {describe,openingWorld,planLikeInterface} from '../tests/opening-fixture.js';

const name=(process.argv[2]??'rhine') as 'norway'|'rhine'|'tyne',world=openingWorld(name),{from,to}=world,terrain=world.game.terrain;
console.log(`${name}: straight line needs a structure: ${straightLineNeedsStructure(from,to,terrain)}`);
let t=performance.now();const sketch=suggestSketch(world.state,terrain,world.suggestion,trackClasses.local.constraints);
console.log(`suggested sketch: ${sketch.followsTerrain?'follows terrain':'straight'}, ${sketch.points.length} points, ${Math.round(performance.now()-t)} ms`);
for(const [label,anchors] of [['straight',[from,to]],['suggested',sketch.followsTerrain?sketch.points:null]] as const){
  if(!anchors)continue;t=performance.now();const plan=planLikeInterface(world,[...anchors]);
  console.log(`${label}: ${plan.wide?'wide 300':'narrow 60'} · ${plan.candidates} candidates · ${Math.round(performance.now()-t)} ms`);
  for(const item of plan.alternatives)console.log(`  ${item===plan.chosen?'*':' '} ${item.basis!.role.padEnd(21)} ${describe(item,terrain)}`);
}
