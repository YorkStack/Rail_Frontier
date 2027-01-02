/** What the interface writes on event cards, the strip, the chronicle and the quote: every text exists in both languages,
 * and the figures on the buttons are the figures of the courses. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {forceEvent} from '../src/application/event-probe.js';
import {MEASURE_SHARE} from '../src/application/events.js';
import {EVENT_TYPES} from '../src/domain/events.js';
import type {GameState} from '../src/domain/model.js';
import {currency,languages,setLanguage} from '../src/i18n/index.js';
import {advanceEvents,eventCourses} from '../src/simulation/events.js';
import {runDays} from './bank-fixture.js';
import {builtOpening} from './net-fixture.js';
import {chronicleText,eventCard,eventDate,shortChoice,stripLines,trainConditionLine,weatherLine} from '../src/ui/event-texts.js';
import {hazardOffers} from '../src/ui/route-hazards.js';

const world=builtOpening('norway');world.startTrain();
const base=runDays(structuredClone(world.snapshot()) as GameState,3);
const copy=():GameState=>{const state=structuredClone(base) as GameState;state.operations.events.difficulty='normal';return state;};
const format={money:(amount:number)=>currency(amount),trainLabel:(id:string)=>`Zug ${id.split(':')[1]}`,stationName:(id:string)=>id};
const untranslated=(text:string)=>/\b(event|chronicle|condition|factor|band|weather|hazard|measure|span)\.[a-z-]+(\.[a-z-]+)*/.test(text)||/\{[a-z]+\}/i.test(text);

test('the TEXTS of the events are in both locale files, with the same placeholders',()=>{
  const de=languages.de.messages as Record<string,string>,en=languages.en.messages as Record<string,string>;
  for(const key of Object.keys(en).filter(key=>/^(event\.(tree|snowdrift|flood|grassfire|failed|brokenrail|boiler|exhibition|default|why|show-place)|chronicle\.|condition\.|difficulty\.|works\.|weather\.|hazard\.|measure\.|overhaul\.|renewal\.|upkeep\.|factor\.|band\.|badge\.|span\.)/.test(key))){
    assert.ok(de[key],`German text missing: ${key}`);
    assert.deepEqual([...de[key]!.matchAll(/\{(\w+)\}/g)].map(match=>match[1]).sort(),[...en[key]!.matchAll(/\{(\w+)\}/g)].map(match=>match[1]).sort(),`placeholders differ: ${key}`);
  }
});

for(const language of ['de','en'] as const)test(`${language}: every negative event has a warning card and, once struck, a card or a running line without a raw key`,()=>{
  setLanguage(language);
  for(const type of ['tree','snowdrift','flood','grassfire','failed','brokenrail'] as const){
    const state=copy(),id=forceEvent(state,type,2)!,record=()=>state.operations.events.records.find(item=>item.id===id)!;
    const warning=eventCard(state,record(),format);
    assert.equal(warning.kind,'warning');assert.ok(!untranslated([warning.title,warning.lead,warning.why,warning.defaultLine,warning.prompt,...warning.choices.flatMap(choice=>[choice.label,choice.reason]),...warning.figures.flatMap(figure=>[figure.label,figure.value])].join(' ')),`${type} warning: ${JSON.stringify(warning)}`);
    const courses=eventCourses(state,record());
    // The figure on a button is the figure of its course.
    for(const choice of warning.choices){const course=courses.find(item=>item.id===choice.id)!;if(course.cost>0)assert.ok(choice.label.includes(format.money(course.cost)),`${type}.${choice.id}: ${choice.label}`);}
    assert.equal(stripLines(state,format)[0]!.tone,'warning');
    state.tick+=2*1200;advanceEvents(state);
    const struck=eventCard(state,record(),format),onset=courses.filter(course=>course.stage==='onset');
    assert.equal(struck.decision,onset.length>0,type);assert.equal(struck.choices.length,onset.length,type);
    assert.ok(!untranslated([struck.title,struck.lead,struck.defaultLine,struck.done,...struck.choices.flatMap(choice=>[choice.label,choice.reason]),...stripLines(state,format).map(line=>line.text)].join(' ')),`${type} struck: ${JSON.stringify(struck)}`);
    for(const choice of struck.choices){const course=onset.find(item=>item.id===choice.id)!;assert.equal(choice.disabled,!course.available);if(!course.available)assert.ok(choice.reason);if(course.capital>0)assert.ok(choice.label.includes(format.money(course.capital)));}
    if(struck.decision)assert.ok(struck.defaultLine&&struck.choices.some(choice=>struck.defaultLine!.includes(shortChoice(choice.label))),`${type}: the default is one of the answers`);
    // Left alone, it ends in the chronicle with a title and a sentence.
    for(let day=0;day<90&&state.operations.events.records.some(item=>item.id===id);day++){state.tick+=1200;advanceEvents(state);}
    const entry=state.operations.events.chronicle.find(item=>item.id===id)!,told=chronicleText(entry,format);
    assert.ok(told.title&&told.text&&!untranslated(`${told.title} ${told.text} ${told.extra??''} ${told.date}`),`${type} chronicle: ${JSON.stringify(told)}`);
  }
  setLanguage('en');
});

