import {drawer} from './drawer.mjs';
import {breakdown, sources, valid, drawerLink} from './model-drawer.mjs?v=2';

const $ = id => document.getElementById(id);
const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const count = n => n === null ? '—' : n.toLocaleString('en-CA');
const first = $('volume-first'), second = $('volume-second');
let data, selected;

function cell(tr, value, max) {
  const item = tr.insertCell();
  item.textContent = count(value);
  if (value === null) return;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg');
  svg.setAttribute('aria-hidden','true');
  const bar = document.createElementNS(ns,'rect');
  bar.setAttribute('width',(value/max*100)+'%');
  bar.setAttribute('height','100%');
  bar.setAttribute('fill','currentColor');
  svg.append(bar);
  item.append(svg);
}

function render() {
  const a = first.value, b = second.value;
  selected = [a,b];
  const result = breakdown(data.rows,a,b);
  const {common,change} = result;
  const paired = common.map(r => months[r.month-1]);
  const amount = Math.abs(result.first-result.second);
  const direction = result.first > result.second ? 'more' : 'fewer';
  const percent = change === null ? '' : ' ('+Math.abs(change*100).toFixed(1)+'%)';
  $('volume-period').textContent = paired.length ? 'Shared months · '+paired.join(', ') : 'No shared months';
  $('volume-gap').textContent = !paired.length ? 'Choose another pair of years' :
    amount ? count(amount)+' '+direction+' people in '+a+percent : 'Equal totals';
  $('volume-summary').textContent = count(result.first)+' in '+a+' · '+count(result.second)+' in '+b;
  $('year-one').textContent = a;
  $('year-two').textContent = b;
  const max = Math.max(1,...result.months.flatMap(r => [r.a,r.b]));
  $('volume-months').replaceChildren(...result.months.map(r => {
    const tr = document.createElement('tr'), th = document.createElement('th');
    th.scope = 'row';
    th.textContent = months[r.month-1];
    tr.append(th);
    cell(tr,r.a,max);
    cell(tr,r.b,max);
    const gap = r.a === null || r.b === null ? null : r.a-r.b;
    tr.insertCell().textContent = (gap>0 ? '+' : '')+count(gap);
    return tr;
  }));
  const detail=$('detail-month');
  const saved=detail.value;
  $('volume-detail').hidden=!common.length;
  detail.replaceChildren(...common.map(r=>new Option(months[r.month-1], String(r.month))));
  if(common.length) {
    detail.value=common.some(r=>String(r.month)===saved)?saved:String(common.at(-1).month);
    detail.onchange=()=>{
      const month=Number(detail.value);
      $('detail-link').href=drawerLink(a,b,month);
      $('detail-link').textContent='Open '+months[month-1]+' '+[a,b].sort().join(' and ')+' →';
    };
    detail.onchange();
  }
  $('volume-share').href = new URL('./#permit-volume?a='+a+'&b='+b,import.meta.url);
}

async function view() {
  const [hash,query] = location.hash.split('?');
  const active = hash === '#permit-volume';
  $('volume-link').hidden = false;
  $('volume-link').textContent = active ? '← Processing times' : 'Study permit volume';
  $('volume-link').href = active ? '#estimates' : '#permit-volume';
  $('main').classList.toggle('show-volume',active);
  $('volumes').hidden = !active;
  if (!active) return;
  $('volume-status').textContent = 'Checking monthly records…';
  try {
    data ??= await drawer(sources[0],valid);
    const years = [...new Set(Object.keys(data.rows).map(period=>period.slice(0,4)))].sort().reverse();
    if (years.length < 2) throw new Error('Missing comparison year');
    const queryYears = new URLSearchParams(query);
    const [a,b] = query ? [queryYears.get('a'),queryYears.get('b')] : selected ?? years;
    for (const select of [first,second]) select.replaceChildren(...years.map(y=>new Option(y,y)));
    const available = years.includes(a) && years.includes(b) && a!==b;
    first.value = available ? a : years[0];
    second.value = available ? b : years[1];
    $('volume-status').textContent = available ? '' : 'This pair is unavailable. Showing the latest two years.';
    $('volume-checked').textContent = data.origin+' · checked '+data.checked.slice(0,10)+' · records through '+Object.keys(data.rows).sort().at(-1)+'.';
    render();
    $('volume-comparison').hidden = false;
  } catch {
    $('volume-status').textContent = 'A monthly comparison is unavailable. Open the source below or return to processing times.';
  }
}

for (const select of [first,second]) select.onchange = () => {
  if (first.value === second.value) {
    if (select === first) second.value = selected[0];
    else first.value = selected[1];
  }
  $('volume-status').textContent = '';
  render();
  history.replaceState(history.state,'',$('volume-share').hash);
};
addEventListener('hashchange', view);
view();
