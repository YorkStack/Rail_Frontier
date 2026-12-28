/** Five years of the beginner's network the game itself suggests: one quick-service train per line. */
import {firstNetwork,type Region} from '../tests/first-network-fixture.js';
import {quickServicePlan,runQuickService} from '../src/ui/quick-service.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import type {GameState} from '../src/domain/model.js';
const region=process.argv[2] as Region,lines=Number(process.argv[3]??2),years=Number(process.argv[4]??5),{game}=firstNetwork(region,'suggested',lines),start=game.snapshot().company.openingCash/100;
for(let i=0;i<lines;i++){const plan=quickServicePlan(game.snapshot() as GameState,[]);console.log(region,'plan',plan.kind,plan.kind==='ready'?plan.cost/100:JSON.stringify(plan).slice(0,200));if(plan.kind!=='ready')break;const r=runQuickService(plan,command=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command}));if(!r.ok)console.log(JSON.stringify(r));}
const state=structuredClone(game.snapshot()) as GameState,step=createSimulationSystems();let last=state.company.cash;const t0=performance.now();console.log(region,'start',start,'after building',Math.round(last/100));
for(let y=1;y<=years;y++){for(let i=0;i<360*1200;i++){state.tick++;step(state);}const by:Record<string,number>={};for(const e of state.company.ledger)by[e.category]=(by[e.category]??0)+e.amount/100;console.log(region,'year',y,'cash',Math.round(state.company.cash/100),'result',Math.round((state.company.cash-last)/100),Math.round(performance.now()-t0)+'ms');last=state.company.cash;}
