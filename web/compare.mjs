import {earlierDate, comparison, editions, selectedCodes, windowDates, endpointScale} from './compare-model.mjs?v=2';
import {countryIndex, matches} from './country-picker.mjs';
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

// Only commit a new set after the visitor confirms it. The underlying country
// list supplies every name and code, including additions in later archives.
function countryEditor(index,onApply) {
  const dialog=make('dialog'), heading=make('h3','Choose countries');
  dialog.id='pair-editor';
  heading.id='pair-editor-title';
  dialog.setAttribute('aria-labelledby',heading.id);
  const intro=make('p','Choose two to four countries. Remove a name to make room for another.');
  const pinned=make('div',null,'pair-selected');
  const search=make('input'), results=make('div',null,'pair-matches');
  search.type='search';
  search.placeholder='Type a country or code';
  search.autocomplete='off';
  search.autofocus=true;
  search.id='pair-search';
  search.setAttribute('aria-label','Find a country or code');
  const status=make('small'), actions=make('div',null,'pair-edit-actions');
  status.setAttribute('role','status');
  const cancel=make('button','Cancel'), apply=make('button','Compare');
  actions.append(cancel,apply);
  dialog.append(heading,intro,pinned,search,status,results,actions);
  get('compare').append(dialog);
  const names=new Map(index.map(item=>[item.value,item.text]));
  let draft;
  function showMatches() {
    const options=matches(index,search.value).filter(item=>!draft.includes(item.value));
    const full=draft.length===4;
    status.textContent=full?'Four countries selected. Remove one to add another.':
      options.length ? options.length+(options.length===1?' match. ':' matches. ')+'Use ↓ or tap a name.' :
      'No other matches. Try a different name.';
    results.replaceChildren();
    if (full) return;
    for (const item of options) {
      const button=make('button',item.text);
      button.append(make('small',item.value));
      // One Tab stop for the results. Up and Down move through the matches.
      if (results.childElementCount) button.tabIndex=-1;
      button.onclick=()=>{
        draft.push(item.value);
        search.value='';
        update();
      };
      results.append(button);
    }
    results.scrollTop=0;
  }
  function update() {
    apply.disabled=draft.length<2;
    apply.textContent='Compare ('+draft.length+')';
    pinned.replaceChildren(...draft.map(code=>{
      const remove=make('button',names.get(code)+' ×');
      remove.setAttribute('aria-label','Remove '+names.get(code)+' from selection');
      remove.onclick=()=>{draft=draft.filter(c=>c!==code);update();};
      return remove;
    }));
    search.disabled=draft.length===4;
    showMatches();
    (search.disabled?apply:search).focus({preventScroll:true});
  }
  search.oninput=showMatches;
  search.onkeydown=event=>{
    if(event.isComposing)return;
    if (event.key==='Enter') {
      event.preventDefault();
      if (search.value.trim()) results.firstElementChild?.click();
    }
    if (event.key==='ArrowDown') {
      event.preventDefault();
      results.firstElementChild?.focus();
    }
  };
  results.onkeydown=event=>{
    if (event.key==='ArrowUp'||event.key==='ArrowDown') {
      event.preventDefault();
      if(event.key==='ArrowUp') (event.target.previousElementSibling||search).focus();
      else event.target.nextElementSibling?.focus();
    }
  };
  cancel.onclick=()=>dialog.close();
  apply.onclick=()=>{dialog.close();onApply(draft);};
  return {open(codes) {
    draft=[...codes];
    search.value='';
    dialog.showModal();
    update();
  },close:()=>dialog.close()};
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

  const edit=make('button','Choose countries');
  const editor=countryEditor(countryIndex(get('country').options),selection=>{
    codes=selection;
    refresh(edit);
  });
  edit.id='pair-edit';
  edit.setAttribute('aria-haspopup','dialog');
  edit.onclick=()=>editor.open(codes);
  const latest=make('button','Use latest edition');
  latest.id='pair-latest';
  latest.onclick=()=>{
    later.selectedIndex=0;
    later.focus({preventScroll:true});
    later.dispatchEvent(new Event('change'));
  };
  get('pair-periods').append(latest);
  const comparisonTop=make('div',null,'pair-top');
  const gap=make('div',null,'pair-spread');
  gap.setAttribute('role','status');
  comparisonTop.append(edit,gap);
  const hint=panel.querySelector('.pair-hint');
  hint.textContent='All bars use the same scale. Select an estimate to see its saved record.';
  hint.before(comparisonTop);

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

  function card({cells,change},i,bars) {
    const code=codes[i], last=cells.at(-1);
    const box=make('article'), row=make('div',null,'pair-country');
    box.setAttribute('aria-label',title(code));
    const select=make('select');
    select.setAttribute('aria-label','Country '+(i+1));
    options(select,[...countries].filter(([c])=>c===code||!codes.includes(c)),code);
    select.onchange=()=>{codes[i]=select.value; refresh(i);};
    const marker=make('span',code,'pair-code');
    marker.setAttribute('aria-hidden','true');
    // Use the native selector on every screen. A wrapping label keeps long
    // country names legible even when both comparisons share a phone screen.
    const choice=make('span',null,'pair-choice');
    const name=make('span',title(code));
    name.setAttribute('aria-hidden','true');
    choice.append(select,name);
    row.append(marker,choice);
    if (codes.length>2) {
      const remove=make('button','×');
      remove.setAttribute('aria-label','Remove '+title(code));
      remove.onclick=()=>{codes.splice(i,1);refresh(Math.min(i,codes.length-1));};
      row.append(remove);
    }
    const values=make('div',null,'pair-values');
    for(const [n,cell] of [cells[0],last].entries()) {
      const entry=make('div');
      entry.append(make('small',readable(cell.date)),amount(code,cell));
      if (bars[n]!==null) {
        const track=make('span',null,'pair-track'), bar=make('span');
        track.setAttribute('aria-hidden','true');
        bar.style.width=bars[n]+'%';
        track.append(bar);
        entry.append(track);
      } else entry.className='pair-missing-value';
      values.append(entry);
    }
    const params=new URLSearchParams({program:program.value,country:code});
    // The single-country chart always compares against its latest edition.
    // Only offer a dated handoff when the endpoints really match.
    const atLatest=last.date===later.options[0].value;
    if (atLatest && change!=='No comparison') params.set('baseline',cells[0].date);
    const history=link((atLatest?'Full history for ':'Latest estimate and history for ')+title(code),'?'+params);
    const changeText=make('h3',change);
    if (bars.includes(null)) changeText.className='pair-missing';
    else if (bars[1]!==bars[0]) changeText.className=bars[1]>bars[0]?'pair-longer':'pair-shorter';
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
    const {bars,spreads}=endpointScale(lines);
    gap.hidden=!spreads;
    if (spreads) {
      const figure=make('strong',spreads[0]+' → '+spreads[1]);
      figure.setAttribute('aria-label',spreads[0]+' on '+readable(earlier.value)+
        ', '+spreads[1]+' on '+readable(later.value));
      gap.replaceChildren(make('span','Gap between shortest and longest'),figure);
    } else gap.replaceChildren();
    get('pair-rows').replaceChildren(...lines.map((line,i)=>card(line,i,bars[i])));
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
      if (focus===edit) edit.focus({preventScroll:true});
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
    latest.hidden=later.selectedIndex===0;
    get('pair-periods').hidden=false;
  }
  function route() {
    editor.close();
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
