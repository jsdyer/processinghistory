import {illustration} from './model.mjs?v=4';
const get=id=>document.getElementById(id);
function draw(){
  const {groups,threshold,mean}=illustration(Number(get('slow').value));
  get('last').textContent=groups.at(-1)+' days';
  get('mean').textContent=mean.toFixed(1)+' days';
  get('threshold').textContent=threshold+' days';
  get('bars').replaceChildren(...groups.map((days,i)=>{
    const row=document.createElement('li'),label=document.createElement('span'),bar=document.createElement('i'),amount=document.createElement('strong');
    label.textContent=(10*i+1)+'–'+(10*i+10);
    bar.style.width=days/2+'%';
    amount.textContent=days+' days';
    row.append(label,bar,amount);
    return row;
  }));
}
get('slow').oninput=draw;
get('demo').hidden=false;
draw();
