import {atFiling} from './filing-model.mjs';
import {readable} from './model.mjs?v=5';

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

export function filingPanel(showRecord) {
  const snapshots=JSON.parse($('filing').dataset.inventory);
  const field=$('filing-date'), clear=$('filing-clear'), result=$('filing-output');
  let rows=[];
  field.max=today();
  field.value='';
  clear.onclick=()=>{field.value='';update();field.focus();};
  $('filing-jump').onclick=()=>{
    field.focus({preventScroll:true});
    $('filing').scrollIntoView({block:'start'});
  };

  function update() {
    field.max=today();
    clear.hidden=!field.value && !field.validity.badInput;
    result.replaceChildren();
    if (!rows.length) return;
    const comparison=atFiling(rows,field.value,field.max);
    const {state,then,latest,editionAge}=comparison;
    if (field.validity.badInput || state==='invalid') {
      result.append(node('p','Choose a complete date up to today.'));
      return;
    }
    if (state==='empty') return;
    if (state==='before') {
      result.append(node('p','No capture on or before that date. The first saved copy is from '+readable(comparison.first)+'.'));
      return;
    }
    if (state==='invalid-history') {
      result.append(node('p','These dates cannot be compared. Check the original records below.'));
      return;
    }
    const pair=node('div','');
    pair.className='filing-pair';
    for (const [label,record] of [['Saved by your date',then],['Latest saved',latest]]) {
      const part=node('div','');
      part.append(node('span',label),node('strong',record.label),
        node('small','IRCC edition · '+readable(record.issued)),
        node('small','Saved · '+readable(record.date)));
      pair.append(part);
    }
    const explanation={
      unavailable:'A dated duration is missing. We leave the difference blank.',
      same:'No newer capture is available for comparison.',
      revision:'Same IRCC edition, later copy · '+comparison.difference,
      compared:'Change in the published estimate · '+comparison.difference
    };
    result.append(pair,node('p',explanation[state]));
    const note='Copy saved '+age(comparison.age)+(editionAge===null?' · Edition date unavailable':' · Edition dated '+age(editionAge))+'.';
    result.append(node('p',note+(editionAge>28 || comparison.age>28?' There is a long gap. We cannot confirm what was displayed that day.':'')));
    if (then.date===field.value) result.append(node('p','The copy could have been saved after you applied that day.'));
    if (state==='unavailable') result.append(node('p','We keep missing or withdrawn estimates visible instead of filling them from older copies.'));
    if (state==='revision' || state==='compared')
      result.append(node('p','This compares published figures. It cannot tell you how many days you have left.'));
    const record=node('button','Show this saved copy in the table');
    record.type='button';
    record.onclick=()=>showRecord(then);
    result.append(record);
  }
  field.addEventListener('input',update);
  field.addEventListener('change',update);
  window.addEventListener('pagehide',()=>{field.value='';update();});
  return (observations,program,context)=>{
    rows=observations;
    $('filing').hidden=$('filing-jump').hidden=!rows.length;
    $('filing-context').textContent=context||'';
    if (rows.length) inventory(program,snapshots);
    update();
  };
}
