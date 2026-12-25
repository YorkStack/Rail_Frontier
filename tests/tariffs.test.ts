import test from 'node:test';
import assert from 'node:assert/strict';
import {tariffs,unitFare} from '../src/content/tariffs.js';

test('fares are whole minor units, reward distance and share one freight tariff',()=>{
  assert.equal(unitFare('passengers',2_929),2_000+2_343);assert.equal(unitFare('mail',2_929),1_000+1_172);
  for(const kind of ['timber','lumber','coal','ore','steel','oil'] as const)assert.equal(unitFare(kind,2_929),3_000+1_172);
  assert.equal(unitFare('passengers',0),tariffs.passengers.basePerUnit);
  for(const kind of ['passengers','mail','timber'] as const)assert.ok(unitFare(kind,7_800)>unitFare(kind,3_000));
});
