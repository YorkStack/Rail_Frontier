import test from 'node:test';
import assert from 'node:assert/strict';
import {readPresentationPreferences,writePresentationPreferences} from '../src/ui/preferences.js';

test('presentation preferences default to browser language and validate stored scale',()=>{
  assert.deepEqual(readPresentationPreferences(null,'de-NO'),{uiScale:1,language:'de',currency:'regional'});
  const storage={getItem:()=>JSON.stringify({uiScale:1.25,language:'en'}),setItem:()=>{}};
  assert.deepEqual(readPresentationPreferences(storage,'de'),{uiScale:1.25,language:'en',currency:'regional'});
  storage.getItem=()=>JSON.stringify({uiScale:9,language:'fr'});assert.deepEqual(readPresentationPreferences(storage,'en-GB'),{uiScale:1,language:'en',currency:'regional'});
  storage.getItem=()=>JSON.stringify({currency:'euro'});assert.equal(readPresentationPreferences(storage,'en').currency,'euro');
});

test('presentation preferences survive unavailable browser storage',()=>{
  const unavailable={getItem:()=>{throw new Error('blocked');},setItem:()=>{throw new Error('quota');}};
  assert.deepEqual(readPresentationPreferences(unavailable,'en'),{uiScale:1,language:'en',currency:'regional'});assert.equal(writePresentationPreferences(unavailable,{uiScale:1.5,language:'de',currency:'euro'}),false);
});

test('money is shown in the currency of the region or, on request, in euros at fixed game rates',async()=>{
  const {currency,setCurrencyDisplay,setLanguage,setMoneyRegion}=await import('../src/i18n/index.js');
  const plain=(text:string)=>text.replace(/\s/g,' ');
  setLanguage('de');setMoneyRegion('norwegian-fjords',1900);assert.equal(plain(currency(2_500_000)),'25.000 NOK');
  setCurrencyDisplay('euro');assert.equal(plain(currency(2_500_000)),'2.500 €');
  setMoneyRegion('middle-rhine',1900);assert.equal(plain(currency(2_500_000)),'12.500 €');
  setMoneyRegion('tyne-wear-coast',1900);assert.equal(plain(currency(2_500_000)),'31.250 €');
  setCurrencyDisplay('regional');assert.equal(plain(currency(2_500_000)),'25.000 £');setMoneyRegion('middle-rhine',1900);assert.equal(plain(currency(2_500_000)),'25.000 Mark');
  setMoneyRegion('norwegian-fjords',1900);setLanguage('en');
});
