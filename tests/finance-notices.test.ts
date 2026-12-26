import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNorwayGameState} from '../src/content/industries.js';
import {createNorwayPreviewState} from '../src/content/norway-preview.js';
import {norway} from '../src/content/norway.js';
import {norwayV3WorldGenerator} from '../src/world/norway-generators.js';
import {financeStatus,OVERDRAFT_LIMIT} from '../src/simulation/finance.js';
import {starterAidStatus} from '../src/simulation/starter-aid.js';
import {financeTransition,lineBusy,moneyHelp} from '../src/ui/finance-notices.js';
import {languages} from '../src/i18n/index.js';

const withCash=(cash:number)=>{const state=createNorwayGameState();state.company.openingCash=cash;state.company.cash=cash;return state;};

test('the account speaks once per crossing: overdrawn, limit reached, back in credit',()=>{
  const plus=financeStatus(withCash(10)),minus=financeStatus(withCash(-500)),limit=financeStatus(withCash(-OVERDRAFT_LIMIT));
  assert.equal(financeTransition(plus,plus),null);assert.equal(financeTransition(plus,minus),'overdrawn');assert.equal(financeTransition(minus,minus),null);
  assert.equal(financeTransition(minus,limit),'limitReached');assert.equal(financeTransition(plus,limit),'limitReached');assert.equal(financeTransition(limit,minus),null);assert.equal(financeTransition(minus,plus),'recovered');
  for(const key of ['overdrawn','limitReached','recovered','purchase'])for(const pack of Object.values(languages))assert.ok(Object.hasOwn(pack.messages,`flow.finance.${key}`),`${pack.code}: ${key}`);
});

test('a short purchase offers starter aid once, then says it is used; with enough cash it stays quiet',()=>{
  const rich=withCash(500_000_000);assert.deepEqual(moneyHelp(rich,0),{kind:'none'});assert.deepEqual(moneyHelp(rich,null),{kind:'none'});
  // Plenty of cash for a first line: an expensive wish is not a reason for aid.
  assert.deepEqual(moneyHelp(rich,900_000_000),{kind:'none'});
  const poor=withCash(1_000_000),aid=starterAidStatus(poor);assert.equal(aid.available,true);
  assert.deepEqual(moneyHelp(poor,1_500_000),{kind:'aid',amount:aid.amount});assert.deepEqual(moneyHelp(poor,0),{kind:'none'});
  poor.company.ledger.push({id:'transaction:900',tick:0,category:'grant',amount:aid.amount,entityId:poor.company.id,description:'Starter aid'});poor.company.cash+=aid.amount;
  assert.deepEqual(moneyHelp(poor,400_000_000),{kind:'aid-used'});
  const overdrawn=withCash(-100);overdrawn.company.ledger.push({id:'transaction:901',tick:0,category:'grant',amount:5,entityId:overdrawn.company.id,description:'Starter aid'});overdrawn.company.openingCash-=5;
  assert.deepEqual(moneyHelp(overdrawn,2_500_000),{kind:'overdrawn'});
});

test('a second train on a line that already has one is flagged, the same train is not',()=>{
  const state=createNorwayPreviewState(norwayV3WorldGenerator.generate(norway.world));
  const line=state.routes[0]!.id,train=state.trains[0]!.id,[first,second,third]=state.stations.map(station=>station.id);
  assert.equal(lineBusy(state,line,train),false);assert.equal(lineBusy(state,line,'train:999'),true);assert.equal(lineBusy(state,line,null),true);assert.equal(lineBusy(state,null,null),false);
  state.routes.push({id:'route:998',stops:[second!,first!],mode:'shuttle'},{id:'route:999',stops:[third!],mode:'shuttle'});
  assert.equal(lineBusy(state,'route:998',null),true);assert.equal(lineBusy(state,'route:999',null),false);
});
