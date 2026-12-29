import test from 'node:test';
import assert from 'node:assert/strict';
import {createNorwayGameState} from '../src/content/industries.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {stationDefinition} from '../src/content/stations.js';
import {RailFrontierGame} from '../src/application/game.js';
import {surveyStationSite} from '../src/rail/station-layout.js';
import {createFirstRailwayLearning,nextLessonTown,strayLessonStations,tutorialPrompt} from '../src/ui/tutorial.js';
import {firstRideCard,ghostServesTown,lessonStationDegrees,type FirstRideContext} from '../src/ui/first-ride.js';
import {languages} from '../src/i18n/index.js';

const context=(patch:Partial<FirstRideContext>={}):FirstRideContext=>({tool:null,ghost:null,ghostRadiusM:900,draftComplete:false,speed:0,...patch});
function guidedGame(){
  const state=createNorwayGameState();state.learning=createFirstRailwayLearning(state);
  const game=new RailFrontierGame(state,campaignContentRegistry.resolve(state).worldGenerator.generate(state.world),{initialSpeed:0}),definition=stationDefinition('rural-halt')!;
  const place=(position:{x:number;z:number},degrees:number)=>{const orientationRad=degrees*Math.PI/180,site=surveyStationSite(game.terrain,position,orientationRad,definition.platformLengthM),now=game.snapshot();return game.dispatch({sequence:now.operations.lastCommandSequence+1,command:{type:'placeStation',position,orientationRad,classId:definition.id,expectedRevision:now.railway.revision,quotedCost:definition.purchaseCost+site.earthworkCost}});};
  const card=(patch:Partial<FirstRideContext>={})=>firstRideCard(game.snapshot(),tutorialPrompt(game.snapshot())!,context(patch));
  return {game,place,card};
}

test('guided stations are turned toward the other lesson town',()=>{
  const state=createNorwayGameState(),[sundvik,granli]=state.towns;
  assert.equal(lessonStationDegrees(state,sundvik!.id),55);assert.equal(lessonStationDegrees(state,granli!.id),55);assert.equal(lessonStationDegrees(state,'town:999'),null);
});

test('only stations that serve Sundvik and Granli advance the ride, and a stray station is recoverable',()=>{
  const {game,place,card}=guidedGame(),[sundvik,granli]=game.snapshot().towns;
  assert.equal(card().titleKey,'ride.station-one.title');assert.equal(card().actionKey,'ride.action.station');assert.equal(card().compact,false);
  // A station far from every lesson town is built and paid for, but the lesson does not count it.
  const far={x:(sundvik!.position.x+granli!.position.x)/2,z:(sundvik!.position.z+granli!.position.z)/2};
  assert.ok(!ghostServesTown(far,sundvik!,900)&&!ghostServesTown(far,granli!,900));
  const stray=place(far,55);assert.equal(stray.ok,true,JSON.stringify(stray));
  assert.equal(game.snapshot().stations.length,1);assert.deepEqual(game.snapshot().learning!.bound.stationIds,[]);assert.equal(tutorialPrompt(game.snapshot())!.stage,'station-one');
  assert.equal(strayLessonStations(game.snapshot()).length,1);assert.equal(card().textKey,'ride.station.stray');assert.equal(card().actionKey,'ride.action.station');
  // With the tool open on a bad spot the card offers the reset instead of a second gold button.
  const off=card({tool:'station',ghost:far});assert.equal(off.textKey,'ride.station.far');assert.equal(off.actionKey,null);assert.deepEqual(off.recovery,{key:'ride.station.reset',townId:sundvik!.id});assert.equal(off.compact,true);
  const good=card({tool:'station',ghost:{x:sundvik!.position.x,z:sundvik!.position.z}});assert.equal(good.textKey,'ride.station.open');assert.equal(good.recovery,null);assert.equal(good.params.town,'Sundvik');
  assert.equal(place(sundvik!.position,55).ok,true);assert.equal(tutorialPrompt(game.snapshot())!.stage,'station-two');assert.equal(nextLessonTown(game.snapshot()),granli!.id);
  // A second station in the town that is already served does not count either.
  const again=place({x:sundvik!.position.x+260,z:sundvik!.position.z+180},55);
  if(again.ok){assert.equal(game.snapshot().learning!.bound.stationIds.length,1);assert.equal(tutorialPrompt(game.snapshot())!.stage,'station-two');}
  assert.equal(card().params.town,'Granli');
  assert.equal(place(granli!.position,55).ok,true);assert.equal(game.snapshot().learning!.bound.stationIds.length,2);
  assert.equal(card().titleKey,'ride.track-planned.title');assert.equal(card().textKey,'ride.track.closed');
  const planning=card({tool:'track'});assert.equal(planning.textKey,'ride.track.open');assert.equal(planning.compact,true);assert.equal(planning.actionKey,null);
  assert.equal(card({tool:'track',draftComplete:true}).textKey,'ride.track.drawn');
  // Another tool does not hide the card's own button: the player is never left without a next step.
  const elsewhere=card({tool:'office'});assert.equal(elsewhere.compact,false);assert.equal(elsewhere.actionKey,'ride.action.track');
});

test('every stage of the ride has a title, a text and a button in both languages',()=>{
  const state=createNorwayGameState();state.learning=createFirstRailwayLearning(state);
  const stages=['station-one','station-two','track-planned','track-built','train-bought','service-started','first-revenue'] as const;
  for(const [index,stage] of stages.entries()) {
    state.learning.completedStages=stages.slice(0,index) as never;
    const prompt=tutorialPrompt(state)!;assert.equal(prompt.stage,stage);assert.equal(prompt.step,[1,2,3,4,5,5,6][index],'buying the train and sending it off is one click, so it is one step');assert.equal(prompt.total,6);
    for(const tool of [null,'station','track','office'] as const)for(const speed of [0,2]) {
      const card=firstRideCard(state,prompt,context({tool,speed}));
      for(const key of [card.titleKey,card.textKey,card.actionKey].filter((key):key is string=>key!==null))for(const pack of Object.values(languages))assert.ok(Object.hasOwn(pack.messages,key),`${pack.code}: ${key}`);
      assert.equal(card.actionKey===null,card.compact);
    }
  }
});
