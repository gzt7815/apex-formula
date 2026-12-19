import {sectionView} from './tune-diagram.js';
import { groups,fields,presets,baseline,planFor,prepareCar,loadTune,saveTune,compoundLabel } from '../src/setup.js';

const $=id=>document.getElementById(id);
const same=(a,b)=>Object.keys(a).every(k=>a[k]===b[k]);
const press=(el,on)=>el.setAttribute('aria-pressed',String(on));
const format=(k,v)=>k==='compound'?compoundLabel(v):v.toFixed(fields[k][3]===.01?2:fields[k][3]===.1?1:0)+fields[k][5];
const keyFor=(car,track)=>car.id+'/'+track.id;

export function setupDesk(apply){
  const transient=new Map(),section=sectionView($('tune-section'));
  let base,selected,venue,current,starting,group,items=[];
  const read=(car,t)=>transient.get(keyFor(car,t))??loadTune(car,t);
  const configured=(car,t)=>prepareCar(car,read(car,t));
  function update(){
    section(group,current,selected.accent);
    const changed=Object.keys(current).filter(k=>current[k]!==base[k]);
    const preset=Object.entries(presets).find(([k])=>same(current,planFor(selected,k)));
    for(const b of $('tune-presets').children)press(b,b.dataset.setup===preset?.[0]);
    $('tune-identity').textContent=selected.name+'  /  '+venue.name;
    $('tune-count').textContent=(preset?.[1].name??'自定义')+'　·　'+(changed.length?'已调 '+changed.length+' 项':'车辆出厂值');
    $('tune-save-state').textContent=same(current,starting)?'按车辆和赛道保存':'有未应用的调整';
    $('tune-undo').disabled=same(current,starting);
    for(const b of $('tune-groups').children){
      const g=groups.find(g=>g.id===b.dataset.category);
      const count=g.keys.filter(k=>changed.includes(k)).length;
      b.lastChild.textContent=count?'+'+count:'';
      press(b,group===g);
    }
    for(const {key,slider,output,factory,row} of items){
      slider.value=current[key];
      slider.style.setProperty('--travel',100*(current[key]-Number(slider.min))/(slider.max-slider.min)+'%');
      const ref=(base[key]-Number(slider.min))/(slider.max-slider.min);
      slider.style.setProperty('--factory',(100*ref)+'%');
      output.textContent=format(key,current[key]);
      slider.setAttribute('aria-valuetext',output.textContent);
      factory.textContent='原厂 '+format(key,base[key]);
      row.dataset.modified=String(base[key]!==current[key]);
    }
    const risk=current.frontWing-current.rearWing-(base.frontWing-base.rearWing)>15?
      '前翼相对偏强，高速转弯时留意车尾。':
      current.bias<54.5&&current.engineBrake>110?'后轴制动较重，连续降挡时留意后轮。':
      current.rideFront<32&&current.spring<95?'前部又低又软，高速制动时可能触底。':'';
    $('tune-note').textContent=risk||group.note;
    $('tune-note').dataset.warn=String(!!risk);
  }
  function display(g){
    group=g;
    items=[];
    const list=$('tune-fields');
    list.replaceChildren();
    for(const key of g.keys){
      const [name,min,max,step,,,description]=fields[key];
      const row=document.createElement('label');
      const caption=document.createElement('span'),note=document.createElement('small');
      caption.textContent=name;note.textContent=description;caption.append(note);
      const slider=document.createElement('input');
      slider.type='range';slider.min=min;slider.max=max;slider.step=step;slider.id='setup-'+key;
      slider.setAttribute('aria-label',name);
      slider.oninput=()=>{current[key]=slider.valueAsNumber;update();};
      const value=document.createElement('span'),output=document.createElement('output'),factory=document.createElement('small');
      value.append(output,factory);
      row.append(caption,slider,value);
      items.push({key,slider,output,factory,row});
      list.append(row);
    }
    update();
  }
  for(const g of groups){
    const b=document.createElement('button');
    b.dataset.category=g.id;b.textContent=g.name;b.append(document.createElement('span'));
    b.onclick=()=>display(g);
    $('tune-groups').append(b);
  }
  for(const [id,p] of Object.entries(presets)){
    const b=document.createElement('button');
    b.dataset.setup=id;b.textContent=p.name;
    b.onclick=()=>{
      current=planFor(selected,id);
      if(id==='qualifying')display(groups.find(g=>g.id==='stint'));else update();
    };
    $('tune-presets').append(b);
  }
  $('tune-undo').onclick=()=>{current={...starting};update();};
  $('tune-save').onclick=()=>{
    const saved=saveTune(selected,venue,current);
    const key=keyFor(selected,venue);
    if(saved)transient.delete(key);
    else transient.set(key,{...current});
    apply(selected,saved);
  };
  return {
    configured,values:read,
    page(step){
      const index=(groups.indexOf(group)+groups.length+step)%groups.length;
      display(groups[index]);items[0].slider.focus();
    },
    open(car,track,category='aero'){
      selected=car;venue=track;base=baseline(car);
      starting=read(car,track);current={...starting};
      display(groups.find(g=>g.id===category)??groups[0]);
    }
  };
}
