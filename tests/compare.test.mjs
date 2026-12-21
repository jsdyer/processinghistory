import test from 'node:test';
import assert from 'node:assert/strict';
import {earlierDate, editions, comparison, changeLabel, windowDates, selectedCodes, endpointScale} from '../web/compare-model.mjs';

const record=(date,source)=>({issued:{visa:date,study:'2026-09-01'},evidence:source});
const archive=[
  record('2026-11-18','old'),record(null,'undated'),record('2026-11-18','correction'),
  record('2026-11-25','middle'),record('2026-12-09','later')
];
const series=[
  {visa:['29 days','35 days','31 days','33 days','36 days']},
  {visa:['23 days','24 days','23 days','22 days','17 days']},
  {visa:['21 days','24 days',null,'22 days','17 days']},
];
test('compare exact dates and preserve gaps, corrections, country order and original evidence',()=>{
  const {range,lines}=comparison(archive,'visa',series,'2026-11-18','2026-12-09');
  assert.deepEqual(range.map(r=>r.date),['2026-11-18','2026-11-25','2026-12-09']);
  assert.deepEqual(lines.map(r=>r.change),['5 days longer','6 days shorter','No comparison']);
  assert.equal(lines[0].cells[0].label,'31 days');
  assert.equal(lines[0].cells[0].source.evidence,'correction');
  assert.equal(lines[2].cells[0].label,'No entry');
  assert.equal(editions(archive,'study').length,1);
});
test('labels distinguish zero, publisher withdrawal and unequal units',()=>{
  assert.equal(changeLabel('1 week','7 days'),'Unchanged');
  assert.equal(changeLabel('0 days','1 day'),'1 day longer');
  assert.equal(changeLabel('3 weeks','2 weeks'),'1 week shorter');
  assert.equal(changeLabel('3 weeks','18 days'),'3 days shorter');
  assert.equal(changeLabel('No processing time available','3 weeks'),'No comparison');
});
test('invalid periods and truncated captures never produce a comparison',()=>{
  assert.throws(()=>comparison(archive,'visa',series,'2026-11-18','2026-11-18'));
  assert.throws(()=>comparison(archive,'visa',series,'2026-11-17','2026-12-09'));
  assert.throws(()=>comparison(archive,'visa',[{visa:[]}],'2026-11-18','2026-12-09'));
});
test('shared dates remain fixed as new releases arrive and fallbacks are explicit',()=>{
  const dates=['2026-11-18','2026-11-25','2026-12-09','2026-12-16'];
  assert.deepEqual(windowDates(dates,...dates.slice(0,2)),{start:dates[0],end:dates[1],changed:false});
  assert.deepEqual(windowDates(dates,'missing',dates[3]),{start:dates[0],end:dates[3],changed:true});
  assert.equal(windowDates(dates.slice(0,1)),null);
  assert.equal(earlierDate(dates,dates[3],90),null);
  assert.equal(earlierDate(['2026-09-10','2026-09-20','2026-09-30'],'2026-12-14',90),'2026-09-20');
});
test('country codes come only from the catalogue and a link supports two to four distinct names',()=>{
  const codes=new Set(['IN','PH','GB','US','BR']);
  assert.deepEqual(selectedCodes('BR,IN,GB,US',codes,['IN','PH']),['BR','IN','GB','US']);
  for (const query of [null,'BR,GB,ZZ','IN,IN','GB','../path,GB','BR,PH,IN,GB,US'])
    assert.deepEqual(selectedCodes(query,codes,['IN','IN','PH']),['IN','PH']);
});

const line=(...labels)=>({cells:labels.map(label=>({label}))});
test('one zero-based day scale fits all countries, excluding intervening editions',()=>{
  const {bars,spreads}=endpointScale([
    line('1 week','60 weeks','2 weeks'),line('7 days','0 days'),line('28 days','21 days')]);
  assert.deepEqual(bars,[[25,50],[25,0],[100,75]]);
  assert.deepEqual(spreads,['21 days','21 days']);
  const weekly=endpointScale([line('1 week','4 weeks'),line('2 weeks','4 weeks')]);
  assert.deepEqual(weekly.spreads,['1 week','0 weeks']);
  assert.deepEqual(weekly.bars,[[25,100],[50,100]]);
});
test('no spread when a selected country lacks either endpoint, and zeros stay numeric',()=>{
  const {lines}=comparison(archive,'visa',series,'2026-11-18','2026-12-09');
  const partial=endpointScale(lines);
  assert.equal(partial.spreads,null);
  assert.equal(partial.bars[2][0],null);
  assert.equal(partial.bars[0][1],100);
  assert.deepEqual(endpointScale(lines.slice(0,2)).spreads,['8 days','19 days']);
  assert.deepEqual(endpointScale([line('0 days','0 days'),line('No entry','0 days')]),
    {bars:[[0,0],[null,0]],spreads:null});
});
