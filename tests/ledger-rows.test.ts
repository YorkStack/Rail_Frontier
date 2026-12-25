import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ledgerRows} from '../src/ui/ledger-rows.js';
import type {Transaction} from '../src/domain/model.js';

const entry=(tick:number,category:Transaction['category'],amount:number,description='x'):Transaction=>({id:`transaction:${tick}` as Transaction['id'],tick,category,amount,entityId:'train:1',description});

test('running costs are summed per day and rows that would show zero are omitted',()=>{
  const ledger=[entry(0,'construction',-2500000,'Station construction'),...Array.from({length:40},(_,i)=>entry(1200+i,'maintenance',-4)),entry(1300,'passenger',118800),entry(2400,'maintenance',-3)];
  assert.deepEqual(ledgerRows(ledger),[
    {day:2,category:'passenger',title:'Passenger fares',amount:118800},
    {day:2,category:'maintenance',title:'Running costs',amount:-160},
    {day:1,category:'construction',title:'Station construction',amount:-2500000}
  ]);
});
test('a daily sum is complete even when it reaches back beyond the row limit',()=>{
  const ledger=[entry(10,'maintenance',-100),...Array.from({length:6},(_,i)=>entry(20+i,'construction',-1000,'Track construction')),entry(40,'maintenance',-100)];
  const rows=ledgerRows(ledger);assert.equal(rows.length,5);assert.equal(rows[0]!.amount,-200);
});
