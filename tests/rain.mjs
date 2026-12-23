import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import {liveDraws,timingRoundTrip} from './qualifying-service.mjs';
import {checkClimate} from './qualifying-climate.mjs';
import {keyboardLap,randomRetries,usePlanView} from './qualifying-driver.mjs';

const output=join(process.env.RUNNER_TEMP,'weather');
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']});
const shots=(page,name)=>page.screenshot({path:join(output,name+'.jpg'),quality:90});
const errors=[];
const location='&mute=1&rank=1&track=interlagos&car=sf25';
const watch=page=>{
  page.on('pageerror',e=>{console.error(e.message,e.stack?.slice(0,450));errors.push(e.message);});
  page.on('console',m=>{
    if(m.type()==='error'&&/shader|webgl|three\./i.test(m.text())){
      console.error(m.text().slice(0,1800));errors.push('WebGL shader error');
    }
  });
  page.setDefaultTimeout(60000);
};

async function transitions(){
  const page=await browser.newPage({viewport:{width:1220,height:720}});
  watch(page);
  try{
    await page.addInitScript(()=>localStorage.setItem('apex.driver',JSON.stringify({quality:'fast',camera:0})));
    await openSite(page,location+'&weather=light');
    await page.waitForSelector('#rank-launch');
    assert.ok(await page.isHidden('#rank-weather'));
    await checkClimate(page);
    const draws=await liveDraws(page,['heavy','light','damp','dry']);
    const complete=draws.dryOnly?null:await timingRoundTrip(page,draws);
    const count=()=>draws.actions.filter(a=>a.action==='conditions').length;
    await page.click('#rank-car');
    assert.equal(await page.locator('#tuning > *').count(),0);
    await page.click('#tune-open');
    await page.click('[data-setup=qualifying]');
    assert.match(await page.textContent('style[data-panel-style="tuning"]'),/#tune-layout/);
    assert.doesNotMatch((await page.locator('[data-setup]').allTextContents()).join(''),/雨|湿/);
    assert.equal(await page.getAttribute('#setup-compound','aria-valuetext'),'软胎');
    await page.click('#tune-save');await page.click('#car-apply');
    assert.match(await page.textContent('#rank-car'),/软胎/);
    assert.equal(count(),0);
    await page.click('#rank-launch');
    const check=async(weather,number)=>{
      const tyre=weather==='heavy'?'wet':weather==='dry'?'soft':'inter';
      const label={heavy:'大雨',light:'小雨',damp:'地湿'}[weather];
      await page.waitForSelector('#road[data-weather='+weather+']');
      if(label){
        await page.waitForSelector('#wet-call[data-compound='+tyre+']');
        if(number===2)await page.keyboard.up('w');
        assert.ok(await page.isHidden('#hud'));
        assert.equal(await page.textContent('#wet-call h2'),'本场为雨战');
        assert.ok((await page.textContent('#wet-call p')).includes(label));
        assert.match(await page.textContent('#wet-call small'),/DRS 禁用/);
        if(number===1){
          assert.match(await page.textContent('#wet-call small'),/雨战榜已解锁/);
          await page.waitForTimeout(410);
          await shots(page,'01-call');
        }
      }
      // Read the initial HUD in a single browser turn. A slow software GPU
      // can otherwise consume the entire approach between protocol calls.
      const status=await page.waitForFunction(w=>{
        const el=id=>document.getElementById(id);
        if(!el('hud')||el('hud').hidden||el('rank-status')?.dataset.weather!==w)return null;
        const pilot=el('race-notice');
        return {
          renderer:el('road').dataset.renderer,effect:el('road').dataset.rain??null,
          call:!!el('wet-call'),drs:el('drs').hidden,
          touch:document.querySelector('#touch-systems [data-input=KeyX]').hidden,
          compound:el('pit-rubber').dataset.compound,locked:el('pit-cycle').disabled,
          next:el('pit-cycle').dataset.compound,label:el('rank-status').textContent,
          clock:el('time').textContent,pilot:pilot.dataset.mode==='pilot'&&pilot.getClientRects().length>0
        };
      },weather,{polling:20});
      const hud=await status.jsonValue();
      await status.dispose();
      assert.equal(hud.renderer,'3d');
      assert.equal(hud.effect,label?'full':null);
      assert.equal(hud.call,false);
      assert.equal(hud.drs,!!label);
      assert.equal(hud.touch,!!label);
      assert.equal(hud.compound,tyre);
      if(label){
        assert.ok(hud.locked);
        assert.equal(hud.next,tyre);
        assert.ok(hud.label.includes(tyre==='wet'?'全雨胎':'半雨胎'));
      }
      assert.equal(hud.clock,'00:00.000');
      assert.equal(hud.pilot,number===2||number===3,JSON.stringify(hud));
      assert.equal(count(),number);
      console.log('Departure',number,weather,tyre);
    };
    if(draws.dryOnly){
      await check('dry',1);
      await page.keyboard.press('f');
      await check('dry',2);
      await page.click('#pause');await page.click('#fly-start');
      await check('dry',3);
      await page.click('#pause');await page.click('#restart');
      await check('dry',4);
      assert.doesNotMatch(await page.textContent('#rank-status'),/离线/);
      assert.deepEqual(draws.errors,[]);
      await shots(page,'dry-only');
      console.log('LIVE dry-only · grid, F, flying restart and standing restart');
      return;
    }
    await check('heavy',1);
    assert.deepEqual(draws.actions.map(a=>a.action),['conditions']);
    await page.keyboard.down('w');
    await page.waitForFunction(()=>+document.querySelector('#speed').textContent>55);
    await page.keyboard.press('x');
    await page.keyboard.up('w');
    await shots(page,'02-heavy');
    assert.ok(await page.isHidden('#drs'));
    assert.equal(draws.actions.at(-1).weather,'heavy');
    await page.keyboard.down('w');
    await page.keyboard.press('f');
    await check('light',2);
    await shots(page,'03-light');
    await page.click('#pause');await page.click('#fly-start');
    await check('damp',3);
    await shots(page,'04-damp');
    await page.click('#pause');await page.click('#restart');
    await check('dry',4);
    assert.equal(await page.textContent('#speed'),'0');
    await shots(page,'05-restored');
    await page.click('#pause');await page.click('#backHome');
    await page.waitForSelector('#rank-weather button[data-weather=dry][aria-pressed=true]');
    assert.match(await page.textContent('#rank-car'),/软胎/);
    await complete();
    for(const which of ['wet','light','damp','heavy','dry']){
      await page.click('#rank-weather button[data-weather='+which+']');
      await page.waitForSelector('#rank-list[aria-busy=false] li');
      assert.equal(await page.locator('#rank-list li').count(),1);
      assert.equal(await page.textContent('#rank-list strong'),
        {wet:'1:02.000',damp:'1:02.000',light:'1:03.000',heavy:'1:04.000',dry:'1:01.000'}[which]);
      if(which==='wet'){
        await page.waitForTimeout(460);
        await shots(page,'06-ranking');
      }
    }
    await page.setViewportSize({width:390,height:844});
    await openSite(page,location);
    await page.waitForSelector('#rank-weather button[data-weather=heavy]');
    await page.click('#rank-weather button[data-weather=heavy]');
    await page.click('#rank-parts [data-board=s2]');
    await page.waitForSelector('#rank-list[aria-busy=false] .rank-tyre[data-compound=wet]');
    assert.match(await page.textContent('#rank-list li'),/大雨.*全雨胎/);
    await page.locator('#rank-list').scrollIntoViewIfNeeded();
    await shots(page,'07-mobile');
    assert.equal(count(),4);
    assert.deepEqual(draws.errors,[]);
  }catch(e){await shots(page,'failure-transitions');throw e;}
  finally{await page.close();}
}

async function realLap(){
  const page=await browser.newPage({viewport:{width:954,height:537}});
  watch(page);
  try{
    // Lower-end renderer. Use regular keyboard input and the unmodified
    // simulation clock to drive an entire lap and enter the private board.
    await usePlanView(page);
    await openSite(page,location,'load','雨中试车');
    await page.waitForSelector('#rank-launch');
    const draws=await liveDraws(page,['light']);
    const {venue}=await import('../src/circuits/venues.js');
    await page.click('#rank-launch');
    const weather=draws.dryOnly?'dry':'light';
    await page.waitForSelector('#hud:not([hidden]) #rank-status[data-weather='+weather+']');
    assert.equal(await page.getAttribute('#road','data-renderer'),'plan');
    await shots(page,'08-plan');
    await keyboardLap(page,venue('interlagos'));
    await page.keyboard.press('Escape');
    const state=await page.evaluate(()=>['lap','valid','time','meters','best','rank-status','lap-flag','speed']
      .map(id=>document.getElementById(id).textContent));
    console.log(weather,'keyboard lap',state);
    assert.equal(state[0],'LAP 02');
    await page.waitForFunction(()=>/已上榜|未上传/.test(document.getElementById('rank-status').textContent));
    assert.equal(draws.actions.filter(a=>a.action==='conditions').length,1);
    if(draws.dryOnly){
      assert.match(await page.textContent('#rank-status'),/已上榜/);
      const finishes=draws.actions.filter(a=>a.action==='finish');
      assert.equal(finishes.length,1);
      assert.equal(finishes[0].weather,undefined);
      assert.ok(['soft','medium','hard'].includes(finishes[0].compound));
      assert.deepEqual(draws.errors,[]);
      return;
    }
    assert.match(await page.textContent('#rank-status'),/小雨.*半雨胎.*已上榜/);
    assert.deepEqual(draws.actions.filter(a=>a.action==='finish'),[{action:'finish',weather:'light',compound:'inter'}]);
    await page.click('#backHome');
    await page.waitForSelector('#rank-weather button[data-weather=wet][aria-pressed=true]');
    await page.waitForSelector('#rank-list[aria-busy=false] .rank-tyre[data-compound=inter]');
    assert.match(await page.textContent('#rank-list li'),/雨中试车.*小雨.*半雨胎/);
    await page.click('#rank-weather button[data-weather=dry]');
    await page.waitForSelector('#rank-updated:not(:empty)');
    assert.equal(await page.locator('#rank-list li').count(),0);
    assert.deepEqual(draws.errors,[]);
  }catch(e){await shots(page,'failure-lap');throw e;}
  finally{await page.close();}
}
async function retries(){
  const page=await browser.newPage({viewport:{width:960,height:540}});
  watch(page);
  try{
    await usePlanView(page);
    await openSite(page,location);
    await page.waitForSelector('#rank-flying');
    await randomRetries(page);
  }catch(e){await shots(page,'failure-retries');throw e;}
  finally{await page.close();}
}
async function disconnected(){
  const page=await browser.newPage({viewport:{width:960,height:540}});
  watch(page);
  try{
    await usePlanView(page);
    await openSite(page,location);
    const {serviceOrigin}=await import('../src/service.js');
    const actions=[];
    await page.route(serviceOrigin+'/v1/**',route=>{
      const req=route.request();
      if(req.method()!=='POST')return route.continue();
      actions.push(JSON.parse(req.postData()).action);
      return route.abort('internetdisconnected');
    });
    for(const button of ['#rank-launch','#fly-start','#restart']){
      if(button!=='#rank-launch')await page.click('#pause');
      await page.click(button);
      await page.waitForSelector('#hud:not([hidden]):not([inert]) #rank-status[data-weather=dry]:text("离线排位")');
      assert.ok(await page.isHidden('#wet-call'));
    }
    assert.deepEqual(actions,['conditions','conditions','conditions']);
    console.log('LIVE offline fallback · dry at all starts, no upload');
  }finally{await page.close();}
}
try{
  // Keep the keyboard lap in its own foreground page. The WebGL suite
  // repeatedly creates a software GL context while drawing the grid.
  for(const run of [transitions,realLap,retries,disconnected]){
    try{await run();}catch(e){console.error(e);errors.push(run.name+': '+e.message);}
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
