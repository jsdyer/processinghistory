import {datedRows, suggestedWindow, details} from './between-model.mjs';
import {readable} from './model.mjs?v=7';

const el=id=>document.getElementById(id);
const panel=el('between');
const choices=JSON.parse(panel.dataset.examples);
const earlier=el('between-start'),later=el('between-end');
const base=new URL('.',import.meta.url);
function address([program,country,start,end]) {
  const url=new URL(base);
  url.search=new URLSearchParams({program,country,start,end});
  url.hash='between';
  return url;
}
function node(tag,text) {
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
}

function makeRow(row, inspect) {
  const button=document.createElement('button');
  button.type='button';
  button.append(node('span',readable(row.issued)));
  const track=document.createElement('span');
  const bar=document.createElement('i');
  bar.style.width=row.width+'%';
  track.setAttribute('aria-hidden','true');
  track.append(bar);
  button.append(track,node('b',row.label));
  button.title='See the copy saved '+row.observed+' and its source';
  button.onclick=()=>inspect(row.record);
  return button;
}

export function showBetween(rows,program,country,inspect,navigate) {
  const dates=datedRows(rows);
  const query=new URLSearchParams(location.search);
  const requested=query.has('start') || query.has('end');
  const first=choices.findIndex(([app,code])=>program===app && country===code);
  const defaults=first>=0 ? choices[first].slice(2) : [];
  const preferred=requested ? [query.get('start'),query.get('end')] : defaults;
  const invalid=!details(dates,...preferred);
  const period=invalid ? suggestedWindow(dates) : preferred;
  panel.hidden=!period;
  if (!period) return;
  const eligible=dates.filter(row=>row.day!==null);
  const warning=el('between-warning');
  warning.hidden=!(requested && invalid);
  el('between-context').textContent='IRCC archive · '+el('program-compact').textContent+' · '+el('country').selectedOptions[0].text;
  function draw(start,end) {
    const data=details(dates,start,end);
    el('between-title').textContent=data.title;
    el('between-bars').replaceChildren(...data.bars.map(r=>makeRow(r,inspect)));
    for (const [picker,date] of [[earlier,start],[later,end]]) {
      const allowed=eligible.filter(row=>picker===earlier ? row.issued<end : row.issued>start);
      picker.replaceChildren(...allowed.map(row=>new Option(readable(row.issued),row.issued)));
      picker.value=date;
    }
    el('between-sample').textContent=data.count+' dated editions in this range. '+
      (data.missing ? data.missing+' without a published duration. ' : '')+
      'The archive can have gaps. Dates are IRCC editions. Each uses the last saved copy.';
    el('between-share').href=address([program,country,start,end]);
    const records=el('between-evidence');
    records.replaceChildren(...data.bars.map(row=>{
      const record=node('li',readable(row.issued)+' · '+row.label+' · ');
      const copy=node('a','Saved '+row.observed.slice(0,10)+' UTC');
      copy.href=new URL('data/history/'+row.observed.slice(0,7)+'.json',base);
      const link=node('a',row.source.startsWith('https://www.canada.ca/') ? 'Live IRCC file' : 'Archived file');
      link.href=row.source;
      record.append(copy,' · ',link);
      return record;
    }));
  }
  draw(...period);
  earlier.onchange=later.onchange=()=>{
    warning.hidden=true;
    draw(earlier.value,later.value);
  };
  const next=choices[(first+1)%choices.length];
  const button=el('between-next');
  button.hidden=!next || (choices.length===1 && first===0);
  button.onclick=()=>navigate(address(next));
  if (location.hash==='#between') panel.scrollIntoView({block:'start'});
}
