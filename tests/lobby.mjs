import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try {
  for(const [i,name,number] of [[1,'上海国际赛车场','08'],[2,'蒙扎国家赛车场','61'],[3,'红牛环','27']]) {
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
    await page.waitForSelector('#home');
    if(i===1){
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
      await press(5);await page.waitForSelector('#academy-portal');
      await press(5);await page.waitForSelector('#fleet');
      await stick(.89,0);await stick(0,0);
      assert.equal(await page.locator('#cars button').nth(1).evaluate(el=>el===document.activeElement),true);
      await press(0);
      assert.equal(await page.locator('#cars button').nth(1).getAttribute('aria-pressed'),'true');
      await press(1);
      await page.waitForSelector('#academy-portal');
      await press(1);
      await page.waitForSelector('#entry');
      await page.locator('#launch').focus();
      assert.ok(await page.locator('#launch').evaluate(b=>getComputedStyle(b).backgroundImage.includes('linear-gradient')));
      console.log('CONTROL stick, shoulders, A and B navigate drive, modes, academy and garage without pointer');
    }
    await page.click('#choose-car');
    await page.locator('#cars button').nth(i%3).click();
    await page.click('#car-apply');
    await page.click('#track-open');
    await page.locator('#tracks button').nth(i).click();
    await page.click('#settings-open');
    await page.click('[data-mode=training]');
    assert.equal(await page.textContent('#levelName'),'练习');
    assert.match(await page.textContent('#stabilityAid b'),/强/);
    await page.click('#stabilityAid');
    assert.doesNotMatch(await page.textContent('#stabilityAid b'),/强/);
    await page.click('#absAid');
    assert.match(await page.textContent('#absAid b'),/关/);
    await page.click('[data-pref=display]');
    for(let j=1;j<=i%3;j++)await page.click('#quality');
    await page.click('#preferences-back');
    await sample(-1);
    await press(9);
    await page.waitForSelector('#hud',{timeout:60000});
    assert.equal(await page.getAttribute('#road','data-renderer'),'3d',name+' 三维场景');
    assert.equal(await page.textContent('#track'),name);
    assert.match(await page.getAttribute('#road canvas','aria-label'),new RegExp(number));
    assert.equal(await page.getAttribute('#road','data-quality'),['native','fine','fast'][i%3]);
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
      await page.keyboard.down('s');
      await page.waitForFunction(()=>document.querySelector('#course').textContent.includes('练习'));
      await page.keyboard.up('s');
      await page.keyboard.press('Escape');
      assert.match(await page.textContent('#lessonHelp'),/制动接管/);
      await page.click('#coach-open');
      await page.click('#lessonMenu [data-lesson=demo]');
      await sample(6);
      await page.click('#restart');
      await page.keyboard.down('w');
      await page.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>60);
      await page.keyboard.up('w');
      assert.match(await page.textContent('#course'),/示范/);
      await sample(-1);
      await page.keyboard.press('Escape');
      await page.click('#lessonMenu [data-lesson=follow]');
      assert.match(await page.textContent('#course'),/循线/);
      assert.match(await page.textContent('#pause-profile'),/练习（自定义）/);
      console.log('Live lesson: automatic launch, brake takeover and line assist');
    }
    assert.deepEqual(errors,[]);
    console.log('Live venue and controller',name,number);
    await page.close();
  }
} finally {await browser.close();}
