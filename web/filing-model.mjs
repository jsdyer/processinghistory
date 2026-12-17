import {changeLabel} from './compare-model.mjs';

const validDate = s => typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  s>='0001-01-01' && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
const elapsed = (a,b) => (Date.parse(a)-Date.parse(b))/86400000;
const numeric = r => validDate(r.issued) && Number.isFinite(r.day);

// Rows are chronological UTC observations. A later capture may repeat or
// correct an earlier IRCC edition. Never import hindsight into the first value.
export function atFiling(rows, filed, today) {
  if (!filed) return {state:'empty'};
  if (!validDate(filed) || !validDate(today) || filed>today) return {state:'invalid'};
  const then=rows.findLast(r=>r.date<=filed);
  if (!then) return {state:'before',first:rows[0]?.date};
  const latest=rows.at(-1);
  if (!validDate(then.date) || !validDate(latest.date) ||
      (validDate(then.issued) && then.issued>then.date) ||
      (validDate(latest.issued) && latest.issued>latest.date)) return {state:'invalid-history'};
  const result={then,latest,age:elapsed(filed,then.date),
    editionAge:validDate(then.issued)?elapsed(filed,then.issued):null};
  if (!numeric(then) || !numeric(latest)) return {...result,state:'unavailable'};
  if (latest===then) return {...result,state:'same'};
  if (latest.issued<then.issued) return {...result,state:'invalid-history'};
  return {...result,state:latest.issued===then.issued?'revision':'compared',
    difference:changeLabel(then.label,latest.label)};
}
