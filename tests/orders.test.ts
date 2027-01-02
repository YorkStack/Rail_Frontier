import {test} from 'node:test';
import assert from 'node:assert/strict';
import {commissionWeight,difficultyLevels} from '../src/content/career.js';
import {orderRules,orderTemplate,orderTemplates,riskClasses} from '../src/content/orders.js';
import type {OrderOffer} from '../src/domain/career.js';
import type {GameState} from '../src/domain/model.js';
import {deserialize,serialize,validateState} from '../src/persistence/save.js';
import {companyReport} from '../src/simulation/accounting.js';
import {experience} from '../src/simulation/career.js';
import {creditLineLimit} from '../src/simulation/bank-credit-line.js';
import {abandonCommission,acceptCommission,acceptRefusal,advanceOrders,commissionProgress,drawRound,exposureLimit,exposureOf,hash32,lineFacts,liquidMeans,noteDelivery,orderBuyerRoom,reachOf,rewardBase,tableCost,trailingDeliveries} from '../src/simulation/orders.js';
import {RailNetwork} from '../src/rail/graph.js';
import {freightChances} from '../src/simulation/advisor.js';
import {freightServicePlan,runQuickService} from '../src/ui/quick-service.js';
import {atDay,openedCareer} from './career-fixture.js';

const goods={vehicleIds:['fjord-freight-wagon','fjord-freight-wagon']};
/** Day 60 of the opened company: the first round has just been drawn. */
function firstRound(difficulty:'rolling'|'level'='rolling') {const {company}=openedCareer(difficulty);company.run(30);return {company,state:structuredClone(company.state()) as GameState};}
/** Puts one crafted offer into the current round of a copied state. */
function offered(state:GameState,offer:Partial<OrderOffer>&Pick<OrderOffer,'objective'>):OrderOffer {
  const orders=state.orders!,day=Math.floor(state.tick/1200),full:OrderOffer={templateId:'N01',round:Math.max(1,orders.round),index:0,riskClass:'B',durationDays:120,deposit:50_000,reward:700_000,penalty:150_000,baseline:0,reach:1_000,band:'low',expiresDay:day+30,...offer};
  orders.round=full.round;orders.offers=[full];orders.acceptedRound=null;orders.active=null;return full;
}

test('E: the hash behind the draw is stable and spreads',()=>{
  assert.equal(hash32(1,'norwegian-fjords',1,0,0),hash32(1,'norwegian-fjords',1,0,0));
  const values=new Set(Array.from({length:200},(_,index)=>hash32(7,'norwegian-fjords',index,0,0)));assert.equal(values.size,200);
  const units=[...values].map(value=>value/2**32);assert.ok(Math.min(...units)<.1&&Math.max(...units)>.9);
});

test('E: the first round comes on day 60, also at R0, with up to three offers that differ in giver and stay inside the exposure limit',()=>{
  const {company}=openedCareer();company.run(29);
  assert.equal(company.state().orders!.round,0);assert.deepEqual(company.state().orders!.offers,[]);assert.deepEqual(company.dispatch({type:'acceptCommission',round:1,index:0}),{ok:false,reason:'orders.refused.closed'});
  const before=serialize(company.state());company.run(1);
  const state=company.state(),orders=state.orders!,offers=orders.offers;assert.equal(state.career!.rank,0);assert.equal(orders.round,1);assert.ok(offers.length>=2&&offers.length<=3,`offers: ${offers.length}`);
  const givers=offers.map(offer=>orderTemplate(state.campaignId,offer.templateId)!.giver);assert.equal(new Set(givers).size,offers.length);
  for(const offer of offers){assert.ok(offer.durationDays>=20);assert.ok(['B','C','W'].includes(offer.riskClass));assert.ok(exposureOf(offer)<=exposureLimit(state));assert.equal(offer.expiresDay,90);assert.equal(acceptRefusal(state,offer),'none');assert.equal(orders.offered[offer.templateId],1);}
  assert.ok(offers.filter(offer=>offer.objective.type==='deliver').length<=2);assert.ok(offers.filter(offer=>offer.riskClass==='W').length<=1);
  // Loading the save of the day before and playing the day again gives the same three offers.
  company.game.replaceState(deserialize(before));company.run(1);assert.deepEqual(company.state().orders!.offers,offers);
  // So does loading the save of the day itself; and the draw is a pure function of the state.
  assert.deepEqual(deserialize(serialize(state)).orders!.offers,offers);
  const eve=deserialize(before);atDay(eve,60);assert.deepEqual(drawRound(eve,1),drawRound(structuredClone(eve),1));assert.deepEqual(drawRound(eve,1).map(offer=>offer.templateId),offers.map(offer=>offer.templateId));
  // Nothing is drawn between rounds, and open offers lapse after 30 days.
  company.run(29);assert.equal(company.state().orders!.offers.length,offers.length);company.run(2);assert.deepEqual(company.state().orders!.offers,[]);assert.equal(company.state().orders!.round,1);
  company.run(29);assert.equal(company.state().orders!.round,2);assert.ok(company.state().orders!.offers.every(offer=>offer.round===2));
});

