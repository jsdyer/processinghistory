import {showBetween} from './between.mjs';
import {startSelection, showAlternatives, enableFilters, resetFilters, filterRecords, showActions} from './archive.mjs';
import {chartTicks} from './archive-model.mjs';
import {filingPanel} from './filing.mjs?v=3';
import {compareCountries} from './compare.mjs?v=3';
import {countryPicker} from './country-picker.mjs';
import {observations, chartWindow, readable, editionStats} from './model.mjs?v=7';
import {changeLabel} from './compare-model.mjs?v=2';
import {showInsights} from './insights.mjs?v=2';
const $=id=>document.getElementById(id), base=new URL('.',import.meta.url);
// The active URL can switch between a preset subdirectory and the root.
for (const path of ['reading-the-estimates/', 'records/']) {
  for (const guide of document.querySelectorAll('a[href$="'+path+'"]')) {
    guide.href=new URL(path,base);
  }
}
const hashes=JSON.parse($('main').dataset.hashes);
async function read(path) {
  // Reject mismatched country or provenance files even if the lengths agree.
  const integrity=hashes[path.split('/').at(-1)];
  if (!integrity) throw new Error('Unknown archive file.');
  const r=await fetch(new URL(path,base),{integrity,cache:'no-cache'});
  if(!r.ok)throw new Error('Could not load this history.');
  return r.json();
}
const profileCodes = new Set($('main').dataset.countryProfiles.split(' '));
function showCountryProfile(country) {
  const study=new URL('.',base);
  study.search=new URLSearchParams({program:'study',country});
  $('study-country').href=study;
  $('study-country').textContent='Study permit estimates · '+$('country').selectedOptions[0].text;
  $('fees').href = new URL('employer-fees/#'+country,base);
  const a = $('country-profile');
  a.hidden = !profileCodes.has(country);
  if (!a.hidden) {
    a.href = new URL('records/' + country.toLowerCase() + '/', base);
    a.textContent = 'Compare all four application types for ' + $('country').selectedOptions[0].text;
  }
}
const cache = new Map();
function historyData(path) {
  if (!cache.has(path)) {
    cache.set(path, read(path).catch(error => {
      cache.delete(path);
      throw error;
    }));
  }
  return cache.get(path);
}
function revealRecord(record) {
  resetFilters();
  const index=rows.indexOf(record);
  if (index<0) return;
  visible=Math.max(visible,rows.length-index);
  drawTable();
  // Keep the private selection separate from the shareable edition picker.
  const target=$('records').children[rows.length-1-index];
  target.tabIndex=-1;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'center'});
}
const showFiling=filingPanel(revealRecord);
let seq=0,rows=[],visible=12;
function drawTable(){
  $('records').replaceChildren(...filterRecords(rows,visible).map(r=>{
    const tr=document.createElement('tr');
    if(r===selected)tr.id='selected-observation';
    for(const s of [r.date,r.issued,r.label]){const td=document.createElement('td');td.textContent=s;tr.append(td);}
    const td=document.createElement('td'),a=document.createElement('a');a.href=r.source;a.textContent='Source';td.append(a);tr.append(td);return tr;
  }));
}
let selected=null, inspectedDate=null, spanDays=90;
const windowButtons=[...$('windows').querySelectorAll('button')];
function drawChart() {
  if (!rows.length) return;
  function usable(span) {
    return chartWindow(rows,span).filter(r=>r.day!==null).length>=2;
  }
  if (spanDays && !usable(spanDays)) spanDays=0;
  for (const button of windowButtons) {
    const span=Number(button.dataset.span);
    button.disabled=!!span && !usable(span);
    button.setAttribute('aria-pressed',String(spanDays===span));
  }
  plot(chartWindow(rows,spanDays),rows);
}
for (const b of windowButtons) b.onclick=()=>{
  spanDays=Number(b.dataset.span);
  drawChart();
};
function clearComparison() {
  for(const id of ['movement','before']) {
    $(id).textContent='';
    $(id).hidden=true;
  }
  $('before').onclick=null;
  $('archive-note').hidden=true;
  $('extend-comparison').hidden=true;
}
function markComparison(row,latest) {
  selected=row;
  $('report-feedback').replaceChildren();
  $('movement').dataset.direction = row.day===latest.day?'same':row.day<latest.day?'up':'down';
  $('movement').textContent=changeLabel(row.label,latest.label);
  $('movement').hidden=false;
  $('before').textContent='Was '+row.label+' on '+readable(row.issued)+' →';
  $('before').hidden=false;
  if (!chartWindow(rows,spanDays).includes(row)) spanDays=0;
  extendComparison(row,latest);
  drawTable();
  drawChart();
}
function plot(rows,allRecords) {
  const numeric=rows.filter(r=>r.day!==null);
  $('curve').replaceChildren();
  $('timeline').hidden=!numeric.length;
  if(!numeric.length)return;
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  const width=Math.max(240,$('curve').clientWidth),height=width<450?160:192,margin=15;
  const ticks=chartTicks(numeric.map(r=>r.day));
  const left=14+String(ticks.at(-1)).length*8;
  const dates=rows.map(r=>Date.parse(r.date)),first=dates[0],span=dates.at(-1)-first||1;
  const level=day=>height-margin-(height-2*margin)*(day-ticks[0])/(ticks.at(-1)-ticks[0]);
  svg.setAttribute('role','img');svg.setAttribute('aria-label','Historical observations in days. Dots mark available dates. Exact values are in the table.');svg.style.width='100%';svg.setAttribute('viewBox','0 0 '+width+' '+(height+30));
  function add(tag,attrs,label){const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));if(label)el.textContent=label;svg.append(el);return el;}
  for(const tick of ticks) {
    const y=level(tick);
    add('line',{x1:left,x2:width-margin,y1:y,y2:y,stroke:'#dbe6eb'});
    add('text',{x:left-10,y:y+4,'font-size':12,'text-anchor':'end'},String(tick));
  }
  const dateLabel=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  const places=dates.length===1 ? [0] : width>495 && dates.length>2 ? [0,.5,1] : [0,1];
  for (const fraction of places) {
    const date=new Date(first+Math.round(span*fraction/86400000)*86400000);
    add('text',{x:left+(width-left-margin)*fraction,y:height+9,'font-size':12,
      'text-anchor':fraction===0?'start':fraction===1?'end':'middle'},dateLabel.format(date));
  }
  // Join neighbouring daily observations only. A skipped date must remain a gap.
  // Both the SVG and the range use elapsed UTC days, including gaps.
  const days=dates.map(date=>(date-first)/86400000);
  const last=days.at(-1);
  const x=r=>left+(width-left-margin)*(Date.parse(r.date)-first)/span;
  function closest(day){
    let lo=0,hi=days.length-1;
    while(lo<hi){
      const m=(lo+hi)>>1;
      if(day>(days[m]+days[m+1])/2)lo=m+1;else hi=m;
    }
    return lo;
  }
  const y=r=>level(r.day);
  if (numeric.length<=28) {
    for(const row of numeric) {
      add('line',{x1:x(row),x2:x(row),y1:y(row),y2:height-margin,
        stroke:'#bfd8e5','stroke-dasharray':'3 3','stroke-width':1.3});
    }
  }
  for(let i=1;i<numeric.length;i++){
    const a=numeric[i-1],b=numeric[i];
    if(Date.parse(b.date)-Date.parse(a.date)===86400000)
      add('line',{x1:x(a),y1:y(a),x2:x(b),y2:y(b),stroke:'#39778b','stroke-width':1.6});
  }
  const markedHere=selected && rows.includes(selected);
  if (markedHere) {
    add('line',{x1:left,x2:width-margin,y1:y(selected),y2:y(selected),
      stroke:'#cb6536','stroke-dasharray':'5 4','stroke-width':1.3});
  }
  for(const r of [...numeric.filter(r=>r!==selected),...(markedHere?[selected]:[])]) {
    const marked=r===selected;
    const point=add('circle',{cx:x(r),cy:y(r),r:marked?6:numeric.length<=28?4.7:2.9,fill:marked?'#de571b':'#006d78',stroke:numeric.length<=28||marked?'#fff':'none','stroke-width':1.4});
    point.dataset.date=r.date;
  }
  // Inspect the nearest saved observation horizontally, even between small dots.
  // Keep this cursor independent of the orange comparison and its share link.
  const frame=document.createElement('div'),tip=document.createElement('div');
  frame.className='plot-frame';
  tip.className='plot-tip';
  tip.hidden=true;
  tip.setAttribute('aria-hidden','true');
  const line=add('line',{'data-cursor':'',y1:margin,y2:height-margin,stroke:'#163936','stroke-dasharray':'4 3'});
  const ring=add('rect',{width:16,height:16,rx:8,fill:'none',stroke:'#102f4a','stroke-width':2});
  for(const item of [line,ring])item.setAttribute('pointer-events','none');
  const slider=document.createElement('input');
  slider.type='range';slider.min=0;slider.max=last||1;slider.step=1;
  slider.disabled=!last;
  // The thumb centre stops half a thumb inside each end of the input.
  slider.style.setProperty('--left',100*left/width+'%');
  slider.style.setProperty('--right',100*margin/width+'%');
  slider.id='inspect-date';slider.setAttribute('aria-label','Inspect saved observation by date');
  const readout=document.createElement('div'),value=document.createElement('strong');
  const when=document.createElement('span'),source=document.createElement('a');
  readout.className='plot-readout';source.textContent='Open source';
  const stepper=document.createElement('div');
  stepper.className='copy-steps';
  const announcement=document.createElement('span');
  announcement.setAttribute('role','status');
  announcement.className="copy-announcement";
  function stepButton(label,delta) {
    const button=document.createElement('button');
    button.type='button';
    button.textContent=delta<0?'← Earlier':'Later →';
    button.setAttribute('aria-label',label);
    button.onclick=()=>{
      pin(pinned+delta);
      announcement.textContent=value.textContent+'. '+when.textContent;
    };
    stepper.append(button);
    return button;
  }
  const earlier=stepButton('Earlier saved copy',-1);
  const later=stepButton('Later saved copy',1);
  stepper.hidden=rows.length<2;
  const use=document.createElement('button');
  use.type='button';
  use.className='use-edition';
  use.textContent='Compare with latest';
  use.onclick=()=>{
    const row=rows[pinned];
    const menu=$('edition');
    if (!menu.querySelector('option:checked') || !eligible.has(row)) return;
    menu.value=row.issued;
    menu.dispatchEvent(new Event('change'));
    $('estimate').setAttribute('tabindex','-1');
    $('estimate').focus({preventScroll:true});
    $('result').scrollIntoView({block:'nearest'});
  };
  const eligible=new Set(editionStats(allRecords).prior);
  readout.append(value,when,stepper,source,use);
  frame.append(svg,tip);
  $('curve').append(frame,slider,readout,announcement);
  let pinned=rows.findIndex(r=>r.date===inspectedDate);
  if(pinned<0)pinned=rows.length-1;
  function pin(i,floating=false){
    if(i<0||i>=rows.length)return;
    pinned=i;
    announcement.textContent='';
    inspectedDate=rows[i].date;
    show(i,floating);
  }
  function show(i,floating=false){
    earlier.disabled=pinned===0;
    later.disabled=pinned===rows.length-1;
    const r=rows[i],px=x(r),py=r.day===null?height/2:y(r);
    const label=r.label+(r.day!==null&&/week/i.test(r.label)?' ('+r.day+' days)':'');
    use.hidden=!eligible.has(rows[pinned]) || rows[pinned]===selected;
    value.textContent=label;
    when.textContent='Saved '+r.date+' UTC · IRCC edition '+r.issued;
    source.href=r.source;
    slider.value=days[i];
    slider.setAttribute('aria-valuetext',when.textContent+' · '+label);
    line.setAttribute('x1',px);line.setAttribute('x2',px);
    ring.style.display=r.day===null?'none':'';
    ring.setAttribute('x',px-8);ring.setAttribute('y',py-8);
    tip.hidden=!floating;
    if(floating){
      tip.textContent=r.date+' · '+label+'\nIRCC edition '+r.issued;
      const scale=frame.clientWidth/width;
      tip.style.left=Math.max(0,Math.min(frame.clientWidth-tip.offsetWidth,px*scale-tip.offsetWidth/2))+'px';
      tip.style.top=(py<height/2?py*scale+13:py*scale-tip.offsetHeight-13)+'px';
    }
  }
  function nearest(event){
    const rect=svg.getBoundingClientRect();
    const px=(event.clientX-rect.left)*width/rect.width;
    return closest((px-left)*last/(width-left-margin));
  }
  svg.onpointermove=e=>show(nearest(e),true);
  svg.onpointerdown=e=>pin(nearest(e),true);
  svg.onpointerleave=svg.onpointercancel=()=>show(pinned);
  slider.oninput=()=>pin(closest(slider.valueAsNumber));
  slider.onkeydown=e=>{
    const delta={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-10,PageUp:10}[e.key];
    if(!delta)return;
    e.preventDefault();
    pin(Math.max(0,Math.min(rows.length-1,closest(slider.valueAsNumber)+delta)));
  };
  show(pinned);
  if(selected) {
    const note=document.createElement('small');
    note.className='reference-label';
    note.textContent=markedHere ? 'Orange dot · '+selected.label+' in the '+selected.issued+' edition.' :
      'Comparison from '+selected.issued+' is outside this chart range.';
    $('curve').insertBefore(note,frame);
  }
}
// GC Service Inventory IDs refer to applications submitted outside Canada.
const serviceStandards = new Map([
  ['visitor-outside-canada', ['cic.1423', '1712', 'visitor visas']],
  ['supervisa', ['cic.1423', '1713', 'super visas']],
  ['study', ['cic.1428', '1714', 'study permits']],
  ['work', ['cic.SRV03051', 'STAN00005611', 'work permits']],
]);
function showStandard(program) {
  const row = serviceStandards.get(program);
  $('study-options').hidden = program !== 'study';
  $('standard-card').hidden = !row;
  if (!row) return;
  const [service, standard, label] = row;
  const link = $('standard-link');
  link.href = 'https://coolcode.ca/servicepromise/#' + new URLSearchParams({service, standard});
  link.textContent = 'See the target and results for ' + label + ' in Service Promise →';
}
const programNames = {
  'visitor-outside-canada': 'Canada Visitor Visa Processing Time',
  supervisa: 'Canada Super Visa Processing Time',
  study: 'Canada Study Permit Processing Time',
  work: 'Canada Work Permit Processing Time',
};
const presets = [...$('presets').querySelectorAll('a')].map(link => {
  // Resolve once while the document still has its original published path.
  const url = new URL(link.getAttribute('href'), location.href);
  link.href = url.href;
  return {program: link.dataset.program, country: link.dataset.country, title: link.textContent, url};
});
const canonicalLink = document.querySelector('link[rel="canonical"]');
const publicBase = canonicalLink ? new URL(location.pathname === base.pathname ? '.' : '..', canonicalLink.href) : null;
// Restored form values may differ from the evidence in the server-rendered table.
let shown = {program: $('main').dataset.startProgram, country: $('main').dataset.startCountry};
function selectionFromAddress() {
  const address = new URL(location.href);
  const preset = presets.find(p => p.url.pathname === address.pathname) || presets[0];
  $('selection-warning').hidden=true;
  for (const key of ['program', 'country']) {
    const value = address.searchParams.get(key);
    const valid=[...$(key).options].some(option => option.value === value);
    if (value!==null && !valid) $('selection-warning').hidden=false;
    $(key).value = valid ? value : preset[key];
  }
}
function describeSelection(program, country, rootLanding) {
  const preset = presets.find(p => p.program === program && p.country === country);
  const countryName = $('country').selectedOptions[0].text;
  const programName = $('program').selectedOptions[0].text;
  const context = programName + ' · ' + countryName;
  const title = rootLanding ? $('main').dataset.title :
    (preset?.title || (programNames[program] || programName) + ' · ' + countryName);
  const description = rootLanding ? $('main').dataset.description :
    'Follow IRCC’s published ' + programName.toLowerCase() + ' estimates for ' +
    countryName + ' over time, with original evidence and a CSV download.';
  const share = new URL(preset?.url || base);
  if (!preset) share.search = new URLSearchParams({program, country});
  return {context, title, description, share, canonical: rootLanding ? base : (preset?.url || base)};
}
function renderHeading({title, description, canonical, context}) {
  $('heading').textContent = title;
  $('lead').textContent = description;
  document.title = title + ' · CoolCode';
  $('context').textContent = context;
  $('history-title').querySelector('span').textContent = ' · ' + context;
  document.querySelector('meta[name="description"]').content = description;
  document.querySelector('meta[property="og:title"]').content = document.title;
  document.querySelector('meta[property="og:description"]').content = description;
  if (publicBase) {
    const canonicalURL = new URL(canonical.pathname.slice(base.pathname.length), publicBase);
    canonicalLink.href = canonicalURL;
    document.querySelector('meta[property="og:url"]').content = canonicalURL.href;
    const schema = document.querySelector('script[type="application/ld+json"]');
    const graph = JSON.parse(schema.textContent);
    const app = graph['@graph'][0];
    Object.assign(app, {name:title, description, url:canonicalURL.href, '@id':canonicalURL.href+'#application'});
    schema.textContent = JSON.stringify(graph);
  }
}
let timelineAddress;
async function change(pushAddress = false) {
  const ticket = ++seq, program = $('program').value, country = $('country').value;
  const rootLanding = !pushAddress && location.pathname === base.pathname &&
    !['program','country'].some(key => new URLSearchParams(location.search).has(key));
  const view = describeSelection(program, country, rootLanding);
  $('between').hidden=true;
  startSelection();
  renderHeading(view);
  showCountryProfile(country);
  showStandard(program);
  $('share').href = view.share;
  if(pushAddress) $('selection-warning').hidden=true;
  if (pushAddress && location.href !== view.share.href) history.pushState(null, '', view.share);
  timelineAddress=location.pathname+location.search;
  const path = 'series/' + program + '/' + country;
  $('csv').href = new URL(path + '.csv',base);
  $('rss').href = new URL(path + '.rss',base);
  $('retry').hidden = true;
  $('more').hidden = true;
  $('status').textContent = 'Loading history for ' + view.context + '…';
  $('result').setAttribute('aria-busy', 'true');
  if (shown?.program !== program || shown?.country !== country) {
    shown = null;
    showFiling([]);
    rows = [];
    inspectedDate=null;
    selected=null;
    clearComparison();
    spanDays=90;
    $('insights').hidden=true;
    $('estimate').textContent = 'Loading…';
    $('issued').textContent = '';
    $('records').replaceChildren();
    $('curve').replaceChildren();
    $('timeline').hidden=true;
  }
  // The heading, controls and links now describe this selection. Any stale rows are gone.
  document.documentElement.classList.remove('opening');
  try {
    const [provenance, data] = await Promise.all([
      historyData('series/provenance.json'), historyData('series/' + country + '.json')
    ]);
    if (ticket !== seq) return;
    rows = observations(data[program], provenance, program);
    const latest = rows.at(-1);
    $('estimate').classList.toggle('long-answer',latest.day===null);
    showAlternatives(data,provenance);
    enableFilters(rows,()=>{visible=12;drawTable();});
    $('estimate').textContent = latest.label;
    const checked=document.createElement('span');
    checked.textContent='· Checked '+readable($('main').dataset.checked);
    $('issued').replaceChildren('IRCC estimate · '+readable(latest.issued)+' ',checked);
    visible = 12;
    shown = {program, country};
    showFiling(rows,program,view.context,country);
    selected=null;
    clearComparison();
    const stats=editionStats(rows);
    showInsights(stats,row=>markComparison(row,latest));
    if(!selected){
      const last=stats.historical;
      const note=$('archive-note');
      note.hidden=false;
      if(last) {
        note.textContent='Historical estimate only';
        const link=$('before');
        link.textContent=last.label+' on '+readable(last.issued)+' · Show saved row →';
        link.href='#observations';
        link.onclick=event=>{event.preventDefault();revealRecord(last);};
        link.hidden=false;
      } else {
        note.textContent=latest.day===null?'No dated estimate in this archive for this selection.':
          'No earlier dated estimate to compare.';
      }
      drawTable();drawChart();
    } else $('before').href='#insights';
    showActions();
    showBetween(rows,program,country,revealRecord,url=>{
      history.pushState(null,'',url);
      selectionFromAddress();
      syncCountry();
      change().then(()=>$('between-next').focus({preventScroll:true}));
    });
    $('status').textContent = '';
  } catch {
    if (ticket !== seq) return;
    if (!shown) $('estimate').textContent = 'History unavailable';
    $('status').textContent = 'Could not load the full history for ' + view.context + '.';
    $('retry').hidden = false;
  } finally {
    if (ticket === seq) $('result').setAttribute('aria-busy', 'false');
  }
}
for (const selector of [$('program'), $('country')]) {
  selector.addEventListener('change', () => change(true));
}
$('search').onsubmit=event=>event.preventDefault();
const syncCountry=countryPicker($('country'));
addEventListener('popstate', () => {
  // Jumping to the comparison section must not reset a custom baseline.
  if (timelineAddress===location.pathname+location.search) return;
  selectionFromAddress();
  syncCountry();
  change();
});
$('more').onclick = () => { visible += 50; drawTable(); };
$('retry').onclick = () => change();
$('show-record').onclick = event=>{
  event.preventDefault();
  if(!selected)return;
  resetFilters();
  visible=Math.max(visible,rows.length-rows.indexOf(selected));
  drawTable();
  const target=$('selected-observation');
  target.tabIndex=-1;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'center'});
};
let plotWidth=0;
new ResizeObserver(([entry])=>{
  if(entry.contentRect.width!==plotWidth){plotWidth=entry.contentRect.width;drawChart();}
}).observe($('curve'));
selectionFromAddress();
syncCountry();
const extendComparison=compareCountries(historyData,presets);
change();
