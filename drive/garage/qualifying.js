import {formatLap,timingService} from '../../src/competition/timing-client.js';
import {shortCompoundLabel as compoundLabel} from '../../src/cars/setup.js';
import {weatherBoard,weatherLabels} from '../../src/competition/weather-board.js';

import {generations,carCaption} from '../../src/cars/generations.js';
import {highlights} from '../community/panel.js';

const parts=['lap','s1','s2','s3'];
const sectorNames=['整圈','第一计时段','第二计时段','第三计时段'];
const showTime=(i,ms)=>i&&ms<60000?(ms/1000).toFixed(3):formatLap(ms);

const $=id=>document.getElementById(id);
const pageSize=50;
export function qualifying(input,getTrack,getCar,maps){
  const list=$('rank-list'),notice=$('rank-notice');
  let active=false,request=0,course='',offset=0,more=false,busy=false,interval;
  let part=0,model='',weather=weatherBoard()??'dry';
  const boards=$('rank-weather');
  function weatherTabs(){
    if(!weatherBoard())return;
    boards.hidden=false;
    if(boards.childElementCount)return;
    for(const [key,label] of Object.entries(weatherLabels)){
      const b=cell('button',key==='dry'||key==='wet'?label+'榜':label);
      b.dataset.weather=key;
      b.title='只查看'+label+'成绩，不改变出发时的天气';
      b.onclick=()=>{
        if(weather===key)return;
        weather=key;offset=0;more=false;
        expand(false);summary();select();refresh();
      };
      boards.append(b);
    }
  }
  const filters=$('rank-models'),scope=$('rank-scope'),tabs=$('rank-parts');
  function expand(on){
    filters.hidden=!on;
    scope.setAttribute('aria-expanded',String(on));
    if(on){
      const current=filters.querySelector('[aria-pressed=true]');
      current.focus({preventScroll:true});
      // Only move the model picker, never the page or the results table.
      filters.scrollTop=current.offsetTop-(filters.clientHeight-current.offsetHeight)/2;
    }
  }
  const classes=['',...Object.keys(generations)];
  filters.replaceChildren(...classes.map(key=>{
    const b=cell('button',key?carCaption(key):'全部车型');
    b.dataset.model=key;
    b.onclick=()=>{
      expand(false);scope.focus({preventScroll:true});
      if(model===key)return;
      model=key;offset=0;summary();refresh();
    };
    return b;
  }));
  scope.onclick=()=>expand(filters.hidden);
  filters.onkeydown=e=>{
    if(e.code==='Escape'){e.preventDefault();e.stopPropagation();expand(false);scope.focus();}
  };
  tabs.replaceChildren(...parts.map((key,i)=>{
    const b=cell('button','');
    b.dataset.board=key;
    b.append(cell('span',i?'S'+i:'整圈'),cell('b','—'),cell('em','暂无成绩'));
    b.onclick=()=>{
      if(part===i)return;
      part=i;offset=0;select();refresh();
    };
    return b;
  }));
  function select(){
    Array.from(tabs.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===part)));
    for(const b of boards.children)b.setAttribute('aria-pressed',String(weather===b.dataset.weather));
    $('rank-title').textContent=weather==='dry'?(part?sectorNames[part]+'排行':'全服圈速排行'):
      weatherLabels[weather]+(part?' S'+part+' 排名':'排名');
    $('rank-label').textContent=part?'S'+part+' 用时':'最快圈';
    list.dataset.part=parts[part];
  }
  function summary(leaders=[]){
    scope.textContent=model?carCaption(model):'全部车型';
    for(const b of filters.children)b.setAttribute('aria-pressed',String(model===b.dataset.model));
    Array.from(tabs.children).forEach((b,i)=>{
      const r=leaders[i];
      b.children[1].textContent=r?showTime(i,r.ms):'—';
      b.children[2].textContent=r?.name??'暂无成绩';
      b.title=sectorNames[i]+(r?' · '+r.name+' · '+carCaption(r.model):'');
    });
    const s=leaders.slice(1);
    $('rank-summary').textContent=s.length===3&&s.every(Boolean)?
      '理论最佳 '+formatLap(s.reduce((total,m)=>total+m.ms,0)):'分段取自有效圈';
    $('rank-summary').title='三个分段纪录相加，可来自不同车手和不同圈。';
  }
  function controls(){
    $('rank-prev').disabled=busy||offset===0;
    $('rank-next').disabled=busy||!more;
    $('rank-refresh').disabled=busy;
    $('rank-page').textContent=String(offset/pageSize+1);
    list.setAttribute('aria-busy',String(busy));
  }
  function message(text){
    notice.textContent=text;
    notice.hidden=!text;
  }
  function cell(tag,value){
    const node=document.createElement(tag);node.textContent=value;
    return node;
  }
  async function refresh(start=offset,auto=false){
    const id=++request;
    busy=true;
    if(!auto){
      list.replaceChildren();message('正在读取成绩…');
      $('rank-updated').textContent='';
    }
    controls();
    try{
      const service=timingService(course);
      const data=await service.board(parts[part],model,start,weather);
      if(request!==id||!active)return;
      more=data.more;
      if(data.board!==parts[part]||(data.weather??'dry')!==weather||!Array.isArray(data.leaders))throw Error('Unexpected board');
      summary(data.leaders);
      const top=data.leaders[part]?.ms;
      offset=start;
      list.replaceChildren(...data.rows.map(({name,ms,compound,model:car,lap_ms,weather:sky},i)=>{
        const row=document.createElement('li');
        const known=Object.hasOwn(compoundLabel,compound);
        const tyre=cell('span',known?compoundLabel[compound]:'未知');
        tyre.className='rank-tyre';
        tyre.dataset.compound=known?compound:'unknown';
        tyre.title=known?'使用'+compoundLabel[compound]:'这条成绩没有记录轮胎';
        const driver=cell('span',name);
        driver.className='rank-identity';
        driver.append(cell('em',carCaption(car)+(sky?' · '+weatherLabels[sky]:'')));
        if(part)row.title='创纪录的整圈用时 '+formatLap(lap_ms);
        if(!offset&&!i)row.className='fastest';
        row.append(cell('b',String(offset+i+1).padStart(2,'0')),driver,tyre,
          cell('strong',showTime(part,ms)),cell('small',ms===top?'最快':'+'+((ms-top)/1000).toFixed(3)));
        return row;
      }));
      if(!auto)$('rank-scroll').scrollTop=0;
      message(data.rows.length?'':weather!=='dry'?'此组暂无成绩。切换榜单不改变出发天气。':
        part?'此组暂无分段成绩。完成有效排位圈后，三个分段分别上榜。':'此组暂无成绩。跑出第一个有效圈即可上榜。');
      $('rank-updated').textContent='更新于 '+new Date().toLocaleTimeString('zh-CN',{hour12:false});
    }catch{
      if(request!==id||!active)return;
      message(list.children.length?'更新失败，当前显示上次的成绩。':'暂时无法读取排行榜，请点击刷新。');
      if(!list.children.length)more=false;
    }finally{
      if(id===request){busy=false;controls();}
    }
  }
  function keys(){
    $('rank-key').textContent=input.touch?'→':input.keys.go+'　→';
  }
  function open(){
    const track=getTrack();
    active=true;
    if(course!==track.id){offset=0;more=false;$('rank-updated').textContent='';}
    course=track.id;
    weatherTabs();expand(false);summary();select();
    $('rank-name').textContent=track.name;
    $('rank-location').textContent='R'+String(track.round).padStart(2,'0')+'　/　'+track.place+'　·　'+(track.length/1000).toFixed(3)+' KM';
    const car=getCar();
    $('rank-car').querySelector('b').textContent=car.name+' · '+compoundLabel[car.compound??'medium'];
    $('rank-map').innerHTML=maps.get(course);
    keys();refresh();
    clearInterval(interval);
    interval=setInterval(()=>{if(!document.hidden&&!busy)refresh(offset,true);},30000);
  }
  function close(){active=false;request++;clearInterval(interval);}
  $('rank-prev').onclick=()=>refresh(Math.max(0,offset-pageSize));
  $('rank-next').onclick=()=>refresh(offset+pageSize);
  $('rank-refresh').onclick=()=>refresh();
  $('rank-films').onclick=()=>highlights(getTrack());
  return {open,close,keys,resetSelection(key){model=key;weather='dry';part=offset=0;}};
}
