import {validName,displayName,formatLap,timingService} from '../src/timing.js';
import {shortCompoundLabel as compoundLabel} from '../src/setup.js';

const $=id=>document.getElementById(id);
const saved='apex.timing.name';
const pageSize=50;
export function qualifying(input,getTrack,getCar,maps){
  const name=$('rank-driver'),list=$('rank-list'),notice=$('rank-notice');
  try{name.value=localStorage.getItem(saved)??'';}catch{}
  let active=false,request=0,course='',offset=0,more=false,busy=false,interval;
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
    if(!auto){list.replaceChildren();message('正在读取圈速…');}
    controls();
    try{
      const service=timingService(course);
      const [data,first]=await Promise.all([service.page(start),start?service.page(0):null]);
      if(request!==id||!active)return;
      more=data.more;
      const top=(first??data).rows[0]?.ms;
      offset=start;
      list.replaceChildren(...data.rows.map(({name,ms,compound},i)=>{
        const row=document.createElement('li');
        const known=Object.hasOwn(compoundLabel,compound);
        const tyre=cell('span',known?compoundLabel[compound]:'未知');
        tyre.className='rank-tyre';
        tyre.dataset.compound=known?compound:'unknown';
        tyre.title=known?'最快圈使用'+compoundLabel[compound]:'这条成绩没有记录轮胎';
        if(!offset&&!i)row.className='fastest';
        row.append(cell('b',String(offset+i+1).padStart(2,'0')),cell('span',name),tyre,
          cell('strong',formatLap(ms)),cell('small',offset+i?'+'+((ms-top)/1000).toFixed(3):'最快'));
        return row;
      }));
      if(!auto)$('rank-scroll').scrollTop=0;
      message(data.rows.length?'':'这条赛道还没有成绩。跑出第一个有效圈即可上榜。');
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
  function confirm(){
    const driver=displayName(name.value);
    if(!validName(driver)){
      name.setAttribute('aria-invalid','true');
      $('rank-error').hidden=false;name.focus();return null;
    }
    name.value=driver;
    try{localStorage.setItem(saved,driver);}catch{}
    return driver;
  }
  name.oninput=()=>{name.removeAttribute('aria-invalid');$('rank-error').hidden=true;};
  $('rank-prev').onclick=()=>refresh(Math.max(0,offset-pageSize));
  $('rank-next').onclick=()=>refresh(offset+pageSize);
  $('rank-refresh').onclick=()=>refresh();
  return {open,close,keys,confirm};
}
