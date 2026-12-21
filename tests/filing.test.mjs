import test from 'node:test';
import assert from 'node:assert/strict';
import {atFiling,estimateTrail,exampleDate,trailCSV,canFoldCopy,pairScale} from '../web/filing-model.mjs';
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

test('Excluding the filing day drops all copies saved that day',()=>{
  const revision=entry(b.date,b.issued,'6 weeks');
  const rows=[a,b,revision,c];
  assert.equal(atFiling(rows,b.date,today).then,revision);
  assert.equal(atFiling(rows,b.date,today,true).then,a);
  assert.equal(atFiling(rows,a.date,today,true).state,'before');
  assert.equal(atFiling(rows,'2026-11-27',today,true).then,revision);
});

test('Reject backward editions, mismatched durations and shuffled UTC captures',()=>{
  const late={...b, observed:b.date+'T12:15:00Z'};
  const early={...b, observed:b.date+'T12:05:00Z'};
  assert.equal(compare(b.date,[a,early,late,c]).then,late);
  for(const rows of [
    [b,a,c],[a,{...b,issued:'2026-11-17'},c],[a,{...b,day:5},c],
    [a,late,early,c],[a,early,early,c],[{...a,observed:b.date+'T12:00:00Z'},b,c],
    [a,{...b,observed:b.date+'T25:00:00Z'},c]
  ]) assert.equal(compare(b.date,rows).state,'invalid-history');
});

test('Count comparable changes and separate reissues, gaps and missing dates',()=>{
  const gap=entry('2027-01-08','2027-01-07','6 weeks');
  const revised=entry('2027-01-09',gap.issued,'7 weeks');
  const unavailable=entry('2027-01-10','2027-01-09','No processing time available');
  const undated=entry('2027-01-11','Unavailable','12 weeks');
  const resumed=entry('2027-01-12','2027-01-11','21 days');
  const same=entry('2027-01-13','2027-01-12','3 weeks');
  const repeat=entry('2027-01-14',same.issued,'3 weeks');
  const rows=[a,b,c,gap,revised,unavailable,undated,resumed,same,repeat];
  const result=estimateTrail(rows,b);
  assert.deepEqual(result.entries.map(r=>r.kind),
    ['start','changed','gap','revision','missing','undated','resumed','steady','repeat']);
  assert.deepEqual(result.entries.filter(r=>r.difference).map(r=>r.difference),['1 day longer','1 week longer']);
  assert.equal(result.changes,2);
  assert.equal(result.missing,2);
  assert.equal(result.gaps,1);
  assert.equal(result.peak,49);
  assert.throws(()=>estimateTrail(rows,{}));
});

test('CSV retains source fields and escapes quotes and spreadsheet expressions',()=>{
  const row={...a,observed:a.date+'T11:11:00Z',source:'https://example.org/"test",x',hash:'f'.repeat(64)};
  const result=trailCSV([{row},{row:{...row,issued:'Unavailable',label:'=malformed'}}],'study','IN');
  assert.ok(result.includes('"study","IN","2026-11-18","2026-11-19T11:11:00Z","31 days","https://example.org/""test"",x"'));
  assert.ok(result.includes('"IN","","2026-11-19T11:11:00Z","\'=malformed"'));
  assert.equal(result.split('\r\n').length,4);
});

test('An example date stays between nearby available copies',()=>{
  assert.equal(exampleDate([a,b,c],today),'2026-11-20');
  assert.equal(exampleDate([{...a,issued:'Unavailable'},b,c],today),'2026-11-27');
  assert.equal(exampleDate([a,b,c],a.date),'');
  assert.equal(exampleDate([a,{...c,date:'2027-01-01'}],today),'');
  assert.equal(exampleDate([a,b,{...c,day:null}],today),'');
  assert.equal(exampleDate([],today),'');
});

test('A compact trail keeps endpoints, gaps, changes and unavailable dates',()=>{
  const steady=entry('2026-11-24','2026-11-23','31 days');
  const repeat=entry('2026-11-25',steady.issued,steady.label);
  const gap=entry('2027-01-25','2027-01-24','5 weeks');
  const missing=entry('2027-01-26','2027-01-25','No value');
  const last=entry('2027-01-28','2027-01-27','5 weeks');
  const {entries}=estimateTrail([a,steady,repeat,b,gap,missing,{...last,date:'2027-01-27'},last],a);
  assert.deepEqual(entries.filter((_,i)=>!canFoldCopy(entries,i)).map(r=>r.kind),
    ['start','changed','gap','missing','resumed','repeat']);
  assert.equal(entries.length,8);
  assert.equal(entries[3].difference,'4 days longer');
});

test('Bar lengths compare durations in common units and exclude unavailable pairs',()=>{
  assert.deepEqual(pairScale(compare(a.date,[a,b])),[100*31/35,100]);
  assert.deepEqual(pairScale(compare(a.date,[a,entry(b.date,a.issued,'31 days')])),[100,100]);
  assert.equal(pairScale(compare(b.date,[a,b])),null);
  assert.equal(pairScale(compare(a.date,[a,{...b,issued:'Unavailable'}])),null);
  assert.equal(pairScale(compare('')),null);
});
