import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {openSite} from './live.mjs';
import {usePlanView} from './qualifying-driver.mjs';

// Two separate driver profiles on the same circuit. Only the score partition
// changes in transit. All weather and passes come from the live service.
export async function personalWeather(browser,watch,location,shots){
  const {serviceOrigin}=await import('../src/service.js');
  const probe=randomBytes(16).toString('hex');
  const prefix=serviceOrigin+'/v1/';
  const desktop=await browser.newPage({viewport:{width:1220,height:720}});
  const phone=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const selected=(page,mode)=>page.waitForSelector('#rank-climate [data-weather-mode='+mode+'][aria-pressed=true]');
  async function setup(page){
    watch(page);
    await usePlanView(page);
    await page.route(prefix+'**',route=>{
      const url=new URL(route.request().url());
      url.searchParams.set('probe',probe);
      return route.continue({url:url.href});
    });
    await openSite(page,location);
    await selected(page,'random');
  }
  async function run(page,mode,control,previous=null){
    const pending=page.waitForResponse(r=>r.url().startsWith(prefix)&&r.request().method()==='POST'&&
      JSON.parse(r.request().postData()).action==='conditions');
    if(control==='f')await page.keyboard.press('f');
    else await page.click(control);
    const response=await pending;
    const request=JSON.parse(response.request().postData());
    assert.equal(request.weatherMode,mode);
    assert.equal(request.previous??null,previous);
    assert.equal(response.status(),200);
    const grant=await response.json();
    assert.equal(grant.weatherMode,mode);
    if(mode==='dry')assert.deepEqual([grant.weather,grant.percent,grant.pass],['dry',0,null]);
    else{
      assert.ok(['damp','light','heavy'].includes(grant.weather));
      assert.equal(grant.pass.length,36);
      assert.notEqual(grant.pass,previous);
    }
    await page.waitForFunction(weather=>{
      const status=document.querySelector('#hud:not([inert]):not([hidden]) #rank-status');
      return status?.dataset.weather===weather&&!/离线/.test(status.textContent)&&
        document.querySelector('#road:not([aria-busy])')?.dataset.weather===weather&&
        !document.getElementById('wet-call')&&document.getElementById('menu').hidden;
    },grant.weather);
    return grant.pass;
  }
  try{
    await setup(desktop);
    await desktop.click('#settings-open');
    await desktop.click('[data-pref=driving]');
    await desktop.click('#weather-pref');
    assert.equal(await desktop.textContent('#weather-pref b'),'仅干地');
    await desktop.click('#rank-open');
    await selected(desktop,'dry');
    await shots(desktop,'09-personal-dry');
    await setup(phone);
    await phone.tap('[data-weather-mode=wet]');
    await selected(phone,'wet');
    await shots(phone,'10-personal-wet');
    await openSite(phone,location);
    await selected(phone,'wet');
    const pass=await run(phone,'wet','#rank-launch');
    await phone.click('#pause');
    await run(phone,'wet','#restart',pass);
    await phone.click('#pause');await phone.click('#backHome');
    await selected(phone,'wet');
    await phone.click('#rank-weather [data-weather=dry]');
    await selected(phone,'wet');
    await desktop.bringToFront();
    await openSite(desktop,location);
    await selected(desktop,'dry');
    await run(desktop,'dry','#rank-launch');
    await run(desktop,'dry','f');
    await desktop.click('#pause');await run(desktop,'dry','#fly-start');
    await desktop.click('#pause');await run(desktop,'dry','#restart');
    await desktop.click('#pause');
    await desktop.route(prefix+'**',route=>route.abort('internetdisconnected'));
    await desktop.click('#restart');
    await desktop.waitForSelector('#hud:not([hidden]) #rank-status[data-weather=dry]:text("离线排位")');
    assert.ok(await desktop.isHidden('#wet-call'));
    console.log('LIVE independent weather · mobile wet, desktop dry, saved settings, board isolation, F, flying, standing and offline retries');
  }finally{await desktop.close();await phone.close();}
}
