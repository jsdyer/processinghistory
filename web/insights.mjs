import {editionStats,difference} from './model.mjs?v=4';
const get=id=>document.getElementById(id);
function node(tag,label) {
  const el=document.createElement(tag);
  if(label!==undefined)el.textContent=label;
  return el;
}
function citation(row) {
  const link=node('a',row.label+' · '+row.issued);
  link.href=row.source;
  link.title='Source observed '+row.date+' UTC';
  return link;
}
export function showInsights(rows,mark) {
  const {usable,current,prior,month,low,high}=editionStats(rows);
  const box=get('insights'),selector=get('edition'),controls=get('compare-controls');
  box.hidden=false;
  controls.hidden=!prior.length;
  get('range').replaceChildren();
  get('change').replaceChildren();
  selector.replaceChildren();
  get('coverage').textContent=usable.length ?
    usable.length+' dated '+(usable.length===1?'edition has':'editions have')+' a duration here. The range covers saved editions only. If a value ties, the most recent date appears.' :
    'No dated editions with a duration are available for this selection.';
  if(!usable.length)return;
  for(const [label,row] of [['Shortest saved estimate',low],['Longest saved estimate',high]]) {
    const item=node('li');
    item.append(node('small',label),citation(row));
    get('range').append(item);
  }
  if(!prior.length) {
    get('change').textContent=current?'There is no earlier dated estimate to compare.':
      'The latest capture lacks a dated duration. Earlier published estimates appear below.';
    return;
  }
  for(const r of [...prior].reverse())selector.add(new Option(r.issued+' · '+r.label,r.issued));
  const choose=row=>{
    selector.value=row.issued;
    get('change').replaceChildren(node('strong',difference(current,row)),' Earlier ',citation(row),' · Latest ',citation(current),'.');
    const url=new URL(get('share').href);
    url.searchParams.set('baseline',row.issued);
    get('compare-link').href=url;
    get('baseline-note').hidden=true;
    mark(row);
  };
  selector.onchange=()=>choose(prior.find(r=>r.issued===selector.value));
  get('month').hidden=!month;
  get('month').onclick=()=>choose(month);
  get('first').onclick=()=>choose(prior[0]);
  get('previous').onclick=()=>choose(prior.at(-1));
  const wanted=new URL(location.href).searchParams.get('baseline');
  const matched=prior.find(r=>r.issued===wanted);
  choose(matched||month||prior.at(-1));
  get('baseline-note').hidden=!wanted||!!matched;
}
