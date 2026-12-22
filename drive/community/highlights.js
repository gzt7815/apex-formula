import {serviceOrigin} from '../../src/service.js';

const size=bytes=>(bytes/1048576).toFixed(2)+' MiB';
const valid=item=>item&&/^[a-f0-9]{32}$/.test(item.clip)&&typeof item.author==='string'&&item.author.trim()&&
  Number.isSafeInteger(item.bytes)&&item.bytes>0&&item.bytes<=24*1048576;

export function show(box,{id,name,submit}){
  box.innerHTML='<div class="dispatch-bar"><h2>车手精选</h2><button id="film-close">关闭</button></div>'+
    '<div id="film-bar"><div><small>QUALIFYING　 /　 本站录像</small><h3></h3></div><button id="film-reload">刷新 ↻</button></div>'+
    '<div id="film-view" hidden><video controls preload="none" playsinline crossorigin="anonymous"></video>'+
    '<p id="film-credit"></p></div><p id="film-message" role="status"></p>'+
    '<ul id="film-list"></ul><div id="film-pages" hidden><button id="film-prev">上一页</button><b></b><button id="film-next">下一页</button></div>'+
    '<div id="film-foot"><span>选中后才加载录像。经车手授权和管理员审核，保留署名。</span><button id="film-add">我要投稿 →</button></div>';
  const style=document.createElement('style');
  style.textContent=APEX_FILMS_CSS;box.append(style);
  const $=key=>box.querySelector('#film-'+key);
  const video=box.querySelector('video'),view=$('view'),credit=$('credit'),message=$('message'),list=$('list');
  const prev=$('prev'),next=$('next'),pages=$('pages'),reload=$('reload');
  const path=serviceOrigin+'/highlights/'+encodeURIComponent(id);
  $('bar').querySelector('h3').textContent=name;
  let offset=0,more=false,controller,closed=false,playing='';
  function stop(){
    playing='';
    video.onerror=null;
    video.pause();
    if(video.hasAttribute('src')){
      video.removeAttribute('src');video.load();
    }
    view.hidden=true;credit.textContent='';
    for(const b of list.querySelectorAll('button'))b.removeAttribute('aria-current');
  }
  function watch(item,button){
    if(closed||controller)return;
    const key=item.clip;
    if(key!==playing){
      stop();
      playing=key;
      button.setAttribute('aria-current','true');
      credit.textContent='车手　'+item.author+'　·　'+name;
      video.setAttribute('aria-label',name+' · '+item.author+' 的录像');
      video.onerror=()=>{
        if(playing!==key||closed)return;
        stop();
        message.textContent='暂时无法播放，录像可能已下架或浏览器不支持该格式。请刷新列表。';
      };
      view.hidden=false;
      video.src=path+'/'+key;
    }
    message.textContent='';
    video.play().catch(()=>{
      if(playing===key&&!closed)message.textContent='请点画面中的播放键继续。';
    });
    view.scrollIntoView({block:'nearest'});
  }
  function row(item){
    const li=document.createElement('li'),button=document.createElement('button');
    const byline=document.createElement('bdi'),amount=document.createElement('span');
    byline.textContent=item.author;
    amount.textContent=size(item.bytes);
    button.setAttribute('aria-label','播放 '+item.author+' 的录像，'+amount.textContent);
    button.append(byline,amount);
    button.onclick=()=>watch(item,button);
    li.append(button);
    return li;
  }
  async function load(from=0){
    if(controller||closed)return;
    stop();
    controller=new AbortController();
    reload.disabled=prev.disabled=next.disabled=true;
    message.textContent='正在读取本站精选…';
    list.replaceChildren();
    const limit=setTimeout(()=>controller?.abort(),12000);
    try{
      const result=await fetch(path+'?offset='+from,{credentials:'omit',signal:controller.signal,cache:'no-store'});
      if(!result.ok)throw Error();
      const page=await result.json();
      if(closed)return;
      if(page.track!==id||!Array.isArray(page.items)||page.items.length>8||!page.items.every(valid))throw Error();
      offset=from;more=page.more===true;
      list.replaceChildren(...page.items.map(row));
      message.textContent=page.items.length?'':offset?'本页录像已下架，请返回上一页。':'这条赛道暂时还没有精选录像。';
      pages.querySelector('b').textContent='第 '+(offset/8+1)+' 页';
      pages.hidden=!offset&&!more;
    }catch{
      if(!closed)message.textContent='暂时无法读取本站精选，请稍后刷新。';
    }finally{
      clearTimeout(limit);controller=null;
      reload.disabled=false;prev.disabled=!offset;next.disabled=!more;
    }
  }
  $('close').onclick=()=>box.close();
  $('add').onclick=()=>{box.addEventListener('close',submit,{once:true});box.close();};
  reload.onclick=()=>load();prev.onclick=()=>load(Math.max(0,offset-8));next.onclick=()=>load(offset+8);
  box.scrollTop=0;
  $('close').focus({preventScroll:true});
  load();
  return ()=>{closed=true;controller?.abort();stop();};
}
