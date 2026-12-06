import test from 'node:test';
import assert from 'node:assert/strict';
import {countryIndex,matches} from '../web/country-picker.mjs';

const index=countryIndex([
  ['CI','Côte d’Ivoire'],['GB','United Kingdom'],['US','United States of America'],
  ['AE','United Arab Emirates'],['TR','Türkiye'],['CG','Republic of Congo (Brazzaville)'],
  ['CD','Democratic Republic of Congo (Kinshasa)'],['ZZ','New place']
].map(([value,text])=>({value,text})));
const codes=q=>matches(index,q).map(item=>item.value);
test('matches accents, punctuation, codes, aliases and words within labels',()=>{
  for (const q of ['cote','CÔTE D’IVOIRE',"cote d'ivoire",'cote d ivoire','ivory coast']) assert.deepEqual(codes(q),['CI']);
  assert.deepEqual(codes('UK'),['GB']);
  assert.deepEqual(codes('U.S.A.'),['US']);
  assert.deepEqual(codes('turkey'),['TR']);
  assert.deepEqual(codes('turkiye'),['TR']);
  assert.deepEqual(codes('kinshasa'),['CD']);
});
test('keeps separate official choices, follows new data and never invents options',()=>{
  assert.deepEqual(codes('congo'),['CG','CD']);
  assert.deepEqual(codes('united'),['GB','US','AE']);
  assert.equal(codes('zz')[0],'ZZ');
  assert.deepEqual(codes('South Korea'),[]);
  assert.deepEqual(codes('!!!'),[]);
  assert.equal(codes('').length,index.length);
});
