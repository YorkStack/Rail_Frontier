import {test} from 'node:test';
import assert from 'node:assert/strict';

import type {GameState,Id} from '../src/domain/model.js';
import {setLanguage,translateSource} from '../src/i18n/index.js';
import {advise} from '../src/simulation/advisor.js';
import {opportunityText} from '../src/ui/bank-advisor-text.js';
import {carSummary} from '../src/ui/cargo-summary.js';
import {industryStatus} from '../src/ui/industry-status.js';
import {assignHint,lineForTrain} from '../src/ui/line-choice.js';
import {freightServicePlan,quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {slotFacts,slotTitle} from '../src/ui/save-rows.js';
import {runDays} from './bank-fixture.js';
import {builtOpening} from './net-fixture.js';
import {extendTo} from './siding-fixture.js';

const german=<T>(work:()=>T):T=>{setLanguage('de');try{return work();}finally{setLanguage('en');}};

test('the save list speaks the player\'s language and says region, game date and cash',()=>german(()=>{
  assert.equal(slotTitle('Autosave'),'Automatisch gespeichert');assert.equal(slotTitle('Tyne & Wear Coast company'),'Gesellschaft Tyne- und Wear-Küste');assert.equal(slotTitle('Northern Line · Day 12'),'Nordbahn · Tag 12');assert.equal(slotTitle('Meine Bahn'),'Meine Bahn');
  const facts=slotFacts({campaignId:'tyne-wear-coast',tick:387*1200,startingYear:1900,daysPerYear:360,cash:700_000_000}).replace(/\s/g,' ');assert.equal(facts,'Tyne- und Wear-Küste · Tag 28 · 1901 · 7.000.000 £');
}));

test('ledger entries and refusals a player can meet are translated',()=>german(()=>{
  for(const text of ['Level crossing','Train extension','Train purchase','Goods shed','Second platform track','Passing loop construction','Route leg is disconnected','Prussian G 3','This wagon is already on order'])assert.notEqual(translateSource(text),text,text);
}));

test('a works that waits for everything does not list its goods twice; a mixed train names both kinds of cars',()=>german(()=>{
  const mill={id:'industry:1' as const,definitionId:'sawmill',position:{x:0,y:0,z:0},inventory:{}};
  assert.equal(industryStatus(mill,0).line,'Wartet auf 10 t Holz → 7 t Bretter');assert.equal(industryStatus({...mill,inventory:{timber:4}},0).line,'Wartet auf 6 t Holz · 10 t Holz → 7 t Bretter');
  assert.equal(carSummary([...Array<string>(5).fill('fjord-passenger-coach'),'fjord-freight-wagon']),'5 Reisewagen · 1 Güterwagen');assert.equal(carSummary(['fjord-freight-wagon']),'1 Güterwagen');
}));

test('the office offers the existing line and says why another one does not work; a waiting train is mentioned by the adviser',()=>{
  const world=builtOpening(),started=world.startTrain(),granli=world.snapshot().stations.find(station=>station.townId==='town:3')!.id,sundvik=world.snapshot().stations.find(station=>station.townId==='town:2')!.id;
  const bought=world.dispatch({type:'purchaseTrain',locomotiveId:'nord-2-6-0',vehicleIds:['fjord-freight-wagon'],stationId:granli});assert.ok(bought.ok);const id=bought.createdIds[0] as Id<'train'>,train=()=>world.snapshot().trains.find(item=>item.id===id)!;
  assert.equal(lineForTrain(world.snapshot(),train()),started.routeId);assert.equal(lineForTrain(world.snapshot(),train(),[granli,sundvik]),started.routeId);assert.equal(assignHint(world.snapshot(),id,started.routeId),null);
  assert.equal(assignHint(world.snapshot(),null,started.routeId)!.key,'office.assign.no-train');assert.equal(assignHint(world.snapshot(),id,null)!.key,'office.assign.no-line');assert.equal(assignHint(world.snapshot(),started.trainId,started.routeId)!.key,'office.assign.same-line');
  const tip=advise(world.snapshot(),world.game.terrain)[0]!;assert.deepEqual([tip.kind,tip.action],['idle-train',{type:'assign-train',trainId:id}]);
  german(()=>assert.match(opportunityText(tip,amount=>`${amount/100} NOK`,{per:'im Monat',term:String}),/^Zug \d+ steht in Granli ohne Linie\. Er kostet .+ im Monat und verdient nichts\.$/));
  const fjellhavn=extendTo(world,2),far=world.dispatch({type:'createRoute',stops:[sundvik,fjellhavn],mode:'shuttle'});assert.ok(far.ok);assert.deepEqual(assignHint(world.snapshot(),id,far.createdIds[0]!),{key:'office.assign.not-at-stop',stationId:granli});
  assert.equal(world.dispatch({type:'assignRoute',trainId:id,routeId:started.routeId}).ok,true);assert.ok(!advise(world.snapshot(),world.game.terrain).some(item=>item.kind==='idle-train'));
  // The new line needs a train: the neighbour is offered, not the town behind it.
  const plan=quickServicePlan(world.snapshot()) as QuickServiceOffer;assert.deepEqual([plan.from,plan.to].sort(),[granli,fjellhavn].sort());assert.equal(advise(world.snapshot(),world.game.terrain).find(item=>item.kind==='run-line')?.id,`run-line:${granli}:${fjellhavn}`);
});

test('timber for a sawmill that stands still: the adviser names the forest, and one click buys and starts the freight train',()=>{
  const world=builtOpening();world.startTrain();const state=runDays(structuredClone(world.snapshot()) as GameState,60),development=state.operations.townDevelopment['town:3']!;
  if(!development.sites.length)development.sites=[{ordinal:900,slot:20,stage:0,quarterDays:0,supplied:false,year:1900,replaces:false}];development.materialStock=0;
  const tip=advise(state,world.game.terrain,20).find(item=>item.kind==='supply-town');assert.ok(tip);assert.equal(tip.reason.params.supplier,'forest');assert.ok(tip.action.type==='extend-train'||tip.action.type==='buy-train');
  german(()=>assert.match(opportunityText(tip,String,{per:'im Monat',term:String}),/steht still, weil Holz fehlt/));
  const granli=world.snapshot().stations.find(station=>station.townId==='town:3')!.id,sundvik=world.snapshot().stations.find(station=>station.townId==='town:2')!.id,offer=freightServicePlan(world.snapshot(),granli,sundvik,'fjord-freight-wagon')!;
  assert.equal(offer.kind,'ready');assert.equal(offer.wagonCount,2);assert.equal(offer.routeId,world.snapshot().routes[0]!.id,'the existing line is used');
  const result=runQuickService(offer,world.dispatch);assert.equal(result.ok,true,JSON.stringify(result));
});

test('the adviser\'s second train is a ready offer although the line is served; one wagon is advised once',()=>{
  const world=builtOpening();world.startTrain();const state=world.snapshot(),pair=state.stations.map(station=>station.id);
  assert.equal(quickServicePlan(state,pair).kind,'served');const offer=quickServicePlan(state,pair,null,pair) as QuickServiceOffer;assert.equal(offer.kind,'ready');assert.equal(offer.routeId,state.routes[0]!.id);assert.equal(offer.trainId,null);
  const wagons=advise(runDays(structuredClone(state) as GameState,60),world.game.terrain,20).flatMap(item=>item.action.type==='extend-train'?[`${item.action.trainId}|${item.action.vehicleId}`]:[]);assert.equal(new Set(wagons).size,wagons.length);
});
