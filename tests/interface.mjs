import {openSite} from './live.mjs';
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
async function open(width,height,hasTouch=false){
  const p=await browser.newPage({viewport:{width,height},hasTouch,reducedMotion:'reduce'});
  p.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
  p.on('console',e=>{if(e.type()==='error')console.error('Browser:',e.text().slice(0,1200));});
  p.on('console',e=>{if(e.type()==='error'&&/THREE|WebGL|Shader Error/.test(e.text()))errors.push(e.text().slice(0,400));});
  await openSite(p,'&mute=1&size=12&grid=last');
  await p.waitForSelector('#home:not([inert])');
  return p;
}
async function photograph(p,name,required=[]){
  await p.mouse.move(1,1);
  const metrics=await p.evaluate(async selectors=>{
    await document.fonts.ready;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const edges=selectors.map(key=>{
      const {left,top,width,height,bottom,right}=document.querySelector(key).getBoundingClientRect();
      return [key,...[left,top,width,height].map(Math.round),width>1&&height>1&&left>=-1&&right<=innerWidth+1&&top>=-1&&bottom<=innerHeight+1];
    });
    const root=document.querySelector('#home');
    const collisions=[];
    if(root?.dataset.page==='drive'){
      const boxes=[...root.querySelectorAll('.pit-nav,#modelName,#hero,.hero-actions button,#inspection-views,.cal-list b,#entry button')]
        .map(el=>[el.id||el.className,el.getBoundingClientRect()]).filter(([,r])=>r.width*r.height>0);
      for(const [i,[name,a]] of boxes.entries())for(const [other,b] of boxes.slice(i+1)){
        if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
          collisions.push([name,other]);
      }
    }
    return {edges,collisions,scroll:root?[root.scrollWidth-innerWidth,root.scrollHeight-innerHeight]:[]};
  },required);
  console.log('VIEW',name,JSON.stringify(metrics));
  const data=await p.screenshot({type:'jpeg',quality:85,path:join(folder,name+'.jpg'),
    mask:name.startsWith('qualifying')?[p.locator('#rank-list li span:nth-child(2)')]:[]});
  if(['home','service','grid','phone','landscape'].includes(name))
    console.log('INTERFACE_JPEG',name,data.toString('base64'));
  return metrics;
}
try {
  const p=await open(1440,900);
  const paths=['#launch','#choose-car','#lesson-open','#track-open','#aids-open','#cal-aero','#cal-tyre','#hero'];
  const main=await photograph(p,'home',paths);
  assert.ok(main.edges.every(e=>e.at(-1)));
  assert.deepEqual(main.collisions,[]);
  assert.equal(await p.locator('#track-ink path[class|=split]').count(),3);
  assert.equal(await p.getAttribute('#display','data-view'),'overview');
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.waitForSelector('#display[data-view=orbit][data-moving]');
  const first=await p.getAttribute('#display','data-azimuth');
  const route=await p.locator('#track-ink .tour').evaluate(el=>el.getCTM().e);
  await photograph(p,'orbit-start',paths);
  await p.waitForFunction(x=>Math.abs(+document.querySelector('#display').dataset.azimuth-x)>.075,+first);
  const second=await p.getAttribute('#display','data-azimuth');
  const now=await p.locator('#track-ink .tour').evaluate(el=>el.getCTM().e);
  assert.notEqual(now,route,'Tour moves between frames');
  console.log('CAMERA sweep',first,second,'map',route,now);
  await photograph(p,'orbit-running',paths);
  const cameraStep=await p.evaluate(async()=>{
    const view=document.querySelector('#display'),sensor=()=>+view.dataset.azimuth;
    const start=performance.now();
    let last=sensor(),changed=0,raf=0;
    while(performance.now()-start<2300){
      await new Promise(resolve=>requestAnimationFrame(resolve));raf++;
      if(sensor()!==last){changed++;last=sensor();}
    }
    return {changed,raf,elapsed:Math.round(performance.now()-start),size:[view.width,view.height]};
  });
  console.log('CAMERA sample',JSON.stringify(cameraStep));
  await p.click('#inspection-views [data-view=front]');
  await p.waitForSelector('#display[data-view=front]:not([data-moving])');
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.waitForSelector('#display[data-view=overview]:not([data-moving])');
  assert.equal(await p.locator('#splits b').evaluateAll(nodes=>nodes.reduce((a,n)=>a+parseInt(n.textContent),0)),5793);
  for(const view of ['front','rear','plan','overview']){
    await p.click('#inspection-views [data-view='+view+']');
    assert.equal(await p.getAttribute('#display','data-view'),view);
    if(view!=='overview')await photograph(p,'inspect-'+view);
  }
  const canvas=await p.locator('#hero').boundingBox();
  await p.mouse.move(canvas.x+canvas.width*.55,canvas.y+canvas.height*.5);
  await p.mouse.down();await p.mouse.move(canvas.x+canvas.width*.8,canvas.y+canvas.height*.5,{steps:3});await p.mouse.up();
  await p.waitForSelector('#inspection-tags[hidden]',{state:'attached'});
  await photograph(p,'inspect-rotate');
  await p.click('[data-view=overview][aria-pressed]');
  await p.click('#cal-bias');
  const bias=await p.inputValue('#setup-bias');
  await p.focus('#setup-bias');await p.keyboard.press('ArrowRight');
  await p.click('#tune-save');await p.waitForSelector('#cal-notice');
  assert.equal(await p.textContent('#cal-bias'),(+bias+.1).toFixed(1)+'%');
  await p.click('#cal-aero');
  await p.click('[data-setup=speed]');await p.click('#tune-save');
  await p.waitForFunction(()=>document.querySelector('#inspection-tags').textContent.includes('86%'));
  assert.equal(await p.textContent('#cal-aero'),'91 / 86%');
  await photograph(p,'calibrated');
  await p.click('#cal-tyre');await p.waitForSelector('#setup-fuel');
  await p.click('[data-setup=stock]');await p.click('#tune-save');
  assert.equal(await p.textContent('#cal-aero'),'100 / 100%');
  await p.setViewportSize({width:2880,height:1800});await photograph(p,'high-dpi',paths);
  await p.setViewportSize({width:1440,height:900});
  await p.click('#choose-car');await photograph(p,'garage',['#tune-open','#car-apply']);
  await p.click('#tune-open');await photograph(p,'tuning',['#tune-save']);
  for(const group of ['brakes','suspension','alignment','stint']){
    await p.click('#tune-groups [data-category='+group+']');
    assert.equal(await p.getAttribute('#tune-section','data-group'),group);
    await photograph(p,'tune-'+group,['#tune-save']);
  }
  await p.click('#drive-open');await p.click('#track-open');
  assert.equal(await p.locator('#tracks button').count(),24);
  const waitMap=async(parent,id)=>{
    const host=p.locator('#'+parent+'[data-survey=ready][data-track='+id+']');
    await host.waitFor({timeout:15000});
    assert.equal(await host.locator('canvas').count(),2);
    assert.ok(await host.locator('.survey-path').evaluate(canvas=>
      Number.isFinite(+canvas.dataset.distance)&&canvas.width>80&&canvas.height>60));
  };
  await waitMap('survey-map','monza');
  await photograph(p,'circuits');
  for(const id of ['spa','monaco','abudhabi']){
    await p.locator('#tracks button[data-track='+id+']').focus();
    await waitMap('survey-map',id);
    await photograph(p,'survey-'+id);
  }
  await p.keyboard.press('Escape');
  await p.waitForSelector('#entry');
  assert.match(await p.textContent('#track-name'),/蒙扎/,'Preview does not change practice course');
  await p.click('#track-open');
  await p.click('#tracks [data-track=monaco]');await p.click('#lesson-open');
  await photograph(p,'instruction');
  await p.click('#drive-open');await p.click('#academy-open');await photograph(p,'academy');
  await p.click('#settings-open');await photograph(p,'assistance');
  await p.click('[data-pref=display]');await photograph(p,'display');
  await p.click('#rank-open');await waitMap('rank-map','bahrain');await photograph(p,'qualifying');
  await p.click('#rank-ghost');assert.equal(await p.getAttribute('#rank-ghost','aria-pressed'),'false');
  await p.click('#rank-ghost');assert.equal(await p.getAttribute('#rank-ghost','aria-pressed'),'true');
  await p.click('#race-open');await waitMap('race-map','bahrain');
  await photograph(p,'career',['#race-launch','#race-rehearse']);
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
  const touch=await open(390,844,true);
  for(const [name,width,height] of [['phone',390,844],['landscape',844,390],['compact',320,560],['short',667,375],['tablet',1024,768]]){
    await touch.setViewportSize({width,height});
    const m=await photograph(touch,name,paths);
    for(const item of m.edges)if(!item.at(-1))cropped.push([name,...item]);
    for(const pair of m.collisions)cropped.push([name,...pair]);
  }
  await touch.setViewportSize({width:390,height:844});
  for(const [key,name] of [['settings-open','phone-settings'],['race-open','phone-career'],['rank-open','phone-rank']]){
    await touch.click('#'+key);
    if(name!=='phone-rank')await photograph(touch,name);
    else await photograph(touch,'qualifying-phone');
  }
  await touch.close();
  assert.deepEqual(errors,[]);
  assert.deepEqual(cropped,[],'All primary controls within the first screen');
} finally { await browser.close(); }
