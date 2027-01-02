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

test('E: the catalogue holds ten Norwegian commissions on three objective types, none shorter than 20 days and none of class A',()=>{
  const templates=orderTemplates('norwegian-fjords');assert.equal(templates.length,10);assert.deepEqual(templates.map(item=>item.id).sort(),['N01','N02','N03','N06','N07','N08','N09','N10','N15','N27']);
  assert.deepEqual([...new Set(templates.map(item=>item.objective.type))].sort(),['connect','deliver','line']);assert.ok(templates.every(item=>item.durationDays>=20));
  assert.deepEqual([...new Set(templates.map(item=>item.riskClass))].sort(),['B','C','W']);assert.equal(templates.filter(item=>item.riskClass==='W').length,1);
  for(const item of templates)for(const factor of Object.values(item.money))assert.ok(factor>=.75&&factor<=1.25,`${item.id}: ${factor}`);
  assert.deepEqual(orderTemplates('middle-rhine'),[]);
});

test('E: targets lie between what the company does today and what the region can yield; rewards scale with the profit of 30 days',()=>{
  const {state}=firstRound(),orders=state.orders!;
  for(const offer of orders.offers){if(offer.objective.type!=='deliver')continue;assert.ok(offer.objective.quantity>offer.baseline);assert.ok(offer.objective.quantity<=offer.reach*orderRules.reachShare[offer.riskClass]);}
  assert.equal(reachOf(state,'timber',state.towns[0]!.id,120,false),2_400);assert.equal(reachOf(state,'lumber',state.towns[1]!.id,45,true),630+500);
  assert.equal(reachOf(state,'passengers',state.towns[2]!.id,30,false),0,'no traveller reaches a town without rails');
  // A company that earns twice as much is offered twice the money for the same work.
  const base=rewardBase(state),rich=structuredClone(state);rich.operations.monthlyAccounts=[{month:0,revenue:base*6,operatingCost:0,capitalCost:0},{month:1,revenue:base*6,operatingCost:0,capitalCost:0}];
  assert.equal(rewardBase(rich),base*6);rich.orders!.offered={};const again=drawRound(rich,1),plain=drawRound({...state,orders:{...orders,offered:{}}},1);
  const paired=again.map(offer=>[offer,plain.find(item=>item.templateId===offer.templateId)] as const).filter(([offer,match])=>match&&offer.objective.type==='deliver');assert.ok(paired.length>0);
  for(const [offer,match] of paired)assert.ok(Math.abs(offer.reward-match!.reward*6)<=60_000,`${offer.templateId}: ${offer.reward} against ${match!.reward}`);
  // The class table: deposit and reward as fractions of that profit, frozen in the offer.
  const solid=plain.find(offer=>offer.riskClass==='B'&&offer.objective.type==='deliver');if(solid){const template=orderTemplate(state.campaignId,solid.templateId)!;assert.ok(Math.abs(solid.reward-base*riskClasses.B.reward*template.money.reward)<=5_000);assert.ok(Math.abs(solid.deposit-base*riskClasses.B.deposit*template.money.deposit)<=5_000);}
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

test('E: the exposure limit is 35 % of the liquid means on Rolling Line and 20 % on Level Line, where only the deposit can be lost',()=>{
  const {state}=firstRound();
  assert.equal(liquidMeans(state),state.company.cash+creditLineLimit(state));assert.equal(exposureLimit(state),Math.floor(liquidMeans(state)*.35));
  assert.equal(exposureLimit({...state,career:{...state.career!,difficulty:'level'}}),Math.floor(liquidMeans(state)*.2));assert.equal(difficultyLevels.rolling.exposureLimit,.35);assert.equal(difficultyLevels.level.exposureLimit,.2);
  // Money borrowed in the last 30 days is no cushion.
  const borrowed=structuredClone(state);borrowed.company.bank.loans.push({id:'loan:999999',kind:'project',principal:50_000_000,balance:50_000_000,interestDue:0,arrears:0,rateBp:600,termMonths:36,instalment:1_500_000,startTick:borrowed.tick-1200,firstDueMonth:3,monthsPaid:0,missedInRow:0,rescue:false,stationIds:[]});
  assert.equal(liquidMeans(borrowed),liquidMeans(state)-50_000_000);borrowed.company.bank.loans[0]!.startTick=0;atDay(borrowed,100);assert.equal(liquidMeans(borrowed),borrowed.company.cash+creditLineLimit(borrowed));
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