test('E: the catalogue holds ten Norwegian commissions on three objective types and three that fill a thin round, none shorter than 20 days and none of class A',()=>{
  const templates=orderTemplates('norwegian-fjords'),fills=templates.filter(item=>item.fill);assert.equal(templates.length,13);assert.deepEqual(templates.map(item=>item.id).sort(),['N01','N02','N03','N06','N07','N08','N09','N10','N15','N27','N31','N32','N33']);
  assert.deepEqual([...new Set(templates.map(item=>item.objective.type))].sort(),['connect','deliver','line']);assert.ok(templates.every(item=>item.durationDays>=20));
  assert.deepEqual([...new Set(templates.map(item=>item.riskClass))].sort(),['B','C','W']);assert.equal(templates.filter(item=>item.riskClass==='W').length,1);
  for(const item of templates)for(const factor of Object.values(item.money))assert.ok(factor>=.75&&factor<=1.25,`${item.id}: ${factor}`);
  // The fills are solid delivery commissions of 60 to 90 days that may come back every round, each for a cargo and town of its own.
  assert.deepEqual(fills.map(item=>item.id),['N31','N32','N33']);for(const item of fills){assert.equal(item.riskClass,'B');assert.equal(item.objective.type,'deliver');assert.equal(item.cooldownRounds,0);assert.ok(item.durationDays>=60&&item.durationDays<=90);}
  assert.equal(new Set(fills.map(item=>item.objective.type==='deliver'?`${item.objective.cargo}|${item.objective.town}`:'')).size,3);assert.equal(new Set(templates.map(item=>item.giver)).size,12,'only the consul gives two');
  for(const item of fills)assert.ok(item.objective.type==='deliver'&&item.objective.cap===.95,'a fill may ask for more of the region than its class');
  assert.deepEqual(orderTemplates('middle-rhine'),[]);
});

