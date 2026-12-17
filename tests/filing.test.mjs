import test from 'node:test';
import assert from 'node:assert/strict';
import {atFiling} from '../web/filing-model.mjs';
import {days} from '../web/model.mjs';

const today='2026-12-17';
const entry=(date,issued,label)=>({date,issued,label,day:days(label)});
const a=entry('2026-11-19','2026-11-18','31 days');
const b=entry('2026-11-26','2026-11-25','5 weeks');
const c=entry('2026-12-10','2026-12-09','36 days');
const compare=(day,rows=[a,b,c])=>atFiling(rows,day,today);

test('The last saved copy on the filing day wins without looking ahead',()=>{
  assert.equal(compare('2026-11-18').state,'before');
  assert.equal(compare('2026-11-19').age,0);
  const result=compare('2026-11-25');
  assert.equal(result.then,a);
  assert.equal(result.age,6);
  assert.equal(result.editionAge,7);
  assert.equal(result.difference,'5 days longer');
  assert.equal(compare('2026-11-26').then,b);
  assert.equal(compare('2026-11-26').difference,'1 day longer');
  assert.equal(compare('2026-12-10').state,'same');
});

test('A later correction is labelled and cannot rewrite the earlier estimate',()=>{
  const revision=entry('2026-11-20',a.issued,'28 days');
  const result=compare('2026-11-19',[a,revision]);
  assert.equal(result.state,'revision');
  assert.equal(result.difference,'3 days shorter');
  assert.equal(compare('2026-11-20',[a,revision,c]).then,revision);
  assert.equal(compare('2026-11-26',[a,b,{...b,label:'4 weeks',day:28},c]).then.day,28);
});

test('Withdrawn, missing or undated estimates are never replaced with an older number',()=>{
  for (const row of [{...b,day:null,label:'No processing time available'},{...b,day:null,label:'No row in this capture'},{...b,issued:'Unavailable'}]) {
    assert.equal(compare(b.date,[a,row,c]).state,'unavailable');
    assert.equal(compare(a.date,[a,row]).difference,undefined);
  }
  assert.equal(compare(b.date,[a,{...b,issued:'2026-12-01'},c]).state,'invalid-history');
});

test('Dates are strict calendar values, independent of daylight saving time',()=>{
  assert.equal(compare('').state,'empty');
  for (const bad of ['2026-02-29','2026-12-18','not a date','0000-02-01']) assert.equal(compare(bad).state,'invalid');
  assert.equal(compare('2024-03-11',[entry('2024-03-09','2024-03-08','1 week'),c]).age,2);
});
