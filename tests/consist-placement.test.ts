import test from 'node:test';
import assert from 'node:assert/strict';
import {consistCentre,vehicleOffsets} from '../src/rendering/consist-placement.js';

test('vehicles keep their full length and never overlap',()=>{
  const lengths=[13.8,17.5,17.5],offsets=vehicleOffsets(lengths);
  assert.equal(offsets.length,3);
  for(let index=1;index<offsets.length;index++)assert.ok(Math.abs(offsets[index-1]!-offsets[index]!-(lengths[index-1]!/2+lengths[index]!/2+.6))<1e-9);
  assert.ok(Math.abs(offsets[0]!+lengths[0]!/2-(offsets[2]!-lengths[2]!/2)-(13.8+17.5+17.5+1.2))<1e-9);
  assert.ok(Math.abs(offsets[0]!+lengths[0]!/2+(offsets[2]!-lengths[2]!/2))<1e-9,'consist is centred');
});

test('a train standing at a platform centre straddles the stop point',()=>{
  // Path starts at the stop node; 45 m of platform track continue behind it.
  assert.equal(consistCentre(0,3000,50,45,45),0);
  // Arriving at the far station: same picture at the end of the path.
  assert.equal(consistCentre(3000,3000,50,45,45),3000);
});

test('at a railhead the consist stays on the rails at full length',()=>{
  assert.equal(consistCentre(0,3000,50,0,0),25);
  assert.equal(consistCentre(3000,3000,50,0,0),2975);
  // A short stub is used as far as it reaches.
  assert.equal(consistCentre(0,3000,50,10,0),15);
});

test('the shift fades out continuously while the train pulls away',()=>{
  let previous=consistCentre(0,3000,50,0,0);
  for(let origin=1;origin<=60;origin++){const centre=consistCentre(origin,3000,50,0,0);assert.ok(centre>=previous&&centre-previous<=1+1e-9);previous=centre;}
  assert.equal(consistCentre(60,3000,50,0,0),60);
  assert.equal(consistCentre(1500,3000,50,0,0),1500);
});
