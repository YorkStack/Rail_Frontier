import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RailFrontierGame} from '../src/application/game.js';
import {careerLineEstimate} from '../src/application/career.js';
import {DEFAULT_DIFFICULTY,difficultyLevels,firstLineProfit30,projectLoansAtRank,rankGates} from '../src/content/career.js';
import {createNorwayGameState} from '../src/content/industries.js';
import {europeCampaigns} from '../src/content/europe.js';
import {createInitialState,norway} from '../src/content/norway.js';
import type {BoardSitting,CareerMark,CommendationId} from '../src/domain/career.js';
import type {GameState,Id} from '../src/domain/model.js';
import {deserialize,serialize,validateState} from '../src/persistence/save.js';
import {bankApplicant} from '../src/simulation/bank.js';
import {advanceCareer,boardGate,boardGrade,experience,foundCareer,hasCommendation,nextGate,noteGoodsDelivery,periodProfit,trackCareer} from '../src/simulation/career.js';
import {adviserSells,assertCareerAllows,projectLoanSlots,unlocked} from '../src/simulation/career-locks.js';
import {noteDelivery} from '../src/simulation/orders.js';
import {Heightfield} from '../src/world/terrain.js';
import {suggestedLine} from '../src/ui/suggested-line.js';
import {atDay,documentBeforeCareers,openedCareer,SAVE_SCHEMA_VERSION} from './career-fixture.js';

const P0=firstLineProfit30(norway.id),ROLLING_CAPITAL=160_000_000;
/** Marks every 30 days up to `day` with a steady operating profit per period. */
const marks=(day:number,profit30:number,interest30=0):CareerMark[]=>{const count=Math.min(13,Math.floor(day/30)+1);return Array.from({length:count},(_,index)=>{const at=day-(count-1-index)*30;return {day:at,revenue:Math.round(profit30*at/30)+1_000*at,operatingCost:1_000*at,interest:Math.round(interest30*at/30),heldTicks:0,trainTicks:at*1200};});};
/** Gives a copied state the accounts that the marks claim, so that a mark written on this day agrees with them. */
function withProfit(state:GameState,day:number,profit30:number):GameState {
  atDay(state,day);state.career!.marks=marks(day-(day%30===0?30:day%30),profit30);
  state.operations.monthlyAccounts=[{month:0,revenue:Math.round(profit30*day/30)+1_000*day,operatingCost:1_000*day,capitalCost:0}];
  state.career!.trainTicks=day*1200;return state;
}
const commend=(state:GameState,...ids:CommendationId[])=>{for(const id of ids)state.career!.record.push({kind:'commendation',id,day:1,weight:1});};
const sitting=(grade:BoardSitting['grade'],day=360):BoardSitting=>({day,grade,profit30:0,gate:0,kept:0,failed:0,waitingPercent:0,target:{kind:'profit',value:0}});

test('A: a career is founded on one of two levels; Rolling Line is the default and starts with 1.6 M NOK, enough for the first line and train; free play is untouched',()=>{
  const free=createNorwayGameState();assert.equal(free.career,null);assert.equal(free.orders,null);assert.equal(free.company.cash,500_000_000);
  const rolling=foundCareer(createNorwayGameState());assert.equal(DEFAULT_DIFFICULTY,'rolling');assert.equal(rolling.career!.difficulty,'rolling');assert.equal(rolling.company.cash,ROLLING_CAPITAL);assert.equal(rolling.company.openingCash,ROLLING_CAPITAL);assert.equal(difficultyLevels.rolling.startingCash.norway,ROLLING_CAPITAL);assert.equal(difficultyLevels.level.startingCash.norway,null,'Level Line keeps the region\'s capital');
  const level=foundCareer(createNorwayGameState(),'level');assert.equal(level.career!.difficulty,'level');assert.equal(level.company.cash,500_000_000);
  assert.equal(rolling.career!.rank,0);assert.equal(experience(rolling.career!),0);assert.ok(rolling.orders);
  // The level is in the save, and a company that has started cannot be turned into a career.
  const loaded=deserialize(serialize(validateState(rolling)));assert.equal(loaded.career!.difficulty,'rolling');assert.deepEqual(loaded.career,rolling.career);assert.deepEqual(loaded.orders,rolling.orders);
  const started=createNorwayGameState();started.tick=1200;assert.throws(()=>foundCareer(started),/new company/);
  // Regions without a Rolling Line figure of their own keep their capital.
  const rhine=foundCareer(createInitialState(europeCampaigns.rhine));assert.equal(rhine.company.cash,europeCampaigns.rhine.startingCash);
  // The opening (two halts, the suggested line, the recommended train) is paid from the capital without a loan, and leaves more than the starter aid's line target untouched by debt.
  const {state}=openedCareer('rolling'),spent=state.company.ledger.filter(entry=>entry.category==='construction'||entry.category==='vehicle').reduce((sum,entry)=>sum-entry.amount,0);
  assert.equal(state.company.bank.loans.length,0);assert.equal(state.company.bank.founderLoanUsed,false);assert.ok(spent>80_000_000&&spent<ROLLING_CAPITAL*.7,`the opening cost ${spent/100}`);assert.ok(state.company.cash>ROLLING_CAPITAL*.3);
});