test('the boiler card lists each engine with three answers, and the exhibition is an announcement without a decision',()=>{
  setLanguage('de');
  const state=copy();forceEvent(state,'boiler');state.tick+=1200;advanceEvents(state);
  const card=eventCard(state,state.operations.events.records.find(item=>item.type==='boiler')!,format);
  assert.equal(card.kind,'duty');assert.equal(card.rows.length,1);assert.deepEqual(card.rows[0]!.choices.map(choice=>choice.id),['overhaul','extend','lay-up']);assert.ok(card.defaultLine?.includes('Verlängerung'));
  assert.ok(!untranslated(JSON.stringify(card)));
  const fair=copy(),id=forceEvent(fair,'exhibition')!,announced=eventCard(fair,fair.operations.events.records.find(item=>item.id===id)!,format);
  assert.equal(announced.kind,'announcement');assert.equal(announced.decision,false);assert.equal(announced.choices.length,0);assert.match(announced.lead,/Gewerbeausstellung/);assert.ok(!untranslated(JSON.stringify(announced)));
  assert.equal(stripLines(fair,format)[0]!.tone,'good');
  setLanguage('en');
});

test('dates, the weather line and the condition line read as sentences',()=>{
  setLanguage('de');const state=copy(),today=Math.floor(state.tick/1200);
  assert.match(eventDate(state,today+1),/morgen/);assert.match(eventDate(state,today+3),/in 3 Tagen/);assert.match(eventDate(state,today),/heute/);
  const weather=weatherLine(state);assert.match(weather.text,/^Wetter: /);assert.match(weather.text,/Morgen /);assert.equal(weather.bars.length,3);assert.ok(!untranslated(weather.text));
  state.operations.trainServices[state.trains[0]!.id]!.condition=.42;
  assert.deepEqual(trainConditionLine(state,state.trains[0]!.id),{band:'poor',percent:42,line:'Schlecht. Betrieb 25 % teurer, Höchsttempo 10 % niedriger, ein Ausfall ist möglich.'});
  setLanguage('en');
});

test('a hazard line of the quote names its length and the price the ledger will charge for the protection',()=>{
  setLanguage('de');const state=copy(),hazards=Object.values(state.operations.wear.hazards),offers=hazardOffers(hazards,state.campaignId,17_500,format.money);
  assert.ok(offers.length>0);
  for(const offer of offers){assert.ok(!untranslated(`${offer.text} ${offer.offer}`),offer.text);assert.ok(offer.offer.includes(format.money(offer.price)));assert.ok(offer.price>=10_000);}
  const forest=offers.find(offer=>offer.kind==='forest');
  if(forest){const exposed=hazards.filter(hazard=>hazard.forestM>0).reduce((sum,hazard)=>sum+hazard.groundM*17_500,0);assert.equal(forest.price,Math.max(10_000,Math.round(exposed*MEASURE_SHARE['felled-strip'])));assert.equal(forest.measure,'felled-strip');}
  void EVENT_TYPES;setLanguage('en');
});
