import {atFiling,estimateTrail,exampleDate,longGap,trailCSV,canFoldCopy,pairScale} from './filing-model.mjs?v=3';
import {readable} from './model.mjs?v=6';

const $=id=>document.getElementById(id);
const node=(tag,text)=>{
  const element=document.createElement(tag);
  element.textContent=text;
  return element;
};
const age=n=>n===0?'on the same day':n===1?'1 day earlier':n+' days earlier';
const today=()=>{
  const now=new Date();
  return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
};

function inventory(program, snapshots) {
  const labels={'visitor-outside-canada':'Temporary resident visas excluding super visas',
    supervisa:'Super visas',study:'Study permits excluding extensions',work:'Work permits excluding extensions'};
  $('inventory-heading').textContent=labels[program]+' · All countries';
  $('inventory-list').replaceChildren(...snapshots.map(snapshot=>{
    const item=node('li','');
    const source=node('a',readable(snapshot.asOf));
    source.href=snapshot.source;
    source.referrerPolicy='no-referrer';
    item.append(source,node('strong',snapshot.counts[program].toLocaleString('en-CA')));
    return item;
  }));
}

function drawTrail(trail,program,country) {
  const {entries,changes,gaps,missing,peak}=trail;
  if (entries.length<2) return;
  const labels={start:'Starting copy',steady:'Unchanged',repeat:'Same edition',
    resumed:'Estimate available again',missing:'No duration',undated:'No edition date'};
  const summary=changes+(changes===1?' change':' changes')+' across '+entries.length+' saved copies. Changes compare consecutive copies.';
  const warning=gaps || missing?' We skip comparisons across missing dates or estimates, or gaps over '+longGap+' days.':'';
  $('trail-summary').textContent=summary+warning;
  const list=$('trail-list');
  const folded=[];
  list.replaceChildren(...entries.map(({row,kind,gap,difference},index)=>{
    const item=node('li','');
    if (canFoldCopy(entries,index)) folded.push(item);
    item.dataset.kind=kind;
    if (gap>longGap) item.append(node('small',gap+' days between saved copies'));
    const date=node('span',readable(row.date));
    const value=node('strong',row.label);
    const bar=node('span','');
    bar.className='trail-bar';
    bar.setAttribute('aria-hidden','true');
    const status=difference?(kind==='revision'?'Revised · ':'')+difference:labels[kind]||'After a gap';
    const note=node('span',status);
    if (['missing','undated'].includes(kind)) bar.hidden=true;
    else bar.style.setProperty('--length',100*row.day/peak+'%');
    item.append(date,value,bar,note);
    return item;
  }));
  if (folded.length) {
    const tools=node('div','');
    tools.id='trail-options';
    const label=node('label','');
    const filter=node('input','');
    const count=node('span','');
    filter.type='checkbox';
    filter.id='trail-fold';
    filter.autocomplete='off';
    filter.setAttribute('aria-controls','trail-list');
    label.append(filter,'Hide unchanged copies');
    count.setAttribute('role','status');
    const fold=()=>{
      folded.forEach(item=>item.hidden=filter.checked);
      count.textContent=filter.checked?(entries.length-folded.length)+' of '+entries.length+' shown':'All '+entries.length+' shown';
      list.scrollTop=0;
    };
    filter.onchange=fold;
    fold();
    tools.append(label,count);
    list.before(tools);
  }
  $('trail-csv').onclick=()=>{
    const data=new Blob([trailCSV(entries,program,country)],{type:'text/csv;charset=utf-8'});
    const link=document.createElement('a');
    link.download='ircc-'+program+'-'+country+'.csv';
    link.href=URL.createObjectURL(data);
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  };
  $('trail-csv').textContent='Download all '+entries.length+' copies (CSV)';
  $('filing-trail').hidden=false;
  list.scrollTop=0;
}