test('A: on Rolling Line the adviser keeps its buy buttons until the first train has earned; on Level Line and in free play for good',()=>{
  const {state}=openedCareer('rolling');assert.ok(Object.values(state.operations.trainServices).some(service=>service.revenue>0),'the opening train has earned by day 30');
  assert.equal(adviserSells(state),false);
  const fresh=structuredClone(state);for(const service of Object.values(fresh.operations.trainServices))service.revenue=0;assert.equal(adviserSells(fresh),true);
  assert.equal(adviserSells({...state,career:{...state.career!,difficulty:'level'}}),true);assert.equal(adviserSells({...state,career:null}),true);
});

test('B: R1 needs an earning train, two towns joined, a full period in profit and one entry in the service record, and is granted at once',()=>{
  const {state}=openedCareer();assert.equal(state.career!.rank,0);
  const gate=nextGate(state)!;assert.equal(gate.rank,1);assert.deepEqual(gate.conditions.map(item=>[item.id,item.met]),[['earning',true],['towns',true],['period',true],['experience',false]]);
  atDay(state,31);advanceCareer(state);assert.equal(state.career!.rank,0,'no entry, no rank');
  state.career!.goodsUnits=200;atDay(state,32);advanceCareer(state);
  assert.equal(state.career!.rank,1);assert.deepEqual(state.career!.promotions,[32]);assert.equal(state.career!.certificate,1);assert.ok(hasCommendation(state.career!,'first-goods-train'));assert.equal(experience(state.career!),1);
  // Without a period in profit the entry alone does not promote.
  const poor=openedCareer().state;poor.career!.marks=[poor.career!.marks[0]!,{...poor.career!.marks[1]!,revenue:0,operatingCost:10}];commend(poor,'first-goods-train');atDay(poor,31);advanceCareer(poor);assert.equal(poor.career!.rank,0);
});

test('B: R2 needs 1.5 first lines of profit over three periods and experience 3; R3 needs 1.9, experience 7, a year graded B, and a board meeting',()=>{
  const at=(rank:1|2,day:number,profit:number,entries:number,sittings:BoardSitting[]=[])=>{const {state}=openedCareer();state.career!.rank=rank;state.career!.promotions=rank===1?[40]:[40,150];withProfit(state,day,profit);commend(state,...(['region-opened','town-market','crossing-place','loan-repaid','busy-single-line','below-estimate','first-goods-train'] as const).slice(0,entries));state.career!.sittings=sittings;advanceCareer(state);return state.career!;};
  assert.equal(rankGates[2].profit,1.5);assert.equal(rankGates[3].profit,1.9);assert.equal(rankGates[2].experience,3);assert.equal(rankGates[3].experience,7);
  assert.equal(at(1,125,1.5*P0,3).rank,2,'gate and experience met on an ordinary day');
  assert.equal(at(1,125,1.49*P0,3).rank,1,'profit short');assert.equal(at(1,125,3*P0,2).rank,1,'experience short');
  // R3: only when the board meets (every 180 days), and only after a year it graded B or better.
  assert.equal(at(2,545,2.6*P0,7,[sitting('B')]).rank,2,'day 545 is no meeting');
  assert.equal(at(2,540,2.6*P0,7,[sitting('B')]).rank,3);assert.equal(at(2,540,2.6*P0,7,[sitting('A')]).rank,3);
  assert.equal(at(2,540,2.6*P0,7,[sitting('C')]).rank,2,'a C year does not carry a promotion');assert.equal(at(2,540,1.89*P0,7,[sitting('B')]).rank,2);assert.equal(at(2,540,2.6*P0,6,[sitting('B')]).rank,2);
  // A B given at this very sitting counts from the next meeting on: the board promotes before it grades.
  const fresh=at(2,360,2.6*P0,7);assert.equal(fresh.sittings.length,1);assert.equal(fresh.rank,2);
  const done=at(2,540,2.6*P0,7,[sitting('B')]);assert.equal(done.certificate,3);assert.deepEqual(done.promotions,[40,150,540]);
  assert.equal(nextGate({...openedCareer().state,career:done} as GameState),null,'R3 is the top of this slice');
});

