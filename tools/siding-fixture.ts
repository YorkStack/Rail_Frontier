/** Writes the Tyne steel line of tests/siding-fixture.ts as a game state for the browser journey
 * (tests/browser/works-siding.spec.ts adopts it). Usage: tsx tools/siding-fixture.ts <file.json> */
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import type {GameState} from '../src/domain/model.js';
import {validateState} from '../src/persistence/save.js';
import {tyneSteel} from '../tests/siding-fixture.js';

const target=process.argv[2];if(!target)throw new Error('Usage: tsx tools/siding-fixture.ts <file.json>');
const world=tyneSteel(),state=structuredClone(world.snapshot()) as GameState,works=state.industries.find(industry=>industry.id===world.worksId)!;
// A works with steel in store and the coal and ore for a season, as if other trains had supplied it.
works.inventory={steel:300,coal:120,ore:180};
mkdirSync(dirname(target),{recursive:true});writeFileSync(target,JSON.stringify({state:validateState(state),harbour:world.harbour,sunderland:world.sunderland,east:world.east,worksId:world.worksId}));
console.log(`${target}: ${state.stations.length} stations, ${state.railway.edges.length} track pieces`);