test('E: targets lie between what the company does today and what the region can yield; what is at risk is a share of the liquid means and the reward a multiple of it',()=>{
  const {state}=firstRound(),orders=state.orders!,means=liquidMeans(state),near=(actual:number,expected:number,slack=5_000)=>Math.abs(actual-expected)<=slack;
  for(const offer of orders.offers){if(offer.objective.type!=='deliver')continue;const spec=orderTemplate(state.campaignId,offer.templateId)!.objective;assert.ok(offer.objective.quantity>offer.baseline);assert.ok(offer.objective.quantity<=offer.reach*(spec.type==='deliver'&&spec.cap||orderRules.reachShare[offer.riskClass]));}
  assert.equal(reachOf(state,'timber',state.towns[0]!.id,120,false),2_400);assert.equal(reachOf(state,'lumber',state.towns[1]!.id,45,true),630+500);
  assert.equal(reachOf(state,'passengers',state.towns[2]!.id,30,false),0,'no traveller reaches a town without rails');
  // The class table, pinned: shares of the liquid means on Rolling Line, and the reward as a multiple of what is at risk.
  assert.deepEqual([riskClasses.B,riskClasses.C,riskClasses.W].map(item=>[item.deposit,item.penalty,item.reward,item.rewardFloor]),[[.04,.06,.8,.7],[.08,.12,1.25,1.5],[.3,0,1.5,1.5]]);
  assert.deepEqual([difficultyLevels.rolling.stakes,difficultyLevels.level.stakes],[1,.5]);
  const plain=drawRound({...state,orders:{...orders,offered:{}}},1);assert.ok(plain.length>0);
  for(const offer of plain) {
    const template=orderTemplate(state.campaignId,offer.templateId)!,terms=riskClasses[offer.riskClass],share=exposureOf(offer)/means;
    assert.ok(near(offer.deposit,means*terms.deposit*template.money.deposit),`${offer.templateId}: deposit ${offer.deposit}`);assert.ok(near(offer.penalty,means*terms.penalty*template.money.penalty),`${offer.templateId}: penalty ${offer.penalty}`);
    if(offer.objective.type!=='line')assert.ok(near(offer.reward,Math.max(exposureOf(offer)*terms.reward,rewardBase(state)*terms.rewardFloor)*template.money.reward,10_000),`${offer.templateId}: reward ${offer.reward}`);
    // What the owner asked for: a solid commission risks about a tenth of the liquid means, a daring one about a fifth, a wager about three tenths.
    const [low,high]=offer.riskClass==='B'?[.075,.125]:offer.riskClass==='C'?[.15,.25]:[.25,.35];assert.ok(share>=low-.002&&share<=high+.002,`${offer.templateId}: ${share}`);
    assert.ok(offer.reward>0&&exposureOf(offer)<=exposureLimit(state));
  }
  // A company with twice the liquid means is asked to put twice as much at risk for the same work, and is paid twice as much for it.
  const rich=structuredClone(state);rich.company.cash+=means;rich.company.openingCash+=means;rich.orders!.offered={};assert.equal(liquidMeans(rich),2*means);
  const paired=drawRound(rich,1).map(offer=>[offer,plain.find(item=>item.templateId===offer.templateId)] as const).filter(([,match])=>match);assert.ok(paired.length>0);
  for(const [offer,match] of paired){assert.ok(near(offer.deposit,match!.deposit*2,20_000)&&near(offer.penalty,match!.penalty*2,20_000),`${offer.templateId}: ${offer.deposit} against ${match!.deposit}`);if(offer.objective.type!=='line')assert.ok(near(offer.reward,match!.reward*2,40_000),`${offer.templateId}: ${offer.reward} against ${match!.reward}`);}
  // A company short of money puts little at risk and is still paid the floor of its class: profits of 30 days, never below a first line's.
  const poor=structuredClone(state),drop=state.company.cash-5_000_000;poor.company.cash-=drop;poor.company.openingCash-=drop;poor.orders!.offered={};
  const small=drawRound(poor,1).filter(offer=>offer.objective.type==='deliver');assert.ok(small.length>0);
  for(const offer of small){const template=orderTemplate(state.campaignId,offer.templateId)!,terms=riskClasses[offer.riskClass];assert.ok(exposureOf(offer)<=liquidMeans(poor)*.5);assert.ok(near(offer.reward,rewardBase(poor)*terms.rewardFloor*template.money.reward,10_000),`${offer.templateId}: ${offer.reward}`);assert.ok(offer.reward>exposureOf(offer));}
  // Level Line asks for half of deposit and penalty together, as a deposit alone, and pays in proportion.
  const level=firstRound('level').state,levelMeans=liquidMeans(level);assert.ok(level.orders!.offers.length>0);
  for(const offer of level.orders!.offers){const template=orderTemplate(level.campaignId,offer.templateId)!,terms=riskClasses[offer.riskClass];assert.equal(offer.penalty,0);assert.ok(near(offer.deposit,levelMeans*.5*(terms.deposit*template.money.deposit+terms.penalty*template.money.penalty)),`${offer.templateId}: ${offer.deposit}`);}
});

