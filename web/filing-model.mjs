import {changeLabel} from './compare-model.mjs';
import {days} from './model.mjs?v=6';

const validDate = s => typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  s>='0001-01-01' && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
const elapsed = (a,b) => (Date.parse(a)-Date.parse(b))/86400000;
const numeric = r => validDate(r.issued) && Number.isFinite(r.day);
export const longGap = 28;

// An observation can arrive days after publication. Only a retained copy
// available by the cutoff is eligible, even if a later file has an older date.
export function atFiling(rows, filed, today, excludeSameDay=false) {
  if (!filed) return {state:'empty'};
  if (!validDate(filed) || !validDate(today) || filed>today) return {state:'invalid'};
  if (!rows.length) return {state:'invalid-history'};
  let previous='', lastEdition='', observed='';
  for (const r of rows) {
    const missing=r.issued==null || r.issued==='Unavailable';
    if (!validDate(r.date) || r.date<previous || days(r.label)!==r.day ||
        (!missing && (!validDate(r.issued) || r.issued>r.date || r.issued<lastEdition)))
      return {state:'invalid-history'};
    if (r.observed!==undefined) {
      if (typeof r.observed!=='string' || r.observed.slice(0,10)!==r.date ||
          !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\dZ$/.test(r.observed) ||
          r.observed<=observed) return {state:'invalid-history'};
      observed=r.observed;
    }
    previous=r.date;
    if (!missing) lastEdition=r.issued;
  }
  const then=rows.findLast(r=>excludeSameDay?r.date<filed:r.date<=filed);
  if (!then) return {state:'before',first:rows[0].date};
  const latest=rows.at(-1);
  const result={then,latest,age:elapsed(filed,then.date),
    editionAge:validDate(then.issued)?elapsed(filed,then.issued):null};
  if (!numeric(then) || !numeric(latest)) return {...result,state:'unavailable'};
  if (latest===then) return {...result,state:'same'};
  return {...result,state:latest.issued===then.issued?'revision':'compared',
    difference:changeLabel(then.label,latest.label)};
}

// Prefer a recent date between real observations for a short worked example.
// Never suggest a withdrawn or undated copy as an example of a duration.
export function exampleDate(rows,today) {
  if (!numeric(rows.at(-1)??{})) return '';
  for (let i=Math.max(0,rows.length-5);i<rows.length-1;i++) {
    const copy=rows[i], next=rows[i+1];
    const gap=elapsed(next.date,copy.date);
    if (!numeric(copy) || gap<2 || gap>longGap) continue;
    const date=new Date(Date.parse(copy.date)+86400000).toISOString().slice(0,10);
    if (date<=today) return date;
  }
  return '';
}

// Preserve the original sequence, including repeated editions. Never connect
// two values through a withdrawn estimate, undated file or long archive gap.
export function estimateTrail(rows,then) {
  const start=rows.indexOf(then);
  if (start<0) throw Error('Missing starting observation.');
  const copies=rows.slice(start);
  const entries=copies.map((row,i)=>{
    const prior=copies[i-1];
    const gap=prior?elapsed(row.date,prior.date):0;
    let kind;
    if (!numeric(row)) kind=validDate(row.issued)?'missing':'undated';
    else if (!prior) kind='start';
    else if (gap>longGap) kind='gap';
    else if (!numeric(prior)) kind='resumed';
    else if (row.day!==prior.day) kind=row.issued===prior.issued?'revision':'changed';
    else kind=row.issued===prior.issued?'repeat':'steady';
    const difference=['revision','changed'].includes(kind) ? changeLabel(prior.label,row.label) : '';
    return {row,kind,difference,gap};
  });
  return {
    entries,
    changes:entries.filter(r=>r.difference).length,
    gaps:entries.filter(r=>r.gap>longGap).length,
    missing:entries.filter(r=>!numeric(r.row)).length,
    peak:Math.max(1,...copies.map(r=>numeric(r)?r.day:0))
  };
}

// Shortening the list must not change the comparison or imply a continuous
// history. Always keep both endpoints, gap markers and missing observations.
export function canFoldCopy(entries,index) {
  return index>0 && index<entries.length-1 && ['steady','repeat'].includes(entries[index].kind);
}

// The direct comparison is on one scale, even for days and weeks together.
// A missing or undated endpoint never appears as a zero-length bar.
export function pairScale({state,then,latest}) {
  if (!['revision','compared'].includes(state)) return null;
  const max=Math.max(1,then.day,latest.day);
  return [then.day,latest.day].map(duration=>100*duration/max);
}

// No hidden application-date field, age, client timestamp or calculated due
// date. Export only fields also available in the public country history.
export function trailCSV(entries,program,country) {
  const quote=v=>{
    let s=String(v??'');
    if (/^\s*[=+@-]/.test(s)) s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  const headers='application,country_code,source_edition,observed_at_utc,published_value,evidence_url,source_sha256';
  return [headers,...entries.map(({row})=>[
    program,country,validDate(row.issued)?row.issued:'',row.observed,row.label,row.source,row.hash
  ].map(quote).join(','))].join('\r\n')+'\r\n';
}
