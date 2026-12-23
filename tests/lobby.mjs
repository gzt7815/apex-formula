import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try {
  for(const [i,name,chassis,quality,clicks] of [
    [1,'上海国际赛车场','SF-25','fast',3],
    [2,'蒙扎国家赛车场','RB19','fine',2],
    [3,'红牛环','GZone 27','auto',0]
  ]) {
    const page=await browser.newPage({viewport:{width:920,height:660}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
    await page.addInitScript(()=>{
      let polls=0,value=-1,connected=true,x=0,y=0;
      window.stick=(a,b)=>{x=a;y=b;return polls;};
      window.fakePad=(key)=>{value=key;connected=key!==-2;return polls;};
      window.samples=()=>polls;
      Object.defineProperty(navigator,'getGamepads',{value:()=>{
        polls++;
        return connected?[{connected:true,index:0,id:'Xbox Standard',mapping:'standard',axes:[x,y],
          buttons:Array.from({length:17},(_,i)=>({value:i===value?1:0}))}]:[];
      }});
    });
    const sample=async key=>{
      const before=await page.evaluate(key=>window.fakePad(key),key);
      await page.waitForFunction(n=>window.samples()>=n+2,before);
    };
    const press=async key=>{await sample(key);await sample(-1);};
    await openSite(page);
    await page.waitForSelector('#home[data-page=hub]:not([inert])');
    if(i===1){
      await sample(-1);await press(12);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'choose-car');
      await press(15);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'driver-open');
      await press(14);await press(13);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'drive-open');
      await press(13);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'rank-open');
      await press(13);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'race-open');
      await press(0);await page.waitForSelector('#race-event');
      await press(1);await page.waitForSelector('#hub');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'race-open');
      await press(12);await press(12);await press(0);await page.waitForSelector('#entry');
      const stick=async(x,y)=>{
        const n=await page.evaluate(([a,b])=>window.stick(a,b),[x,y]);
        await page.waitForFunction(old=>window.samples()>=old+2,n);
      };
      await stick(0,-.84);
      await stick(0,0);
      assert.equal(await page.getAttribute('body','data-controller'),'pad');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'lesson-open');
      await press(0);
      await page.waitForSelector('#lesson-picker');
      await press(1);
      await page.waitForSelector('#entry');
      await press(5);await page.waitForSelector('#qualifying');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'rank-launch');
      await press(5);await page.waitForSelector('#race-event');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'race-launch');
      await press(5);await page.waitForSelector('#academy-portal');
      await press(5);await page.waitForSelector('#settings');
      await press(5);await page.waitForSelector('#hub');
      await press(5);await page.waitForSelector('#entry');
      await page.focus('#academy-open');await press(0);await page.waitForSelector('#academy-portal');
      await page.focus('#school-car');await press(0);await page.waitForSelector('#fleet');
      await stick(.89,0);await stick(0,0);
      assert.equal(await page.locator('#cars button').nth(1).evaluate(el=>el===document.activeElement),true);
      await press(0);
      assert.equal(await page.locator('#cars button').nth(1).getAttribute('aria-pressed'),'true');
      await press(1);
      await page.waitForSelector('#academy-portal');
      await press(1);
      await page.waitForSelector('#hub');
      await page.click('#drive-open');
      await page.locator('#launch').focus();
      assert.ok(await page.locator('#launch').evaluate(b=>getComputedStyle(b).backgroundImage.includes('linear-gradient')));
      await page.click('#hub-open');await page.click('#choose-car');
      assert.equal(await page.locator('#cars button').count(),8);
      await page.click('[data-car=mp427]');
      await page.click('#tune-open');
      assert.match(await page.textContent('#tune-identity'),/MP4-27/);
      const wing=await page.inputValue('#setup-frontWing');
      await page.click('[data-setup=speed]');
      const lower=await page.inputValue('#setup-frontWing');
      assert.ok(+lower<+wing);
      await press(5);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'setup-bias');
      const bias=await page.inputValue('#setup-bias');
      await stick(.93,0);await stick(0,0);
      assert.ok(Number(await page.inputValue('#setup-bias'))>Number(bias));
      assert.match(await page.textContent('#tune-count'),/自定义/);
      await page.focus('#tune-save');
      await press(0);
      await page.waitForSelector('#tune-status');
      assert.match(await page.textContent('#tune-status'),/已保存/);
      await page.click('#tune-open');
      assert.equal(await page.inputValue('#setup-frontWing'),lower);
      await page.click('[data-setup=qualifying]');
      assert.equal(await page.inputValue('#setup-fuel'),'8');
      assert.equal(await page.getAttribute('#setup-compound','aria-valuetext'),'软胎');
      await page.click('[data-setup=stock]');
      await page.click('#tune-save');
      assert.match(await page.textContent('#tune-type'),/原厂/);
      await press(1);
      await page.waitForSelector('#hub');
      console.log('TUNE select MP4-27, apply speed preset, adjust bias by stick, persist, restore factory');
      console.log('CONTROL stick, shoulders, A and B navigate drive, modes, academy and garage without pointer');
    }
    await page.click('#choose-car');
    await page.locator('#cars button').nth(i%3).click();
    await page.click('#car-apply');
    await page.click('#drive-open');
    await page.click('#track-open');
    await page.locator('#tracks [data-track='+['','shanghai','monza','spielberg'][i]+']').click();
    await page.click('#settings-open');
    await page.click('[data-mode=training]');
    assert.equal(await page.textContent('#levelName'),'练习');
    assert.match(await page.textContent('#stabilityAid b'),/强/);
    assert.equal(await page.textContent('#projectionChoice b'),'开');
    await page.click('#projectionChoice');assert.equal(await page.textContent('#projectionChoice b'),'关');
    await page.click('#projectionChoice');assert.equal(await page.textContent('#projectionChoice b'),'开');
    await page.click('#stabilityAid');
    assert.doesNotMatch(await page.textContent('#stabilityAid b'),/强/);
    await page.click('#absAid');
    assert.match(await page.textContent('#absAid b'),/关/);
    await page.click('[data-pref=display]');
    assert.equal(await page.textContent('#hud-pref b'),'精简');
    if(i===1)await page.click('#hud-pref');
    for(let j=0;j<clicks;j++)await page.click('#quality');
    await page.click('#preferences-back');
    await sample(-1);
    await press(9);
    await page.waitForSelector('#hud',{timeout:60000});
    assert.equal(await page.getAttribute('#road','data-renderer'),'3d',name+' 三维场景');
    assert.equal(await page.textContent('#track'),name);
    assert.equal(await page.getAttribute('#hud','data-focus'),i===1?null:'');
    assert.match(await page.getAttribute('#road canvas','aria-label'),new RegExp(chassis));
    assert.equal(await page.getAttribute('#road','data-quality'),quality);
    assert.match(await page.textContent('#bindings'),/RT/);
    await press(5);
    await page.waitForFunction(()=>document.querySelector('#gear').textContent==='2');
    await press(4);
    await press(15);
    await press(9);
    await page.waitForSelector('#menu');
    assert.equal(await page.locator('#menu #aids,#menu #modes').count(),0);
    assert.match(await page.textContent('#pause-profile'),/练习（自定义）/);
    assert.match(await page.textContent('#keyHelp'),/LB/);
    await press(12);
    assert.ok(await page.evaluate(()=>document.querySelector('#menu').contains(document.activeElement)));
    await press(1);
    await page.waitForSelector('#menu',{state:'hidden'});
    await sample(7);
    await page.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>15);
    await sample(-1);
    await press(3);
    await page.waitForFunction(()=>Number(document.querySelector('#speed').textContent)===0);
    await sample(-2);
    assert.equal(await page.getAttribute('body','data-controller'),'keys');
    assert.match(await page.textContent('#bindings'),/Q/);
    await page.keyboard.press('Escape');
    await page.click('#backHome');
    await page.waitForSelector('#home');
    await page.click('#settings-open');
    assert.match(await page.textContent('#levelName'),/练习 · 自定义/);
    assert.match(await page.textContent('#absAid b'),/关/);
    assert.doesNotMatch(await page.textContent('#stabilityAid b'),/强/);
    await page.click('#preferences-back');
    if(i===1){
      await page.click('#track-open');
      await page.click('#tracks [data-track=spielberg]');
      await page.click('#lesson-open');
      await page.click('#lessons [data-lesson=demo]');
      await page.click('#launch');
      await page.waitForSelector('#coach',{timeout:60000});
      await sample(-2);
      await page.keyboard.press('m');
      await page.keyboard.press('c');
      await page.keyboard.press('w');
      await page.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>50);
      assert.match(await page.textContent('#course'),/示范/);
      await page.waitForSelector('#driver-pad [data-input=coach]');
      await page.keyboard.down('s');
      await page.waitForFunction(()=>document.querySelector('#course').textContent.includes('练习'));
      assert.equal(await page.isVisible('#driver-pad'),false);
      await page.keyboard.up('s');
      await page.keyboard.press('Escape');
      assert.match(await page.textContent('#lessonHelp'),/制动接管/);
      await page.click('#coach-open');
      await page.click('#lessonMenu [data-lesson=demo]');
      await sample(6);
      await page.click('#restart');
      await page.evaluate(()=>{
        const box=document.querySelector('#projection'),seen=window.observedStops=[];
        const observe=new MutationObserver(()=>{
          if(box.hidden||box.dataset.phase===seen.at(-1)?.phase)return;
          seen.push({phase:box.dataset.phase,target:document.querySelector('#brake-gear').textContent,
            hiddenCoach:!document.querySelector('#coach').offsetWidth,
            pad:!!document.querySelector('#driver-pad').offsetWidth,visible:!!box.offsetWidth,
            text:box.innerText,time:document.querySelector('#time').textContent});
        });
        observe.observe(box,{attributes:true,attributeFilter:['data-phase','hidden']});
      });
      await page.keyboard.down('w');
      await page.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>60);
      await page.keyboard.up('w');
      assert.match(await page.textContent('#course'),/示范/);
      await sample(-1);
      try{
        await page.waitForFunction(()=>window.observedStops.some(e=>e.phase==='brake'),null,{polling:40,timeout:32000});
      }finally{console.log('LIVE projection phases',JSON.stringify(await page.evaluate(()=>window.observedStops)));}
      const stops=await page.evaluate(()=>window.observedStops);
      const prepare=stops.find(e=>e.phase==='prepare'),brake=stops.find(e=>e.phase==='brake');
      assert.ok(prepare?.visible&&brake.visible&&prepare.hiddenCoach&&brake.hiddenCoach);
      assert.ok(brake.pad);assert.equal(brake.target,prepare.target);
      assert.match(prepare.target,/^[1-8]$/);
      assert.match(await page.getAttribute('#brake-path','d'),/L/);
      await page.keyboard.press('Escape');
      assert.equal(await page.isVisible('#projection'),false);
      await page.click('#lessonMenu [data-lesson=follow]');
      assert.match(await page.textContent('#course'),/循线/);
      await page.click('#resume');await sample(7);
      assert.equal(await page.isVisible('#driver-pad'),false);
      await page.keyboard.press('Escape');
      assert.match(await page.textContent('#pause-profile'),/练习（自定义）/);
      console.log('Live lesson: automatic launch, brake takeover and line assist');
    }
    if(i===2){
      // The learning signal should clear the racing view on long exits.
      await page.click('#lesson-open');
      await page.click('#lessons [data-lesson=demo]');
      await page.click('#launch');
      await page.waitForSelector('#coach',{timeout:60000});
      await page.keyboard.press('w');
      await page.waitForFunction(()=>document.querySelector('#coach').hasAttribute('data-quiet'),null,{polling:45,timeout:35000});
      const strip=await page.evaluate(()=>{
        const q=id=>document.getElementById(id);
        return {quiet:q('coach').offsetHeight===0,clock:q('time').offsetWidth>0,
          oneLine:q('meters').offsetHeight<24,lesson:q('hud').dataset.lesson};
      });
      assert.deepEqual(strip,{quiet:true,clock:true,oneLine:true,lesson:'demo'});
      console.log('Official focused HUD on a clear straight',strip);
      // A clear straight keeps speed above the fold threshold while the
      // software GPU waits for the next frame. A packed start can stop.
      await page.waitForSelector('#hud[data-moving]');
      const tools=()=>page.evaluate(()=>Array.from(document.querySelectorAll('.tools button'))
        .filter(b=>b.offsetWidth&&getComputedStyle(b).opacity!=='0').map(b=>b.id));
      const corner=await page.locator('#pause').boundingBox();
      assert.deepEqual(await tools(),['pause']);
      await page.locator('#pause').hover();
      assert.deepEqual(await tools(),['sound','camera','recover','pause']);
      assert.deepEqual(await page.locator('#pause').boundingBox(),corner);
      await page.mouse.move(500,360);
      await page.waitForFunction(()=>!document.querySelector('.tools').matches(':hover'));
      assert.deepEqual(await tools(),['pause']);
      await page.locator('#camera').focus();
      assert.deepEqual(await tools(),['sound','camera','recover','pause']);
      console.log('Monza: stable pause target, tools on hover and keyboard focus');
    }
    assert.deepEqual(errors,[]);
    console.log('Live venue and controller',name,chassis);
    await page.close();
  }
} finally {await browser.close();}