test('B: unlocks follow the rank in a career and are all open in free play and in saves from before careers',()=>{
  const {state}=openedCareer(),free={...state,career:null},withRank=(rank:0|1|2|3)=>({...state,career:{...state.career!,rank,promotions:Array.from({length:rank},(_,index)=>index)}});
  const place=(classId:string)=>({type:'placeStation',classId,position:{x:0,z:0},orientationRad:0,expectedRevision:0,quotedCost:0}) as const,track=(trackClassId:'local'|'regional'|'mainline')=>({type:'buildTrack',curve:state.railway.edges[0]!.curve,from:{position:{x:0,y:0,z:0}},to:{position:{x:0,y:0,z:0}},expectedRevision:0,quotedCost:0,trackClassId}) as const;
  const shed={type:'expandStation',stationId:state.stations[0]!.id,option:'goods-shed',expectedRevision:0,quotedCost:0} as const,second={type:'expandStation',stationId:state.stations[0]!.id,option:'track',expectedRevision:0,quotedCost:0} as const;
  for(const command of [place('rural-halt'),place('small-station'),track('local'),second])assert.doesNotThrow(()=>assertCareerAllows(withRank(0),command),'the first hour stays whole at R0');
  assert.throws(()=>assertCareerAllows(withRank(0),place('town-station')),/career\.locked\.town-station/);assert.throws(()=>assertCareerAllows(withRank(0),shed),/career\.locked\.goods-shed/);
  assert.doesNotThrow(()=>assertCareerAllows(withRank(1),place('town-station')));assert.doesNotThrow(()=>assertCareerAllows(withRank(1),shed));
  assert.throws(()=>assertCareerAllows(withRank(1),track('regional')),/career\.locked\.regional/);assert.doesNotThrow(()=>assertCareerAllows(withRank(2),track('regional')));
  assert.throws(()=>assertCareerAllows(withRank(2),place('city-station')),/career\.locked\.city-station/);assert.doesNotThrow(()=>assertCareerAllows(withRank(3),place('city-station')));
  assert.throws(()=>assertCareerAllows(withRank(3),track('mainline')),/career\.locked\.mainline/);
  for(const command of [place('town-station'),place('city-station'),place('major-terminal'),track('regional'),track('mainline'),shed,{type:'upgradeStation',stationId:state.stations[0]!.id,classId:'city-station'} as const])assert.doesNotThrow(()=>assertCareerAllows(free,command));
  assert.equal(unlocked(free,'city-station'),true);assert.equal(unlocked(withRank(0),'town-station'),false);
  // Project loans side by side: one, two, two, three by rank; three in free play, as the bank always allowed.
  assert.deepEqual([0,1,2,3].map(rank=>projectLoanSlots(withRank(rank as 0),3)),[1,2,2,3]);assert.deepEqual(projectLoansAtRank,{0:1,1:2,2:2,3:3});assert.equal(projectLoanSlots(free,3),3);
  assert.equal(bankApplicant(free as GameState).projectLoans,0);assert.equal(bankApplicant(withRank(0) as GameState).projectLoans,2,'two of the bank\'s three places are closed at R0');assert.equal(bankApplicant(withRank(3) as GameState).projectLoans,0);
  // The command itself is refused with the key of its message; the same company in free play gets past the lock.
  const {company}=openedCareer(),refused=company.dispatch({type:'upgradeStation',stationId:company.state().stations[0]!.id,classId:'town-station'});assert.deepEqual(refused,{ok:false,reason:'career.locked.town-station'});
  const open=new RailFrontierGame({...structuredClone(company.state()),career:null,orders:null},new Heightfield(2,2,16000,new Float64Array(4))),allowed=open.dispatch({sequence:open.snapshot().operations.lastCommandSequence+1,command:{type:'upgradeStation',stationId:open.snapshot().stations[0]!.id,classId:'town-station'}});
  assert.ok(allowed.ok||!/career\.locked/.test(allowed.reason),JSON.stringify(allowed));
});