test('D: a thin round is filled to three from the standing business, each offer for a cargo and town of its own',()=>{
  const {company}=openedCareer();
  // The company of the bot's day 60: the opening and a goods train between forest and sawmill.
  const chance=freightChances(company.state(),new RailNetwork(company.state().railway)).find(item=>item.kind==='timber')!,goodsTrain=freightServicePlan(company.state(),chance.from.id,chance.to.id,chance.wagonId,null,2);
  assert.ok(goodsTrain?.kind==='ready'&&runQuickService(goodsTrain,company.dispatch).ok,'the goods train starts');company.run(30);
  const measures=(offers:readonly OrderOffer[])=>offers.map(offer=>offer.objective.type==='deliver'?`${offer.objective.cargo}|${offer.objective.townId}`:offer.objective.type);
  const regular=orderTemplates('norwegian-fjords').filter(item=>!item.fill).map(item=>item.id),fills=['N31','N32','N33'];
  const check=(state:GameState,offers:readonly OrderOffer[],distinct=true)=>{assert.deepEqual(offers.map(offer=>offer.index),offers.map((_,index)=>index));if(distinct)assert.equal(new Set(measures(offers)).size,offers.length,measures(offers).join());assert.equal(new Set(offers.map(offer=>orderTemplate(state.campaignId,offer.templateId)!.giver)).size,offers.length);for(const offer of offers)assert.ok(exposureOf(offer)<=exposureLimit(state));};
  // Two towns joined, everything that can rest is resting: the county and the innkeepers ask every round while a town lies apart, and the standing business takes the third place.
  const two=structuredClone(company.state()) as GameState;two.orders!.offered=Object.fromEntries(regular.map(id=>[id,1]));
  const resting=drawRound(two,2);assert.deepEqual(resting.map(offer=>offer.templateId).slice(0,2).sort(),['N06','N08']);assert.equal(resting.length,3);assert.ok(['N31','N32'].includes(resting[2]!.templateId));check(two,resting);
  assert.deepEqual([orderTemplate(two.campaignId,'N06')!.cooldownRounds,orderTemplate(two.campaignId,'N08')!.cooldownRounds],[0,0]);
  // Nothing resting: the ordinary offers come first, and a fill only takes a place they leave empty.
  two.orders!.offered={};const open=drawRound(two,2);assert.equal(open.length,3);check(two,open);
  const firstFill=open.findIndex(offer=>fills.includes(offer.templateId));if(firstFill>=0)assert.ok(open.slice(firstFill).every(offer=>fills.includes(offer.templateId)),'fills follow the ordinary offers');
  // All three towns joined, which is where rounds used to run thin: no town apart, so no line and no connection to ask for.
  company.world.placeStation(2);assert.ok(company.line(0),'the second line is built');company.run(30);
  const joined=structuredClone(company.state()) as GameState;assert.equal(Math.floor(joined.tick/1200),90);
  joined.orders!.offered=Object.fromEntries(regular.map(id=>[id,2]));const three=drawRound(joined,3);assert.deepEqual(three.map(offer=>offer.templateId).sort(),fills);check(joined,three);
  for(const offer of three){assert.equal(offer.riskClass,'B');assert.ok(offer.objective.type==='deliver'&&offer.objective.quantity>offer.baseline);}
  // Ten rounds on, with every template resting as the catalogue says, the same company is offered three each time.
  joined.orders!.offered={};joined.orders!.offers=[];
  // Two of the three name the same cargo and town only when nothing else is left: here in at most two rounds of the ten.
  let doubled=0;
  for(let round=2;round<=11;round++){atDay(joined,round*60);const offers=drawRound(joined,round);assert.equal(offers.length,3,`round ${round}: ${offers.map(offer=>offer.templateId).join()}`);check(joined,offers,false);if(new Set(measures(offers)).size<3)doubled++;for(const offer of offers)joined.orders!.offered[offer.templateId]=round;}
  assert.ok(doubled<=2,`${doubled} rounds with two offers for one cargo and town`);
  // A fill that is running is not offered again beside itself.
  joined.orders!.offered={};const active=drawRound(joined,12).find(offer=>fills.includes(offer.templateId));
  if(active){joined.orders!.active={...active,acceptedDay:720,acceptedTick:joined.tick,deadlineDay:780,progress:0,status:'running',closedDay:null,entityBaseline:joined.nextEntityId,paid:0,holdback:null};assert.ok(drawRound(joined,12).every(offer=>offer.templateId!==active.templateId));}
});

test('E: signing takes the deposit and holds it apart; one offer per round and one commission at a time; giving back loses the deposit',()=>{
  const {company}=firstRound(),before=company.state(),offers=before.orders!.offers,offer=[...offers].sort((a,b)=>b.deposit-a.deposit)[0]!,other=offers.find(item=>item!==offer)!;assert.ok(offer.deposit>0);
  const profit=companyReport(before).operatingProfit;
  assert.deepEqual(company.dispatch({type:'acceptCommission',round:offer.round,index:offer.index}),{ok:true,createdIds:[]});
  const state=company.state(),active=state.orders!.active!;assert.equal(state.company.cash,before.company.cash-offer.deposit);
  const entry=state.company.ledger.at(-1)!;assert.equal(entry.category,'deposit');assert.equal(entry.amount,-offer.deposit);assert.equal(companyReport(state).operatingProfit,profit,'a deposit is neither cost nor revenue');
  assert.equal(active.status,'running');assert.equal(active.acceptedDay,60);assert.equal(active.deadlineDay,60+offer.durationDays);assert.equal(active.acceptedTick,state.tick);assert.equal(active.progress,0);assert.equal(active.deposit,offer.deposit);assert.equal(active.reward,offer.reward);
  assert.equal(state.orders!.offers.length,offers.length-1);assert.equal(state.orders!.acceptedRound,1);
  assert.deepEqual(company.dispatch({type:'acceptCommission',round:other.round,index:other.index}),{ok:false,reason:'orders.refused.busy'});
  assert.deepEqual(deserialize(serialize(state)).orders,state.orders,'a running commission survives the save');
  // Giving it back: the deposit stays with the giver, nothing else is charged, and no second offer of the round can be signed.
  assert.equal(company.dispatch({type:'abandonCommission'}).ok,true);const after=company.state();
  assert.equal(after.company.cash,state.company.cash);assert.equal(after.orders!.active,null);assert.equal(after.orders!.history.at(-1)!.status,'abandoned');assert.equal(after.orders!.history.at(-1)!.closedDay,60);assert.equal(experience(after.career!),0);
  assert.deepEqual(company.dispatch({type:'acceptCommission',round:other.round,index:other.index}),{ok:false,reason:'orders.refused.taken'});
  assert.deepEqual(company.dispatch({type:'abandonCommission'}),{ok:false,reason:'orders.refused.none-running'});
});

