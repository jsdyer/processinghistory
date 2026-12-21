import test from 'node:test';
import assert from 'node:assert/strict';
import {tableRows,chartTicks,otherEstimates} from '../web/archive-model.mjs';

test('the chart fits irregular and flat series with legible whole-day intervals',()=>{
  assert.deepEqual(chartTicks([]),[]);
  for (const sample of [[0],[9],[90,90],[29,30,31,33,36],[0,14,21,77],[709,1155],[30,1928]]) {
    const ticks=chartTicks(sample);
    assert.ok(ticks.length>=5 && ticks.length<=6);
    assert.ok(ticks[0]>=0 && ticks[0]<=Math.min(...sample) && ticks.at(-1)>=Math.max(...sample));
    const step=ticks[1]-ticks[0];
    assert.ok(step>0);
    assert.ok(ticks.every((t,i)=>Number.isInteger(t) && t===ticks[0]+i*step));
  }
});

test('edition filter keeps withdrawals, including corrections saved in a later year',()=>{
  const copies=[
    {date:'2025-12-28',issued:null},
    {date:'2025-12-29',issued:'Unknown'},
    {date:'2025-12-30',issued:'2025-12-27',day:33},
    {date:'2025-12-31',issued:'2025-12-30',day:18},
    {date:'2026-01-01',issued:'2025-12-30',day:null},
    {date:'2026-01-02',issued:'2026-01-01',day:19}
  ];
  assert.deepEqual(tableRows(copies,'',false),copies);
  assert.deepEqual(tableRows(copies,'2025',false),copies.slice(0,4));
  assert.deepEqual(tableRows(copies,'2025',true),[copies[2]]);
  assert.deepEqual(tableRows(copies,'',true),[copies[2],copies[4],copies[5]]);
  assert.deepEqual(tableRows(copies,'2024',true),[]);
});

test('related applications use the same capture and preserve missing or non-numeric answers',()=>{
  const names=['visitor','study','work','super','new'].map(value=>({value,text:value.toUpperCase()}));
  const data={study:['6 weeks'],work:[null],super:['Not available'],new:['10 days']};
  const provenance=[{issued:{study:'2026-12-09',work:null,super:'2026-12-02',new:'2026-12-05'}}];
  const options=otherEstimates(names,'visitor',data,provenance);
  assert.deepEqual(options.map(o=>o.label),['6 weeks','No row in this capture','Not available','10 days']);
  assert.deepEqual(options.at(-1),{program:'new',name:'NEW',label:'10 days',issued:'2026-12-05'});
  assert.throws(()=>otherEstimates(names,'visitor',{...data,new:[]},provenance),/Incomplete/);
});