test('C: first goods train, crossing place, loan repaid and the two counters behind them',()=>{
  const {state}=openedCareer(),train=state.trains[0]!,station=state.stations[0]!.id,lot={kind:'timber',originId:state.stations[1]!.id,loadedTick:10} as const;
  noteDelivery(state,train,station,lot,150);assert.equal(state.career!.goodsUnits,0,'a train with coaches is no goods train');
  noteDelivery(state,{vehicleIds:['fjord-freight-wagon']},station,lot,150);noteDelivery(state,{vehicleIds:['fjord-freight-wagon']},station,{...lot,kind:'passengers'},500);assert.equal(state.career!.goodsUnits,150);
  atDay(state,31);advanceCareer(state);assert.equal(hasCommendation(state.career!,'first-goods-train'),false);
  noteGoodsDelivery(state,50);atDay(state,32);advanceCareer(state);assert.ok(hasCommendation(state.career!,'first-goods-train'));
  // A train that stood in a loop and goes on has let another pass.
  const loops=openedCareer().state,service=loops.operations.trainServices[loops.trains[0]!.id]!,waiting=loops.trains[0]!;
  loops.operations.network.loops.push({key:'loop:test',nodeA:loops.railway.nodes[0]!.id,nodeB:loops.railway.nodes[1]!.id,usableLengthM:100,clearM:10,townId:null,direction:'n'});
  service.hold={reason:'line',stationId:null,loopKey:'loop:test',otherTrainId:null};waiting.speedMps=0;trackCareer(loops);trackCareer(loops);assert.deepEqual(loops.career!.loopWaiting,[waiting.id]);assert.equal(loops.career!.loopPasses,0);
  service.hold=null;trackCareer(loops);assert.equal(loops.career!.loopPasses,1);assert.deepEqual(loops.career!.loopWaiting,[]);
  service.hold={reason:'platform',stationId:loops.stations[0]!.id,loopKey:null,otherTrainId:null};trackCareer(loops);service.hold=null;trackCareer(loops);assert.equal(loops.career!.loopPasses,1,'waiting for a platform is no crossing');
  loops.career!.loopPasses=49;atDay(loops,31);advanceCareer(loops);assert.equal(hasCommendation(loops.career!,'crossing-place'),false);loops.career!.loopPasses=50;atDay(loops,32);advanceCareer(loops);assert.ok(hasCommendation(loops.career!,'crossing-place'));
  // The first loan repaid, and never an instalment missed.
  const bank=openedCareer().state;bank.company.bank.loansRepaid=1;bank.company.bank.lastMissedMonth=2;atDay(bank,31);advanceCareer(bank);assert.equal(hasCommendation(bank.career!,'loan-repaid'),false);
  bank.company.bank.lastMissedMonth=null;atDay(bank,32);advanceCareer(bank);assert.ok(hasCommendation(bank.career!,'loan-repaid'));
});

test('C: town market and region opened read the towns; the region needs all three on one network',()=>{
  const {state}=openedCareer();atDay(state,31);advanceCareer(state);assert.equal(hasCommendation(state.career!,'region-opened'),false,'two of three towns');assert.equal(hasCommendation(state.career!,'town-market'),false);
  const served=state.stations[0]!.townId!;state.operations.townDevelopment[served]!.phase=(state.operations.townDevelopment[served]!.phase+1) as 2;atDay(state,32);advanceCareer(state);assert.ok(hasCommendation(state.career!,'town-market'));
  const unserved=openedCareer().state,third=unserved.towns[2]!.id;unserved.operations.townDevelopment[third]!.phase=4;atDay(unserved,31);advanceCareer(unserved);assert.equal(hasCommendation(unserved.career!,'town-market'),false,'a town no train serves earns nothing');
  const {company}=openedCareer();company.world.placeStation(2);assert.equal(company.line(0),'loan','the second line is planned, and on Rolling Line it takes a loan');
  const joined=structuredClone(company.state());atDay(joined,31);advanceCareer(joined);assert.ok(hasCommendation(joined.career!,'region-opened'));
  // Every line laid in one order between two stations is written down.
  assert.equal(joined.career!.lines.length,2);for(const line of joined.career!.lines){assert.ok(line.cost>0&&line.lengthM>2_000);assert.equal(line.judged,false);}
});

