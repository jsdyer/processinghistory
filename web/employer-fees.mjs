import {countryPicker} from './country-picker.mjs';
import {costs} from './fee-model.mjs';

const get = id => document.getElementById(id);
const money = amount => '$'+amount.toLocaleString('en-CA');
const people = get('people'), presets = [...document.querySelectorAll('[data-size]')];
function node(tag,text) {
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
}
function render() {
  const n=people.valueAsNumber;
  const c=costs(n,get('offers').checked,get('applications').checked);
  for (const button of presets) button.setAttribute('aria-pressed',String(+button.dataset.size===n));
  get('group-case').hidden=!c;
  if (!c) {
    get('fee-rows').textContent='Enter a whole number from 1 to 10,000.';
    return;
  }
  const examples=[
    ['Low-wage LMIA · fee applies', c.lmia, '$1,000 per position'],
    ['Standard compliance fee', c.standard, '$230 per offer'],
    ['Performing group · compliance fee', c.employer, c.cappedOffer ? 'Group rate for simultaneous offers' : 'Standard rate per person'],
    ['Exempt primary agriculture position', 0, 'No LMIA processing charge']
  ];
  get('fee-rows').replaceChildren(...examples.map(([label,amount,note])=>{
    const row=node('div',''),track=node('span',''),fill=node('i','');
    track.setAttribute('aria-hidden','true');
    fill.style.width=100*amount/c.lmia+'%';
    track.append(fill);
    row.append(node('strong',label),node('b',money(amount)),track,node('small',note));
    return row;
  }));
  const employer=c.cappedOffer?'Group compliance fee':'$230 per offer';
  const permit=c.cappedApplication?'Group application fee':'$155 per permit';
  get('receipt').replaceChildren(
    node('p',n<3?'Both group rates require at least three people.':'The two charges have separate tests.'),
    node('strong',money(c.employer)+' employer total'),node('p',employer),
    node('strong',money(c.applicants)+' for all applicants'),node('p',permit),
    node('p','Difference from paying individually across both charges · '+money(c.standard+155*n-c.employer-c.applicants))
  );
}
for (const button of presets) button.onclick=()=>{people.value=button.dataset.size;render();};
for (const id of ['people','offers','applications']) get(id).oninput=render;
const country=location.hash.slice(1);
if ([...get('origin').options].some(o=>o.value===country)) get('origin').value=country;
countryPicker(get('origin'));
render();
document.querySelector('.fee-lab').hidden=false;
