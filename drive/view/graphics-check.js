import { FrameTimes,RefreshWatch,recommendQuality,insufficient } from '../../src/graphics/frame-times.js';
import { cameraNames,qualityNames,motionNames,saveProfile } from '../../src/controls/preferences.js';
import { createView } from './render.js';
import { startTrace,showStarts } from './start-trace.js';

const $=id=>document.getElementById(id);
const modeNames=['chase','roof','cockpit'];
const comparisons=['auto','fast','native','fine'].flatMap(quality=>[0,2].map(camera=>({quality,camera})));
const pace={throttle:1};

document.querySelector('style[data-panel-style="graphics-check"]').textContent=APEX_GRAPHICS_CSS;

export async function checkGraphics(session,clock,hud,input,profile,scope){
  document.title='GZone Track · 性能检测';
  document.body.classList.add('measuring');
  const params=new URLSearchParams(location.search);
  const launch=scope==='launch',stint=scope==='stint';
  const full=stint||scope==='screen'||launch&&params.get('pixels')==='screen';
  const warm=launch?0:1800;
  // An explicit comparison never changes the saved profile or offers
  // to apply an estimate obtained with a different effects setting.
  const motion=params.get('blur')==='off'?'off':profile.motion;
  const start={quality:params.get('quality')==='auto'?'auto':'fast',camera:params.get('camera')==='cockpit'?2:0};
  const trials=launch?[start,start]:stint?[{quality:'fast',camera:2}]:comparisons;
  const windowMs=stint?600000:8200;
  let trace;
  const road=$('road'),inCar=$('hud');
  const dialog=document.createElement('section');
  dialog.id='measure';
  dialog.innerHTML='<article><div class="measure-id">GZone Track　 /　 SPA　 ·　 GZone 27</div>'+
    '<h1 id="measure-title">性能检测</h1><p id="measure-info"></p>'+
    '<progress id="measure-progress" aria-label="检测进度" max="1" value="0"></progress>'+
    '<div id="measure-pairs"></div><p id="measure-device"></p><p id="measure-detail"></p>'+
    '<div class="measure-actions"><button id="measure-back">返回设置</button>'+
    '<button id="measure-again" hidden>重新检测</button><button id="measure-use" hidden></button></div></article>';
  dialog.setAttribute('aria-labelledby','measure-title');
  document.body.append(dialog);
  if(launch)dialog.querySelector('.measure-id').textContent=session.track.name+' · '+session.vehicle.name+' · '+(session.race?'12 车':'单人');
  const title=$('measure-title'),info=$('measure-info'),progress=$('measure-progress');
  const back=$('measure-back'),retry=$('measure-again'),apply=$('measure-use');
  const target=()=>[full?screen.width:innerWidth,full?screen.height:innerHeight];
  const exit=()=>{
    const url=new URL(location.href);
    if(launch)for(const key of ['pixels','size','quality','camera'])url.searchParams.delete(key);
    url.searchParams.delete('blur');url.searchParams.delete('benchmark');url.searchParams.delete('drive');
    url.searchParams.set('settings','display');
    location.replace(url);
  };
  back.onclick=exit;retry.onclick=()=>location.reload();
  const results=[];
  let index=0,running=true,begin=null,report,refresh,submitted=false,timer,previous=0,drawTime=0,update=0;
  let watch,tick,waitingSince=0,retries=0,work;
  let renderBound=false,checkAt=Infinity,lateTick=false,lateGaps=0,skips=0;
  function stop(){
    running=false;
    cancelAnimationFrame(tick);
    clearInterval(timer);
    inCar.hidden=true;
    $('loading').hidden=true;
    dialog.classList.add('done');
    progress.hidden=true;
    retry.hidden=false;
    back.focus();
  }
  function unavailable(){
    stop();
    title.textContent='无法完成三维检测';
    info.textContent='当前浏览器未能保持 WebGL 2 画面。请检查硬件加速，或返回设置使用轻量俯视。';
  }
  addEventListener('keydown',e=>{
    if(e.code==='Escape'&&!e.repeat)exit();
    else input.arrow(e,dialog,back);
  });
  const poll=()=>{
    if(document.hidden)return;
    input.poll();
    if(input.active)input.navigate(dialog,back,exit);
  };
  setInterval(poll,20);
  const build=quality=>createView(road,session.track,unavailable,session.vehicle,profile.chase,session.line,quality,motion);
  let lightweight=trials[0].quality==='fast',switching=false;
  let view=await build(trials[0].quality);
  if(!view.graphicsInfo)return unavailable();
  if(full)road.querySelector('canvas').style.objectFit='contain';
  inCar.inert=true;
  const showReport=()=>{
    stop();
    if(launch)return showStarts(dialog,results,start,view.motion);
    if(stint){
      const result=results[0];
      title.textContent='斯帕 · 12 车座舱长测';
      info.textContent='流畅画质　'+result.fps.toFixed(1)+' FPS　P95 '+result.p95.toFixed(1)+' ms　超过 100 ms '+result.longFrames+' 次';
      const table=document.createElement('table');
      table.innerHTML='<thead><tr><th>分钟</th><th>FPS</th><th>P95</th><th>超 100 ms</th></tr></thead>';
      const body=table.createTBody();
      // Attribute each complete interval to its start. Do not split a
      // hitch crossing a boundary into two apparently faster intervals.
      let t=0,offset=0;
      for(let i=0;i<10;i+=2){
        const slice=new FrameTimes();
        slice.complete(t);
        while((i===8||t<(i+2)*60000)&&offset<report.times.length){
          t+=report.times[offset++];slice.complete(t);
        }
        const {fps,p95}=slice.result(),row=body.insertRow();
        for(const value of [i+'–'+(i+2),fps.toFixed(1),p95.toFixed(1)+' ms',slice.times.filter(ms=>ms>100).length]){
          row.insertCell().textContent=value;
        }
      }
      $('measure-pairs').replaceChildren(table);
      $('measure-device').textContent=result.gpu+'　·　末帧 '+result.width+' × '+result.height+'　·　动态模糊 '+motionNames[view.motion];
      const duration=Math.max(1,result.ms),frames=Math.max(1,work.submitted);
      const busy=ms=>(100*ms/duration).toFixed(1)+'%';
      const gaps='长间隔中有 '+result.lateGaps+' 次包含超过 100 ms 的浏览器回调间隔，'+
        (result.longFrames-result.lateGaps)+' 次没有。队列已满时跳过 '+result.skips+' 次提交。';
      const stats='浏览器调度 '+result.refresh.toFixed(1)+' Hz · 每帧主画面约 '+(work.triangles/frames/10000).toFixed(1)+
        ' 万三角形 · 主线程用时占比　模拟 '+busy(work.sim)+'　仪表 '+busy(work.hud)+'　提交画面 '+busy(work.draw);
      $('measure-detail').textContent=stats+'。'+gaps+'自动驾驶 '+(session.distance/1000).toFixed(1)+' km · '+result.n+' 个完成帧间隔 · 预热后按屏幕像素连续采样约 10 分钟。仅在本页显示，不保存成绩或画质。';
      return;
    }
    const sparse=results.some(insufficient);
    const choice=sparse?null:recommendQuality(results);
    title.textContent=choice?'建议使用「'+qualityNames[choice.quality]+'」':'建议降低窗口分辨率';
    info.textContent=choice?'两种视角都达到约 '+choice.target+' 帧的目标。':'两种视角未能同时稳定达到 30 帧。建议先用自适应，缩小窗口后重测。';
    if(sparse){
      title.textContent='有效帧数不足';
      info.textContent='窗口可能被遮挡或限频。请保持游戏在前台，重新检测。本次不推荐画质。';
    }
    const table=document.createElement('table');
    table.innerHTML='<thead><tr><th>画质与分辨率</th><th>追尾</th><th>座舱</th></tr></thead>';
    const tbody=table.createTBody();
    for(let i=0;i<results.length;i+=2){
      const a=results[i],row=tbody.insertRow();
      if(choice?.quality===a.quality)row.className='pick';
      const cell=(big,small)=>{
        const td=row.insertCell();
        td.textContent=big;
        const sub=document.createElement('small');sub.textContent=small;
        td.append(sub);
        return td;
      };
      cell(qualityNames[a.quality],['auto','fast'].includes(a.quality)?'动态分辨率':a.width+' × '+a.height);
      for(const item of [a,results[i+1]]){
        const td=cell(item.fps.toFixed(1)+' FPS',insufficient(item)?'样本不足':'P95 '+item.p95.toFixed(1)+' ms');
        if(['auto','fast'].includes(item.quality)){
          const size=document.createElement('small');
          size.textContent='末帧 '+item.width+' × '+item.height;
          td.append(size);
        }
        td.dataset.pass=item.pass;
        td.title=item.n+' 个帧间隔 · 浏览器调度 '+item.refresh.toFixed(1)+' Hz · '+item.calls+' 次绘制 · '+item.triangles+' 个三角形（末帧主画面） · '+
          (item.samples>1?item.samples+'× MSAA':'单采样')+' · 超过 100 ms '+item.longFrames+' 次 · 其中回调间隔过长 '+item.lateGaps+' 次 · 队列已满跳过 '+item.skips+' 次';
      }
    }
    $('measure-pairs').replaceChildren(table);
    const {gpu,samples}=results[0];
    $('measure-device').textContent=gpu+'　·　'+(samples>1?'流畅单采样，其他 '+samples+'× MSAA':'未启用多重采样')+
      '　·　动态模糊 '+motionNames[view.motion];
    $('measure-detail').textContent='斯帕起步至 1 号弯 · '+(full?'按屏幕像素渲染，窗口显示':'按当前窗口渲染')+
      ' · 每项预热 1.8 秒，采样约 8 秒。统计 GPU 完成的主画面，95% 的帧间隔不超过 P95。结果仅在本页显示。';
    if(motion===profile.motion&&choice&&choice.quality!==profile.quality){
      apply.hidden=false;apply.textContent='应用'+qualityNames[choice.quality]+'画质';
      apply.onclick=()=>{
        if(saveProfile({...profile,quality:choice.quality}))exit();
        else info.textContent='浏览器未允许保存，画质未更改。';
      };
    }
  };
  function stage(){
    if(!running||switching)return;
    if(index===trials.length){showReport();return;}
    const {quality,camera}=trials[index];
    // The WebGL antialias attribute cannot change on a live context.
    // Release it before allocating another, outside the timed interval.
    if(lightweight!==(quality==='fast')){
      switching=true;
      title.textContent='正在切换到'+qualityNames[quality]+'画质';
      info.textContent='准备渲染器';
      view.dispose();
      build(quality).then(next=>{
        if(!running){next.dispose?.();return;}
        if(!next.graphicsInfo)return unavailable();
        view=next;
        if(full)road.querySelector('canvas').style.objectFit='contain';
        lightweight=quality==='fast';
        switching=false;
        stage();
      }).catch(error=>{console.error(error);unavailable();});
      return;
    }
    view.setQuality(quality,...target());
    session.restart();clock.reset();
    drawTime=previous=update=0;begin=null;
    watch=new RefreshWatch();
    renderBound=false;checkAt=Infinity;
    report=new FrameTimes();refresh=new FrameTimes();submitted=false;
    lateTick=false;lateGaps=skips=0;
    work=stint||launch?{sim:0,hud:0,draw:0,submitted:0,triangles:0}:null;
    road.dataset.camera=inCar.dataset.camera=modeNames[camera];
    const {width,height}=view.graphicsInfo();
    title.textContent=stint?'流畅 · 12 车座舱 · 10 分钟':(index+1)+' / '+trials.length+'　'+qualityNames[quality]+' · '+cameraNames[camera];
    info.textContent=width+' × '+height+'　正在预热';
    progress.value=index/trials.length;
    if(launch){
      title.textContent=(index?'同场重启':'首次发车')+' · '+qualityNames[quality]+' · '+cameraNames[camera];
      info.textContent='正在绘制起跑画面';
      view.draw(session,camera,0,true,session.rivals,clock.remainder);
      trace=startTrace(view.frameInfo());
    }
    waitingSince=performance.now();
  }
  const advance=()=>{
    if(!running||document.hidden||watch.suspended||begin===null)return;
    const time=performance.now();
    let delta=previous?Math.min(500,time-previous):0;
    previous=time;
    while(delta>0){
      const step=Math.min(100,delta);
      clock.advance(step*.001,pace);
      delta-=step;
    }
    if(work&&report.first!==null)work.sim+=performance.now()-time;
  };
  const frame=now=>{
    if(!running)return;
    tick=requestAnimationFrame(frame);
    if(document.hidden||switching)return;
    // Windows can pace an occluded Chrome window at 1 Hz even when
    // visibilityState still says visible. Keep the already valid passes.
    const state=watch.sample(now,document.hasFocus(),renderBound);
    renderBound=false;checkAt=Infinity;
    if(state==='restart'){stage();return;}
    if(state==='hold'){
      info.textContent='检测暂停 · 窗口被限到约 1 FPS。切回游戏并保持窗口可见，恢复后会自动重测这一项。';
      return;
    }
    if(launch&&begin===null){
      if(!view.ready()){
        if(performance.now()-waitingSince>20000)unavailable();
        return;
      }
      // The stationary grid has finished. Include the very first wait from
      // pressing the throttle to a signalled frame, even if it is a hitch.
      report.complete(now);
      $('loading').hidden=true;inCar.hidden=false;
    }
    advance();
    const hudStart=work&&report.first!==null?performance.now():null;
    hud.update();
    if(hudStart!==null)work.hud+=performance.now()-hudStart;
    if(begin===null){begin=now;previous=performance.now();}
    const elapsed=now-begin;
    if(elapsed>=warm){
      // Several missed animation callbacks can fall within one interval
      // between completed images. Count that interval only once.
      lateTick ||= refresh.last!==null&&now-refresh.last>100;
      refresh.complete(now);
    }
    if(launch&&!trace.moving&&(!session.race||session.race.phase==='running'))trace.release(elapsed);
    const ready=view.ready(true);
    if((launch?performance.now()-waitingSince>10000:elapsed>windowMs+warm+6000)&&!view.completed){unavailable();return;}
    if(!ready){if(report.first!==null)skips++;return;}
    if(view.completed)waitingSince=performance.now();
    if(submitted&&view.completed&&elapsed>=warm){
      if(lateTick&&report.last!==null&&now-report.last>100)lateGaps++;
      lateTick=false;
      report.complete(now);
    }
    const duration=launch?trace.end:windowMs+warm;
    if(elapsed>=duration&&submitted&&view.completed){
      if(launch)trace.finish(report,work,refresh);
      const pass=road.dataset.quality+'-'+road.dataset.camera;
      results.push({...trials[index],pass,lateGaps,skips,trace,longFrames:report.times.filter(ms=>ms>100).length,refresh:refresh.result().fps,...view.graphicsInfo(),...report.result()});
      index++;retries=0;stage();return;
    }
    if(submitted)view.complete(now);
    const drawStart=performance.now();
    view.draw(session,trials[index].camera,drawTime?(now-drawTime)*.001:0,!drawTime,session.rivals,clock.remainder);
    if(work&&report.first!==null){
      work.draw+=performance.now()-drawStart;
      const image=view.frameInfo();
      if(launch)trace.sample(elapsed,image);
      work.triangles+=image.triangles;
      work.submitted++;
    }
    checkAt=drawStart+350;
    renderBound=performance.now()>=checkAt;
    if(!submitted){$('loading').hidden=true;inCar.hidden=false;}
    drawTime=now;submitted=true;
    if(now-update>230){
      const hz=report.times.length*1000/(report.last-report.first);
      const seconds=Math.floor(Math.max(0,elapsed-warm)/1000);
      const stamp=stint?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+'　':'';
      info.textContent=stamp+road.firstElementChild.width+' × '+road.firstElementChild.height+'　'+
        (Number.isFinite(hz)?hz.toFixed(1)+' FPS':'正在预热');
      progress.value=(index+Math.min(1,elapsed/duration))/trials.length;
      update=now;
    }
  };
  // A hidden tab cannot supply comparable frame times. Repeat that pass
  // from the line. A new pixel count invalidates all the completed pairs.
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)stage();});
  addEventListener('resize',()=>{if(running){index=0;results.length=0;stage();}});
  // A driver or compositor may stop sending animation callbacks on a
  // buffer change. Discard only that incomplete trial and request a new
  // frame. A timer may restart a trial but can never count as a frame.
  timer=setInterval(()=>{
    if(document.hidden||!running||switching||watch.suspended)return;
    // Only sample an unusually slow frame once. Reading the fence
    // never advances the report or counts timer ticks as animation.
    if(performance.now()>=checkAt){
      renderBound ||= view.busy();
      checkAt=Infinity;
    }
    if(performance.now()-waitingSince>11000){
      if(retries++||view.lost?.())return unavailable();
      cancelAnimationFrame(tick);
      stage();
      tick=requestAnimationFrame(frame);
      return;
    }
    advance();
  },12);
  stage();
  tick=requestAnimationFrame(frame);
}
