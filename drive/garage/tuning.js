import {packages} from '../../src/garage.js';
import { groups,fields,presets,baseline,planFor,prepareCar,loadTune,saveTune,compoundLabel } from '../../src/setup.js';

const $=id=>document.getElementById(id);
const same=(a,b)=>Object.keys(a).every(k=>a[k]===b[k]);
const press=(el,on)=>el.setAttribute('aria-pressed',String(on));
const format=(k,v)=>k==='compound'?compoundLabel(v):v.toFixed(fields[k][3]===.01?2:fields[k][3]===.1?1:0)+fields[k][5];
const keyFor=(car,track)=>car.id+'/'+track.id;

export function setupDesk(apply){
  const transient=new Map(),host=$('tune-section');
  let section,drawing;
  function illustrate(){
    if(section){section(group,current,selected.accent);return;}
    if(drawing)return;
    // A driver can launch from the hub without allocating a 1080 × 510
    // drawing surface or fetching the diagram renderer. Sliders work even
    // while the picture is loading. Render only the last chosen section.
    host.textContent='正在准备部件示意图…';
    drawing=import('./tune-diagram.js').then(({sectionView})=>{
      if(!host.isConnected||host.closest('[hidden]')){drawing=null;return;}
      section=sectionView(host,compoundLabel);
      section(group,current,selected.accent);
    }).catch(()=>{host.textContent='示意图暂不可用，仍可调整参数。';});
  }
  let base,selected,venue,current,starting,group,items=[];
  const read=(car,t)=>transient.get(keyFor(car,t))??loadTune(car,t);
  const configured=(car,t)=>prepareCar(car,read(car,t));
  const toggle=$('tune-sheets');
  const packFor=value=>packages.find(p=>{
    const plan=baseline(p);
    return Object.keys(plan).every(k=>k==='fuel'||k==='compound'||value[k]===plan[k]);
  });
  function switchSets(team){
    toggle.setAttribute('aria-pressed',String(team));
    toggle.textContent=team?'通用预设　↔':'GZone 快捷调校　↔';
    const items=$('tune-presets');
    items.replaceChildren();
    const choices=team?packages.map(p=>[p.id,p]):Object.entries(presets);
    for(const [id,p] of choices){
      const b=document.createElement('button');
      b.dataset[team?'sheet':'setup']=id;
      b.textContent=p.name;
      if(team)b.title=id.toUpperCase()+' · 保持燃油和轮胎选择';
      b.onclick=()=>{
        current=team?{...baseline(p),fuel:current.fuel,compound:current.compound}:planFor(selected,id);
        if(id==='qualifying')display(groups.find(g=>g.id==='stint'));else update();
      };
      items.append(b);
    }
  }
  toggle.onclick=()=>{switchSets(toggle.getAttribute('aria-pressed')!=='true');update();};
  function update(){
    illustrate();
    const changed=Object.keys(current).filter(k=>current[k]!==base[k]);
    const preset=Object.entries(presets).find(([k])=>same(current,planFor(selected,k)));
    const pack=selected.id==='apex'?packFor(current):null;
    for(const b of $('tune-presets').children)
      press(b,b.dataset.sheet?b.dataset.sheet===pack?.id:b.dataset.setup===preset?.[0]);
    $('tune-identity').textContent=selected.name+'  /  '+venue.name;
    $('tune-count').textContent=(preset?.[1].name??(pack&&pack.id!=='apex'?pack.name:'自定义'))+'　·　'+(changed.length?'已调 '+changed.length+' 项':'车辆出厂值');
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
    const tip=selected.id==='mp44'&&group.id==='aero'?
      '大幅转向时容易滑？试试「顺滑」响应，防甩尾选「中」或「强」。车头仍往外推，再小幅增加前翼。':group.note;
    $('tune-note').textContent=risk||tip;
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
    fromLegacy(car,oldId,track){
      const old=packages.find(p=>p.id===oldId&&p.id!=='apex');
      if(old)transient.set(keyFor(car,track),loadTune(old,track));
    },
    page(step){
      const index=(groups.indexOf(group)+groups.length+step)%groups.length;
      display(groups[index]);items[0].slider.focus();
    },
    open(car,track,category='aero'){
      selected=car;venue=track;base=baseline(car);
      starting=read(car,track);current={...starting};
      toggle.hidden=car.id!=='apex';
      const pack=packFor(current);
      switchSets(car.id==='apex'&&!!pack&&pack.id!=='apex');
      display(groups.find(g=>g.id===category)??groups[0]);
    }
  };
}
