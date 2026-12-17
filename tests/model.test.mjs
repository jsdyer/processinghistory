import test from 'node:test';import assert from 'node:assert/strict';import {days,observations,chartWindow,readable} from '../web/model.mjs';
test('discrete source units and absent values',()=>{assert.equal(days('3 weeks'),21);assert.equal(days('1 day'),1);assert.equal(days('No processing time available'),null);assert.equal(days(null),null);});
test('preserves missing country row rather than zero',()=>{assert.equal(observations([null],[{issued:{},observed:'2021-01-20T00:00:00Z',evidence:'source'}],'work')[0].label,'No row in this capture');});

import {editionStats,difference,illustration} from '../web/model.mjs';
const row=(issued,label)=>({issued,label,day:days(label)});
test('latest correction, withdrawal, ties and gaps remain distinct',()=>{
  const rows=[row('2025-10-01','100 days'),row('2025-10-01','No estimate'),
    row('2025-10-02','1 WEEK'),row('2025-11-04','7 days'),row('2025-12-02','3 weeks')];
  const s=editionStats(rows);
  assert.equal(s.usable.length,3);
  assert.equal(s.low,rows[3]);
  assert.equal(s.high,rows[4]);
  assert.equal(s.month,rows[3]);
  assert.equal(difference(s.current,s.month),'The latest estimate is 14 days longer.');
  assert.equal(difference(s.current,rows[2]),'The latest estimate is 2 weeks longer.');
  assert.equal(editionStats([rows[2],rows[4]]).month,undefined);
  for(const incomplete of [row('Unavailable','2 days'),row('2025-12-04',null)]) {
    const missing=editionStats([...rows,incomplete]);
    assert.equal(missing.current,null);
    assert.deepEqual(missing.prior,[]);
  }
});
test('slower last ten move the average without moving decision 80',()=>{
  assert.equal(illustration(50).mean,27.5);
  assert.equal(illustration(200).mean,42.5);
  assert.equal(illustration(200).threshold,40);
  assert.throws(()=>illustration(49));
});

test('time windows count calendar days ending on the last capture, including gaps',()=>{
  const data=['2026-09-11','2026-09-12','2026-12-10'].map(date=>({date,issued:'2026-09-01'}));
  assert.deepEqual(chartWindow(data,90),data.slice(1));
  assert.deepEqual(chartWindow(data,0),data);
  assert.equal(readable('2026-12-09'),'Dec 9, 2026');
  assert.equal(readable('Unavailable'),'Undated');
});

test('missing estimate links only to the last dated figure still supported by its edition',()=>{
  const old=row('2025-10-01','6 weeks');
  const removed=[row('2025-11-01','2 weeks'),row('2025-11-01','No processing time available')];
  assert.equal(editionStats([old,...removed]).historical,old);
  assert.equal(editionStats(removed).historical,null);
  assert.equal(editionStats([old]).historical,null);
  assert.equal(editionStats([old,row('Unavailable','2 days')]).historical,null);
  assert.equal(editionStats([row('Unavailable','2 days'),...removed]).historical,null);
});