test('E: the exposure limit is 50 % of the liquid means on Rolling Line and 20 % on Level Line, where only the deposit can be lost',()=>{
  const {state}=firstRound();
  assert.equal(liquidMeans(state),state.company.cash+creditLineLimit(state));assert.equal(exposureLimit(state),Math.floor(liquidMeans(state)*.5));
  assert.equal(exposureLimit({...state,career:{...state.career!,difficulty:'level'}}),Math.floor(liquidMeans(state)*.2));assert.equal(difficultyLevels.rolling.exposureLimit,.5);assert.equal(difficultyLevels.level.exposureLimit,.2);
  // A founder loan of the last 30 days is cash paid out, and no cushion. A project loan is spent by the command that draws it and changes nothing.
  const loan={id:'loan:999999',kind:'founder',principal:50_000_000,balance:50_000_000,interestDue:0,arrears:0,rateBp:600,termMonths:36,instalment:1_500_000,startTick:state.tick-1200,firstDueMonth:3,monthsPaid:0,missedInRow:0,rescue:false,stationIds:[]} as const;
  const borrowed=structuredClone(state);borrowed.company.bank.loans.push({...loan,stationIds:[]});
  assert.equal(liquidMeans(borrowed),liquidMeans(state)-50_000_000);borrowed.company.bank.loans[0]!.startTick=0;atDay(borrowed,100);assert.equal(liquidMeans(borrowed),borrowed.company.cash+creditLineLimit(borrowed));
  const project=structuredClone(state);project.company.bank.loans.push({...loan,kind:'project',stationIds:[]});assert.equal(liquidMeans(project),liquidMeans(state));
  const limit=exposureLimit(state),objective={type:'deliver',cargo:'lumber',townId:state.towns[1]!.id,quantity:100} as const;
  assert.equal(acceptRefusal(state,offered(state,{objective,deposit:limit-100_000,penalty:100_000})),'none');
  assert.equal(acceptRefusal(state,offered(state,{objective,deposit:limit-100_000,penalty:100_001})),'exposure');assert.throws(()=>acceptCommission(state,1,0),/orders\.refused\.exposure/);
  const poor=structuredClone(state);poor.company.cash=10_000;poor.company.openingCash-=state.company.cash-10_000;assert.equal(acceptRefusal(poor,offered(poor,{objective,deposit:20_000,penalty:0})),'cash');
  assert.equal(acceptRefusal(state,{...offered(state,{objective}),expiresDay:59}),'closed');
  // Level Line: no offer carries a penalty, so a failure costs the deposit and nothing else.
  const level=firstRound('level').state;assert.ok(level.orders!.offers.length>0);for(const offer of level.orders!.offers)assert.equal(offer.penalty,0);
  assert.ok(firstRound().state.orders!.offers.some(offer=>offer.penalty>0));
});

