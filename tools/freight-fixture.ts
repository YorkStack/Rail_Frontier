/** Writes the beginner's Norway of tests/first-network-fixture.ts, with its first passenger train a week under
 * way, as a game state for the browser journey (tests/browser/freight-clarity.spec.ts adopts it).
 * Usage: tsx tools/freight-fixture.ts <file.json> */
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import type {GameState} from '../src/domain/model.js';
import {validateState} from '../src/persistence/save.js';
import {quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {firstNetwork} from '../tests/first-network-fixture.js';

const target=process.argv[2];if(!target)throw new Error('Usage: tsx tools/freight-fixture.ts <file.json>');
const {game}=firstNetwork('norway','suggested',2),dispatch=(command:Parameters<typeof game.dispatch>[0]['command'])=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command});
const station=(town:string)=>game.snapshot().stations.find(item=>game.snapshot().towns.find(candidate=>candidate.id===item.townId)?.name===town)!.id;
const started=runQuickService(quickServicePlan(game.snapshot(),[station('Sundvik'),station('Granli')]) as QuickServiceOffer,dispatch);if(!started.ok)throw new Error(started.reason);
dispatch({type:'setSpeed',speed:8});for(let done=0;done<7*1200;)done+=game.advance(1,2400).steps;dispatch({type:'setSpeed',speed:0});
const state=structuredClone(game.snapshot()) as GameState;
mkdirSync(dirname(target),{recursive:true});writeFileSync(target,JSON.stringify({state:validateState(state),sundvik:station('Sundvik'),granli:station('Granli'),fjellhavn:station('Fjellhavn')}));
console.log(`${target}: ${state.stations.length} stations, ${state.trains.length} train, day ${Math.floor(state.tick/1200)}`);
