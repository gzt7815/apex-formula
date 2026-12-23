import {openSite} from './live.mjs';
import {assertSurveyGround} from './survey-view.mjs';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';

// Every view, including touch layouts, uses the actual production renderer.
// Keep screenshots in short-lived build artifacts, never in the game bundle.
const folder=join(process.env.RUNNER_TEMP,'interface');
await mkdir(folder,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,
  args:['--enable-unsafe-swiftshader','--mute-audio']});
const errors=[];
const cropped=[];
async function open(width,height,hasTouch=false,deviceScaleFactor=1){
  const p=await browser.newPage({viewport:{width,height},hasTouch,deviceScaleFactor,reducedMotion:'reduce'});
  p.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
  p.on('console',e=>{if(e.type()==='error')console.error('Browser:',e.text().slice(0,1200));});
  p.on('console',e=>{if(e.type()==='error'&&/THREE|WebGL|Shader Error/.test(e.text()))errors.push(e.text().slice(0,400));});
  await openSite(p,'&mute=1&size=12&grid=last');
  await p.waitForSelector('#home:not([inert])');
  return p;
}
async function photograph(p,name,required=[]){
  if(name!=='hover')await p.mouse.move(1,1);
  const metrics=await p.evaluate(async selectors=>{
    await document.fonts.ready;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const edges=selectors.map(key=>{
      const {left,top,width,height,bottom,right}=document.querySelector(key).getBoundingClientRect();
      return [key,...[left,top,width,height].map(Math.round),width>1&&height>1&&left>=-1&&right<=innerWidth+1&&top>=-1&&bottom<=innerHeight+1];
    });
    const root=document.querySelector('#home');
    const collisions=[];
    if(['hub','garage','drive'].includes(root?.dataset.page)){
      const boxes=[...root.querySelectorAll('.pit-nav,#driver-open,#bulletin-dock button,#events button,#modelName,#hero,.hero-actions button,#inspection-views,.cal-list b,#entry button')]
        .map(el=>[el.id||el.className,el.getBoundingClientRect()]).filter(([,r])=>r.width*r.height>0);
      for(const [i,[name,a]] of boxes.entries())for(const [other,b] of boxes.slice(i+1)){
        if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
          collisions.push([name,other]);
      }
    }
    return {edges,collisions,scroll:root?[root.scrollWidth-innerWidth,root.scrollHeight-innerHeight]:[]};
  },required);
  console.log('VIEW',name,JSON.stringify(metrics));
  const data=await p.screenshot({type:'jpeg',quality:/garage|inspect|blue/.test(name)?96:85,path:join(folder,name+'.jpg'),
    mask:name.startsWith('qualifying')?[p.locator('#rank-list li span:nth-child(2)'),p.locator('#rank-parts em')]:[]});
  if(['home','hover','news','first-visit-small','practice','academy','career','assistance','qualifying','tuning','circuits',
    'survey-spa','survey-spa-wide','survey-monaco','pause','phone','landscape','garage','phone-practice','phone-circuits',
    'phone-garage','phone-settings','qualifying-phone'].includes(name))
    console.log('INTERFACE_JPEG',name,data.toString('base64'));
  return metrics;
}
// Opening from a lower round used to subtract the menu header twice.
// On an ultrawide this left R22 clipped when coming from R18 or R19.
async function checkPicker(width,height,touch){
  const p=await open(width,height,touch);
  try{
    await p.emulateMedia({reducedMotion:'no-preference'});
    const click=selector=>touch?p.tap(selector):p.click(selector);
    await click('#drive-open');
    const trace=[];
    let current='monza';
    for(const id of ['singapore','vegas','austin','vegas','abudhabi','bahrain']){
      await click('#track-open');
      const pick=await p.locator('#tracks').evaluate((list,id)=>{
        const row=list.querySelector('[aria-pressed=true]');
        const target=list.querySelector('[data-track='+id+']');
        const area=list.getBoundingClientRect(),r=row.getBoundingClientRect(),t=target.getBoundingClientRect();
        const x=t.x+t.width*.5,y=t.y+t.height*.5;
        return {from:row.dataset.track,id,name:target.querySelector('b').textContent,
          inside:r.top>=Math.max(0,area.top)-1&&r.bottom<=Math.min(innerHeight,area.bottom)+1,
          top:Math.round(r.y-area.y),height:list.clientHeight,
          below:list.lastElementChild.getBoundingClientRect().bottom-r.top,
          fixed:getComputedStyle(list).opacity==='1'&&!list.getAnimations().length,
          centre:target.contains(document.elementFromPoint(x,y)),x,y};
      },id);
      assert.equal(pick.from,current);
      assert.ok(pick.fixed,'The list must be stationary while the briefing animates');
      assert.ok(pick.inside,JSON.stringify({width,height,pick}));
      if(!touch&&id==='vegas'){
        // No automatic scroll to reveal the target. Use its on-screen
        // hit box while the transition is still running.
        // Scrolling stops at the last row if less than 62% of a page remains.
        const targetTop=Math.max(pick.height*.38,pick.height-pick.below);
        assert.ok(Math.abs(pick.top-targetTop)<4,JSON.stringify(pick));
        assert.ok(pick.centre,JSON.stringify(pick));
        await p.mouse.click(pick.x,pick.y);
      }else await click('#tracks [data-track='+id+']');
      await p.waitForSelector('#entry');
      assert.equal(await p.textContent('#track-name'),pick.name);
      current=id;
      trace.push([pick.from,pick.top,pick.id]);
    }
    console.log('PICKER',width,height,JSON.stringify(trace));
  }finally{await p.close();}
}
try {
  const newcomer=await browser.newPage({viewport:{width:1440,height:900}});
  newcomer.on('pageerror',e=>errors.push(e.message));
  await openSite(newcomer,'&mute=1','load',null);
  await newcomer.waitForSelector('#driver-sheet[open]');
  assert.equal(await newcomer.getAttribute('#home','inert'),null);
  await photograph(newcomer,'first-visit');
  await newcomer.setViewportSize({width:320,height:560});
  await photograph(newcomer,'first-visit-small');
  assert.ok(await newcomer.locator('#driver-sheet').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await newcomer.fill('#driver-name','<bad>');
  await newcomer.press('#driver-name','Enter');
  await newcomer.waitForSelector('#driver-error');
  assert.equal(await newcomer.evaluate(()=>localStorage.getItem('apex.timing.name')),null);
  await newcomer.click('#suggest-name');
  assert.match(await newcomer.inputValue('#driver-name'),/^车手\d{4}$/);
  await newcomer.fill('#driver-name','  斯帕 ２７  ');
  await newcomer.press('#driver-name','Enter');
  await newcomer.waitForSelector('#driver-sheet',{state:'hidden'});
  assert.equal(await newcomer.textContent('#driver-label'),'斯帕 27');
  await newcomer.reload();
  await newcomer.waitForSelector('#home:not([inert])');
  assert.ok(!await newcomer.isVisible('#driver-sheet'));
  assert.equal(await newcomer.textContent('#driver-label'),'斯帕 27');
  await newcomer.click('#settings-open');await newcomer.click('#edit-driver');
  await newcomer.fill('#driver-name','午夜飞驰');await newcomer.click('#driver-save');
  await newcomer.click('#hub-open');
  assert.equal(await newcomer.textContent('#driver-label'),'午夜飞驰');
  await newcomer.click('#driver-open');await newcomer.fill('#driver-name','取消');
  await newcomer.keyboard.press('Escape');
  assert.equal(await newcomer.textContent('#driver-label'),'午夜飞驰');
  await newcomer.click('#rank-open');
  assert.equal(await newcomer.locator('#qualifying input[type=text]').count(),0);
  assert.equal(await newcomer.locator('#rank-splits span').count(),3);
  await newcomer.close();
  const p=await open(1440,900);
  const paths=['#brand','#driver-open','#current-car','#choose-car','#event-open','#community-open','#films-open','#drive-open','#rank-open','#race-open','#settings-open','#academy-open','#news-open'];
  const practice=['#track-open','#aids-open','#lesson-open','#practice-car','#launch'];
  const bay=['#cal-aero','#cal-tyre','#hero','#car-apply','#tune-open','#cars'];
  await p.waitForSelector('#home[data-page=hub] #feature[data-ready]');
  const entryPhoto=async id=>{
    const photo=p.locator('#'+id+'-car img');
    await photo.waitFor({state:'visible'});
    return photo.evaluate(img=>{
      const r=img.getBoundingClientRect();
      return [img.naturalWidth,r.width>70&&r.height>40,new URL(img.currentSrc).pathname];
    });
  };
  assert.equal(await p.locator('.vehicle-select img[src]').count(),0,'the home screen does not fetch vehicle pictures');
  assert.match(await p.locator('#feature [data-scene=spa]').evaluate(el=>el.currentSrc),/\/1600\/eau-rouge\.avif\?/);
  assert.deepEqual(await p.locator('#events strong').allTextContents(),['车库','练习模式','排位赛','生涯模式','驾驶学院','设置']);
  assert.deepEqual(await p.locator('#events span').allTextContents(),['GARAGE','PRACTICE','QUALIFYING','CAREER','ACADEMY','SETTINGS']);
  assert.equal(await p.isVisible('#launch'),false);
  assert.ok(await p.locator('#feature .placeholder').evaluate(img=>img.naturalWidth===420&&img.src.startsWith('data:image/webp;')));
  const modeRows=()=>p.locator('#events button').evaluateAll(rows=>rows.map(button=>{
    const rect=button.getBoundingClientRect(),type=button.querySelector('span').getBoundingClientRect();
    return {box:[rect.x,rect.y,rect.width,rect.height],left:type.left,width:type.width,
      glow:Number(getComputedStyle(button,'::after').opacity),
      bare:!button.querySelector('svg')&&getComputedStyle(button).backgroundColor==='rgba(0, 0, 0, 0)'&&
        button.querySelector('strong').getBoundingClientRect().width<=1};
  }));
  await p.evaluate(async()=>{await document.fonts.ready;});
  const rest=await modeRows();
  assert.ok(rest.every(({box,bare,glow},i)=>bare&&!glow&&(!i||box[1]>=rest[i-1].box[1]+rest[i-1].box[3])));
  await p.hover('#rank-open');
  const picked=await modeRows();
  assert.deepEqual(picked.map(row=>row.glow),[0,0,1,0,0,0]);
  assert.ok(picked[2].width>rest[2].width*1.05&&picked[2].left>rest[2].left);
  assert.deepEqual(picked.map(row=>row.box),rest.map(row=>row.box),'hover keeps every pointer target fixed');
  await photograph(p,'hover',paths);
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('ArrowDown');
  assert.deepEqual((await modeRows()).map(row=>row.glow),[0,0,0,1,0,0],'only the keyboard choice lights up under a stationary cursor');
  await p.hover('#choose-car');
  assert.deepEqual((await modeRows()).map(row=>row.glow),[1,0,0,0,0,0],'mouse movement returns the highlight to the pointer');
  await p.mouse.move(0,0);
  assert.deepEqual(await modeRows(),rest,'leaving the menu restores plain lettering');
  assert.match(await p.textContent('#current-car'),/GZone 27/);
  assert.match(await p.title(),/^GZone Track · /);
  assert.equal(await p.getAttribute('#brand','aria-label'),'GZone Track');
  assert.equal(await p.locator('.identity :is(button,a,[tabindex])').count(),0);
  assert.match(await p.getAttribute('link[rel=icon]','href'),/^data:image\/svg\+xml,/);
  assert.ok(await p.evaluate(()=>{
    const logo=document.getElementById('brand'),ctx=logo.getContext('2d');
    const rgba=ctx.getImageData(0,0,logo.width,logo.height).data;
    let blue=0,chrome=0;
    for(let i=0;i<rgba.length;i+=4){
      if(rgba[i+3]<230)continue;
      if(rgba[i+2]-rgba[i]>110)blue++;
      if(rgba[i]>180&&rgba[i+2]>200)chrome++;
    }
    return blue>2000&&chrome>6000;
  }),'Paint both the blue crossbar and polished lettering');
  assert.equal(await p.getAttribute('#display','data-view'),null,'Start without a live GPU garage');
  assert.equal(await p.locator('#tracks button svg').count(),0,'no off-screen track grid on launch');
  assert.equal(await p.locator('#tune-section canvas').count(),0,'no tuning canvas in a fresh garage');
  const main=await photograph(p,'home',paths);
  const dockGap=await p.evaluate(()=>document.getElementById('news-open').getBoundingClientRect().top-
    document.getElementById('driver-open').getBoundingClientRect().bottom);
  assert.ok(dockGap>=0&&dockGap<=16,'the driver card sits immediately above announcements');
  assert.ok(main.edges.every(e=>e.at(-1)));
  assert.deepEqual(main.collisions,[]);
  assert.equal(await p.locator('#news-open[data-unread]').count(),1);
  const downloads=()=>p.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/code/news-')).length);
  assert.equal(await downloads(),0);
  const version=await p.getAttribute('meta[name=game-version]','content');
  await p.click('#news-open');
  await p.waitForSelector('#dispatch[open] #bulletins');
  assert.ok((await p.textContent('#bulletins')).includes('v'+version));
  assert.ok((await p.textContent('#bulletins aside')).includes('活动'));
  assert.equal(await p.locator('#news-open[data-unread]').count(),0);
  assert.equal(await p.evaluate(()=>localStorage.getItem('apex.bulletin.seen')),version);
  await photograph(p,'news');
  const archives=()=>p.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/code/bulletins-')).length);
  assert.equal(await archives(),0);
  await p.click('#dispatch summary');
  await p.waitForSelector('#dispatch details section');
  const history=await p.locator('#dispatch details small').allTextContents();
  assert.ok(history.length>0&&history.every(line=>!line.endsWith('v'+version)));
  assert.equal(await archives(),1);
  await p.keyboard.press('Escape');
  await p.waitForSelector('#dispatch',{state:'hidden'});
  await p.click('#news-open');
  await p.click('#dispatch summary');
  await p.waitForSelector('#dispatch details section');
  assert.equal(await archives(),1);
  await p.click('#dispatch .dispatch-bar button');
  assert.equal(await downloads(),1);
  await p.click('#event-open');await p.waitForSelector('#duel-close');await p.click('#duel-close');
  await p.setViewportSize({width:2880,height:1800});
  await p.waitForFunction(()=>document.querySelector('#feature [data-scene=spa]').currentSrc.includes('/art/eau-rouge.avif?'));
  await photograph(p,'high-dpi',paths);
  await p.setViewportSize({width:1440,height:900});
  const checkCover=async page=>{
    await page.waitForSelector('#home[data-page=hub] #feature[data-ready]');
    assert.deepEqual(await page.locator('#feature [data-scene]').evaluateAll(images=>images.map(i=>i.dataset.scene)),['spa']);
    assert.equal(await page.locator('#edition,#studio-toggle,#hub-stage,#playback,#hub-tune,.collection-index').count(),0);
    assert.equal(await page.locator('#home .pit-status:visible,#home .pit-footer:visible,#hero:visible').count(),0);
    assert.deepEqual(await page.locator('#home button:visible').evaluateAll(items=>items.map(n=>'#'+n.id).sort()),
      paths.filter(id=>!['#brand','#current-car'].includes(id)).sort());
  };
  await p.emulateMedia({reducedMotion:'no-preference'});
  await checkCover(p);
  await p.click('#drive-open');
  await p.waitForSelector('#track-ink[data-survey=ready]');
  await assertSurveyGround(p.locator('#track-ink'));
  const [source,visible,photo]=await entryPhoto('practice');
  assert.equal(source,420);assert.ok(visible);
  assert.match(photo,/\/art\/entry-.+\.webp$/);
  assert.equal(await p.locator('#track-ink path[class|=split]').count(),3);
  await p.waitForFunction(()=>+document.querySelector('#track-ink .survey-path').dataset.distance>35);
  await p.emulateMedia({reducedMotion:'reduce'});
  const session=await photograph(p,'practice',practice);
  assert.ok(session.edges.every(e=>e.at(-1)));assert.deepEqual(session.collisions,[]);
  await p.keyboard.press('Escape');
  await checkCover(p);
  await p.click('#choose-car');await p.click('#tune-open');
  await p.click('[data-setup=stock]');await p.click('#tune-save');
  await p.waitForSelector('#tune-status:not([hidden])');
  await p.click('#cars [data-car=sf25]');await p.click('#car-apply');
  await checkCover(p);
  assert.match(await p.textContent('#current-car'),/SF-25/);
  await p.click('#choose-car');await p.click('#cars [data-car=apex]');await p.click('#car-apply');
  await checkCover(p);
  assert.match(await p.textContent('#current-car'),/GZone 27/);
  await p.click('#choose-car');
  await p.waitForSelector('#hero:not([aria-busy]) #display[data-azimuth]');
  await p.waitForFunction(()=>document.querySelectorAll('#cars canvas[data-finish]').length===8,null,{timeout:60000});
  assert.equal(await p.getAttribute('#display','data-view'),'overview');
  const garage=await photograph(p,'garage',bay);
  assert.ok(garage.edges.every(e=>e.at(-1)));assert.deepEqual(garage.collisions,[]);
  const silver=await p.locator('#cars canvas').first().getAttribute('data-finish');
  await p.click('#finish');assert.match(await p.textContent('#finish'),/电光蓝/);
  await p.waitForFunction(previous=>document.querySelector('#cars canvas').dataset.finish!==previous,silver);
  await photograph(p,'electric-blue');
  await p.click('#finish');assert.match(await p.textContent('#finish'),/冰川银/);
  await p.waitForFunction(expected=>document.querySelector('#cars canvas').dataset.finish===expected,silver);
  assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/art/garage-')).length),1);
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.waitForSelector('#display[data-view=overview][data-quality=detail]:not([data-moving])');
  assert.equal(await p.locator('#inspection-views [data-view=orbit]').count(),0);
  const first=await p.getAttribute('#display','data-azimuth');
  assert.ok(await p.locator('#cars canvas').evaluateAll(list=>list.length===8&&list.every(c=>
    c.width===648&&c.height===288&&c.getContext('2d').getImageData(320,140,1,1).data[3]>0)));
  const cameraStep=await p.evaluate(async()=>{
    const view=document.querySelector('#display'),sensor=()=>+view.dataset.azimuth;
    const start=performance.now();
    let last=sensor(),changed=0,raf=0;
    while(performance.now()-start<2300){
      await new Promise(resolve=>requestAnimationFrame(resolve));raf++;
      if(sensor()!==last){changed++;last=sensor();}
    }
    return {changed,raf,triangles:+view.dataset.triangles,elapsed:Math.round(performance.now()-start),size:[view.width,view.height]};
  });
  console.log('CAMERA sample',JSON.stringify(cameraStep));
  assert.equal(cameraStep.changed,0,'No automatic orbit, even with default motion settings');
  assert.ok(cameraStep.triangles>350000,'Use the exhibition mesh on the turntable');
  assert.deepEqual(cameraStep.size,[2880,1800]);
  const dragCar=async()=>{
    const canvas=await p.locator('#hero').boundingBox();
    await p.mouse.move(canvas.x+canvas.width*.55,canvas.y+canvas.height*.5);
    await p.mouse.down();
    await p.mouse.move(canvas.x+canvas.width*.8,canvas.y+canvas.height*.5,{steps:3});
    await p.waitForSelector('#display[data-moving][data-quality=interactive]');
    await p.mouse.up();
    await p.waitForSelector('#display[data-quality=detail]:not([data-moving])');
    await p.waitForSelector('#inspection-tags[hidden]',{state:'attached'});
    const after=await p.getAttribute('#display','data-azimuth');
    assert.ok(Math.abs(+after-first)>1);
    await p.waitForTimeout(580);
    assert.equal(await p.getAttribute('#display','data-azimuth'),after,'Hold the angle after release');
    assert.equal(await p.locator('#display').evaluate(el=>el.width),2880);
    console.log('CAMERA drag and hold',first,after);
  };
  await dragCar();
  await p.click('#inspection-views [data-view=front]');
  await p.waitForSelector('#display[data-view=front]:not([data-moving])');
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.waitForSelector('#display[data-view=front]:not([data-moving])');
  for(const view of ['front','side','rear','plan','overview']){
    await p.click('#inspection-views [data-view='+view+']');
    assert.equal(await p.getAttribute('#display','data-view'),view);
    if(view!=='overview')await photograph(p,'inspect-'+view);
  }
  await dragCar();
  await photograph(p,'inspect-rotate');
  await p.click('[data-view=overview][aria-pressed]');
  // Use the already open production garage. Read the actual sheet for
  // each selected car and confirm the preview does not commit a choice.
  await p.click('#sheet-open');
  const records={
    apex:['067/6','350 kW','3,000 MJ/h'],sf25:['066/15','800 kg','120 kW'],
    rb19:['RBPTH001','798 kg','900 HP'],rb9:['RS27','642 kg','750 HP'],
    mp427:['FO 108Y','640 kg','60 kW'],bgp001:['FO 108W','605 kg','未装配'],
    f2004:['053','18,300 rpm','636 kW'],mp44:['RA168E','456 / 504 kW','2.5 bar']
  };
  for(const [name,expected] of Object.entries(records)){
    await p.waitForSelector('#vehicle-sheet[open][data-model="'+name+'"]');
    assert.equal(await p.getAttribute('#cars [aria-pressed=true]','data-car'),name);
    const panel=p.locator('#vehicle-sheet');
    const data=await panel.textContent();
    for(const value of expected)assert.ok(data.includes(value),name+' '+value);
    const refs=await panel.locator('a').evaluateAll(links=>links.map(a=>a.href));
    assert.ok(refs.length>=2&&refs.every(link=>link.startsWith('https://')));
    assert.ok(await panel.locator('.spec-body').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    if(name==='mp44'||name==='apex')await photograph(p,'data-'+name,['#vehicle-sheet','#sheet-close']);
    await p.click('#sheet-sim');
    assert.match(await panel.textContent(),/游戏标定/);
    if(name==='apex')assert.match(await panel.textContent(),/练习 \/ 排位/);
    await p.click('#sheet-public');
    await p.click('#sheet-next');
  }
  await p.waitForSelector('#vehicle-sheet[open][data-model=apex]');
  await p.keyboard.press('Escape');await p.waitForSelector('#vehicle-sheet',{state:'hidden'});
  assert.equal(await p.evaluate(()=>document.activeElement?.id),'sheet-open');
  assert.equal(await p.getAttribute('#home','data-page'),'garage');
  await p.click('#cal-bias');
  const bias=await p.inputValue('#setup-bias');
  await p.focus('#setup-bias');await p.keyboard.press('ArrowRight');
  await p.click('#tune-save');await p.waitForSelector('#tune-status');
  assert.equal(await p.textContent('#cal-bias'),(+bias+.1).toFixed(1)+'%');
  await p.click('#cal-aero');
  await p.click('[data-setup=speed]');await p.click('#tune-save');
  await p.waitForFunction(()=>document.querySelector('#inspection-tags').textContent.includes('86%'));
  assert.equal(await p.textContent('#cal-aero'),'91 / 86%');
  await photograph(p,'calibrated');
  await p.click('#cal-tyre');await p.waitForSelector('#setup-fuel');
  await p.click('[data-setup=stock]');await p.click('#tune-save');
  assert.equal(await p.textContent('#cal-aero'),'100 / 100%');
  await p.setViewportSize({width:2880,height:1800});
  await p.waitForFunction(()=>document.getElementById('display').width>3500);
  console.log('CAMERA 2880',await p.locator('#display').evaluate(c=>[c.width,c.height]));
  await photograph(p,'garage-large',bay);
  await p.setViewportSize({width:1440,height:900});
  await p.click('#tune-open');await p.waitForSelector('#tune-section[data-group] canvas');
  await photograph(p,'tuning',['#tune-save']);
  for(const group of ['brakes','suspension','alignment','stint']){
    await p.click('#tune-groups [data-category='+group+']');
    assert.equal(await p.getAttribute('#tune-section','data-group'),group);
    await photograph(p,'tune-'+group,['#tune-save']);
  }
  await p.click('#drive-open');await p.click('#track-open');
  assert.equal(await p.locator('#tracks button').count(),24);
  assert.equal(await p.locator('#tracks button svg').count(),24,'all track outlines on first open');
  const waitMap=async(parent,id)=>{
    const host=p.locator('#'+parent+'[data-survey=ready][data-track='+id+']');
    await host.waitFor({timeout:15000});
    assert.equal(await host.locator('canvas').count(),2);
    await assertSurveyGround(host);
    assert.ok(await host.locator('.survey-path').evaluate(canvas=>
      Number.isFinite(+canvas.dataset.distance)&&canvas.width>80&&canvas.height>60));
  };
  await waitMap('survey-map','monza');
  assert.equal(await p.locator('#splits b').evaluateAll(nodes=>nodes.reduce((a,n)=>a+parseInt(n.textContent),0)),5793);
  await photograph(p,'circuits');
  for(const id of ['spa','monaco','abudhabi']){
    await p.locator('#tracks button[data-track='+id+']').focus();
    await waitMap('survey-map',id);
    await photograph(p,'survey-'+id);
    const highlights=await p.locator('#tracks button').evaluateAll(rows=>rows
      .filter(row=>getComputedStyle(row).backgroundImage!=='none').map(row=>row.dataset.track));
    assert.deepEqual(highlights,[id],'Highlight only the current preview, even while another track is selected');
    if(id==='spa'){
      // The short layout can expose the sides of the rotating survey mesh.
      await p.setViewportSize({width:1440,height:709});
      await p.waitForFunction(()=>{
        const c=document.querySelector('#survey-map .survey-ground');
        return c&&c.width>3*c.height&&Math.abs(c.width/c.height-c.clientWidth/c.clientHeight)<.05;
      });
      await photograph(p,'survey-spa-wide');
      await p.setViewportSize({width:1440,height:900});
    }
  }
  await p.keyboard.press('Escape');
  await p.waitForSelector('#entry');
  assert.match(await p.textContent('#track-name'),/蒙扎/,'Preview does not change practice course');
  await p.click('#track-open');
  await p.click('#tracks [data-track=monaco]');await p.click('#lesson-open');
  await photograph(p,'instruction');
  await p.click('#drive-open');await p.click('#academy-open');await photograph(p,'academy');
  await p.click('#settings-open');await photograph(p,'assistance');
  const toggle=p.locator('#absAid');
  const state=await toggle.getAttribute('aria-pressed');
  assert.ok(['true','false'].includes(state));
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'),String(state==='false'));
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'),state);
  await p.click('[data-pref=display]');await photograph(p,'display');
  await p.click('#rank-open');await waitMap('rank-map','bahrain');await entryPhoto('rank');await photograph(p,'qualifying');
  await p.click('#rank-ghost');assert.equal(await p.getAttribute('#rank-ghost','aria-pressed'),'false');
  await p.click('#rank-ghost');assert.equal(await p.getAttribute('#rank-ghost','aria-pressed'),'true');
  await p.click('#qualifying [data-ghost-source=coach]');
  assert.equal(await p.getAttribute('#entry [data-ghost-source=coach]','aria-pressed'),'true');
  await p.click('#qualifying [data-ghost-source=personal]');
  assert.equal(await p.getAttribute('#entry [data-ghost-source=personal]','aria-pressed'),'true');
  await p.click('#race-open');await waitMap('race-map','bahrain');
  await entryPhoto('race');await photograph(p,'career',['#race-launch','#race-rehearse']);
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.waitForFunction(()=>+document.querySelector('#race-map .survey-path').dataset.distance>50);
  await photograph(p,'career-moving',['#race-launch']);
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.click('#grid-open');
  assert.equal(await p.isVisible('#race-map canvas.survey-path'),false);
  assert.equal(await p.locator('#formation li').count(),parseInt(await p.textContent('#race-size b')));
  assert.equal(await p.getAttribute('#formation [aria-current]','data-grid'),(await p.textContent('#race-start')).slice(1));
  await photograph(p,'formation',['#race-rehearse','#race-launch']);
  await p.click('#race-compound');assert.equal(await p.getAttribute('#formation [aria-current]','data-compound'),'hard');
  await p.click('#race-compound');await p.click('#race-compound');
  await p.keyboard.press('Escape');await p.waitForSelector('#race-track');
  // Stop via the same button as a player, on an actual wheel handoff.
  await p.evaluate(()=>{
    const root=document.querySelector('#race-service');
    const watch=new MutationObserver(()=>{
      const now=parseFloat(document.querySelector('#service-clock').textContent);
      if(root.dataset.step==='service'&&now>=1.08){
        watch.disconnect();document.querySelector('#service-pause').click();
      }
    });
    watch.observe(root,{attributes:true,attributeFilter:['data-step']});
  });
  await p.click('#race-rehearse');await p.waitForFunction(()=>document.querySelector('#service-pause').textContent==='继续');
  await photograph(p,'service');
  await p.locator('#race-stage canvas').screenshot({path:join(folder,'crew.jpg'),type:'jpeg',quality:96});
  assert.equal(await p.getAttribute('#race-service','data-mechanics'),'16');
  assert.equal(await p.locator('#service-locks [data-state=open]').count(),4);
  const handoff=await p.textContent('#service-clock');
  await p.click('#service-expand');
  await p.click('#service-rate');await p.click('#service-rate');
  assert.equal(await p.textContent('#service-rate'),'0.25×');
  for(const view of ['hub','rail','wide']){
    await p.click('#service-camera');
    assert.equal(await p.getAttribute('#race-service','data-view'),view);
    await photograph(p,'pit-'+view,['#service-pause']);
    assert.equal(await p.textContent('#service-clock'),handoff);
  }
  await p.click('#service-expand');
  await p.click('#service-rate');await p.click('#service-pause');
  await p.waitForSelector('#race-service[data-step=finished]');
  assert.equal(await p.locator('#service-locks [data-state=locked]').count(),4);
  assert.equal(await p.textContent('#service-clock'),'2.70 s');
  await p.click('#race-rehearse');
  for(let i=0;i<3&&await p.textContent('#race-size b')!=='12 辆';i++)await p.click('#race-size');
  assert.equal(await p.textContent('#race-size b'),'12 辆');
  await p.click('#race-grid');await p.click('#race-launch');
  await p.waitForSelector('#hud:not([hidden]) #race-overlay[data-phase=grid], #loading[data-scene=error]',{timeout:55000});
  assert.equal(await p.isVisible('#loading[data-scene=error]'),false,'Unable to draw grid');
  await photograph(p,'grid',['#timing','#race-lights']);
  const models=await p.locator('#road').evaluate(({dataset:d})=>({
    total:+d.gridModels,triangles:+d.gridTriangles,counts:d.gridDetail?.split('/').map(Number)
  }));
  console.log('Grid detail',JSON.stringify(models));
  assert.equal(models.total,11);
  assert.ok(models.triangles>45000,'Full driving mesh on close cars');
  assert.ok(models.counts[0]>=2,'Multiple full cars visible on the starting grid');
  assert.equal(models.counts.reduce((a,b)=>a+b,0),models.total);
  await p.keyboard.press('c');await photograph(p,'grid-onboard');
  await p.keyboard.press('c');await photograph(p,'grid-cockpit');
  await p.keyboard.press('Escape');await p.waitForSelector('#menu');await photograph(p,'pause');
  await p.close();
  const retina=await open(1440,900,false,2);
  await retina.click('#choose-car');
  await retina.waitForSelector('#hero:not([aria-busy]) #display[data-quality=detail]');
  const resolution=await retina.locator('#display').evaluate(c=>[c.width,c.height,devicePixelRatio]);
  console.log('CAMERA HiDPI',resolution);
  assert.ok(resolution[0]>=2880&&resolution[1]>=1800);
  await photograph(retina,'garage-retina',bay);
  await retina.close();
  const touch=await open(390,844,true,2);
  await touch.waitForSelector('#feature[data-ready]');
  for(const [name,width,height] of [['phone',390,844],['landscape',844,390],['compact',320,560],['short',667,375],['tablet',1024,768]]){
    await touch.setViewportSize({width,height});
    await checkCover(touch);
    const m=await photograph(touch,name,paths);
    assert.equal(await touch.evaluate(()=>{
      const node=document.querySelector('#news-open');
      const r=node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),true,name+' announcement button');
    if(name==='compact'){
      await touch.tap('#news-open');
      await touch.waitForSelector('#bulletins');
      assert.ok(await touch.locator('#dispatch').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await touch.tap('#dispatch .dispatch-bar button');
    }
    for(const item of m.edges)if(!item.at(-1))cropped.push([name,...item]);
    for(const pair of m.collisions)cropped.push([name,...pair]);
  }
  await touch.setViewportSize({width:390,height:844});
  await touch.focus('#drive-open');
  for(const id of ['rank-open','race-open']){
    await touch.keyboard.press('ArrowDown');
    assert.equal(await touch.evaluate(()=>document.activeElement.id),id);
  }
  await touch.evaluate(()=>{
    document.getElementById('choose-car').addEventListener('click',()=>performance.mark('browse'),{once:true});
    const watch=new MutationObserver(()=>{
      if(document.querySelectorAll('#cars canvas[data-finish]').length===8){
        performance.mark('plates-ready');watch.disconnect();
      }
    });
    watch.observe(document.getElementById('cars'),{subtree:true,attributes:true,attributeFilter:['data-finish']});
  });
  await touch.tap('#choose-car');await touch.waitForSelector('#hero:not([aria-busy]) #display[data-azimuth]');
  await touch.waitForFunction(()=>performance.getEntriesByName('plates-ready').length>0);
  const strip=await touch.evaluate(()=>{
    const requests=performance.getEntriesByType('resource').filter(r=>r.name.includes('/art/garage-'));
    const sheet=requests[0],start=performance.getEntriesByName('browse')[0].startTime;
    const card=document.querySelector('#cars canvas');
    return {count:requests.length,bytes:sheet?.transferSize,
      ms:Math.round(performance.measure('browse-cars','browse','plates-ready').duration),
      fetch:Math.round(sheet.responseEnd-sheet.startTime),began:Math.round(sheet.startTime-start),
      source:+card.dataset.sourceWidth,display:Math.ceil(card.clientWidth*devicePixelRatio),
      model:Math.round(performance.now()-start)};
  });
  console.log('Garage cards touch',JSON.stringify(strip));
  assert.equal(strip.count,1);
  assert.ok(strip.bytes>0&&strip.bytes<220000);
  assert.ok(strip.source>=strip.display&&strip.source===432);
  assert.ok(await touch.locator('#display').evaluate(c=>c.width>=780&&c.height>=1688));
  await photograph(touch,'phone-garage',bay);
  await touch.tap('#sheet-open');await touch.waitForSelector('#vehicle-sheet[open]');
  await touch.tap('#sheet-sim');
  const mobile=await photograph(touch,'data-phone',['#vehicle-sheet','#sheet-close','#sheet-sim']);
  assert.ok(mobile.edges.every(edge=>edge.at(-1)));
  assert.ok(await touch.locator('#vehicle-sheet .spec-body').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await touch.tap('#sheet-close');
  await touch.tap('#car-apply');await touch.tap('#drive-open');
  await touch.waitForSelector('#track-ink[data-survey=ready]');
  await assertSurveyGround(touch.locator('#track-ink'));
  await photograph(touch,'phone-practice',practice);
  await touch.tap('#track-open');
  await touch.waitForSelector('#survey-map[data-survey=ready]');
  await assertSurveyGround(touch.locator('#survey-map'));
  await photograph(touch,'phone-circuits');
  await touch.tap('#tracks-back');
  for(const [key,name] of [['settings-open','phone-settings'],['race-open','phone-career'],['rank-open','phone-rank']]){
    await touch.click('#'+key);
    if(name!=='phone-rank')await photograph(touch,name);
    else await photograph(touch,'qualifying-phone');
  }
  await touch.close();
  await checkPicker(3440,1305,false);
  await checkPicker(390,844,true);
  await checkPicker(667,375,true);
  assert.deepEqual(errors,[]);
  assert.deepEqual(cropped,[],'All primary controls within the first screen');
} finally { await browser.close(); }
