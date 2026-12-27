import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RailFrontierGame} from '../src/application/game.js';
import type {GameCommand} from '../src/application/ports.js';
import {createNorwayPreviewState} from '../src/content/norway-preview.js';
import {norway} from '../src/content/norway.js';
import type {GameState} from '../src/domain/model.js';
import {languages} from '../src/i18n/index.js';
import {drawLoan,monthFinancing,annuityInstalment} from '../src/simulation/bank.js';
import {postExpense,postIncome,postTransaction} from '../src/simulation/finance.js';
import {forecastFreight,industryOutputPerDay} from '../src/simulation/forecast.js';
import {townNeeds} from '../src/simulation/town-needs.js';
import {createCoupler,townCardLines,wagonChoices} from '../src/ui/bank-coupler.js';
import {norwayV3WorldGenerator} from '../src/world/norway-generators.js';

const terrain=norwayV3WorldGenerator.generate(norway.world);
const has=(key:string)=>Object.values(languages).every(pack=>Object.hasOwn(pack.messages,key)||Object.hasOwn(pack.messages,`${key}.other`));

test('the town card says size, material store, sites and what holds the town back, in existing messages',()=>{
  const state=createNorwayPreviewState(terrain),needs=townNeeds(state);
  for(const need of needs){const lines=townCardLines(need);assert.ok(has(lines.phase),lines.phase);assert.ok(has(lines.sites.key),lines.sites.key);if(lines.hint)assert.ok(has(lines.hint),lines.hint);assert.equal(lines.store.capacity,need.material.capacity);}
  const base=needs[0]!,line=(over:{sites?:number;waiting?:number;limit?:typeof base.growth.limit})=>townCardLines({...base,growth:{...base.growth,activeSites:over.sites??0,limit:over.limit??null},material:{...base.material,waitingSites:over.waiting??0}});
  assert.deepEqual(line({}).sites,{key:'town.sites.none',count:0});assert.deepEqual(line({sites:3}).sites,{key:'town.sites.supplied',count:3});assert.deepEqual(line({sites:3,waiting:2}).sites,{key:'town.sites.waiting',count:2});
  assert.equal(line({}).hint,null);for(const limit of ['no-service','no-material','train-full','at-cap'] as const){assert.equal(line({limit}).hint,`town.limit.${limit}`);assert.ok(has(`town.limit.${limit}`));}
  for(const phase of [1,2,3,4])assert.ok(has(`town.phase.${phase}`));
});

test('a coach is coupled at once when the train stands, and at its next stop when it moves; a short platform is said at once',()=>{
  const game=new RailFrontierGame(createNorwayPreviewState(terrain),terrain,{initialSpeed:1});
  const host={state:()=>game.snapshot(),dispatch:(command:GameCommand)=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command})},coupler=createCoupler(host);
  const train=()=>game.snapshot().trains[0]!,choices=wagonChoices(game.snapshot(),train());assert.equal(choices.coach,'fjord-passenger-coach');
  // Let it leave the station first.
  for(let i=0;i<40&&train().speedMps===0;i++)game.advance(1);assert.ok(train().speedMps>0);
  const before=train().vehicleIds.length,cash=game.snapshot().company.cash;
  assert.deepEqual(coupler.request(train().id,choices.coach!),{kind:'pending'});assert.equal(coupler.waiting(train().id,choices.coach!),true);assert.equal(train().vehicleIds.length,before);
  let settled:ReturnType<typeof coupler.retry>=[];for(let i=0;i<600&&settled.length===0;i++){game.advance(1);settled=coupler.retry();}
  assert.deepEqual(settled.map(item=>item.outcome),[{kind:'done',cost:3_000_000}]);assert.equal(train().vehicleIds.length,before+1);assert.equal(coupler.waiting(train().id,choices.coach!),false);
  assert.equal(game.snapshot().company.cash<=cash-3_000_000+50_000_000,true);assert.deepEqual(coupler.retry(),[]);
  // The halts are 90 m long: sooner or later the train is too long, and that is not a matter of waiting.
  let last=coupler.request(train().id,choices.coach!);for(let i=0;i<8&&last.kind!=='blocked';i++){for(let j=0;j<600&&coupler.waiting(train().id,choices.coach!);j++){game.advance(1);coupler.retry();}last=coupler.request(train().id,choices.coach!);}
  assert.ok(last.kind==='blocked'&&last.reason==='platform');assert.equal(coupler.waiting(train().id,choices.coach!),false);
});

