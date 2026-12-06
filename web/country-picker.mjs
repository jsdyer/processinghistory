// The source options always supply the displayed names, order and submitted codes.
const aliases = {
  US:['USA','America'], GB:['UK','Britain','Great Britain','England','Scotland','Wales','Northern Ireland'],
  AE:['UAE'], KR:['South Korea'], CI:['Ivory Coast'], TR:['Turkey'], CZ:['Czechia'],
  CD:['DRC','DR Congo'], CV:['Cape Verde'], SZ:['Swaziland'], MK:['North Macedonia'],
  TL:['East Timor'], VA:['Vatican'], MO:['Macau'], VN:['Viet Nam'], PF:['French Polynesia']
};
function fold(value) {
  return value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
    .replace(/['’.]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
}
export function countryIndex(options) {
  return Array.from(options, ({value, text}) => ({
    value, text, terms:[text,value,...(aliases[value] || []),text.replace(/^St\. /,'Saint ')].map(fold)
  }));
}
export function matches(index, input) {
  const query = fold(input);
  if (!query) return input.trim() ? [] : index;
  const words = query.split(' ');
  function rank({terms}) {
    if (terms.includes(query)) return 0;
    if (terms[0].startsWith(query)) return 1;
    if (terms.some(term=>term.startsWith(query))) return 2;
    if (terms.some(term=>words.every(word=>term.includes(word)))) return 3;
    return 4;
  }
  return index.map(item=>({item,rank:rank(item)})).filter(hit=>hit.rank<4)
    .sort((a,b)=>a.rank-b.rank).map(hit=>hit.item);
}

export function countryPicker(select) {
  const index = countryIndex(select.options);
  const make = tag => document.createElement(tag);
  const box=make('div'), input=make('input'), toggle=make('button'), list=make('ul');
  const hint=make('span'), status=make('span');
  box.className='country-picker';
  input.id=select.id+'-search';
  input.autocomplete='off';
  input.spellcheck=false;
  input.placeholder='Type a country or code';
  input.setAttribute('role','combobox');
  input.setAttribute('aria-autocomplete','list');
  input.setAttribute('aria-expanded','false');
  input.setAttribute('enterkeyhint','go');
  list.id=input.id+'-list';
  list.setAttribute('role','listbox');
  list.setAttribute('aria-label','Countries and territories');
  list.hidden=true;
  input.setAttribute('aria-controls',list.id);
  hint.id=input.id+'-hint';
  hint.textContent='Type a country or code, or browse the list.';
  status.id=input.id+'-status';
  status.setAttribute('role','status');
  input.setAttribute('aria-describedby',hint.id+' '+status.id);
  toggle.type='button';
  toggle.tabIndex=-1;
  toggle.textContent='▾';
  toggle.setAttribute('aria-label','Browse countries and territories');
  toggle.setAttribute('aria-controls',list.id);
  const label=select.labels[0];
  label.htmlFor=input.id;
  hint.className='country-hint';
  label.after(hint);
  box.append(input,toggle,list);
  select.after(box,status);
  select.hidden=true;

  let results=[], active=-1, editing=false;
  function close() {
    list.hidden=true;
    active=-1;
    input.setAttribute('aria-expanded','false');
    input.removeAttribute('aria-activedescendant');
  }
  function sync() {
    close();
    editing=false;
    input.value=select.selectedOptions[0].text;
    input.setCustomValidity('');
    status.textContent='';
  }
  function choose(item) {
    if (!item) return;
    const changed=select.value!==item.value;
    select.value=item.value;
    sync();
    if (changed) select.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function highlight(next) {
    const old=list.children[active];
    if (old) old.classList.remove('active');
    active=next;
    const row=list.children[active];
    if (!row) return;
    row.classList.add('active');
    input.setAttribute('aria-activedescendant',row.id);
    const top=row.offsetTop, bottom=top+row.offsetHeight;
    if (top<list.scrollTop) list.scrollTop=top;
    else if (bottom>list.scrollTop+list.clientHeight) list.scrollTop=bottom-list.clientHeight;
  }
  function show() {
    close();
    results=editing ? matches(index,input.value) : index;
    list.replaceChildren(...results.map((item,i)=>{
      const row=make('li');
      row.id=list.id+'-'+i;
      row.setAttribute('role','option');
      row.setAttribute('aria-selected',String(item.value===select.value));
      row.textContent=item.text;
      const code=make('small');
      code.textContent=item.value;
      row.append(code);
      return row;
    }));
    if (!results.length) {
      status.textContent='No matches. Try another spelling or clear the field to see all countries.';
      return;
    }
    list.hidden=false;
    list.scrollTop=0;
    input.setAttribute('aria-expanded','true');
    status.textContent=results.length+(results.length===1?' match. ':' matches. ')+'Use the arrow keys and Enter, or tap a name.';
    if (!editing) highlight(results.findIndex(item=>item.value===select.value));
  }
  input.onfocus=()=>input.select();
  input.onclick=()=>{
    if (!editing) input.select();
    if (list.hidden) show();
  };
  input.oninput=()=>{
    editing=true;
    input.setCustomValidity('Choose a country from the list.');
    show();
  };
  input.onkeydown=event=>{
    if (event.isComposing) return;
    if (event.key==='Escape' && (editing || !list.hidden)) {
      event.preventDefault();
      event.stopPropagation();
      sync();
      input.select();
    } else if (event.key==='Tab' && !list.hidden && active>=0) {
      choose(results[active]);
    } else if (event.key==='ArrowDown' || event.key==='ArrowUp') {
      event.preventDefault();
      if (list.hidden) show();
      if (results.length) highlight(event.key==='ArrowDown' ? Math.min(active+1,results.length-1) :
        active<0 ? results.length-1 : Math.max(0,active-1));
    } else if (event.key==='Enter' && (editing || !list.hidden)) {
      event.preventDefault();
      if (list.hidden) show();
      if (active>=0 || input.value.trim()) choose(results[Math.max(0,active)]);
      input.select();
    }
  };
  // Keep focus on the input while a pointer chooses or scrolls through options.
  list.onmousedown=toggle.onmousedown=event=>event.preventDefault();
  list.onclick=event=>{
    const row=event.target.closest('[role=option]');
    if (row) {
      choose(results[Array.prototype.indexOf.call(list.children,row)]);
      input.select();
    }
  };
  toggle.onclick=()=>{
    const wasOpen=!list.hidden;
    input.focus();
    sync();
    input.select();
    if (!wasOpen) show();
  };
  input.onblur=()=>{
    close();
    if (!editing) { status.textContent=''; return; }
    if (!input.value.trim()) { sync(); return; }
    if (results[0]?.terms.includes(fold(input.value)) || results.length===1) choose(results[0]);
    else if (select.name) {
      // Never submit an old country from the fees form under an unfinished search.
      status.textContent='Choose a match or press Escape to keep '+select.selectedOptions[0].text+'.';
    } else {
      sync();
      status.textContent='Selection unchanged. Showing '+input.value+'.';
    }
  };
  select.addEventListener('change',sync);
  window.addEventListener('pageshow',sync);
  sync();
  return sync;
}
