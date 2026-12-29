// A country selection can contain repeated, corrected or withdrawn editions.
// Resolve them first, then compare only actual dated observations.
import {tableRows} from './archive-model.mjs';

export function datedRows(rows) {
  return tableRows(rows,'',true).sort((a,b)=>a.issued.localeCompare(b.issued));
}

// For a new combination with no editorial pick, try the most recent return
// to a previous value within a season. Never search across missing durations.
export function suggestedWindow(dated) {
  for (let end=dated.length-1;end>=2;end--) {
    const last=dated[end];
    if (last.day===null) continue;
    let changed=false;
    for (let i=end-1;i>=0;i--) {
      const row=dated[i];
      if (row.day===null || Date.parse(last.issued)-Date.parse(row.issued)>91*86400000) break;
      if (changed && row.day===last.day) return [row.issued,last.issued];
      changed ||= row.day!==last.day;
    }
  }
  const numeric=dated.filter(r=>r.day!==null).slice(-6);
  if (numeric.length>=2) return [numeric[0].issued,numeric.at(-1).issued];
  return null;
}

export function details(dated, start, end) {
  const range=dated.filter(row=>row.issued>=start && row.issued<=end);
  const first=range[0],last=range.at(-1);
  if (!first || first.issued!==start || last.issued!==end || start>=end ||
      first.day===null || last.day===null) return null;
  const interior=range.slice(1,-1).filter(r=>r.day!==null);
  const low=Math.min(first.day,last.day),high=Math.max(first.day,last.day);
  // Pick the biggest departure beyond the two endpoints. On a tie,
  // pick the first observed edition. Otherwise show a middle observation.
  const distance=row=>Math.max(0,row.day-high,low-row.day);
  let middle=null;
  for (const row of interior) {
    if (distance(row)>(middle ? distance(middle) : 0)) middle=row;
  }
  if (!middle && interior.length) middle=interior[Math.floor((interior.length-1)/2)];
  const shown=middle ? [first,middle,last] : [first,last];
  const max=Math.max(...shown.map(r=>r.day));
  const bars=shown.map(r=>({...r,record:r,width:max ? r.day*100/max : 0}));
  let title='Two saved estimates';
  if (middle) {
    if (low===high && distance(middle)) {
      const twice=first.label===last.label && !interior.some(row=>row.day===low);
      title=(twice ? last.label+' twice' : 'Same start and finish')+'. '+middle.label+' in between.';
    } else if (distance(middle)) title=middle.day>high ? 'Higher in between' : 'Lower in between';
    else if (low===high) title='The same estimate in every available edition';
    else title=first.day>last.day ? 'A shorter estimate by the end' : 'A longer estimate by the end';
  }
  return {bars,title,missing:range.length-2-interior.length,count:range.length};
}