test('the freight wagon offered is the kind the train pulls, or the material a town on its route waits for',()=>{
  const state=createNorwayPreviewState(terrain) as GameState,train=state.trains[0]!;
  assert.equal(wagonChoices(state,{...train,vehicleIds:['fjord-freight-wagon']}).freight,'fjord-freight-wagon');assert.equal(wagonChoices(state,{...train,vehicleIds:['fjord-freight-wagon']}).coach,null);
  const development=state.operations.townDevelopment['town:3']!;development.sites=[{ordinal:20,slot:20,stage:0,quarterDays:0,supplied:false,year:1900,replaces:false}];development.materialStock=0;
  const waiting=townNeeds(state).find(need=>need.townId==='town:3')!;
  assert.equal(wagonChoices(state,train).freight,waiting.material.waitingSites>0&&!waiting.material.localSupply?'fjord-freight-wagon':null);
  assert.equal(wagonChoices(state,{...train,routeId:null}).freight,null);
});

test('the monthly report adds up: result, interest, repayment and loans received equal the change in cash',()=>{
  const state=createNorwayPreviewState(terrain) as GameState,start=state.company.cash;state.tick=36_000*3+500;
  postIncome(state,'passenger',900_000,'train:14','Fares');postExpense(state,'maintenance',200_000,'train:14','Upkeep');postExpense(state,'vehicle',3_000_000,'train:14','Train extension');
  drawLoan(state,{kind:'project',amount:10_000_000,rateBp:600,termMonths:12,instalment:annuityInstalment(10_000_000,600,12,100),graceMonths:1,stationIds:[]});
  postTransaction(state,{category:'interest',amount:-50_000,entityId:'loan:1',description:'Loan interest'});postTransaction(state,{category:'loan-repayment',amount:-810_700,entityId:'loan:1',description:'Loan repayment'});
  const month=monthFinancing(state);assert.deepEqual(month,{interest:50_000,repaid:810_700,received:10_000_000,cashChange:state.company.cash-start});
  assert.equal(900_000-200_000-3_000_000-month.interest-month.repaid+month.received,month.cashChange);
  state.tick+=36_000;assert.deepEqual(monthFinancing(state),{interest:0,repaid:0,received:0,cashChange:0});
});

test('freight is forecast from what the source makes, the buyer takes and the wagons hold',()=>{
  const base={kind:'lumber' as const,lengthM:5_000,seconds:300,sourcePerDay:14,sinkPerDay:10,wagonSpace:40,runningCostPerKm:750,upkeepPerDay:3_200},state={campaignId:'norwegian-fjords'};
  const forecast=forecastFreight(state,base);assert.equal(forecast.unitsPerDay,4,'40 units on a tenth of a loaded run a day');
  assert.equal(forecastFreight(state,{...base,seconds:30}).unitsPerDay,10,'the buyer limits');assert.equal(forecastFreight(state,{...base,seconds:30,sinkPerDay:99}).unitsPerDay,14,'the source limits');
  assert.equal(forecast.income,4*30*5_000);assert.equal(forecast.profit,Math.round(.9*forecast.income)-forecast.cost);assert.equal(forecastFreight(state,{...base,sourcePerDay:0}).income,0);
  // A sawmill without timber sells nothing; a forest always does.
  assert.equal(industryOutputPerDay({definitionId:'sawmill',inventory:{}},'lumber'),0);assert.equal(industryOutputPerDay({definitionId:'sawmill',inventory:{timber:10}},'lumber'),14);assert.equal(industryOutputPerDay({definitionId:'forest',inventory:{}},'timber'),20);
});
