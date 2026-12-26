import {test} from 'node:test';
import assert from 'node:assert/strict';
import {languages} from '../src/i18n/index.js';
import {bankNotices,type BankSnapshot} from '../src/ui/bank-notices.js';

const loan=(over:Partial<BankSnapshot['loans'][number]>={})=>({id:'loan:9' as const,missedInRow:0,rescue:false,monthsPaid:0,owed:30_000_000,arrears:0,instalment:912_700,...over});
const snap=(loans:BankSnapshot['loans'],repaid=0):BankSnapshot=>({loans,repaid,penaltyAt:2});

test('the bank speaks once per stage: paid, missed, penalty, rescue plan, caught up, repaid',()=>{
  assert.deepEqual(bankNotices(snap([loan()]),snap([loan()])),[]);
  assert.deepEqual(bankNotices(snap([]),snap([loan()])),[],'a new loan has its own message');
  assert.deepEqual(bankNotices(snap([loan()]),snap([loan({monthsPaid:1,owed:29_237_300})])),[{kind:'paid',amount:912_700,rest:29_237_300}]);
  assert.deepEqual(bankNotices(snap([loan()]),snap([loan({missedInRow:1,arrears:912_700,owed:30_150_000})])),[{kind:'missed',amount:912_700,rest:30_150_000}]);
  assert.deepEqual(bankNotices(snap([loan({missedInRow:1})]),snap([loan({missedInRow:2,arrears:1_825_400})])).map(item=>item.kind),['penalty']);
  assert.deepEqual(bankNotices(snap([loan({missedInRow:2})]),snap([loan({missedInRow:3,rescue:true,arrears:2_738_100})])).map(item=>item.kind),['rescue']);
  assert.deepEqual(bankNotices(snap([loan({missedInRow:3,rescue:true})]),snap([loan({missedInRow:3,rescue:true,owed:29_000_000})])),[],'a rescue month is quiet');
  assert.deepEqual(bankNotices(snap([loan({missedInRow:3,rescue:true})]),snap([loan()])).map(item=>item.kind),['recovered']);
  assert.deepEqual(bankNotices(snap([loan({owed:500_000})]),snap([],1)),[{kind:'repaid',amount:500_000,rest:0}]);
  // Two loans paid on the same day are one message; bad news comes last so it is the one that stays.
  const two=bankNotices(snap([loan(),loan({id:'loan:10'}),loan({id:'loan:11'})]),snap([loan({monthsPaid:1}),loan({id:'loan:10',monthsPaid:1}),loan({id:'loan:11',missedInRow:1,arrears:5})]));
  assert.deepEqual(two.map(item=>[item.kind,item.amount]),[['paid',1_825_400],['missed',5]]);
  for(const kind of ['paid','missed','penalty','rescue','recovered','repaid'])for(const pack of Object.values(languages))assert.ok(Object.hasOwn(pack.messages,`bank.notice.${kind}`),`${pack.code}: ${kind}`);
});
