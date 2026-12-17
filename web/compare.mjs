import {earlierDate, comparison, editions, selectedCodes, windowDates} from './compare-model.mjs';
const get=id=>document.getElementById(id);
const base=new URL('.',import.meta.url);
const format=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const readable=iso=>format.format(new Date(iso));
function make(type,label,cls) {
  const el=document.createElement(type);
  if (label) el.textContent=label;
  if (cls) el.className=cls;
  return el;
}
function link(label,url) {
  const a=make('a',label);
  a.href=new URL(url,base);
  return a;
}
function options(select,list,selected) {
  select.replaceChildren(...list.map(([key,label])=>new Option(label,key)));
  select.value=selected;
}
function values(id) {
  return new Map([...get(id).options].map(o=>[o.value,o.text]));
}

export function comparisonHash(program, codes, start, end) {
  return '#compare?'+new URLSearchParams({program,countries:codes.join(','),from:start,to:end});
}

export function compareCountries(load, presets) {
  const programs=values('program'), countries=values('country');
  const program=get('pair-program'), earlier=get('pair-from'), later=get('pair-to');
  const jump=get('countries-link'), add=get('pair-add'), panel=get('compare');
  const details=get('pair-dates'), record=get('pair-record');
  const notice=get('pair-notice'), loading=get('pair-loading');
  let codes, epoch=0;
  const available=()=>[...countries].filter(([code])=>!codes.includes(code));
  const title=code=>countries.get(code);

  function showRecord(code,cell,trigger) {
    const {source,date,label}=cell;
    const back=make('button','Back to the estimate');
    back.onclick=()=>{
      record.hidden=true;
      if (details.contains(trigger)) details.open=true;
      trigger.focus();
    };
    const dataPath='series/'+program.value+'/'+code+'.csv';
    const caption=title(code)+' · '+label;
    const origin=source.evidence.startsWith('https://www.canada.ca/')?'Live IRCC file (can change)':'Archived source';
    record.replaceChildren(
      make('h3',caption),
      make('p',programs.get(program.value)+' · IRCC edition '+readable(date)+'. Saved '+source.observed.replace('T',' ').replace('Z',' UTC')+'.'),
      make('p','In the CSV, find country '+code+' and source edition '+date+'. Use the saved time above if the date appears more than once.'),
      link('Download saved estimates',dataPath),' · ',link(origin,source.evidence),back);
    record.hidden=false;
    record.focus({preventScroll:true});
    record.scrollIntoView({block:'nearest'});
  }

  function amount(code,cell) {
    const button=make('button',cell.label,'pair-value');
    button.setAttribute('aria-label',title(code)+', '+readable(cell.date)+', '+cell.label+'. See saved record');
    button.onclick=()=>showRecord(code,cell,button);
    return button;
  }

  function card({cells,change},i) {
    const code=codes[i], last=cells.at(-1);
    const box=make('article'), row=make('div',null,'pair-country');
    const select=make('select');
    select.setAttribute('aria-label','Country '+(i+1));
    options(select,[...countries].filter(([c])=>c===code||!codes.includes(c)),code);
    select.onchange=()=>{codes[i]=select.value; refresh(i);};
    row.append(select);
    if (codes.length>2) {
      const remove=make('button','×');
      remove.setAttribute('aria-label','Remove '+title(code));
      remove.onclick=()=>{codes.splice(i,1);refresh(Math.min(i,codes.length-1));};
      row.append(remove);
    }
    const values=make('div',null,'pair-values');
    for(const cell of [cells[0],last]) {
      const entry=make('div');
      entry.append(make('small',readable(cell.date)),amount(code,cell));
      values.append(entry);
    }
    const params=new URLSearchParams({program:program.value,country:code});
    // The single-country chart always compares against its latest edition.
    // Only offer a dated handoff when the endpoints really match.
    const latest=last.date===later.options[0].value;
    if (latest && change!=='No comparison') params.set('baseline',cells[0].date);
    const history=link((latest?'Full history for ':'Latest estimate and history for ')+title(code),'?'+params);
    const changeText=make('h3',change);
    if (change==='No comparison') changeText.className='pair-missing';
    box.append(row,changeText,values,history);
    return box;
  }

  function render({range,lines}) {
    const url=new URL(base);
    url.hash=comparisonHash(program.value,codes,earlier.value,later.value);
    get('pair-share').href=url;
    history.replaceState(history.state,'',url.hash);
    options(add,[['','+ Add a country'],...available()],'');
    add.hidden=codes.length>=4||available().length===0;
    get('pair-rows').replaceChildren(...lines.map(card));
    get('pair-gap').hidden=lines.every(row=>row.change!=='No comparison');
    get('pair-archive').replaceChildren();
    details.open=false;
    const middle=range.slice(1,-1);
    details.hidden=!middle.length;
    details.querySelector('summary').textContent='See '+middle.length+' other saved '+(middle.length===1?'edition':'editions')+' between these dates';
    // Build a long historical range only if it is opened.
    details.ontoggle=()=>{
      if(!details.open||get('pair-archive').childElementCount)return;
      for(const [i,edition] of middle.entries()) {
        const row=make('div',null,'pair-edition');
        row.append(make('strong',readable(edition.date)));
        codes.forEach((code,j)=>{
          const name=make('div',title(code));
          name.append(amount(code,lines[j].cells[i+1]));
          row.append(name);
        });
        get('pair-archive').append(row);
      }
    };
    get('pair-results').hidden=false;
  }

  async function refresh(focus) {
    const key=++epoch;
    record.hidden=true;
    get('pair-results').hidden=true;
    get('pair-retry').hidden=true;
    loading.textContent='Loading the selected countries…';
    try {
      const [archive,...series]=await Promise.all([load('series/provenance.json'),...codes.map(code=>load('series/'+code+'.json'))]);
      if (key!==epoch) return;
      const data=comparison(archive,program.value,series,earlier.value,later.value);
      render(data);
      loading.textContent='';
      if (Number.isInteger(focus)) get('pair-rows').querySelectorAll('select')[focus]?.focus({preventScroll:true});
    } catch {
      if (key===epoch) failed();
    }
  }

  function failed() {
    loading.textContent='Could not load this comparison. Please retry or open a single history below.';
    get('pair-retry').hidden=false;
  }

  async function chooseDates(start,end) {
    const key=++epoch;
    get('pair-results').hidden=true;
    get('pair-retry').hidden=true;
    get('pair-periods').hidden=true;
    earlier.disabled=later.disabled=true;
    earlier.replaceChildren();
    later.replaceChildren();
    try {
      const archive=await load('series/provenance.json');
      if (key!==epoch) return;
      const dates=editions(archive,program.value).map(entry=>entry.date);
      const window=windowDates(dates,start,end);
      if (!window) {
        loading.textContent='There are fewer than two dated editions for this application.';
        return;
      }
      if (window.changed) notice.textContent='Those dates are unavailable. Showing the default dates below.';
      const choices=dates.reverse().map(date=>[date,readable(date)]);
      options(earlier,choices.slice(1),window.start);
      options(later,choices.slice(0,-1),window.end);
      earlier.disabled=later.disabled=false;
      constrain();
      refresh();
    } catch { if(key===epoch) failed(); }
  }

  function constrain() {
    for(const option of earlier.options) option.disabled=option.value>=later.value;
    for(const option of later.options) option.disabled=option.value<=earlier.value;
    const dates=[...earlier.options].filter(o=>!o.disabled).map(o=>o.value);
    for(const [id,date] of [
      ['pair-previous',dates[0]],['pair-month',earlierDate(dates,later.value,28)],
      ['pair-quarter',earlierDate(dates,later.value,90)]
    ]) {
      const shortcut=get(id);
      shortcut.hidden=!date;
      shortcut.setAttribute('aria-pressed', String(date===earlier.value));
      shortcut.onclick=()=>{earlier.value=date;earlier.dispatchEvent(new Event('change'));};
    }
    get('pair-periods').hidden=false;
  }
  function route() {
    const [view,query]=location.hash.split('?');
    const active=view==='#compare';
    ++epoch;
    get('main').classList.toggle('comparing',active);
    panel.hidden=!active;
    jump.hidden=countries.size<2;
    jump.textContent=active?'← Processing times':'Compare countries';
    jump.href=active?'#estimates':'#compare';
    if (!active) return;
    const params=new URLSearchParams(query);
    const requested=params.get('program'), selected=params.get('countries');
    const defaults=[get('country').value,...presets.map(p=>p.country)];
    codes=selectedCodes(selected,countries,defaults);
    options(program,[...programs],programs.has(requested)?requested:get('program').value);
    notice.textContent=(requested!==null&&requested!==program.value || selected!==null&&selected!==codes.join(','))?
      'Part of the link was unavailable. Check the example countries and application below.':'';
    chooseDates(params.get('from'),params.get('to'));
    get('pair-title').focus({preventScroll:true});
    window.scrollTo(0,0);
  }

  // Carry the chosen single-country baseline into the multi-country comparison.
  const extend=get('extend-comparison');
  function extendLink(row,last) {
    const pair=selectedCodes(null,countries,[get('country').value,...presets.map(p=>p.country)]);
    extend.hidden=pair.length<2;
    extend.href=comparisonHash(get('program').value,pair,row.issued,last.issued);
  }
  add.onchange=()=>{if (add.value && codes.length<4) {codes.push(add.value); refresh(codes.length-1);}};
  program.onchange=()=>{notice.textContent='';chooseDates(earlier.value,later.value);};
  earlier.onchange=later.onchange=()=>{notice.textContent='';constrain();refresh();};
  get('pair-retry').onclick=()=>earlier.value && later.value ? refresh() : route();
  addEventListener('hashchange',route);
  route();
  return extendLink;
}
