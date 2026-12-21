import {otherEstimates, tableRows} from './archive-model.mjs';
import {readable} from './model.mjs?v=7';
const get = id => document.getElementById(id);
const node = (tag,text) => {
  const el = document.createElement(tag);
  if (text!==undefined) el.textContent=text;
  return el;
};

const shortName = (name,id) => id === 'visitor-outside-canada' ? 'Visitor visa' : name;

export function startSelection() {
  const program = get('program');
  get('program-compact').textContent = shortName(program.selectedOptions[0].text,program.value);
  get('alternatives').hidden = get('report-tools').hidden = get('table-options').hidden = true;
  get('report-feedback').replaceChildren();
  get('other-programs').replaceChildren();
  get('print-selection').textContent = get('print-address').textContent = '';
  resetFilters();
}

export function showAlternatives(data, provenance) {
  const country = get('country').selectedOptions[0].text;
  const select = get('program');
  const others = otherEstimates([...select.options],select.value,data,provenance);
  get('also-title').textContent='Also from ' + country;
  const buttons = others.map(item => {
    const button = node('button');
    button.type = 'button';
    button.title = item.name + ' · ' + country;
    button.dataset.application = item.program;
    const name = node('span', shortName(item.name,item.program));
    name.append(node('small',readable(item.issued)));
    button.append(name, node('strong', item.label));
    button.onclick = () => {
      select.value = item.program;
      select.dispatchEvent(new Event('change',{bubbles:true}));
      select.focus({preventScroll:true});
      get('search').scrollIntoView({block:'nearest'});
    };
    return button;
  });
  get('other-programs').replaceChildren(...buttons);
  const profile = get('country-profile');
  get('full-profile').href = profile.hidden ? get('all-profiles').href : profile.href;
  get('full-profile').textContent = profile.hidden ? 'Country directory →' : 'Full country profile →';
  get('alternatives').hidden = !buttons.length;
}

export function resetFilters() {
  get('table-year').value='';
  get('collapse-editions').checked=false;
}

export function enableFilters(rows, draw) {
  const years = [...new Set(rows.map(row=>row.date.slice(0,4)))].reverse();
  const menu = get('table-year');
  menu.replaceChildren(new Option('All years',''), ...years.map(y=>new Option(y,y)));
  menu.onchange = get('collapse-editions').onchange = draw;
  get('reset-table').onclick = () => { resetFilters(); draw(); menu.focus(); };
  get('table-options').hidden = false;
}

export function filterRecords(rows,limit) {
  const year = get('table-year').value, lastOnly = get('collapse-editions').checked;
  const filtered = tableRows(rows,year,lastOnly);
  get('reset-table').hidden = !year && !lastOnly;
  get('table-total').textContent = filtered.length
    ? 'Showing ' + Math.min(limit,filtered.length) + ' of ' + filtered.length + (lastOnly?' editions':' copies')
    : 'No matching copies. Try all years or clear the filters.';
  get('more').hidden = filtered.length <= limit;
  return filtered.slice(-limit).reverse();
}

export function showActions() {
  // Use URLs assembled exclusively from published choices and edition dates.
  // A private application date never participates in the summary or its links.
  const feedback = get('report-feedback');
  get('report-tools').hidden=false;
  const url = () => get('compare-controls').hidden ? get('share').href : get('compare-link').href;
  get('copy-report').onclick = async () => {
    const address = url();
    try {
      await navigator.clipboard.writeText(address);
      if (address===url()) feedback.textContent='History link copied. Your application date stays private.';
    } catch {
      if (address!==url()) return;
      const input=node('input');
      input.readOnly=true;
      input.setAttribute('aria-label','History link');
      input.value=address;
      feedback.replaceChildren('Copy this link. It contains only public information.',input);
      input.select();
    }
  };
  get('print-report').onclick = () => {
    get('print-selection').textContent=get('compare-controls').hidden ? get('archive-note').textContent :
      get('change').textContent;
    get('print-address').textContent=url();
    document.body.classList.add('print-history');
    window.addEventListener('afterprint',()=>document.body.classList.remove('print-history'),{once:true});
    window.print();
  };
}
