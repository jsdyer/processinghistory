import assert from 'node:assert/strict';
import test from 'node:test';
import {costs} from '../web/fee-model.mjs';

test('employer offers and permit filings qualify independently',()=>{
  const ten=costs(10,true,false);
  assert.equal(ten.lmia,10000);
  assert.equal(ten.standard,2300);
  assert.equal(ten.employer,690);
  assert.equal(ten.applicants,1550);
  assert.equal(costs(10,false,true).employer,2300);
  assert.equal(costs(10,false,true).applicants,465);
});
test('minimum group size and invalid counts',()=>{
  assert.equal(costs(2,true,true).cappedApplication,false);
  assert.equal(costs(3,true,true).cappedApplication,true);
  assert.equal(costs(4,true,true).employer,690);
  for(const n of [0,1.1,10001,NaN]) assert.equal(costs(n,true,true),null);
});
