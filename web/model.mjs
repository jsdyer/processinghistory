export function days(label) {
  const match=/^(\d+) (days?|weeks?)$/i.exec(label??'');
  return match?Number(match[1])*(match[2].toLowerCase().startsWith('week')?7:1):null;
}
export function observations(values,provenance,program) {
  if(values.length!==provenance.length)throw new Error('Archive and source index differ in length.');
  return values.map((label,i)=>({label:label??'No row in this capture',day:days(label),date:provenance[i].observed.slice(0,10),observed:provenance[i].observed,hash:provenance[i].hash,issued:provenance[i].issued[program]??'Unavailable',source:provenance[i].evidence}));
}

// One retained observation per dated IRCC edition. A later correction wins,
// including a withdrawn figure. Missing dates must never act like zero days.
export function editionStats(rows) {
  const dated=new Map();
  for(const r of rows) if(/^\d{4}-\d{2}-\d{2}$/.test(r.issued))dated.set(r.issued,r);
  const usable=[...dated.values()].filter(r=>Number.isFinite(r.day)).sort((a,b)=>a.issued.localeCompare(b.issued));
  const latest=rows.at(-1);
  const current=usable.includes(latest)?latest:null;
  const prior=current?usable.filter(r=>r.issued<current.issued):[];
  const lag=r=>(Date.parse(current.issued)-Date.parse(r.issued))/86400000;
  const month=prior.findLast(r=>lag(r)>=28&&lag(r)<=42);
  // Earlier numeric editions stay useful even when the current copy has
  // no estimate. Never reinstate a figure superseded on the same date.
  const historical=!current && latest?.day===null ? usable.at(-1) ?? null : null;
  return {usable,current,prior,month,historical,
    low:usable.reduce((a,r)=>!a||r.day<=a.day?r:a,null),
    high:usable.reduce((a,r)=>!a||r.day>=a.day?r:a,null)};
}

export function difference(current,prior) {
  const weeks=[current,prior].every(r=>/weeks?$/i.test(r.label));
  const change=(current.day-prior.day)/(weeks?7:1);
  if(!change)return 'The two editions show the same duration.';
  return 'The latest estimate is '+Math.abs(change)+' '+(weeks?'week':'day')+
    (Math.abs(change)===1?'':'s')+' '+(change>0?'longer.':'shorter.');
}

// Ten groups of ten fictional cases. The final group always finishes last.
export function illustration(last) {
  if(!Number.isInteger(last)||last<50||last>200)throw Error('Choose a whole day from 50 to 200.');
  const groups=[5,10,15,20,25,30,35,40,45,last];
  return {groups,threshold:groups[7],mean:groups.reduce((a,b)=>a+b,0)/groups.length};
}

// The chart runs on capture dates. Comparisons use publication dates instead.
export function chartWindow(rows, span) {
  if (!span || !rows.length) return rows;
  const start = Date.parse(rows.at(-1).date) - (span-1)*86400000;
  return rows.filter(r=>Date.parse(r.date)>=start);
}

const shortDate=new Intl.DateTimeFormat('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
export const readable=iso=>!iso||iso==='Unavailable'?'Undated':shortDate.format(new Date(iso));
