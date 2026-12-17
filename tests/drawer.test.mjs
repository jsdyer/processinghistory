import {test} from 'node:test';
import assert from 'node:assert/strict';
import {series} from '../web/drawer.mjs';
import {createHash} from 'node:crypto';
const source='https://example.com/edition';
const rows=[{id:'ABC',value:0,name:'A'}];
const hash = createHash('sha256').update(JSON.stringify([rows,source])).digest('hex');
const index = {checked:'2026-01-02T00:00:00Z',latest:{'2025-01':{file:'2020s.json',hash,count:1}}};
const record = {period:'2025-01',hash,source,rows};
test('use the indexed edition only and retain true zeroes', async () => {
  const read = async file => file==='index.json' ? index : [record,{...record,hash:'b'.repeat(64),rows:[]}];
  const result = await series(read,()=>true);
  assert.equal(result.rows['2025-01'].ABC,0);
  const unchanged = await series(file => {
    assert.equal(file,'index.json');
    return index;
  },()=>true,result);
  assert.deepEqual(unchanged,result);
});
test('reject partial, stale or invalid releases',async () => {
  const read = file => file==='index.json' ? index : [record];
  await assert.rejects(series(file => file==='index.json' ? index : [],()=>true));
  await assert.rejects(series(read,()=>false));
  await assert.rejects(series(read,()=>true,{checked:'2026-02-02T00:00:00Z'}));
});

import {readFileSync} from 'node:fs';
import {breakdown,valid,drawerLink} from '../web/model-drawer.mjs';
test('shared months compare published zeroes, missing months stay missing',()=>{
  const rows={'2026-01':{processed:0},'2026-03':{processed:8},
    '2025-01':{processed:4},'2025-02':{processed:20},'2025-03':{processed:12}};
  const result=breakdown(rows,'2026','2025');
  assert.equal(result.months[1].a,null);
  assert.deepEqual(result.common.map(r=>r.month),[1,3]);
  assert.equal(result.first,8);
  assert.equal(result.second,16);
  assert.equal(result.change,-.5);
  assert.equal(breakdown(rows,'2026','2024').first,null);
  assert.equal(breakdown(rows,'2026','2024').change,null);
  assert.equal(breakdown({'2025-01':{processed:0},'2026-01':{processed:12}},'2026','2025').change,null);
});
test('new years beyond the fallback require no configuration',()=>{
  const {rows}=JSON.parse(readFileSync(new URL('../web/castudypermits.json',import.meta.url)));
  assert.ok(Object.values(rows).every(row=>valid('processed',row.processed)));
  assert.ok(breakdown(rows,2025,2024).common.length===12);
  const result=breakdown({...rows,'2050-01':{processed:5}},2050,2024);
  assert.equal(result.common.length,1);
  assert.equal(result.first,5);
});

test('permit volume sends only the chosen national month pair, earliest first',()=>{
  const expected='/datadrawer/?drawer=castudypermits&id=processed&from=2023-03&to=2025-03#explore';
  assert.equal(drawerLink('2025','2023',3),expected);
  assert.equal(drawerLink(2023,2025,3),expected);
  for (const args of [[2025,'2025',1],[2023,2025,0],[2023,'invalid',1],[2023,2025,13]]) {
    assert.throws(()=>drawerLink(...args));
  }
});

test('a saved month cannot disappear or silently acquire a second record',async()=>{
  const read=file=>file==='index.json'?index:[record];
  const saved=await series(read,()=>true);
  const wrong=structuredClone(index);
  wrong.latest['2025-01'].count=2;
  await assert.rejects(series(()=>wrong,()=>true,saved),/Incomplete edition/);
  saved.rows['2024-12']={ABC:7};
  await assert.rejects(series(read,()=>true,saved),/Incomplete or older/);
  await assert.rejects(series(read,()=>true,saved,false),/Incomplete or older/);
});
test('a copied hash does not prove the year file still contains the right value',async()=>{
  const changed={...record,rows:[{...rows[0],value:99}]};
  const read=file=>file==='index.json'?index:[changed];
  await assert.rejects(series(read,()=>true),/Invalid edition contents/);
  const saved=await series(file=>file==='index.json'?index:[record],()=>true);
  await assert.rejects(series(read,()=>true,saved,false),/Invalid edition contents/);
  await assert.rejects(series(read,()=>false,saved),/Invalid row/);
});
