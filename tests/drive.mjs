import { chromium } from 'playwright';
import { openSite } from './live.mjs';
import assert from 'node:assert/strict';

const browser=await chromium.launch({headless:true,channel:'chrome',args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:1280,height:780},hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>{console.log(e);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error'){console.log(m.text());errors.push(m.text());}});
  await openSite(page);
  await page.click('#drive-open');
  await page.waitForSelector('#home');
  assert.equal(await page.locator('#tracks > *').count(),0,'Defer all rows until choosing a circuit');
  await page.click('#track-open');
  const trackIds=await page.locator('#tracks button').evaluateAll(buttons=>buttons.map(b=>b.dataset.track));
  assert.deepEqual(trackIds,['bahrain','jeddah','melbourne','suzuka','shanghai','miami','montreal','monaco',
    'portimao','silverstone','spielberg','spa','hungary','monza','madrid','baku','istanbul','singapore',
    'austin','mexico','interlagos','vegas','lusail','abudhabi']);
  await page.click('#tracks-back');
  await page.waitForSelector('#entry');
  assert.equal(await page.locator('#cars button').count(),8);
  assert.ok(await page.locator('#launch').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
  const primaryButton=async selector=>{
    const target=page.locator(selector);
    const check=async()=>{
      const values=await target.evaluate(b=>{
        const s=getComputedStyle(b);
        return [s.backgroundColor,s.backgroundImage.includes('linear-gradient'),s.color,s.boxShadow.includes('inset')];
      });
      assert.deepEqual(values,['rgb(6, 79, 214)',true,'rgb(255, 255, 255)',true],selector+' GZone blue contrast and edge');
    };
    await page.mouse.move(2,2);await check();
    await target.hover();await check();
    await page.keyboard.press('Tab');await target.focus();
    await page.mouse.move(2,2);
    await page.waitForFunction(sel=>document.querySelector(sel).getAnimations().length===0,selector);
    await check();
  };
  await primaryButton('#launch');
  await page.click('#academy-open');await primaryButton('#academy-launch');
  await page.click('#drive-open');console.log('CONTROL GZone blue keys at rest, hover and keyboard focus');
  await page.click('#settings-open');
  assert.equal(await page.isVisible('#tilt-tab'),false);
  assert.equal(await page.isVisible('#controls-tab'),true);
  assert.equal(await page.textContent('#settings-title'),'电脑版设置');
  await page.click('[data-mode="standard"]');
  assert.equal(await page.textContent('#levelName'),'标准驾驶');
  await page.click('[data-mode="beginner"]');
  await page.click('[data-pref="display"]');
  assert.equal(await page.textContent('#chase-pref b'),'近景');
  await page.click('#chase-pref');
  assert.equal(await page.textContent('#chase-pref b'),'远景');
  await page.click('#chase-pref');
  assert.equal(await page.textContent('#quality b'),'自适应');
  assert.match(await page.textContent('#quality-note'),/60 FPS/);
  for(const text of ['原生','超采样','流畅','自适应','原生']){
    await page.click('#quality');
    assert.equal(await page.textContent('#quality b'),text);
  }
  await page.click('#preferences-back');
  await page.evaluate(()=>{
    const gl=WebGL2RenderingContext.prototype,names=new WeakMap();
    window.rubber={contact:0,wear:0,invalid:0};
    window.wheelReadings={count:0,uploads:0,speeds:[],invalid:false,lights:0};
    const upload=gl.texSubImage2D;
    gl.texSubImage2D=function(...args){
      if(args.at(-1)===window.wheelGlyphs&&window.wheelGlyphs)window.wheelReadings.uploads++;
      return upload.apply(this,args);
    };
    const location=gl.getUniformLocation,vector=gl.uniform4f,matrix=gl.uniformMatrix4fv;
    gl.getUniformLocation=function(program,name){
      const key=location.call(this,program,name);
      if(key && (name==='contact'||name==='damage'||name==='viewMatrix'||name.startsWith('wheel')))names.set(key,name);
      return key;
    };
    gl.uniformMatrix4fv=function(key,transpose,v,...rest){
      if(names.get(key)==='viewMatrix' && this.canvas.parentElement?.id==='road')
        window.cameraRoll=Math.atan2(v[4],v[5]);
      return matrix.call(this,key,transpose,v,...rest);
    };
    gl.uniform4f=function(key,x,y,z,w){
      const name=names.get(key);
      if(name){
        if(!Number.isFinite(x+y+z+w))window.rubber.invalid++;
        if(name==='contact' && z>.34 && z<.36)window.rubber.contact++;
        if(name==='damage' && x>0)window.rubber.wear++;
        if(name==='wheelValues'){
          window.wheelReadings.count++;
          if(window.wheelReadings.speeds.length<120)window.wheelReadings.speeds.push(x);
        }
        if(name==='wheelStatus'){
          window.wheelReadings.invalid||=y===-1;
          window.wheelReadings.lights=Math.max(window.wheelReadings.lights,x);
        }
      }
      return vector.call(this,key,x,y,z,w);
    };
  });
  await page.click('#launch');
  await page.waitForSelector('#hud',{timeout:60000});
  await page.waitForSelector('#road canvas');
  assert.equal(await page.locator('#road').getAttribute('data-renderer'),'3d');
  assert.equal(await page.getAttribute('#road','data-chase'),'close');
  assert.equal(await page.textContent('#speed'),'0');
  await page.setViewportSize({width:3438,height:1304});
  await page.waitForFunction(()=>document.querySelector('#road canvas').width>=3438);
  const wide=await page.evaluate(()=>{
    const gl=document.querySelector('#road canvas').getContext('webgl2');
    const box=document.querySelector('#gear').getBoundingClientRect();
    return {width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,aa:gl.getContextAttributes().antialias,
      center:box.x+box.width/2,top:box.top};
  });
  console.log('Ultrawide WebGL',wide);
  assert.equal(wide.height,1304);
  assert.ok(Math.abs(wide.center-1719)<5 && wide.top>1304*.79);
  await page.setViewportSize({width:1280,height:780});
  await page.keyboard.down('e');
  await page.waitForFunction(()=>document.querySelector('#gear').textContent==='2');
  await page.keyboard.up('e');
  assert.equal(await page.textContent('#shiftMode'),'手动');
  await page.keyboard.press('q');
  await page.waitForFunction(()=>document.querySelector('#gear').textContent==='1');
  await page.keyboard.press('g');
  assert.equal(await page.textContent('#shiftMode'),'自动');
  const start=Date.now();
  await page.keyboard.down('w');
  await page.waitForFunction(()=>+document.querySelector('#speed').textContent>=30,null,{timeout:60000});
  await page.waitForFunction(()=>window.rubber.contact>=4 && window.rubber.wear>=4);
  await page.keyboard.up('w');
  console.log('Chrome startup to displayed 30 km/h, wall ms',Date.now()-start);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#menu');
  const paused=await page.textContent('#time');
  await primaryButton('#resume');
  assert.equal(await page.locator('#menu #modes,#menu #aids,#menu #quality').count(),0);
  await page.click('#controls-open');
  assert.equal(await page.textContent('#time'),paused);
  assert.equal(await page.locator('#road').getAttribute('data-quality'),'native');
  assert.match(await page.textContent('#pause-graphics'),/原生.*×/);
  await page.click('#resume');
  await page.keyboard.press('c');
  await page.keyboard.down('s');
  await page.waitForFunction(()=>+document.querySelector('#speed').textContent<5);
  await page.keyboard.up('s');
  await page.keyboard.press('r');
  await page.waitForFunction(()=>+document.querySelector('#speed').textContent===0);
  await page.evaluate(()=>{
    window.cockpitLCD=[];window.switches=[];window.invalidTransforms=0;
    const send=WebGL2RenderingContext.prototype.uniformMatrix4fv;
    WebGL2RenderingContext.prototype.uniformMatrix4fv=function(location,transpose,a,...rest){
      if(!Number.isFinite(a[12]+a[13]+a[14]))window.invalidTransforms++;
      return send.call(this,location,transpose,a,...rest);
    };
    const fill=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(value,...args){
      if(this.canvas.width===512&&this.canvas.height===288){
        window.cockpitLCD.push(value);
        if(value==='KM/H')window.wheelGlyphs=this.canvas;
      }
      if(this.canvas.width===1024&&this.canvas.height===640)window.switches.push(value);
      return fill.call(this,value,...args);
    };
  });
  await page.keyboard.press('c');
  await page.waitForSelector('#road[data-camera="cockpit"]');
  await page.waitForFunction(()=>window.cockpitLCD.includes('ERS')&&window.cockpitLCD.includes('KM/H'));
  await page.waitForFunction(()=>window.wheelReadings.invalid);
  assert.ok(await page.evaluate(()=>['INV','PIT','OVT','FIX','STR','TURN'].every(v=>window.cockpitLCD.includes(v))));
  assert.ok(await page.evaluate(()=>['BB','MODE','DIFF','DRS','OT'].every(k=>window.switches.includes(k))));
  await page.keyboard.down('w');
  await page.waitForFunction(()=>window.wheelReadings.speeds.some(v=>v>=12&&v<100));
  const readings=await page.evaluate(()=>window.wheelReadings);
  assert.ok(readings.count>1&&new Set(readings.speeds).size>1);
  assert.equal(readings.uploads,1,'Upload the LCD once while the displayed speed changes');
  console.log('WHEEL LCD',JSON.stringify(readings));
  await page.keyboard.up('w');
  assert.match(await page.getAttribute('#camera','aria-label'),/座舱/);
  await page.click('#camera');
  await page.waitForSelector('#road[data-camera="high"]');
  await page.keyboard.press('c');
  await page.waitForSelector('#road[data-camera="chase"]');
  assert.equal(await page.evaluate(()=>window.invalidTransforms),0);
  assert.equal(await page.evaluate(()=>window.rubber.invalid),0);
  console.log('TYRES live wear and shoulder compression',await page.evaluate(()=>window.rubber));
  console.log('COCKPIT driver view, live steering wheel LCD, switch labels, finite transforms, high camera, return to chase');
  await page.click('#pause');
  await page.click('#restart');
  await page.setViewportSize({width:320,height:568});
  await page.tap('#recover');
  for(const [width,height] of [[320,568],[390,844],[424,579],[510,720],[511,820],[568,320],[650,390],[740,690],[844,390]]){
    await page.setViewportSize({width,height});
    const collisions=await page.evaluate(()=>{
      const zones=[...document.querySelectorAll('#timing,.tools,#dash,#touch button:not(.paddle)')].map(el=>({
        key:el.id||el.dataset.input,box:el.getBoundingClientRect()
      }));
      const issues=[];
      for(const [i,{key,box:a}] of zones.entries()){
        if(a.left<0||a.top<0||a.right>innerWidth||a.bottom>innerHeight||!a.width)issues.push(key);
        if(['KeyW','KeyX','ShiftLeft'].includes(key)&&a.left<innerWidth/2)issues.push('wrong side '+key);
        if(key==='KeyS'&&a.right>innerWidth/2)issues.push('wrong side brake');
        if(key==='KeyW'||key==='KeyS'){
          if(a.width<76||a.height<80)issues.push('small pedal '+key);
          if(innerWidth===844&&innerHeight===390&&(a.width<120||a.height<96))issues.push('small landscape pedal '+key);
        }
        if(key?.startsWith('Key')&&(a.width<44||a.height<44))issues.push('small '+key);
        for(const {key:other,box:b} of zones.slice(i+1))
          if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)issues.push([key,other]);
      }
      return issues;
    });
    assert.deepEqual(collisions,[],width+'×'+height+' '+JSON.stringify(collisions));
  }
  console.log('正式站 · 九种横竖屏的油门和刹车尺寸达标，触控键与仪表不重叠');
  for(const id of ['#chart','#prompt','#call','#rev','.paddle','#sound'])
    assert.equal(await page.locator(id).first().isVisible(),false,id);
  // Keep one sensor stream running across calibration and both turns.
  await page.evaluate(()=>{
    window.phoneGamma=0;window.neutralSamples=0;
    window.phoneSignal=setInterval(()=>{
      dispatchEvent(new DeviceOrientationEvent('deviceorientation',{beta:60,gamma:window.phoneGamma}));
      if(document.getElementById('hud').dataset.tilt==='active'&&window.phoneGamma===0)
        window.neutralSamples++;
    },30);
  });
  await page.tap('#tilt');
  await page.waitForSelector('#hud[data-tilt=active]');
  assert.equal(await page.isVisible('#touch-steer'),false);
  const expectRoll=async direction=>{
    try{
      await page.waitForFunction(d=>{
        const roll=window.cameraRoll;
        return document.getElementById('hud').dataset.tilt==='active'&&Number.isFinite(roll)&&
          (d===0?Math.abs(roll)<.01:roll*d>.19&&roll*d<.29);
      },direction);
    }finally{
      console.log('WebGL tilt',direction,await page.evaluate(()=>({
        roll:window.cameraRoll,tilt:document.getElementById('hud').dataset.tilt,
        gamma:window.phoneGamma,paused:!document.getElementById('menu').hidden,
        orientation:screen.orientation.angle,renderer:document.getElementById('road').dataset.renderer
      })));
    }
  };
  await page.waitForFunction(()=>window.neutralSamples>=3);
  // An unchanged view matrix stays cached in WebGL while the car is at
  // rest. Keep its last measured value until the view actually rotates.
  await expectRoll(0);
  const gas=page.locator('[data-input=KeyW]'),upright=await gas.boundingBox();
  for(const direction of [1,-1]){
    await page.evaluate(d=>{window.phoneGamma=-25*d;},direction);
    await expectRoll(direction);
    assert.deepEqual(await gas.boundingBox(),upright);
  }
  await page.tap('#tilt');
  await expectRoll(0);
  await page.evaluate(()=>clearInterval(window.phoneSignal));
  await page.tap('#pause');
  await page.tap('#tilt-mode');
  await page.tap('#resume');
  await page.waitForSelector('#touch-steer');
  console.log('WebGL · 实测双向镜头补偿、固定油门、校准回正与按键恢复');
  await page.setViewportSize({width:390,height:844});
  const rect=await page.locator('[data-input=KeyW]').boundingBox();
  assert.ok(rect && rect.x+rect.width<=390 && rect.y+rect.height<=844);
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  assert.equal(await page.textContent('#shiftMode'),'自动');
  await touch('touchStart',[{x:rect.x+12,y:rect.y+12}]);
  await page.waitForFunction(()=>+document.querySelector('#speed').textContent>=10);
  await touch('touchEnd',[]);
  console.log('线上驾驶、刹车、暂停、设置、复位及触屏油门通过',paused);
  await page.setViewportSize({width:1100,height:650});
  await page.click('#pause');
  assert.match(await page.textContent('#pause-profile'),/入门辅助/);
  await page.click('#restart');
  await page.keyboard.press('c');
  const readInstruments=()=>page.evaluate(()=>Object.fromEntries(
    ['time','valid','meters','speed','shiftMode','gear','message','cue','assist'].map(id=>[id,document.getElementById(id).textContent])));
  // A real-time pass through T1. Read only the same timing cues as the
  // player and send ordinary key presses, including overlapping inputs.
  const run=Date.now();
  await page.evaluate(()=>{
    window.turnTrace=[];
    const add=event=>{
      const cue=document.getElementById('cue');
      const label=cue.hidden?'off':cue.textContent;
      const status=document.getElementById('valid').textContent;
      const last=window.turnTrace.at(-1);
      if(event==='cue'&&last&&label===last.at(-2)&&status===last.at(-1))return;
      window.turnTrace.push([event,...['time','meters','speed'].map(k=>document.getElementById(k).textContent),label,status]);
      if(window.turnTrace.length>22)window.turnTrace.shift();
    };
    new MutationObserver(()=>add('cue')).observe(document.querySelector('#cue'),{childList:true,attributes:true,attributeFilter:['hidden']});
    new MutationObserver(()=>add('valid')).observe(document.querySelector('#valid'),{childList:true});
    for(const type of ['keydown','keyup'])window.addEventListener(type,e=>{
      if(!e.repeat&&['KeyD','KeyA'].includes(e.code))add(type+' '+e.code);
    });
  });
  await page.keyboard.down('w');
  try {
    const cue=label=>document.getElementById('cue').textContent===label && !!document.getElementById('cue').offsetWidth;
    // Software rendering can spend several wall seconds on a second of
    // track time. Keep a stall watchdog and check actual on-track timing.
    await page.waitForFunction(cue,'按住右转',{polling:20,timeout:85000});
    await page.keyboard.down('d');
    const guidance=await page.evaluate(()=>{
      const cue=document.querySelector('#cue'),projection=document.querySelector('#projection');
      const r=cue.getBoundingClientRect(),b=projection.getBoundingClientRect();
      return {count:document.querySelectorAll('#cue').length,inView:r.top>=0&&r.bottom<innerHeight*.19,
        shared:!b.height||projection.contains(cue)&&r.top>=b.top&&r.bottom<=b.bottom};
    });
    assert.deepEqual(guidance,{count:1,inView:true,shared:true});
    console.log('T1 turn in',guidance,JSON.stringify(await readInstruments()));
    // Monza starts with a right-left chicane. There is no straight cue
    // between T1 and T2, so change direction on the next visible prompt.
    await page.waitForFunction(cue,'按住左转',{polling:20,timeout:30000});
    await page.keyboard.up('d');
    await page.keyboard.down('a');
    await page.waitForFunction(()=>['松开方向','按住右转'].includes(document.getElementById('cue').textContent)
      && parseFloat(document.getElementById('meters').textContent)>.97,null,{polling:20,timeout:32000});
    const prompts=await page.evaluate(()=>window.turnTrace.filter(([e])=>e==='cue'));
    const cueSeconds=prompt=>{
      const [,minutes,seconds]=prompt[1].match(/^(\d+):(\d+\.\d+)$/);
      return +minutes*60+Number(seconds);
    };
    const right=prompts.find(row=>row[4]==='按住右转');
    const left=prompts.find(row=>row[4]==='按住左转');
    const release=prompts.find(row=>row[4]==='松开方向'&&parseFloat(row[2])>.94);
    assert.ok(right&&left&&release,JSON.stringify(prompts));
    const [a,b,c]=[right,left,release].map(cueSeconds);
    assert.ok(a<b&&b<c&&b-a<6&&c-b<6&&c<26,'Timed T1 / T2 sequence '+[a,b,c]);
  } catch (error) {
    console.log('T1 cue timeout',JSON.stringify(await readInstruments()),JSON.stringify(await page.evaluate(()=>window.turnTrace)));
    throw error;
  }
  await page.keyboard.up('a');
  await page.keyboard.up('w');
  await page.keyboard.press('Escape');
  const result=await page.evaluate(()=>Object.fromEntries(['time','valid','meters','speed'].map(id=>
    [id,document.getElementById(id).textContent])));
  console.log('Monza T1–T2, overlapping W+D then W+A, wall ms',Date.now()-run,JSON.stringify(result));
  console.log('T1 chronology',JSON.stringify(await page.evaluate(()=>window.turnTrace)));
  assert.equal(result.valid,'最佳圈速');
  assert.ok(parseFloat(result.meters)>=.95);
  assert.deepEqual(errors,[]);
  await page.close();

  const plan=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  const planErrors=[];
  plan.on('pageerror',e=>planErrors.push(e.message));
  plan.on('console',m=>{if(m.type()==='error') planErrors.push(m.text());});
  await plan.addInitScript(()=>{
    if(!localStorage.getItem('apex.driver'))localStorage.setItem('apex.driver',JSON.stringify({
      mode:'beginner',overrides:{gearbox:'manual'},instruments:'full',deadzone:.12,steeringCurve:1.25
    }));
    window.allowTilt=false;
    Object.defineProperty(DeviceOrientationEvent,'requestPermission',{value:async()=>{
      window.userTap=navigator.userActivation.isActive;
      return window.allowTilt?'granted':'denied';
    }});
    const scale=CanvasRenderingContext2D.prototype.scale;
    CanvasRenderingContext2D.prototype.scale=function(x,y){
      if(this.canvas.parentElement?.id==='road'&&x===y&&x>=2.3){
        const m=this.getTransform();
        window.planRoll=Math.atan2(m.b,m.a);
      }
      return scale.call(this,x,y);
    };
    const getContext=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==='webgl2' || type==='webgl' || type==='experimental-webgl'
        ? null : getContext.call(this,type,...args);
    };
  });
  await openSite(plan);
  await plan.tap('#choose-car');
  await plan.waitForSelector('#display.flat[data-finish]');
  const firstPaint=await plan.getAttribute('#display','data-finish');
  await plan.tap('[data-car=sf25]');
  await plan.waitForFunction(before=>document.getElementById('display').dataset.finish!==before,firstPaint);
  assert.ok(await plan.locator('#display').evaluate(canvas=>{
    const ctx=canvas.getContext('2d');
    return canvas.width===900&&ctx.getImageData(450,200,1,1).data[3]>0;
  }));
  await plan.tap('[data-car=apex]');await plan.tap('#car-apply');
  const sensitivity='input[name=tiltSensitivity]',deadZone='input[name=tiltDeadZone]';
  const savedTilt=()=>plan.evaluate(()=>{
    const p=JSON.parse(localStorage.getItem('apex.driver'));
    return [p.tiltSensitivity,p.tiltDeadZone,p.deadzone,p.steeringCurve];
  });
  await plan.tap('#settings-open');
  assert.equal(await plan.isVisible('#controls-tab'),false);
  assert.equal(await plan.textContent('#settings-title'),'手机版设置');
  await plan.tap('#tilt-tab');
  assert.equal(await plan.isVisible('#pad-settings'),false);
  assert.equal(await plan.isVisible('#control-response'),true);
  assert.equal(await plan.isVisible('#control-map'),true);
  assert.match(await plan.textContent('#home-tilt .tilt-result'),/2\.5°.*18°/);
  await plan.fill('#home-tilt '+sensitivity,'155');
  await plan.fill('#home-tilt '+deadZone,'4');
  assert.match(await plan.textContent('#home-tilt .tilt-result'),/4°.*14°/);
  assert.deepEqual(await savedTilt(),[155,4,.12,1.25]);
  await openSite(plan);
  await plan.tap('#drive-open');await plan.tap('#launch');
  await plan.waitForSelector('#road[data-renderer="plan"] canvas');
  await plan.waitForSelector('#hud');
  assert.match(await plan.locator('#track').textContent(),/轻量/);
  assert.equal(await plan.locator('#camera').getAttribute('aria-label'),'切换俯视远近');
  assert.equal(await plan.locator('#speed').textContent(),'0');
  assert.equal(await plan.textContent('#shiftMode'),'自动');
  await plan.tap('#tilt');
  await plan.waitForSelector('#hud[data-tilt=buttons]');
  assert.ok(await plan.evaluate(()=>window.userTap));
  assert.ok(await plan.isVisible('#touch-steer'));
  assert.match(await plan.textContent('#tilt-status'),/权限/);
  await plan.evaluate(()=>window.allowTilt=true);
  await plan.tap('#tilt');
  await plan.waitForSelector('#hud[data-tilt=center]');
  await plan.evaluate(()=>{
    window.rotatePhone=gamma=>{
      clearInterval(window.phoneSignal);
      const sample=()=>dispatchEvent(new DeviceOrientationEvent('deviceorientation',{beta:60,gamma}));
      window.phoneSignal=setInterval(sample,25);
      sample();
    };
    window.rotatePhone(0);
  });
  await plan.waitForSelector('#hud[data-tilt=active]');
  await plan.tap('#pause');
  assert.equal(await plan.inputValue('#pause-tilt '+sensitivity),'155');
  assert.equal(await plan.inputValue('#pause-tilt '+deadZone),'4');
  await plan.fill('#pause-tilt '+deadZone,'3.5');
  assert.deepEqual(await savedTilt(),[155,3.5,.12,1.25]);
  await plan.tap('#pause-tilt button');
  assert.deepEqual(await savedTilt(),[100,2.5,.12,1.25]);
  await plan.tap('#resume');
  await plan.waitForSelector('#hud[data-tilt=active]');
  console.log('手机转向 · 首页双滑杆、刷新保存、暂停调节与独立重置，保留手柄偏好和体感状态');
  for(const direction of [1,-1]){
    await plan.evaluate(d=>window.rotatePhone(-25*d),direction);
    try{await plan.waitForFunction(d=>window.planRoll*d>.17,direction,{timeout:5000});}
    finally{console.log('Plan tilt',direction,await plan.evaluate(()=>[window.planRoll,document.getElementById('hud').dataset.tilt]));}
  }
  await plan.evaluate(()=>clearInterval(window.phoneSignal));
  await plan.waitForSelector('#hud[data-tilt=buttons]',{timeout:6000});
  await plan.waitForFunction(()=>window.planRoll===0);
  assert.ok(await plan.isVisible('#touch-steer'));
  console.log('手机体感 · 授权拒绝、授权重试、俯视镜头双向补偿、信号丢失回正');
  const phone=await plan.context().newCDPSession(plan);
  const point=async (code,fromTop)=>{
    const b=await plan.locator('#touch [data-input="'+code+'"]').boundingBox();
    return {id:1,x:b.x+b.width/2,y:b.y+(fromTop??b.height/2)};
  };
  const slide=(type,...touchPoints)=>phone.send('Input.dispatchTouchEvent',{type,touchPoints});
  // Press inside the added strip above the old pedal hit areas.
  const pedal=await point('KeyW',10),boost=await point('ShiftLeft'),brake=await point('KeyS',10);
  await slide('touchStart',pedal);
  await slide('touchMove',boost);
  await plan.waitForSelector('#touch-systems[data-boost]');
  await plan.waitForFunction(()=>+document.querySelector('#gear').textContent>=3);
  await slide('touchMove',pedal);
  await plan.waitForSelector('#touch-systems:not([data-boost])');
  assert.equal(await plan.locator('#touch .held').count(),1);
  await slide('touchMove',await point('KeyX'));
  await plan.waitForSelector('[data-input=KeyX].held');
  await slide('touchCancel');
  await plan.waitForFunction(()=>!document.querySelector('#touch .held'));
  await slide('touchStart',brake);
  await plan.waitForFunction(()=>+document.querySelector('#speed').textContent<5&&document.querySelector('#gear').textContent==='1');
  await slide('touchEnd');
  await plan.tap('#pause');
  await plan.tap('#restart');
  assert.equal(await plan.textContent('#shiftMode'),'自动');
  assert.equal(await plan.evaluate(()=>JSON.parse(localStorage.getItem('apex.driver')).overrides.gearbox),'manual');
  console.log('手机自动升降挡、单指油门滑入 BOOST 和 DRS、取消触摸松开、保留手动挡偏好');
  const before=await plan.evaluate(()=>{
    const canvas=document.querySelector('#road canvas');
    const top=Math.floor(canvas.height*.64)-25;
    const left=Math.floor(canvas.width/2)-30;
    return Array.from(canvas.getContext('2d').getImageData(left,top,60,50).data).join(',');
  });
  await plan.keyboard.down('w');
  assert.equal(await plan.textContent('#shiftMode'),'手动');
  await plan.waitForFunction(()=>+document.querySelector('#speed').textContent>=30);
  await plan.keyboard.up('w');
  await plan.waitForFunction(before=>{
    const canvas=document.querySelector('#road canvas');
    const top=Math.floor(canvas.height*.64)-25;
    const left=Math.floor(canvas.width/2)-30;
    return Array.from(canvas.getContext('2d').getImageData(left,top,60,50).data).join(',')!==before;
  },before);
  await plan.keyboard.press('c');
  await plan.keyboard.down('s');
  await plan.waitForFunction(()=>+document.querySelector('#speed').textContent<5);
  await plan.keyboard.up('s');
  await plan.keyboard.press('r');
  await plan.waitForFunction(()=>+document.querySelector('#speed').textContent===0);
  assert.equal(await plan.locator('#road canvas').count(),1);
  assert.deepEqual(planErrors,[]);
  await plan.close();
  console.log('正式站 Canvas 2D 回退：禁用 WebGL 仍可起步、切视角、制动并复位');

  // Lose a genuinely active 3D context. Keep the lap intact and never
  // pass a held gamepad trigger straight into the resumed session.
  const lost=await browser.newPage({viewport:{width:1080,height:680}});
  const runtimeErrors=[];
  lost.on('pageerror',error=>runtimeErrors.push(error.message));
  await lost.addInitScript(()=>{
    let throttle=0,polls=0;
    window.setTestThrottle=value=>{throttle=value;return polls;};
    window.testPadPolls=()=>polls;
    Object.defineProperty(navigator,'getGamepads',{value:()=>{polls++;return [{
      connected:true,index:0,id:'Context-loss check',mapping:'standard',axes:[0,0],
      buttons:Array.from({length:17},(_,i)=>({value:i===7?throttle:0}))
    }];}});
  });
  await openSite(lost);
  await lost.click('#drive-open');await lost.click('#launch');
  await lost.waitForSelector('#hud',{timeout:60000});
  assert.equal(await lost.locator('#road').getAttribute('data-renderer'),'3d');
  await lost.evaluate(()=>window.setTestThrottle(1));
  await lost.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>=40);
  const sessionSnapshot=()=>lost.evaluate(()=>Object.fromEntries(['time','lap','valid','speed','meters','dot'].map(id=>{
    const el=document.getElementById(id);
    return [id,id==='dot'?[el.getAttribute('cx'),el.getAttribute('cy')]:el.textContent];
  })));
  const old=await lost.evaluate(()=>{
    const gl=document.querySelector('#road canvas').getContext('webgl2');
    const extension=gl?.getExtension('WEBGL_lose_context');
    if(!extension) throw new Error('Missing WebGL context-loss test extension');
    const state=Object.fromEntries(['time','lap','valid','speed','meters','dot'].map(id=>{
      const el=document.getElementById(id);
      return [id,id==='dot'?[el.getAttribute('cx'),el.getAttribute('cy')]:el.textContent];
    }));
    extension.loseContext();
    return state;
  });
  await lost.waitForSelector('#graphics-recovery');
  await lost.waitForSelector('#road[data-renderer="plan"] canvas');
  assert.equal(await lost.locator('#road canvas').count(),1);
  assert.equal(await lost.locator('#menu').isVisible(),true);
  assert.equal(await lost.locator('#prompt').isVisible(),false);
  const frozen=await sessionSnapshot();
  assert.equal(frozen.lap,old.lap);
  assert.equal(frozen.valid,old.valid);
  assert.notEqual(frozen.time,'00:00.000');
  assert.ok(Number(frozen.speed)>=40);
  const seconds=stamp=>{const [m,s]=stamp.split(':').map(Number);return m*60+s;};
  // The last visible 3D HUD can legitimately lag the independent physics
  // clock by a fraction of a second before the loss event arrives.
  assert.ok(seconds(frozen.time)>=seconds(old.time) && seconds(frozen.time)-seconds(old.time)<1);
  const lag=Math.hypot(frozen.dot[0]-old.dot[0],frozen.dot[1]-old.dot[1]);
  assert.ok(lag<25,'The car must stay near its last visible position');
  await lost.waitForTimeout(850);
  assert.deepEqual(await sessionSnapshot(),frozen);
  await lost.click('#resume');
  await lost.waitForFunction(oldTime=>document.getElementById('time').textContent!==oldTime,frozen.time);
  await lost.waitForFunction(()=>document.getElementById('gas').style.transform==='scaleX(0)');
  const moving=await sessionSnapshot();
  assert.equal(moving.lap,frozen.lap);
  assert.notDeepEqual(moving.dot,frozen.dot);
  const polls=await lost.evaluate(()=>window.setTestThrottle(0));
  await lost.waitForFunction(old=>window.testPadPolls()>=old+2,polls);
  await lost.evaluate(()=>window.setTestThrottle(1));
  await lost.waitForFunction(()=>parseFloat(document.getElementById('gas').style.transform.slice(7))>.5);
  await lost.evaluate(()=>window.setTestThrottle(0));
  await lost.keyboard.down('s');
  await lost.waitForFunction(()=>Number(document.getElementById('speed').textContent)<5);
  await lost.keyboard.up('s');
  assert.deepEqual(runtimeErrors,[]);
  console.log('线上 3D 中断暂停、原圈续跑、手柄回中后再接管、刹车通过');
  await lost.close();
} finally { await browser.close(); }
