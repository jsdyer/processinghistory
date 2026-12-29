import test from 'node:test';
import assert from 'node:assert/strict';
import {datedRows, details, suggestedWindow} from '../web/between-model.mjs';
import {days} from '../web/model.mjs';
const rows=(...labels)=>labels.map((label,i)=>({
  issued:'2026-01-0'+(1+i),day:days(label),label
}));
const all=series=>details(series,series[0].issued,series.at(-1).issued);
test('Keep the most recent saved value of each edition, including withdrawals',()=>{
  const series=rows('80 days','2 weeks','80 days');
  const latest={issued:series[1].issued,day:null,label:'Removed'};
  const dated=datedRows([...series,{issued:'Unavailable',day:90,label:'90 days'},latest]);
  assert.deepEqual(dated,[series[0],latest,series[2]]);
  const result=all(dated);
  assert.equal(result.missing,1);
  assert.equal(result.bars.length,2);
  assert.equal(result.count,3);
  assert.equal(details(dated,'2026-01-02','2026-01-03'),null);
});
test('The widest excursion uses a common zero, the earliest tie and original labels',()=>{
  const sample=rows('64 days','101 days','109 days','109 days','64 days');
  const result=all(sample);
  assert.deepEqual(result.bars.map(r=>r.width),[64*100/109,100,64*100/109]);
  assert.equal(result.bars[1].issued,'2026-01-03');
  assert.match(result.title,/109 days/);
  assert.equal(result.bars[1].record,sample[2]);
  assert.doesNotMatch(all(rows('1 week','1 week','8 days','1 week')).title,/twice/);
  assert.doesNotMatch(all(rows('7 days','8 days','1 week')).title,/twice/);
  const mixed=all(rows('6 weeks','21 days','6 weeks'));
  assert.deepEqual(mixed.bars.map(r=>r.width),[100,50,100]);
  assert.deepEqual(mixed.bars.map(r=>r.label),['6 weeks','21 days','6 weeks']);
  assert.deepEqual(all(rows('0 days','0 days','0 days')).bars.map(r=>r.width),[0,0,0]);
});
test('When no edition crosses both endpoints, display a real middle edition',()=>{
  assert.equal(all(rows('1 week','9 days','2 weeks','19 days','21 days')).bars[1].day,14);
  assert.equal(all(rows('8 weeks','6 weeks','5 weeks')).title,'A shorter estimate by the end');
  assert.equal(all(rows('11 days','8 days','16 days','14 days')).title,'Lower in between');
});
test('Find a recent return without crossing withdrawn values or distant editions',()=>{
  const series=rows('1 week','3 weeks','1 week','2 weeks','3 weeks','2 weeks','4 weeks');
  assert.deepEqual(suggestedWindow(series),['2026-01-04','2026-01-06']);
  series[4].day=null;
  assert.deepEqual(suggestedWindow(series),['2026-01-01','2026-01-03']);
  series[0].issued='2024-02-01';
  assert.deepEqual(suggestedWindow(series),['2024-02-01','2026-01-07']);
  assert.equal(suggestedWindow(rows(null,'1 week')),null);
  assert.equal(details(series,'2026-01-07','2026-01-03'),null);
  assert.equal(details(series,'2025-10-01','2026-01-07'),null);
});