test('C: below the estimate is measured against the planner\'s own quote for the same two stations, so building what the planner suggests never earns it',()=>{
  const {company}=openedCareer();
  // The opening line is shorter than three kilometres: it cannot earn the commendation, so no quote was taken for it.
  const first=company.state().career!.lines[0]!;assert.ok(first.lengthM<3_000,`${first.lengthM}`);assert.equal(first.estimate,0);
  company.world.placeStation(2);const before=company.state(),station=(town:number)=>before.stations.find(item=>item.townId===before.towns[town]!.id)!.id,pair=[station(1),station(2)] as const;
  const suggested=suggestedLine(before,company.game.terrain,pair)!;assert.ok(suggested&&suggested.lengthM>=3_000);
  const order=company.buildOrder(suggested);assert.equal(careerLineEstimate(before,order,company.game.terrain),suggested.cost,'the quote is the planner\'s price for its own suggestion');
  assert.equal(careerLineEstimate({...before,career:null},order,company.game.terrain),null,'free play takes no quote');
  const held=structuredClone(before) as GameState;commend(held,'below-estimate');assert.equal(careerLineEstimate(held,order,company.game.terrain),null,'nor does a career that holds the commendation');
  assert.equal(careerLineEstimate(before,{type:'setSpeed',speed:1},company.game.terrain),null);
  // Built as suggested, the line is recorded at exactly its own quote: 100 % of the estimate, never four fifths.
  assert.equal(company.pay({build:order,train:null},0),'loan');const record=company.state().career!.lines.at(-1)!;
  assert.deepEqual([record.cost,record.estimate,record.stationIds],[suggested.cost,suggested.cost,[...pair]]);assert.ok(record.cost>record.estimate*.8);
});

test('C: a year in the black and the yield steps read the trailing 360 days; below the estimate needs a long cheap line and a year in profit',()=>{
  const year=(profit30:number,interest30:number,day=360)=>{const {state}=openedCareer();withProfit(state,day,profit30);state.career!.marks=marks(day-30,profit30,interest30);state.company.ledger=interest30?[{id:'transaction:999999',tick:0,category:'interest',amount:-interest30*day/30,entityId:'company:1',description:'Interest'}]:[];advanceCareer(state);return state.career!;};
  assert.ok(hasCommendation(year(P0,0),'first-year-black'));assert.equal(hasCommendation(year(P0,P0+1),'first-year-black'),false,'interest ate the surplus');assert.equal(hasCommendation(year(P0,0,330),'first-year-black'),false,'the board has not sat');
  assert.ok(hasCommendation(year(P0,0),'yield-1'));assert.equal(hasCommendation(year(P0*.99,0),'yield-1'),false);assert.equal(hasCommendation(year(P0*2.9,0),'yield-2'),false);
  const rich=year(P0*3,0);assert.ok(hasCommendation(rich,'yield-1')&&hasCommendation(rich,'yield-2'));assert.equal(hasCommendation(year(P0*3,0,330),'yield-1'),false,'not before a full year has passed');
  const line=(cost:number,lengthM:number,builtDay:number,profit30=P0,estimate=100_000_000)=>{const {state}=openedCareer();withProfit(state,390,profit30);state.career!.marks=marks(360,profit30);state.career!.lines=[{day:builtDay,stationIds:[state.stations[0]!.id,state.stations[1]!.id],cost,estimate,lengthM,judged:false}];advanceCareer(state);return state.career!;};
  // The estimate is the planner's own quote: a line built as suggested stands at 100 % of it, and a line without a quote cannot win.
  assert.equal(hasCommendation(line(50_000_000,5_000,0,P0,50_000_000),'below-estimate'),false,'the planner\'s own line');assert.equal(hasCommendation(line(50_000_000,5_000,0,P0,0),'below-estimate'),false,'no quote taken');assert.ok(hasCommendation(line(40_000_000,5_000,0,P0,50_000_000),'below-estimate'),'a fifth below the planner');
  assert.ok(hasCommendation(line(80_000_000,3_000,0),'below-estimate'));assert.equal(hasCommendation(line(80_000_001,3_000,0),'below-estimate'),false);assert.equal(hasCommendation(line(50_000_000,2_999,0),'below-estimate'),false);
  assert.equal(hasCommendation(line(50_000_000,5_000,0,-1),'below-estimate'),false,'the year must pay');
  const young=line(50_000_000,5_000,60);assert.equal(hasCommendation(young,'below-estimate'),false);assert.equal(young.lines[0]!.judged,false,'judged when its 360 days are over');
});