test('E: only cargo loaded after signing counts; a kept commission returns the deposit, pays the reward and enters the service record',()=>{
  const {state}=firstRound(),granli=state.stations.find(station=>station.townId===state.towns[1]!.id)!.id,sundvik=state.stations.find(station=>station.townId===state.towns[0]!.id)!.id;
  offered(state,{riskClass:'C',objective:{type:'deliver',cargo:'lumber',townId:state.towns[1]!.id,quantity:100}});const cash=state.company.cash;
  acceptCommission(state,1,0);const active=state.orders!.active!,signed=active.acceptedTick;assert.equal(state.company.cash,cash-50_000);
  state.tick+=600;
  noteDelivery(state,goods,granli,{kind:'lumber',originId:sundvik,loadedTick:signed},40);assert.equal(active.progress,0,'loaded at the moment of signing: parked in the wagons');
  noteDelivery(state,goods,granli,{kind:'lumber',originId:sundvik,loadedTick:signed-5_000},40);assert.equal(active.progress,0,'loaded before signing');
  noteDelivery(state,goods,granli,{kind:'lumber',originId:sundvik,loadedTick:signed+1},60);assert.equal(active.progress,60);
  noteDelivery(state,goods,granli,{kind:'timber',originId:sundvik,loadedTick:signed+1},60);noteDelivery(state,goods,sundvik,{kind:'lumber',originId:granli,loadedTick:signed+1},60);assert.equal(active.progress,60,'another cargo or another town does not count');
  // Every delivery is counted for the trailing figures, whenever it was loaded.
  assert.deepEqual(state.orders!.deliveries[`lumber|${state.towns[1]!.id}`],[140,0,0,0]);
  // The giver buys what the town's own builders do not take, up to the figure.
  assert.equal(orderBuyerRoom(state,granli,'lumber'),40);assert.equal(orderBuyerRoom(state,sundvik,'lumber'),0);assert.equal(orderBuyerRoom(state,granli,'timber'),0);
  assert.deepEqual(commissionProgress(state,active),{done:60,of:100,line:null,met:false});
  atDay(state,61);advanceOrders(state);assert.equal(state.orders!.active,active,'still running');
  noteDelivery(state,goods,granli,{kind:'lumber',originId:sundvik,loadedTick:signed+2},45);atDay(state,62);advanceOrders(state);
  assert.equal(state.orders!.active,null);const kept=state.orders!.history.at(-1)!;assert.equal(kept.status,'kept');assert.equal(kept.closedDay,62);assert.equal(kept.paid,700_000);assert.equal(kept.holdback,null);
  assert.equal(state.company.cash,cash+700_000,'deposit back and the reward on top');assert.deepEqual(state.company.ledger.slice(-2).map(entry=>[entry.category,entry.amount]),[['deposit',50_000],['commission',700_000]]);
  assert.deepEqual(state.career!.record.at(-1),{kind:'commission',id:'N01',day:62,weight:2});assert.deepEqual(commissionWeight,{B:1,C:2,W:3});assert.equal(experience(state.career!),2);
  assert.equal(orderBuyerRoom(state,granli,'lumber'),0);validateState(state);
  // Three periods later the trailing figure is what was delivered, scaled to the days asked about.
  atDay(state,95);advanceOrders(state);assert.equal(trailingDeliveries(state.orders!,'lumber',state.towns[1]!.id,90),185);assert.equal(trailingDeliveries(state.orders!,'lumber',state.towns[1]!.id,45),93);
});

test('E: a commission that runs out costs the deposit and, on Rolling Line, the penalty; a wager costs its stake',()=>{
  const fail=(difficulty:'rolling'|'level',riskClass:'B'|'W',penalty:number)=>{const {state}=firstRound(difficulty);offered(state,{riskClass,penalty,objective:{type:'deliver',cargo:'lumber',townId:state.towns[1]!.id,quantity:100}});const cash=state.company.cash;acceptCommission(state,1,0);
    atDay(state,179);advanceOrders(state);assert.ok(state.orders!.active,'the last day still counts');atDay(state,180);advanceOrders(state);return {state,lost:cash-state.company.cash};};
  const rolling=fail('rolling','B',150_000);assert.equal(rolling.lost,200_000);assert.equal(rolling.state.orders!.history.at(-1)!.status,'failed');assert.equal(rolling.state.company.ledger.at(-1)!.category,'commission');assert.equal(rolling.state.company.ledger.at(-1)!.amount,-150_000);
  assert.equal(experience(rolling.state.career!),0);validateState(rolling.state);
  assert.equal(fail('level','B',0).lost,50_000);assert.equal(fail('rolling','W',0).lost,50_000);
  // A penalty is taken as far as cash and the working-capital line reach, never further.
  const {state}=firstRound();offered(state,{penalty:150_000,objective:{type:'deliver',cargo:'lumber',townId:state.towns[1]!.id,quantity:100}});acceptCommission(state,1,0);
  atDay(state,180);const drop=state.company.cash+creditLineLimit(state)-40_000;state.company.cash-=drop;state.company.openingCash-=drop;advanceOrders(state);assert.equal(state.company.cash,-creditLineLimit(state));validateState(state);
});

test('A: a failed daring commission or wager on Rolling Line costs what the dialog said, a fifth to three tenths of the liquid means, and leaves the company solvent',()=>{
  const {state}=firstRound(),means=liquidMeans(state);state.orders!.offered={};
  const daring=drawRound(state,1).find(offer=>offer.riskClass==='C');assert.ok(daring,'a daring offer is drawn on day 60');
  // The wager as its template would offer it today: the stake is three tenths of the liquid means and there is no further penalty.
  const stake=Math.round(means*riskClasses.W.deposit/10_000)*10_000,wager:OrderOffer={templateId:'N09',round:1,index:0,riskClass:'W',objective:{type:'deliver',cargo:'timber',townId:state.towns[0]!.id,quantity:800},durationDays:45,deposit:stake,reward:Math.round(stake*riskClasses.W.reward),penalty:0,baseline:0,reach:1_400,band:'medium',expiresDay:90};
  for(const offer of [daring!,wager]) {
    const copy=structuredClone(state);copy.orders!.offers=[{...offer,index:0}];copy.orders!.acceptedRound=null;const cash=copy.company.cash,share=exposureOf(offer)/means;
    assert.equal(acceptRefusal(copy,copy.orders!.offers[0]!),'none',`${offer.templateId} is inside the exposure limit`);acceptCommission(copy,1,0);
    atDay(copy,60+offer.durationDays);advanceOrders(copy);const closed=copy.orders!.history.at(-1)!;assert.equal(closed.status,'failed');
    assert.equal(cash-copy.company.cash,exposureOf(offer),'deposit and penalty, nothing else');assert.ok(share>=(offer.riskClass==='W'?.25:.15)&&share<=.35,`${offer.templateId}: ${share}`);assert.ok(exposureOf(offer)<=exposureLimit(state)*.7,'well inside the limit on the day of the draw');
    assert.ok(copy.company.cash>0&&liquidMeans(copy)>=means*.65,'two thirds of the liquid means are still there');assert.equal(copy.company.bank.loans.length,0);validateState(copy);
  }
});

