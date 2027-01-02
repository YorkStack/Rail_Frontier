/** Fix round three: what the third pair of blind players ran into (playtest/blind3, players E and F). */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {trackClasses} from '../src/content/track-classes.js';
import {languages} from '../src/i18n/index.js';
import {fitToGround} from '../src/rail/draft-ground.js';
import {adviceKey,fitVerdict,FIT_WORTH_SAVING,FIT_WORTH_SHARE} from '../src/ui/draw-aid.js';
import {defaultOption} from '../src/ui/sketch-plan.js';
import {tyneByHand} from './blind3-fixture.js';

const both=[languages.en,languages.de];
const hasKeys=(keys:readonly string[])=>{for(const pack of both)for(const key of keys)assert.ok(Object.hasOwn(pack.messages,key),`${pack.code}: ${key}`);};

test('1: "adapt to the ground" names the planner\'s own price, the build charges exactly that, and a dearer adapted line is not offered',()=>{
  const world=tyneByHand(),coal=world.works('coal-mine'),steel=world.works('steelworks'),local=trackClasses.local.constraints;
  const a=world.stationNear(coal.position,steel.position),b=world.stationAt({x:steel.position.x-200,z:steel.position.z-1250},coal.position);
  const from=world.portFacing(a,steel.position),to=world.portFacing(b,coal.position),host=world.planHost(),start=host.outward(from)!,end=host.outward(to)!;
  const adapted=(middle:{x:number;z:number})=>{
    const drawn=[from,world.ground(middle.x,middle.z),to],draft=world.plan(drawn),fit=fitToGround({points:drawn,terrain:world.terrain,maxGrade:local.maxGrade,minRadiusM:local.minRadiusM,startDirection:start,endDirection:{x:-end.x,z:-end.z}});
    assert.ok(draft&&fit);const quoted=world.plan(fit.points,fit.drivable);assert.ok(quoted);
    return {draft,fit,quoted,verdict:fitVerdict(draft.chosen.cost,quoted.chosen.cost)};
  };
  // Player E's second case (shot 077): the forecast of the ground called the adapted line cheap, the planner prices it above the draft.
  const dear=adapted({x:22_500,z:13_500});
  assert.ok(dear.fit.after.cost<=dear.fit.before.cost*FIT_WORTH_SHARE,'the forecast still finds the adapted line worth a look');
  assert.ok(dear.fit.before.cost>dear.draft.chosen.cost*3,'the forecast of a three-point drawing is far above what the planner makes of it: it cannot be the figure shown');
  assert.ok(dear.quoted.chosen.cost>dear.draft.chosen.cost,'the planner prices the adapted line above the draft here');
  assert.equal(dear.verdict,'dearer');
  assert.equal(adviceKey(3,1,'dearer'),'route.why.fit-dearer');assert.equal(adviceKey(3,2,'dearer'),'route.why.fit-dearer');
  // Where the adapted line is cheaper, its price is the planner's, and building it costs that and nothing else.
  const cheap=adapted({x:21_000,z:13_500});
  assert.ok(cheap.quoted.chosen.cost<cheap.draft.chosen.cost);assert.notEqual(cheap.verdict,'dearer');
  assert.equal(cheap.quoted.chosen,defaultOption(cheap.quoted.alternatives),'the price named is that of the option the planner shows first');
  const before=world.snapshot().company.cash,built=world.build(cheap.quoted.chosen);assert.ok(built.ok,JSON.stringify(built));
  assert.equal(before-world.snapshot().company.cash,cheap.quoted.chosen.cost,'charged what was named');
});
test('1: the adapted line is the highlighted choice only when it saves a fifth and a real sum; without a button the advice does not point at one',()=>{
  assert.equal(fitVerdict(4_269_210_00,3_090_751_00),'offer');assert.equal(fitVerdict(669_085_00,696_000_00),'dearer');assert.equal(fitVerdict(1_000_000_00,1_000_000_00),'dearer');
  assert.equal(fitVerdict(1_000_000_00,900_000_00),'cheaper');assert.equal(fitVerdict(FIT_WORTH_SAVING,1),'cheaper','a fifth off a trifle is no highlight');
  assert.equal(adviceKey(5,1),'route.why.more-points.fit');assert.equal(adviceKey(5,1,'none'),'route.why.more-points');assert.equal(adviceKey(12,1,'none'),'route.why.move-points');
  assert.equal(adviceKey(9,2),'route.why.again');assert.equal(adviceKey(9,2,'none'),'route.why.again.plain');
  hasKeys(['route.why.fit-dearer','route.why.again.plain','route.why.more-points','route.why.move-points','draw.fit.offer']);
  for(const pack of both){assert.doesNotMatch(pack.messages['draw.fit.offer']!,/grob|roughly/);assert.match(pack.messages['draw.fit.offer']!,/\{after\}/);assert.doesNotMatch(pack.messages['route.why.again.plain']!,/anpassen|Adapt/);}
});