test('C: busy single line counts days in a row with four trains on a route and little waiting',()=>{
  const {state}=openedCareer(),route=state.routes[0]!.id,model=state.trains[0]!;
  state.trains=[1,2,3,4].map(index=>({...structuredClone(model),id:`train:${900_000+index}` as Id<'train'>,routeId:route}));
  for(let day=31;day<=119;day++){atDay(state,day);advanceCareer(state);}
  assert.equal(state.career!.busyDays[route],89);assert.equal(hasCommendation(state.career!,'busy-single-line'),false);
  atDay(state,120);advanceCareer(state);assert.ok(hasCommendation(state.career!,'busy-single-line'));
  const slow=openedCareer().state;slow.trains=[1,2,3,4].map(index=>({...structuredClone(model),id:`train:${900_000+index}` as Id<'train'>,routeId:route}));
  for(let day=31;day<=50;day++){atDay(slow,day);advanceCareer(slow);}assert.equal(slow.career!.busyDays[route],20);
  // More than three train-days of waiting each in 30 days breaks the row; so does a fourth train leaving.
  slow.operations.lineStats[route]={day:51,heldTicks:[20_000,...Array.from({length:29},()=>0)]};atDay(slow,51);advanceCareer(slow);assert.equal(slow.career!.busyDays[route],undefined);
  slow.operations.lineStats={};atDay(slow,52);advanceCareer(slow);assert.equal(slow.career!.busyDays[route],1);slow.trains.pop();atDay(slow,53);advanceCareer(slow);assert.equal(slow.career!.busyDays[route],undefined);
});