test('E: a line commission reads gradient and cost of the track laid since signing, pays 70 % at once and holds 30 % for 90 days of traffic',()=>{
  const {state}=firstRound(),[sundvikTown,granliTown]=state.towns.map(town=>town.id) as [GameState['towns'][number]['id'],GameState['towns'][number]['id']],granli=state.stations.find(station=>station.townId===granliTown)!.id,sundvik=state.stations.find(station=>station.townId===sundvikTown)!.id;
  const built=lineFacts(state,sundvikTown,granliTown,1);assert.equal(built.joined,true);assert.equal(built.cost,state.career!.lines[0]!.cost);assert.ok(Math.abs(built.lengthM-state.career!.lines[0]!.lengthM)<1);assert.ok(built.gradePermille>0&&built.gradePermille<=40.5,`steepest ${built.gradePermille}`);
  assert.deepEqual(lineFacts(state,sundvikTown,granliTown,state.nextEntityId),{joined:true,gradePermille:0,cost:0,lengthM:0},'track that stood before signing is not judged');
  assert.equal(lineFacts(state,sundvikTown,state.towns[2]!.id,1).joined,false);
  assert.equal(tableCost(state.towns[1]!,state.towns[2]!),Math.round(Math.hypot(8500-4700,7800-4900)*1.08*17_500/100_000)*100_000);
  const line=(maxGradePermille:number,costCeiling:number)=>{const copy=structuredClone(state);offered(copy,{templateId:'N06',riskClass:'C',durationDays:360,deposit:500_000,reward:30_000_000,penalty:0,objective:{type:'line',fromTownId:sundvikTown,toTownId:granliTown,maxGradePermille,costCeiling,subsidyPercent:30}});acceptCommission(copy,1,0);copy.orders!.active!.entityBaseline=1;return copy;};
  // Too steep or too dear: the line stands, the terms are broken, nothing is paid.
  for(const broken of [line(built.gradePermille-1,built.cost),line(built.gradePermille,built.cost-1)]){noteDelivery(broken,goods,granli,{kind:'passengers',originId:sundvik,loadedTick:broken.tick+1},10);const progress=commissionProgress(broken,broken.orders!.active!);assert.equal(progress.met,false);assert.equal(progress.done,0);atDay(broken,61);advanceOrders(broken);assert.ok(broken.orders!.active);}
  const kept=line(built.gradePermille,built.cost),cash=kept.company.cash;
  assert.deepEqual([commissionProgress(kept,kept.orders!.active!).done,commissionProgress(kept,kept.orders!.active!).met],[1,false],'the line alone is not enough: a first paid load between the towns');
  noteDelivery(kept,goods,granli,{kind:'passengers',originId:granli,loadedTick:kept.tick+1},10);assert.equal(kept.orders!.active!.progress,0,'a load that never crossed the line');
  noteDelivery(kept,goods,granli,{kind:'passengers',originId:sundvik,loadedTick:kept.tick+1},10);atDay(kept,61);advanceOrders(kept);
  const done=kept.orders!.history.at(-1)!,subsidy=Math.round(built.cost*.3/10_000)*10_000,held=Math.round(subsidy*.3/10_000)*10_000;
  assert.equal(done.status,'kept');assert.equal(done.paid,subsidy-held);assert.deepEqual(done.holdback,{amount:held,releaseDay:61+90,traffic:0,needed:orderRules.holdbackTraffic});assert.equal(kept.company.cash,cash+500_000+subsidy-held);assert.equal(experience(kept.career!),2);
  // With traffic the rest follows; without it the rest is gone after 90 days.
  const busy=structuredClone(kept);noteDelivery(busy,goods,sundvik,{kind:'mail',originId:granli,loadedTick:busy.tick+1},orderRules.holdbackTraffic);atDay(busy,70);advanceOrders(busy);assert.equal(busy.orders!.history.at(-1)!.holdback,null);assert.equal(busy.orders!.history.at(-1)!.paid,subsidy);assert.equal(busy.company.cash,kept.company.cash+held);
  const idle=structuredClone(kept);atDay(idle,150);advanceOrders(idle);assert.ok(idle.orders!.history.at(-1)!.holdback);atDay(idle,151);advanceOrders(idle);assert.equal(idle.orders!.history.at(-1)!.holdback,null);assert.equal(idle.orders!.history.at(-1)!.paid,subsidy-held);assert.equal(idle.company.cash,kept.company.cash);
  // The subsidy never exceeds the ceiling frozen in the offer.
  const capped=line(built.gradePermille,built.cost);capped.orders!.active!.reward=1_000_000;noteDelivery(capped,goods,granli,{kind:'passengers',originId:sundvik,loadedTick:capped.tick+1},10);atDay(capped,61);advanceOrders(capped);assert.equal(capped.orders!.history.at(-1)!.paid+capped.orders!.history.at(-1)!.holdback!.amount,1_000_000);
});

