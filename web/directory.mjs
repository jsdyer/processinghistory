import {countryIndex, matches} from './country-picker.mjs';

const field = document.getElementById('directory-search');
const reset = document.getElementById('directory-reset');
const groups = document.getElementById('directory-groups');
const results = document.getElementById('directory-results');
const status = document.getElementById('directory-status');
const entries = new Map([...groups.querySelectorAll('[data-code]')].map(item => [item.dataset.code, item]));
const countries = countryIndex([...entries].map(([value, node]) => ({value, text:node.textContent})));

function filter() {
  const query = field.value.trim();
  const hits = query ? matches(countries, query) : countries;
  groups.hidden = Boolean(query);
  results.hidden = !query;
  reset.disabled = !field.value;
  results.replaceChildren(...(query ? hits.map(hit => entries.get(hit.value).cloneNode(true)) : []));
  status.textContent = !query ? countries.length + ' countries and territories · Browse by letter below.'
    : hits.length ? hits.length + (hits.length === 1 ? ' match' : ' matches') + ' · Best matches first.'
    : 'No matches. Try a different spelling or use the full archive below.';
}

function clear() {
  field.value = '';
  filter();
  field.focus();
}

field.addEventListener('input', filter);
field.addEventListener('keydown', event => {
  if (event.isComposing) return;
  if (event.key === 'Escape') clear();
  if (event.key === 'Enter' && !results.hidden) {
    event.preventDefault();
    results.querySelector('a')?.click();
  }
});
reset.addEventListener('click', clear);
window.addEventListener('pageshow', filter);
filter();
document.getElementById('guide-finder').hidden = false;