test('D: the board grades profit against the next gate, commissions kept and waiting, and names the weakest as the one target',()=>{
  assert.equal(boardGrade({profit30:100,gate:100,kept:3,failed:1,waitingPercent:8}).grade,'A');
  assert.equal(boardGrade({profit30:100,gate:100,kept:0,failed:0,waitingPercent:8}).grade,'A','a year without commissions is neutral on them');
  assert.equal(boardGrade({profit30:80,gate:100,kept:1,failed:1,waitingPercent:15}).grade,'B');
  assert.equal(boardGrade({profit30:60,gate:100,kept:1,failed:2,waitingPercent:30}).grade,'D');assert.equal(boardGrade({profit30:60,gate:100,kept:1,failed:1,waitingPercent:15}).grade,'C');
  assert.equal(boardGrade({profit30:10,gate:100,kept:0,failed:3,waitingPercent:50}).grade,'D');
  assert.equal(boardGrade({profit30:-1,gate:0,kept:0,failed:0,waitingPercent:0}).grade,'C','a year that lost money is never better than C');
  // Nor is a year in which more commissions were broken than kept, however well the trains ran and earned.
  assert.equal(boardGrade({profit30:100,gate:100,kept:0,failed:3,waitingPercent:0}).grade,'C');assert.equal(boardGrade({profit30:100,gate:100,kept:1,failed:2,waitingPercent:0}).grade,'C');assert.equal(boardGrade({profit30:100,gate:100,kept:1,failed:1,waitingPercent:0}).grade,'A','half kept is not more broken than kept');
  assert.equal(boardGrade({profit30:40,gate:100,kept:3,failed:0,waitingPercent:5}).weakest,'profit');assert.equal(boardGrade({profit30:100,gate:100,kept:0,failed:2,waitingPercent:5}).weakest,'commissions');assert.equal(boardGrade({profit30:100,gate:100,kept:2,failed:0,waitingPercent:40}).weakest,'waiting');
  // The sitting: every 360 days over the trailing 360, with kept and failed commissions of that year only.
  const {state}=openedCareer();withProfit(state,359,P0);advanceCareer(state);assert.equal(state.career!.sittings.length,0);
  const year=openedCareer().state;withProfit(year,360,P0*.8);year.career!.heldTicks=Math.round(360*1200*.25);
  const closed=(status:'kept'|'failed'|'abandoned',closedDay:number)=>({templateId:'N01',round:1,index:0,riskClass:'B' as const,objective:{type:'deliver' as const,cargo:'lumber' as const,townId:year.towns[1]!.id,quantity:100},durationDays:120,deposit:0,reward:0,penalty:0,baseline:0,reach:0,band:'low' as const,expiresDay:90,acceptedDay:60,acceptedTick:72_000,deadlineDay:180,progress:0,status,closedDay,entityBaseline:1,paid:0,holdback:null});
  year.orders!.history=[closed('kept',100),closed('failed',200),closed('abandoned',300)];advanceCareer(year);
  const [first]=year.career!.sittings;assert.ok(first);assert.equal(first.day,360);assert.equal(first.gate,P0,'at R0 the year is held against one first line');assert.equal(year.career!.rank,1,'the year in the black is the first entry, and R1 follows at once');assert.equal(boardGate(year),Math.round(1.5*P0),'from now on the board holds the year against the gate of R2');
  assert.equal(first.kept,1);assert.equal(first.failed,2);assert.equal(first.waitingPercent,25);assert.equal(first.profit30,Math.round(P0*.8));assert.equal(first.grade,'C');assert.deepEqual(first.target,{kind:'commissions',value:2});
  // Two years later only the commissions of the last 360 days count.
  const later=openedCareer().state;withProfit(later,720,P0*2);later.orders!.history=[closed('failed',200),closed('kept',500)];advanceCareer(later);assert.equal(later.career!.sittings[0]!.kept,1);assert.equal(later.career!.sittings[0]!.failed,0);assert.equal(later.career!.sittings[0]!.grade,'A');
  assert.equal(periodProfit(later.career!,3),Math.round(P0*2));
});

test('G: a save from before careers loads as free play without rank, locks or offers; a career survives the round trip; broken blocks are refused',()=>{
  const free=createNorwayGameState(),old=JSON.stringify({...documentBeforeCareers(JSON.parse(serialize(free))),schemaVersion:SAVE_SCHEMA_VERSION-1,gameVersion:`0.${SAVE_SCHEMA_VERSION-1}.0`}),loaded=deserialize(old);
  assert.equal(loaded.career,null);assert.equal(loaded.orders,null);assert.deepEqual(loaded,free);assert.equal(JSON.parse(old).schemaVersion,SAVE_SCHEMA_VERSION-1,'the old document is not rewritten');
  assert.equal(unlocked(loaded,'city-station'),true);assert.equal(projectLoanSlots(loaded,3),3);
  // The older schema cannot hold a career.
  const {state}=openedCareer();assert.throws(()=>deserialize(JSON.stringify({...JSON.parse(serialize(state)),schemaVersion:SAVE_SCHEMA_VERSION-1,gameVersion:`0.${SAVE_SCHEMA_VERSION-1}.0`})));
  const document=JSON.parse(serialize(state));assert.equal(document.schemaVersion,SAVE_SCHEMA_VERSION);assert.deepEqual(deserialize(JSON.stringify(document)),state);assert.equal(document.state.career.difficulty,'rolling');
  const broken=(change:(copy:GameState)=>void,message:RegExp)=>{const copy=structuredClone(state);change(copy);assert.throws(()=>validateState(copy),message);};
  broken(copy=>{copy.orders=null;},/exist together/);broken(copy=>{copy.career!.rank=2;},/Rank and promotion/);broken(copy=>{copy.career!.record.push({kind:'commendation',id:'no-such',day:1,weight:1});},/commendation/);
  broken(copy=>{copy.career!.record.push({kind:'commendation',id:'town-market',day:1,weight:1},{kind:'commendation',id:'town-market',day:2,weight:1});},/commendation/);
  broken(copy=>{copy.orders!.round=5;},/offer round/);broken(copy=>{copy.career!.marks.push({day:999,revenue:0,operatingCost:0,interest:0,heldTicks:0,trainTicks:0});},/future/);
});