test('F: every commission has a giver, a title, a two-sentence brief and a hazard in German and English, with every figure filled in',async()=>{
  const {setLanguage,translate}=await import('../src/i18n/index.js'),{orderWords}=await import('../src/ui/order-book.js'),{commendationIds}=await import('../src/content/career.js');
  const {state}=firstRound(),money=(amount:number)=>`${amount/100} kr`,[a,b,c]=state.towns.map(town=>town.id) as [GameState['towns'][number]['id'],GameState['towns'][number]['id'],GameState['towns'][number]['id']];
  try{for(const language of ['de','en'] as const){setLanguage(language);
    for(const template of orderTemplates('norwegian-fjords')) {
      const spec=template.objective,objective=spec.type==='deliver'?{type:'deliver' as const,cargo:spec.cargo,townId:state.towns[spec.town]!.id,quantity:700}:spec.type==='connect'?{type:'connect' as const,townId:c,quantity:spec.quantity}:{type:'line' as const,fromTownId:b,toTownId:c,maxGradePermille:spec.maxGradePermille,costCeiling:100_000_000,subsidyPercent:spec.subsidyPercent};
      const words=orderWords(state,{templateId:template.id,round:1,index:0,riskClass:template.riskClass,objective,durationDays:template.durationDays,deposit:1,reward:1,penalty:1,baseline:0,reach:1,band:'low',expiresDay:90},money);
      for(const [name,text] of Object.entries(words)){assert.ok(text.length>3&&!text.includes('{')&&!text.startsWith('orders.'),`${language} ${template.id} ${name}: ${text}`);}
      assert.equal(words.brief.split(/[.?!](?:\s|$)/).filter(part=>part.trim()).length,2,`${language} ${template.id}: the brief has two sentences`);
      if(spec.type==='deliver')assert.ok(words.brief.includes('700')&&words.brief.includes(String(template.durationDays)),`${language} ${template.id}: the brief names the figures of the terms`);
    }
    assert.equal(orderWords(state,{templateId:'N06',round:1,index:0,riskClass:'C',objective:{type:'line',fromTownId:a,toTownId:b,maxGradePermille:22.5,costCeiling:100_000_000,subsidyPercent:30},durationDays:360,deposit:1,reward:1,penalty:1,baseline:0,reach:0,band:'medium',expiresDay:90},money).objective.includes(language==='de'?'2,25 %':'2.25 %'),true);
    for(const id of commendationIds)for(const part of ['name','text']){const key=`career.commendation.${id}.${part}`;assert.notEqual(translate(key),key);}
    for(const rank of [0,1,2,3])assert.notEqual(translate(`career.rank.${rank}`),`career.rank.${rank}`);
    for(const refusal of ['closed','busy','taken','exposure','cash','none-running'])assert.notEqual(translate(`orders.refused.${refusal}`),`orders.refused.${refusal}`);
    for(const lock of ['town-station','goods-shed','regional','city-station','mainline','freight-terminal','major-terminal','electrification','loan'])assert.notEqual(translate(`career.locked.${lock}`),`career.locked.${lock}`);
  }
  assert.equal(translate('career.rank.1'),'Branch Line Manager');setLanguage('de');assert.deepEqual([0,1,2,3].map(rank=>translate(`career.rank.${rank}`)),['Betriebsleiter auf Probe','Lokalbahnleiter','Bahninspektor','Betriebsdirektor']);assert.equal(translate('difficulty.level.name'),'Ebene Strecke');assert.equal(translate('difficulty.rolling.name'),'Hügelstrecke');
  }finally{setLanguage('en');}
});
