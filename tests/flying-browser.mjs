import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import {randomBytes} from 'node:crypto';
import {dryDraw} from './qualifying-driver.mjs';

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']});
try{
  const page=await browser.newPage({viewport:{width:1100,height:655}});
  const errors=[];
  const {serviceOrigin}=await import('../src/service.js');
  const probe=randomBytes(16).toString('hex');
  let draws=0;
  await page.route(serviceOrigin+'/v1/**',route=>{
    const req=route.request(),url=new URL(req.url());
    url.searchParams.set('probe',probe);
    if(req.method()==='POST'&&JSON.parse(req.postData()).action==='conditions'){
      draws++;
      return dryDraw(route,url);
    }
    return route.continue({url:url.href});
  });
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    localStorage.setItem('apex.driver',JSON.stringify({quality:'fast',camera:2,instruments:'focus'}));
    const counters=window.classicLCD={uploads:0,changes:0,min:Infinity,max:0};
    const glyphs=new WeakSet(),speeds=new WeakSet();
    const text=CanvasRenderingContext2D.prototype,gl=WebGL2RenderingContext.prototype;
    const fill=text.fillText,upload=gl.texSubImage2D,locate=gl.getUniformLocation,vector=gl.uniform4f;
    text.fillText=function(label,...args){
      if(label==='ENGINE'&&this.canvas.width===320&&this.canvas.height===180)glyphs.add(this.canvas);
      return fill.call(this,label,...args);
    };
    gl.texSubImage2D=function(...args){
      if(glyphs.has(args.at(-1)))counters.uploads++;
      return upload.apply(this,args);
    };
    gl.getUniformLocation=function(program,name){
      const loc=locate.call(this,program,name);
      if(loc&&name==='wheelValues')speeds.add(loc);
      return loc;
    };
    gl.uniform4f=function(loc,x,y,z,w){
      if(speeds.has(loc)){
        counters.changes++;
        counters.min=Math.min(counters.min,x);
        counters.max=Math.max(counters.max,x);
      }
      return vector.call(this,loc,x,y,z,w);
    };
  });
  await openSite(page,'&mute=1&car=mp44&track=bahrain','load',null);
  await page.click('#driver-later');
  await page.waitForSelector('#practice-flying');
  await page.click('#rank-open');
  await page.click('#rank-flying');
  await page.fill('#driver-name','<invalid>');
  await page.click('#driver-save');
  await page.waitForSelector('#driver-error');
  await page.fill('#driver-name','PitCheck');
  await page.click('#driver-save');
  const pilot='#hud:not([hidden]) #race-notice[data-mode=pilot]:visible';
  await page.waitForSelector(pilot,{timeout:90000});
  assert.doesNotMatch(await page.textContent('#pit-radio'),/最后一圈/);
  assert.equal(await page.textContent('#time'),'00:00.000');
  await page.keyboard.down('w');
  await page.waitForSelector('#race-notice[data-mode=drive]:visible',{timeout:50000});
  const speed=Number(await page.textContent('#speed'));
  assert.ok(speed>185);
  await page.waitForFunction(()=>document.getElementById('time').textContent!=='00:00.000');
  assert.ok(await page.isHidden('#lap-flag'));
  console.log('QUALIFYING HANDOFF km/h',speed,await page.textContent('#speed'));
  await page.keyboard.down('a');
  await page.waitForSelector('#race-notice[data-mode=limits]:visible');
  await page.keyboard.up('a');
  await page.keyboard.up('w');
  assert.match(await page.innerText('#lap-flag'),/超出赛道限制/);
  await page.keyboard.press('f');
  await page.waitForSelector(pilot);
  assert.ok(await page.isHidden('#lap-flag'));
  assert.equal(await page.textContent('#time'),'00:00.000');
  await page.click('#pause');
  await page.click('#fly-start');
  await page.waitForSelector('#hud:not([inert]) #pause:visible');
  await page.waitForSelector(pilot);
  await page.click('#pause');
  await page.click('#restart');
  await page.waitForFunction(()=>document.getElementById('speed').textContent==='0');
  assert.equal(await page.textContent('#time'),'00:00.000');
  assert.ok(await page.isHidden('#race-notice'));
  await page.waitForFunction(()=>window.classicLCD.min===0);
  const lcd=await page.evaluate(()=>window.classicLCD);
  console.log('CLASSIC LCD',JSON.stringify(lcd));
  assert.equal(lcd.uploads,1);
  assert.equal(draws,4,'One draw per initial departure, keyboard, menu and standing retry');
  assert.ok(lcd.changes>=4&&lcd.max>185);

  // Use the same car, camera and stationary grid after the retry. A
  // fixed crop makes a body panel crossing a wrist visible in review.
  const grips=[];
  const picture=async direction=>{
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const jpeg=await page.screenshot({type:'jpeg',quality:92,clip:{x:195,y:320,width:710,height:335}});
    grips.push(jpeg);
    console.log('GRIP',direction,jpeg.toString('base64'));
  };
  await page.waitForSelector('#hud[data-camera=cockpit]:not([data-lock])');
  await picture('straight');
  for(const key of ['a','d']){
    await page.keyboard.down(key);
    await page.waitForSelector('#hud[data-lock]');
    await page.waitForTimeout(480);
    await picture(key);
    await page.keyboard.up(key);
    await page.waitForSelector('#hud:not([data-lock])');
  }
  assert.ok(!grips[0].equals(grips[1])&&!grips[1].equals(grips[2]));
  assert.equal(await page.textContent('#speed'),'0');
  assert.deepEqual(errors,[]);
  console.log('QUALIFYING invalidation, flying retry, paused retry and standing restart passed');
}finally{await browser.close();}
