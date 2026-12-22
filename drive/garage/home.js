import {cancelMaps} from '../startup/atlas-loader.js';
import {notifications,contribute} from '../community/panel.js';
import {prepareSurvey} from '../startup/survey-store.js';
import {pavilion,pageMotion} from './pavilion.js';
import {flag} from '../startup/grid-loading.js';
import {mapPath} from './map-outline.js';
import {activeLane} from '../../src/pit-lane.js';
import {raceLight} from '../../src/event-light.js';
import {gZone} from '../../model/parts/wordmark.js';
import {catalogue,paintCar,paintCards,portrait} from './plates.js';
import {garage,levels,silver,blueFinish,hasBlueFinish,paintKey,packages,lessonCar} from '../../src/garage.js';
import {defaultVenue,venues,venue,rounds,outline,origins} from '../../src/venues.js';
import {generations} from '../../src/generations.js';
import {compoundLabel} from '../../src/setup.js';
import {challengeFor,challenges,groups,lessons,lessonNotes,techniqueTargets} from '../../src/lesson-catalogue.js';
import {readProfile,drivingAids} from '../../src/preferences.js';
import {preferences} from './settings.js';
import {menuMusic} from '../audio/music.js';
import {setupDesk} from './tuning.js';
import {raceSetup} from './race-setup.js';
import {qualifying} from './qualifying.js';
import {formatLap} from '../../src/timing.js';
import {loadCareer} from '../../src/career.js';
const $=id=>document.getElementById(id);

function flat(canvas){
  canvas.width=900;canvas.height=400;
  canvas.setAttribute('aria-label','所选赛车静态展示');
  let selection;
  return {
    show(car){
      selection=car;
      catalogue(true).then(image=>{
        if(selection!==car||!canvas.isConnected)return;
        if(image)paintCar(image,canvas,car);
        else canvas.setAttribute('aria-label',car.name+' · 预览暂时无法载入');
      });
    },
    dispose(){selection=null;}
  };
}

const numbered=n=>String(n).padStart(2,'0');
function courseMap(track,highlight) {
  const {d,viewBox}=mapPath(track);
  const start=track.at(0);
  const r=Math.max(...viewBox.split(' ').slice(2).map(Number))*.023;
  let line='<path d="'+d+'"/>';
  if(track.sectors?.length===3){
    const ends=[...track.sectors,track.length];
    const xy=d=>{const p=track.at(d);return p.x.toFixed(1)+' '+(-p.y).toFixed(1);};
    line=track.sectors.map((lo,i)=>{
      const points=[xy(lo)];
      for(let d=lo+6;d<ends[i+1];d+=6)points.push(xy(d));
      points.push(xy(ends[i+1]));
      return '<path class="split-'+i+'" d="M'+points.join('L')+'"/>';
    }).join('');
  }
  if(highlight){
    const [low,high]=highlight,points=[];
    for(let d=low;d<=high;d+=2){
      const p=track.at(d);
      points.push(p.x.toFixed(1)+' '+(-p.y).toFixed(1));
    }
    line+='<path class="lesson-sector" d="M'+points.join('L')+'"/>';
  }
  if(track.sectors)line+='<g class="tour" visibility="hidden"><circle r="'+r*.91+
    '" fill="#fff" fill-opacity=".23"/><circle r="'+r*.51+'" fill="#fff" stroke="#121315" stroke-width="'+r*.16+'"/></g>';
  return '<svg aria-hidden="true" viewBox="'+viewBox+'"><path class="map-rail" d="'+d+'"/>'+line+
    '<circle fill="#fff" stroke="#111" stroke-width="'+r*.29+'" cx="'+start.x+'" cy="'+(-start.y)+'" r="'+r+'"/></svg>';
}