export function filingPanel(showRecord) {
  const snapshots=JSON.parse($('filing').dataset.inventory);
  const field=$('filing-date'), clear=$('filing-clear'), result=$('filing-output');
  const before=$('filing-before'), example=$('filing-example');
  let rows=[],program,country;
  let jump=location.hash==='#filing';
  field.max=today();
  field.value='';
  field.setAttribute('aria-errormessage',result.id);
  example.onclick=()=>{
    field.value=exampleDate(rows,today());
    before.checked=false;
    update();
    field.focus({preventScroll:true});
  };
  clear.onclick=()=>{field.value='';update();field.focus();};
  $('filing-jump').onclick=()=>{
    field.focus({preventScroll:true});
    $('filing').scrollIntoView({block:'start'});
  };

  function update() {
    field.max=today();
    clear.hidden=!field.value && !field.validity.badInput;
    result.replaceChildren();
    $('filing-trail').hidden=true;
    const suggestion=clear.hidden?exampleDate(rows,field.max):'';
    example.hidden=!suggestion;
    example.textContent=suggestion?'Try '+readable(suggestion):'';
    $('trail-options')?.remove();
    $('trail-list').replaceChildren();
    $('trail-summary').textContent='';
    $('trail-csv').onclick=null;
    $('trail-csv').textContent='Download these copies (CSV)';
    const sameDay=rows.findLast(row=>row.date===field.value);
    $('filing-same').hidden=!sameDay;
    if (!field.value || (rows.length && !sameDay)) before.checked=false;
    $('filing-time').textContent=sameDay?'The last copy that day was saved at '+sameDay.observed.slice(11,19)+' UTC. It could be later than your application.':'';
    $('filing-help').textContent='Your date stays in this tab. We use the last copy saved '+(before.checked?'before':'on or before')+' that day in UTC.';
    if (!rows.length) return;
    const comparison=atFiling(rows,field.value,field.max,before.checked);
    const {state,then,latest,editionAge}=comparison;
    field.setAttribute('aria-invalid',String(field.validity.badInput || state==='invalid'));
    if (field.validity.badInput || state==='invalid') {
      result.append(node('p','Choose a complete date up to today.'));
      return;
    }
    if (state==='empty') return;
    if (state==='before') {
      result.append(node('p',(before.checked?'No capture before that date.':'No capture on or before that date.')+' The first saved copy is from '+readable(comparison.first)+'.'));
      return;
    }
    if (state==='invalid-history') {
      result.append(node('p','These dates cannot be compared. Check the original records below.'));
      return;
    }
    const scale=pairScale(comparison);
    const pair=node('div','');
    pair.className='filing-pair';
    const endpoints=state==='same'?[['Latest saved by your date',then]]:
      [[before.checked?'Before your date':'By your date',then],['Latest saved',latest]];
    endpoints.forEach(([label,record],index)=>{
      const part=node('div','');
      const duration=node('strong',record.label);
      if (record.day===null) duration.className='no-duration';
      part.append(node('span',label),duration);
      if (scale) {
        const bar=node('span','');
        bar.className='trail-bar';
        bar.setAttribute('aria-hidden','true');
        bar.style.setProperty('--length',scale[index]+'%');
        part.append(bar);
      }
      for (const [key,value] of [['IRCC edition',record.issued],['Saved',record.date]]) {
        const caption=node('small','');
        caption.append(node('span',key),' ',node('span',readable(value)));
        part.append(caption);
      }
      pair.append(part);
    });
    const explanation={
      unavailable:'A dated duration is missing. We leave the difference blank.',
      same:'No newer capture is available for comparison.',
      revision:'Same IRCC edition, later copy',
      compared:'Change in the published estimate'
    };
    const message=node('p',explanation[state]);
    message.className='filing-change';
    if (scale) message.append(' ',node('strong',comparison.difference));
    result.append(pair,message);
    const note='Copy saved '+age(comparison.age)+(editionAge===null?' · Edition date unavailable':' · Edition dated '+age(editionAge))+'.';
    const timing=node('p',note);
    if (editionAge>longGap || comparison.age>longGap) {
      timing.className='filing-gap';
      timing.append(' There is a long gap. We cannot confirm what was displayed that day.');
    }
    result.append(timing);
    if (state==='unavailable') {
      const missingDate=then.day!==null && latest.day!==null;
      result.append(node('p',missingDate?
        'At least one copy lacks an IRCC edition date. We need an edition date for each estimate to compare them.':
        'We leave missing or withdrawn estimates as published, without substituting an older number.'));
    }
    if (scale) result.append(node('p','Methods can change between editions. The difference cannot tell you how many days you have left.'));
    const record=node('button','See the starting record');
    record.type='button';
    record.onclick=()=>showRecord(then);
    result.append(record);
    drawTrail(estimateTrail(rows,then),program,country);
  }
  before.addEventListener('change',update);
  field.addEventListener('input',()=>{before.checked=false;update();});
  field.addEventListener('change',update);
  window.addEventListener('pagehide',()=>{field.value='';update();});
  return (observations,selectedProgram,context,selectedCountry)=>{
    program=selectedProgram;
    country=selectedCountry;
    rows=observations;
    $('filing').hidden=$('filing-jump').hidden=!rows.length;
    $('filing-context').textContent=context||'';
    if (rows.length) inventory(program,snapshots);
    if (jump && rows.length && $('selection-warning').hidden) {
      jump=false;
      requestAnimationFrame(()=>{if (location.hash==='#filing') $('filing').scrollIntoView();});
    }
    update();
  };
}