// Only advance the visible map marker. The long fallback SVGs stay in the
// DOM beneath WebGL and on inactive screens, where SMIL would keep sampling
// an entire path even on frames which never display it.
function routeMarker(host,track){
  const dot=host?.querySelector('.tour');
  if(!dot||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const steps=128,ds=track.length/steps,timeline=[0];
  for(let j=0;j<steps;j++){
    let bend=0;
    for(const u of [.1,.5,.9,1.3])bend=Math.max(bend,Math.abs(track.at((j+u)*ds).k));
    timeline.push(timeline[j]+ds/Math.max(16,Math.min(87,Math.sqrt(28/Math.max(.0001,bend)))));
  }
  let last=0,frame;
  const start=performance.now();
  function tick(now){
    if(!dot.isConnected||host.dataset.survey==='ready')return;
    if(!last||now-last>=32){
      last=now;
      const t=(Math.max(0,now-start)*.009)%timeline.at(-1);
      let i=0;
      while(i<steps-1&&timeline[i+1]<t)i++;
      const p=track.at(ds*(i+(t-timeline[i])/(timeline[i+1]-timeline[i])));
      dot.setAttribute('transform','translate('+p.x+' '+(-p.y)+')');
      dot.setAttribute('visibility','visible');
    }
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
  return ()=>cancelAnimationFrame(frame);
}

// The SVG route and the event controls work before the 3D survey arrives.
// A quick switch during a download must not resurrect a dismissed panel.
function surveyPanel(){
  let table,timer,stopMarker,disposed=false,ticket=0;
  return {
    activate(host,track){
      const current=++ticket;
      clearTimeout(timer);
      table?.activate(null);
      stopMarker?.();
      if(!host||disposed)return;
      stopMarker=routeMarker(host,track);
      const open=async()=>{
        try{
          const [{circuitTable}]=await Promise.all([import('./circuit-table.js'),prepareSurvey(track)]);
          if(current!==ticket||disposed)return;
          table??=circuitTable();
          table.activate(host,track);
        }catch(e){
          if(current===ticket&&!disposed)console.warn('3D 赛道图暂时不可用，已保留路线图',e);
        }
      };
      // The route is visible immediately. Avoid a second WebGL context
      // if the driver goes straight from the event card to the grid.
      if(table)open();
      else timer=setTimeout(open,390);
    },
    dispose(){disposed=true;stopMarker?.();clearTimeout(timer);table?.dispose();}
  };
}

function carViewer(){
  const hero=$('hero'),controls=$('inspection-views'),canvas=$('display');
  let view,pending,shown=false,selection,disposed=false,firstPortrait;
  const presented=()=>{
    portrait(null);
    hero.removeAttribute('aria-busy');
    controls.inert=false;
  };
  const mount=inspection=>{
    if(disposed||!shown)return;
    view=inspection(canvas,flat,presented);
    view.show(...selection);
    view.activate?.(true);
    if(canvas.classList.contains('flat'))presented();
  };
  return {
    show(...args){
      selection=args;
      view?.show(...args);
    },
    activate(on,cards){
      shown=on;
      if(!on)presented();
      if(view){
        if(on&&hero.hasAttribute('aria-busy'))portrait(selection[0],cards);
        return view.activate?.(on);
      }
      if(!on||disposed)return;
      hero.setAttribute('aria-busy','true');
      controls.inert=true;
      const photo=firstPortrait=portrait(selection[0],cards);
      if(pending)return;
      // Allow a paint before expensive GL compilation. The selected car
      // and the strip stay usable while the GPU prepares the actual frame.
      // A slow or missing image must never prevent the interactive model.
      const poster=Promise.resolve(cards??photo).then(()=>
        new Promise(done=>requestAnimationFrame(()=>setTimeout(done,0))));
      const ready=Promise.race([poster,new Promise(done=>setTimeout(done,1250))]);
      document.dispatchEvent(new Event('bay-intent'));
      pending=Promise.all([import('./inspection.js'),ready]).then(([{inspection}])=>mount(inspection),e=>{
        console.warn('3D 车库暂时不可用，已使用平面视图',e);
        mount(canvas=>{
          controls.hidden=$('inspection-tags').hidden=true;
          canvas.classList.add('flat');
          return flat(canvas);
        });
      }).finally(()=>{pending=null;});
    },
    ready(){return firstPortrait;},
    dispose(){disposed=true;selection=null;presented();view?.dispose();}
  };
}

export function lobby(input,start,warmGrid) {
  const params=new URLSearchParams(location.search);
  const requested=challengeFor(params.get('lesson'));
  const profile=readProfile();
  input.configure(profile);
  const home=$('home'),loading=$('loading');
  const collection=garage.map(v=>({...v}));
  let blue=hasBlueFinish();
  const setPaint=()=>Object.assign(collection[0],blue?blueFinish:silver);
  setPaint();
  let car=collection.find(v=>v.id===params.get('car'))??collection[0];
  const season=loadCareer();
  const nextRound=season.next??rounds[0].id;
  const selected=venues.find(v=>v.id===params.get('track'))?.id;
  if(params.has('track')&&!selected){
    const url=new URL(location.href);
    url.searchParams.set('track',params.has('race')?nextRound:params.has('rank')?rounds[0].id:defaultVenue);
    history.replaceState(null,'',url);
  }
  let track=venue(selected??(params.has('race')?nextRound:params.has('rank')?rounds[0].id:defaultVenue));
  const choices={drive:selected??defaultVenue,rank:selected??rounds[0].id,race:params.has('race')&&selected||nextRound};
  let lesson=Object.hasOwn(lessons,params.get('activity'))?params.get('activity'):'free';
  let shortcut,garageOrigin='garage',galleryMode=false;
  const desk=setupDesk((chosen,saved)=>{
    car=chosen;
    if(garageOrigin==='hub'){
      show('hub',$('hub-tune'));
      $('hub-status').textContent=saved?'调校已保存':'调校仅本次有效';
      return;
    }
    show('garage',$('car-apply'));
    $('tune-status').hidden=false;
    $('tune-status').textContent=saved?'调校已保存到本机，已选用此车':'未能保存到浏览器，调校仅本次有效';
  });
  if(packages.some(p=>p.id===params.get('car')&&p.id!=='apex')){
    desk.fromLegacy(collection[0],params.get('car'),track);
    const url=new URL(location.href);
    url.searchParams.set('car','apex');
    history.replaceState(null,'',url);
  }
  const ride=params.get('drive')==='1';
  if(params.has('drive')){
    const clean=new URL(location.href);
    clean.searchParams.delete('drive');
    history.replaceState(null,'',clean);
  }
  function depart(challenge,course,handoff=false,race=null,ranked=null,flying=false){
    home.remove();
    const use=lessonCar(car,challenge);
    const configured=desk.configured(collection.find(v=>v.id===use.id)??use,course);
    start({car:race?{...configured,compound:race.compound}:configured,track:course,freeTrack:track.id,
      mode:profile.mode,profile,challenge,race,ranked,flying,lesson:challenge?'coach':race||ranked?'free':lesson,activity:lesson,handoff});
  }
  const check=params.get('benchmark');
  if(check==='launch'){
    home.remove();loading.hidden=false;
    loading.dispatchEvent(new Event('arrival-dispose'));
    $('arrival-status').textContent='正在准备发车检测';
    const race=params.get('size')==='12'?{distance:'50%',size:12,level:'club',grid:'mid'}:{solo:true};
    const chassis=garage.find(v=>v.id===params.get('car'))??garage[0];
    start({car:chassis,track,mode:'beginner',profile,check,race,lesson:'demo'});
    return;
  }
  if(check==='screen'||check==='1'||check==='stint'){
    home.remove();loading.hidden=false;
    loading.dispatchEvent(new Event('arrival-dispose'));
    $('arrival-status').textContent='正在准备斯帕性能检测';
    start({car:garage[0],track:venue('spa'),mode:'beginner',profile,check,lesson:'demo'});
    return;
  }
  if(requested&&ride){
    depart(requested,venue(requested.venue??track.id),true);
    return;
  }
  const tracks=rounds;
  const byId=id=>!id||id===track.id?track:venue(id);
  const meta=t=>venues.find(v=>v.id===t.id);
  home.hidden=false;
  const dispatch=$('dispatch');
  notifications($('news-open'),(id,model)=>{
    choices.rank=id;
    car=collection.find(c=>c.id===model);
    rank.resetSelection(model);
    show('rank',$('rank-driver'));
    $('rank-driver').scrollIntoView({block:'nearest'});
  },{route,formatLap});
  $('community-open').onclick=()=>contribute();
  gZone($('brand').getContext('2d'),464,60,928,120,undefined,true);
  $('replay-intro').onclick=()=>{
    const video=document.createElement('video'),close=document.createElement('button');
    const art=JSON.parse(document.querySelector('meta[name=art]').content);
    video.id='intro-replay';video.playsInline=true;
    video.muted=params.get('mute')==='1';
    video.src=art.intro;
    video.setAttribute('aria-label','GZone Track 开场动画');
    close.textContent='关闭';
    close.onclick=video.onended=()=>dispatch.close();
    dispatch.setAttribute('aria-label','重播开场动画');
    dispatch.replaceChildren(close,video);
    dispatch.onclose=()=>{
      video.pause();video.removeAttribute('src');video.load();
      dispatch.replaceChildren();dispatch.onclose=null;
    };
    dispatch.showModal();
    video.onerror=()=>{video.replaceWith('片头暂时无法载入');};
    video.play().catch(()=>{
      if(dispatch.open&&!video.error)video.controls=true;
    });
  };
  const view=carViewer(),table=surveyPanel(),motion=pageMotion(home);
  let selection=requested??challenges[0],group=selection.group;
  let page='',parent='hub',previewCar=car;
  const nav=[...$('sections').querySelectorAll('[data-page]')];
  const maps=new Map();
  function route(id){
    if(!maps.has(id))maps.set(id,courseMap(outline(meta({id}))));
    return maps.get(id);
  }
  const race=raceSetup(input,params,()=>track,()=>desk.configured(car,track),maps,meta);
  const rank=qualifying(input,()=>track,()=>desk.configured(car,track),maps);
  const headings={hub:'车库',rank:'排位赛',race:'生涯模式',tuning:'车辆调校',drive:'练习模式',school:'驾驶学院',garage:'更换赛车',settings:'设置',tracks:'选择赛道',lessons:'驾驶教程'};
  const press=(b,value)=>b.setAttribute('aria-pressed',String(value));
  function button(parent,text,fn){
    const b=document.createElement('button');
    b.innerHTML=text;b.onclick=fn;
    $(parent).append(b);return b;
  }
  const tuneTrack=()=>parent==='school'?byId(selection.venue):parent==='hub'?byId(choices.drive):track;
  function displayCar(v,tuned,spec){
    const hub=page==='hub';
    const live=hub&&(galleryMode||!v.titanium);
    const visible=live||page==='garage';
    home.toggleAttribute('data-live',live);
    $('studio-toggle').hidden=!v.titanium;
    $('studio-toggle').textContent=live?'展馆镜头':'3D 看车';
    cover.activate(hub&&!live);
    if(visible){
      const hero=$('hero');
      if(live)$('hub-stage').append(hero);
      else $('garage').insertBefore(hero,document.querySelector('.bay-controls'));
      view.show(tuned,spec);
    }
    view.activate(visible,page==='garage'?paintCards(collection):null);
  }
  function events(){
    const circuit=id=>tracks.find(v=>v.id===id);
    const practice=circuit(choices.drive),target=circuit(choices.rank),round=circuit(choices.race);
    $('practice-date').textContent=practice.name+'　·　'+(practice.length/1000).toFixed(3)+' km';
    $('rank-date').textContent=target.name+'　·　单圈计时';
    $('race-date').textContent=round.name+'　·　'+season.completed+' / '+tracks.length+' 站';
    $('events').append($('drive-open'),$('rank-open'),$('race-open'));
  }
  function chooseCar(v){
    const course=page==='garage'||page==='tuning'?tuneTrack():page==='school'?byId(selection.venue):track;
    const tuned=desk.configured(v,course);
    const spec=desk.values(v,course);
    $('tune-type').textContent=(tuned.custom?'自定义':'原厂')+'　↗';
    $('tune-status').hidden=true;
    previewCar=v;
    home.style.setProperty('--team',v.accent);
    $('modelName').textContent=v.name;
    const maker=generations[v.model];
    $('team-name').textContent=maker.make+'　/　'+v.role;
    $('carNote').textContent=v.note;
    for(const b of $('cars').children)press(b,b.dataset.car===v.id);
    $('cal-aero').textContent=spec.frontWing+' / '+spec.rearWing+'%';
    $('cal-height').textContent=spec.rideFront+' / '+spec.rideRear+' mm';
    $('cal-bias').textContent=spec.bias.toFixed(1)+'%';
    $('cal-tyre').textContent=compoundLabel(spec.compound)+' · '+spec.fuel+' kg';
    $('cal-tyre').dataset.compound=spec.compound;
    $('cal-state').textContent=tuned.custom?'自定义调校':'原厂调校';
    $('race-wing').textContent=car.id==='apex'?(track.id==='monaco'?'本站锁止':'主动前后翼'):['bgp001','f2004','mp44'].includes(car.id)?'固定翼':'经典 DRS';
    $('current-car').textContent=car.name;
    $('car-index').textContent=numbered(collection.indexOf(car)+1)+'　/　'+numbered(collection.length);
    $('car-type').textContent=generations[car.model].make+'　·　'+car.role+(car===collection[0]?'　·　'+(blue?'电光蓝':'冰川银'):'');
    $('practice-car').querySelector('b').textContent=car.name+' · '+compoundLabel(spec.compound);
    $('cars').firstElementChild.style.setProperty('--paint',collection[0].accent);
    $('finish').hidden=v.id!=='apex';
    $('finish').textContent=blue?'电光蓝':'冰川银';
    displayCar(v,tuned,spec);
  }
  collection.forEach(v=>{
    const b=button('cars','<canvas width="648" height="288" aria-hidden="true"></canvas><strong>'+v.name+'</strong><small>'+v.role+'</small>',()=>chooseCar(v));
    b.style.setProperty('--paint',v.accent);b.dataset.car=v.id;
  });
  const mapped=new Set();
  const cover=pavilion(home);
  const light=id=>({day:'日间',dusk:'黄昏',night:'夜间'})[raceLight(id)];
  function event(){
    if(!mapped.has(track.id)){
      mapped.add(track.id);
      maps.set(track.id,courseMap(track));
    }
    $('track-ink').innerHTML=maps.get(track.id);
    $('track-flag').src=flag(track.id);
    $('track-round').textContent='R'+numbered(tracks.findIndex(t=>t.id===track.id)+1);
    $('track-place').textContent=meta(track).place;
    $('track-name').textContent=track.name;
    $('practice-length').textContent=(track.length/1000).toFixed(3)+' km';
    $('practice-bends').textContent=track.turnCount+' 个弯';
    $('practice-light').textContent=light(track.id);
    const stops=[...track.sectors,track.length].map(Math.round);
    $('practice-splits').innerHTML=stops.slice(1).map((n,i)=>'<span><strong>'+(n-stops[i])+' m</strong>S'+(i+1)+'</span>').join('');
    $('practice-flying').hidden=lesson!=='free'&&lesson!=='coach';
    $('lesson-name').textContent=lesson==='free'?'教程已关闭':lessons[lesson];
    $('lesson-action').textContent=lesson==='free'?'开启　↗':'更换或关闭　↗';
    for(const b of $('tracks').children)press(b,b.dataset.track===track.id);
    for(const b of $('lessons').children)press(b,b.dataset.lesson===lesson);
  }
  // Hover and focus only inspect the event. Selection still requires
  // a click or confirm, and Escape always restores the previous circuit.
  let previewTimer=0,scouted=null,pendingId=null;
  function inspectEvent(id){
    clearTimeout(previewTimer);
    pendingId=null;
    if(page!=='tracks')return;
    const location=meta({id}),index=tracks.findIndex(t=>t.id===id);
    $('survey-event').textContent='R'+numbered(index+1)+'　/　'+location.place;
    $('survey-flag').src=flag(id);
    $('survey-light').textContent=light(id);
    $('survey-name').textContent=location.name;
    $('survey-length').textContent=(location.length/1000).toFixed(3);
    $('survey-bends').textContent=location.turnCount;
    $('survey-laps').textContent=activeLane(location).laps;
    $('survey-note').textContent=location.description;
    for(const b of $('tracks').children)b.toggleAttribute('data-inspecting',b.dataset.track===id);
    if(scouted?.id!==id)scouted=byId(id);
    const stops=[...scouted.sectors,scouted.length].map(Math.round);
    for(const [i,item] of [...$('splits').children].entries())item.lastElementChild.textContent=(stops[i+1]-stops[i])+' m';
    $('survey-map').innerHTML=route(id);
    table.activate($('survey-map'),scouted);
  }
  function queueEvent(id){
    if(page!=='tracks'||id===pendingId)return;
    clearTimeout(previewTimer);
    pendingId=id===scouted?.id?null:id;
    if(pendingId)previewTimer=setTimeout(()=>inspectEvent(id),110);
  }
  tracks.forEach((v,index)=>{
    const loc=meta(v);
    const b=button('tracks','<small><img alt="" src="'+flag(v.id)+'" loading="lazy"> R'+numbered(index+1)+'　'+loc.place+'<em>'+light(v.id)+'</em></small><b>'+v.name+'</b><span>'+(v.length/1000).toFixed(3)+' km　·　'+v.turnCount+' 弯</span>',()=>{
      track=scouted?.id===v.id?scouted:byId(v.id);choices[parent]=track.id;back();
    });
    b.dataset.track=v.id;
    // Opening or scrolling the list under a parked pointer also fires pointerenter.
    b.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&(e.movementX||e.movementY))queueEvent(v.id);});
    b.addEventListener('focus',()=>queueEvent(v.id));
    b.style.setProperty('--course',loc.theme);
  });
  Object.entries(lessons).forEach(([id,label],i)=>{
    const note=id==='free'?'按个人设置驾驶，挑战自己的最快圈速。':id==='follow'?
      '沿赛车线自动转向，自己控制油门。打方向可接管。':lessonNotes[id];
    button('lessons','<i>'+numbered(i+1)+'</i><b>'+(id==='free'?'关闭教程':label)+'</b><span>'+note+'</span>',()=>{
      lesson=id;event();show('drive',$('lesson-open'));
    }).dataset.lesson=id;
  });
  function selectChallenge(item){
    selection=item;
    const layout=tracks.find(t=>t.id===item.venue)??track;
    const aids=drivingAids(profile);
    if(item.turns){
      const config=meta(layout),turns=config.turns.filter(t=>item.turns.includes(t[3]));
      const bias=(origins[layout.id]??0)+(config.shift??0);
      $('academy-route').innerHTML=courseMap(outline(config),[turns[0][0]+bias,turns.at(-1)[1]+bias]);
    }else $('academy-route').innerHTML=route(layout.id);
    $('academy-venue').textContent=layout.name+'  ·  '+(item.tag??'滚动出发');
    $('academy-name').textContent=item.name.replace(/^\d+ \/ /,'');
    const trainingCar=lessonCar(car,item);
    $('school-car').textContent=(trainingCar===car?'':'本关配车 · ')+trainingCar.name+'　更换赛车 ↗';
    $('academy-goal').textContent=item.skill;
    $('academy-criteria').textContent=techniqueTargets(item);
    const k=input.keys;
    const tip=item.manual&&input.touch?'本关练习手动换挡，使用屏幕上的 − / ＋。':
      item.manual&&aids.gearbox==='auto'?'拨片可接管换挡。只计你亲自完成的操作。':
      item.id==='classic-drs'&&aids.drs?'自动开翼已开。进入许可区后按 '+(input.touch?'DRS':k.drs)+' 确认。':'';
    $('academy-require').textContent=tip;$('academy-require').hidden=!tip;
    for(const b of $('academy-lessons').children)press(b,b.dataset.challenge===item.id);
  }
  function completed(item){
    try{return !!localStorage.getItem('apex.academy.'+item.id);}catch{return false;}
  }
  function showGroup(value){
    group=value;
    for(const b of $('academy-groups').children)press(b,b.dataset.group===value);
    const g=groups.find(v=>v.id===value);
    $('academy-lessons').replaceChildren();
    const items=challenges.filter(v=>v.group===value);
    const list=$('academy-lessons');
    list.classList.toggle('academy-corners',value==='iconic');
    $('academy-group-note').textContent=g.subtitle+' · 已通过 '+items.filter(completed).length+' / '+items.length;
    for(const [i,item] of items.entries()){
      let score=0;
      try{score=Number(localStorage.getItem('apex.medals.'+item.id));}catch{}
      const badge=score>=1&&score<=3?'★'.repeat(score):'✓';
      const event=tracks.find(t=>t.id===item.venue);
      const location=item.turns?'<small>'+event.place.split(' · ')[0]+'　'+item.tag+'</small>':'';
      const b=button('academy-lessons','<i>'+numbered(i+1)+'</i><b>'+item.name.replace(/^\d+ \/ /,'')+location+'</b>'+
        (completed(item)?'<span aria-label="已通过">'+badge+'</span>':'<span aria-hidden="true">›</span>'),()=>selectChallenge(item));
      b.dataset.challenge=item.id;
    }
    selectChallenge(items.includes(selection)?selection:items.find(v=>!completed(v))??items[0]);
    if(value==='iconic')requestAnimationFrame(()=>{
      const current=list.querySelector('[aria-pressed=true]');
      if(current)list.scrollTop+=current.getBoundingClientRect().top-list.getBoundingClientRect().top-4;
    });
  }
  for(const g of groups)button('academy-groups',g.title,()=>showGroup(g.id)).dataset.group=g.id;
  const music=menuMusic(home,profile.music);
  const settings=preferences(input,profile,()=>{music.setLevel(profile.music);input.change();});
  function primary(){
    if(page==='hub')return $('drive-open');
    if(page==='drive')return $('launch');
    if(page==='race')return $('race-launch');
    if(page==='rank')return $('rank-launch');
    if(page==='school')return $('academy-launch');
    if(page==='garage')return $('car-apply');
    if(page==='tuning')return $('tune-groups').querySelector('[aria-pressed=true]');
    if(page==='settings')return $('settings-nav').querySelector('[aria-pressed=true]');
    return $(page).querySelector('[aria-pressed=true]');
  }
  function show(id,focus){
    const previous=page;
    if(page==='race'&&id!==page)race.stop();
    if(page==='rank')rank.close();
    if(id==='hub'){
      events();
      $('hub-status').textContent='';
    }else if(previous==='hub'){
      for(const b of [$('drive-open'),$('rank-open'),$('race-open')])$('sections').insertBefore(b,$('academy-open'));
    }
    if(id==='hub')track=byId(choices.drive);
    if(Object.hasOwn(choices,id)){
      track=byId(choices[id]);
      event();
    }
    if((id==='garage' && page!=='tuning' && page!=='garage')||id==='settings'&&page!=='settings'||id==='tracks'){
      if(!['garage','settings','tracks','tuning'].includes(page))parent=['school','race','rank','drive'].includes(page)?page:'hub';
      if(id==='tracks'){
        $('tracks-back').textContent='←　返回'+headings[parent];
        // Defer the 24 static outlines until the selection grid opens.
        // Keep the active timing animation confined to the event pane.
        for(const b of $('tracks').children){
          if(!b.querySelector('svg')){
            const course=meta({id:b.dataset.track});
            const path=mapped.has(course.id)?courseMap(outline(course)):route(course.id);
            b.querySelector('b').insertAdjacentHTML('beforebegin',path);
          }
          const result=parent==='race'&&season.events[b.dataset.track];
          if(result)b.dataset.finish='P'+(1+result.indexOf('player'));
          else delete b.dataset.finish;
        }
      }
    }
    if(page==='settings' && id!=='settings')settings.leave();
    page=home.dataset.page=id;
    if(['drive','race','rank'].includes(id)){
      const vehicle=desk.configured(car,track);
      warmGrid(track,!input.touch,profile.motion,id==='race'?{...vehicle,compound:race.compound}:vehicle,id,profile.quality);
    }else{
      cancelMaps();
      warmGrid(id==='school'?null:undefined,!input.touch,null,null,id);
    }
    document.title='GZone Track · '+headings[id];
    for(const el of home.querySelectorAll('[data-screen]'))el.hidden=!el.dataset.screen.split(' ').includes(id);
    const section=['tracks','garage','tuning'].includes(id)?parent:id;
    for(const b of nav)press(b,b.dataset.page===(section==='lessons'?'drive':section));
    if(id==='rank')rank.open();
    if(id==='school'){
      $('school-car').textContent=car.name+'　更换赛车 ↗';
      showGroup(group);
    }
    if(id==='tuning'){
      cover.activate(false);view.activate(false);home.removeAttribute('data-live');
      $('tuning').querySelector('.pit-back').textContent='←　返回'+headings[garageOrigin];
      desk.open(previewCar,tuneTrack(),shortcut?.dataset.tune);
    }
    else chooseCar(id==='garage'&&previous==='tuning'?previewCar:car);
    home.scrollTop=0;
    input.change();
    clearTimeout(previewTimer);
    if(id==='tracks'){
      inspectEvent(track.id);
      const list=$('tracks'),selected=list.querySelector('[aria-pressed=true]');
      if(selected){
        // #tracks is the positioned scroll container. The button's top
        // already excludes the page header and the mobile circuit preview.
        list.scrollTop=selected.offsetTop-list.clientHeight*.38;
        // On a short phone the preview itself may fill the viewport. Move
        // the outer page only as far as needed to expose the selected row.
        const bottom=selected.getBoundingClientRect().bottom;
        if(bottom>innerHeight)home.scrollTop+=bottom-innerHeight+12;
      }
    }else{
      scouted=null;
      table.activate(id==='race'?$('race-map'):id==='rank'?$('rank-map'):id==='drive'?$('track-ink'):null,track);
    }
    const target=focus??(id==='garage'?$('cars').querySelector('[aria-pressed=true]'):
      id==='school'?$('academy-lessons').querySelector('[aria-pressed=true]'):primary());
    if(input.active||focus||previous==='hub'||(document.activeElement!==document.body&&document.activeElement.closest('[hidden]'))){
      target?.focus({preventScroll:true});
      if(input.active)target?.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    motion.enter(id,previous,id==='hub'||!!focus);
  }
  function back(){
    if(page==='race'){
      const target=$('scouting').hidden?$('race-rehearse'):$('grid-open');
      if(race.stop()){target.focus();return;}
    }
    if(page==='tuning'){show(garageOrigin,shortcut??$('tune-open'));return;}
    if(page==='tracks')show(parent,$(parent==='race'?'race-track':parent==='rank'?'rank-track':'track-open'));
    else if(page==='lessons')show('drive',$('lesson-open'));
    else if(page==='garage'||page==='settings')show(parent,$(page==='garage'?
      (parent==='school'?'school-car':parent==='race'?'race-car':parent==='rank'?'rank-car':parent==='drive'?'practice-car':'choose-car'):'settings-open'));
    else if(page!=='hub')show('hub',$(page==='school'?'academy-open':page+'-open'));
    else if(galleryMode){galleryMode=false;chooseCar(car);}
  }
  for(const b of nav){
    b.onclick=()=>show(b.dataset.page);
    // Start the shared downloads on a deliberate press. Hovering the hub
    // still costs nothing, and we wait for the click to select a survey.
    if(['drive','race','rank','school'].includes(b.dataset.page)){
      b.onpointerdown=e=>{
        if(e.isPrimary&&e.button===0&&!navigator.connection?.saveData&&!/2g/.test(navigator.connection?.effectiveType)){
          document.dispatchEvent(new Event('drive-intent'));
        }
      };
    }
  }
  for(const b of home.querySelectorAll('.pit-back'))b.onclick=back;
  $('track-open').onclick=$('race-track').onclick=$('rank-track').onclick=()=>show('tracks');
  function changeCar(step){
    car=collection[(collection.indexOf(car)+collection.length+step)%collection.length];
    $('hub-status').textContent='';
    chooseCar(car);
  }
  $('car-prev').onclick=()=>changeCar(-1);
  $('car-next').onclick=()=>changeCar(1);
  $('studio-toggle').onclick=()=>{galleryMode=!galleryMode;chooseCar(car);};
  $('finish').onclick=()=>{
    blue=!blue;setPaint();
    try{localStorage.setItem(paintKey,blue?'blue':'silver');}catch{}
    chooseCar(previewCar);
  };
  $('hub-tune').onclick=()=>openSetup($('hub-tune'));
  $('lesson-open').onclick=()=>show('lessons');
  for(const id of ['choose-car','practice-car','school-car','race-car','rank-car']){
    const button=$(id);
    button.onclick=()=>show('garage');
    const warmCards=()=>{if(!navigator.connection?.saveData)catalogue();};
    button.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')warmCards();});
    button.addEventListener('pointerdown',warmCards,{passive:true});
    button.addEventListener('focus',warmCards);
  }
  function openSetup(link){
    garageOrigin=page;
    if(page==='hub')parent='hub';
    shortcut=link;
    show('tuning');
  }
  const sheet=$('vehicle-sheet'),readSpecs=$('sheet-open');
  let dossier;
  readSpecs.onclick=async()=>{
    if(readSpecs.hasAttribute('aria-busy'))return;
    readSpecs.setAttribute('aria-busy','true');
    readSpecs.textContent='读取中…';
    try{
      if(!dossier){
        const {vehicleSheet}=await import('./technical.js');
        dossier=vehicleSheet(sheet,collection,tuneTrack,chooseCar);
      }
      if(page==='garage'&&!home.hidden&&!sheet.open)dossier.show(previewCar);
    }catch(e){
      console.warn('技术档案暂不可用',e);
      readSpecs.textContent='重新载入';
    }finally{
      readSpecs.removeAttribute('aria-busy');
      if(dossier)readSpecs.textContent='技术档案';
    }
  };
  sheet.onclose=()=>{
    if(page!=='garage')return;
    readSpecs.focus({preventScroll:true});
    const rail=$('cars'),item=rail.querySelector('[aria-pressed=true]');
    if(item&&rail.scrollWidth>rail.clientWidth)
      rail.scrollLeft+=item.getBoundingClientRect().left-rail.getBoundingClientRect().left-(rail.clientWidth-item.clientWidth)/2;
  };
  $('tune-open').onclick=()=>openSetup();
  for(const b of $('calibration').querySelectorAll('[data-tune]'))b.onclick=()=>openSetup(b);
  $('aids-open').onclick=()=>{
    show('settings');document.querySelector('[data-pref=driving]').click();
  };
  $('car-apply').onclick=()=>{car=previewCar;back();};
  $('gallery').onclick=()=>{
    const url=new URL(location.href);
    url.searchParams.set('car',previewCar.model);
    url.hash='showroom';
    location.assign(url);
  };
  input.change=()=>{
    const k=input.keys;
    $('aids-name').textContent=levels[profile.mode][0];
    $('gear-select').textContent=input.touch||drivingAids(profile).gearbox==='auto'?'自动换挡':'手动换挡';
    $('device').textContent=input.driver.unsupported?'请切到 XInput':input.active?'手柄已连接':input.touch?'触控':'键盘 / 鼠标';
    $('goKey').textContent=$('learnKey').textContent=input.touch?'→':k.go+'　→';
    $('homeHelp').textContent=input.active?'左摇杆 选择　'+k.go+' 确认　'+k.back+' 返回　'+k.down+' / '+k.up+' 切页':'方向键 选择　Enter 确认　Esc 返回';
    if(page==='tuning')$('homeHelp').textContent=input.active?'上下选择　左右调整　LB / RB 切换分类　B 返回':'↑ ↓ 选择　← → 调整　Esc 返回';
    if(input.touch)$('homeHelp').textContent='进入赛道后，点「体感转向」并握稳手机';
    $('pit-context').textContent=page==='school'?'教练示范不计成绩':page==='drive'?'GZone Track　/　个人练习':headings[page];
    settings.keys();
    if(page==='school')selectChallenge(selection);
    if(page==='race')race.update();
    if(page==='rank')rank.keys();
  };
  $('graphics-check').onclick=()=>{
    const url=new URL(location.href);
    url.searchParams.set('car',car.id);url.searchParams.set('track',track.id);
    url.searchParams.set('activity',lesson);url.searchParams.set('benchmark','1');
    location.assign(url);
  };
  show(requested||params.has('academy')?'school':params.has('race')?'race':params.has('rank')?'rank':params.has('track')||params.has('activity')?'drive':'hub');
  const section=params.get('settings');
  if(section==='display'||section==='controls'&&!input.touch){
    show('settings');document.querySelector('[data-pref="'+section+'"]').click();
    $(section==='display'?'graphics-check':'rumble').focus();
    const url=new URL(location.href);url.searchParams.delete('settings');
    history.replaceState(null,'',url);
  }
  // Open the hub with its selected picture already decoded. Other
  // pages, other cars and the optional photo sequence stay on demand.
  const opening=page==='hub'?Promise.all([cover.ready(),view.ready(),document.fonts.ready]):Promise.resolve();
  // A missing high-resolution gallery file has an embedded replacement.
  // This bound applies only to optional menu photos, never driving assets.
  let timeout;
  const embedded=new Promise(resolve=>{timeout=setTimeout(resolve,5000);});
  Promise.race([opening,embedded]).finally(()=>{
    clearTimeout(timeout);
    loading.dispatchEvent(new Event('garage-ready'));
  });
  const timer=setInterval(()=>{
    if(document.hidden)return;
    const pad=input.poll();
    if(home.inert){
      if(input.press(0)||input.press(9))$('skip-intro')?.click();
      return;
    }
    if(dispatch.open){
      if(input.active)input.navigate(dispatch,dispatch.querySelector('button'),()=>dispatch.querySelector('button')?.click());
      return;
    }
    if(page==='settings')settings.monitor(pad);
    if(!input.active)return;
    if(sheet.open){dossier.pad(input);return;}
    if(input.press(9)&&['hub','drive','school','race','rank'].includes(page)){primary().click();return;}
    if(input.press(4)||input.press(5)){
      if(page==='tuning'){desk.page(input.press(4)?-1:1);return;}
      const i=nav.findIndex(b=>b.getAttribute('aria-pressed')==='true');
      nav[(i+nav.length+(input.press(4)?-1:1))%nav.length].click();
      return;
    }
    input.navigate(home,primary(),back);
  },20);
  function enter(e){
    if(home.inert||dispatch.open||e.ctrlKey||e.altKey||e.metaKey)return;
    if(sheet.open){dossier.key(e,input);return;}
    if(e.target===$('rank-driver')){
      if(!e.isComposing&&e.code==='Enter'&&!e.repeat){e.preventDefault();$('rank-launch').click();}
      if(e.code==='Escape')e.target.blur();
      return;
    }
    if(e.code==='Escape'&&!e.repeat){e.preventDefault();back();return;}
    if(e.code==='KeyM'&&!e.repeat&&!e.isComposing){e.preventDefault();$('music').click();return;}
    if(e.code==='Enter' && !e.repeat && !e.target.closest('button,input')){e.preventDefault();primary()?.click();return;}
    input.arrow(e,home,primary());
  }
  addEventListener('keydown',enter);
  function launch(challenge=null,event=null,ranked=null,flying=false){
    music.stop();
    race.stop();rank.close();
    removeEventListener('keydown',enter);
    clearInterval(timer);input.change=()=>{};
    settings.dispose();clearTimeout(previewTimer);motion.stop();cover.dispose();table.dispose();view.dispose();
    depart(challenge,challenge?byId(challenge.venue):track,Boolean(input.active),event,ranked,flying);
  }
  $('launch').onclick=()=>launch();
  $('practice-flying').onclick=()=>launch(null,null,null,true);
  $('race-launch').onclick=()=>launch(null,race.save());
  function runQualifying(flying){
    const driver=rank.confirm();
    if(driver)launch(null,null,driver,flying);
  }
  $('rank-launch').onclick=()=>runQualifying(false);
  $('rank-flying').onclick=()=>runQualifying(true);
  $('academy-launch').onclick=()=>launch(selection);
}
