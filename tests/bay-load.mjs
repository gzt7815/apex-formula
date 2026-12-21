import sharp from 'sharp';
import {openSite} from './live.mjs';
import assert from 'node:assert/strict';

// Observe the menu and GL work separately. The first render command is
// not the end of the wait on machines with deferred shader compilation.
function watch(){
  const times=window.workshopTimes={};
  let start;
  const mark=k=>{
    if(start!=null)times[k]??=Math.round(performance.now()-start);
  };
  document.addEventListener('click',e=>{
    if(e.target.closest('#choose-car'))start=performance.now();
  },true);
  new MutationObserver(()=>{
    if(document.querySelector('#bay-card:not([hidden])'))mark('fallback');
    if(document.querySelector('#bay-photo[src]:not([hidden])'))mark('portrait');
    if(document.querySelectorAll('#cars [data-finish]').length===8)mark('cards');
    if(document.querySelector('#display[data-triangles]'))mark('rig');
    if(document.querySelector('#display[data-azimuth]'))mark('submitted');
  }).observe(document,{subtree:true,attributes:true,attributeFilter:['hidden','data-finish','data-triangles','data-azimuth']});
  const gl=WebGL2RenderingContext.prototype;
  for(const method of ['compileShader','drawElements','texSubImage2D','fenceSync']){
    const native=gl[method];
    gl[method]=function(...args){
      if(this.canvas.id==='display'){
        if(method==='compileShader')mark('program');
        if(method==='texSubImage2D')mark('texture');
        if(method==='drawElements'){
          mark('firstDraw');
          if(this.drawingBufferWidth>500)mark('modelDraw');
        }
        if(method==='fenceSync'&&times.fence==null){
          mark('fence');
          const token=native.apply(this,args);
          const probe=()=>{
            if(this.clientWaitSync(token,0,0)===this.TIMEOUT_EXPIRED){requestAnimationFrame(probe);return;}
            this.deleteSync(token);mark('gpu');
          };
          requestAnimationFrame(probe);
        }
      }
      return native.apply(this,args);
    };
  }
}

export async function measureBay(browser,report){
  for(const mobile of [true,false]){
    const viewport=mobile?{width:390,height:844}:{width:1440,height:900};
    const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1});
    try{
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(watch);
      const link=await page.context().newCDPSession(page);
      await link.send('Network.enable');
      await link.send('Network.emulateNetworkConditions',{offline:false,
        latency:80,downloadThroughput:1250000,uploadThroughput:400000});
      await openSite(page,'&mute=1');
      await page.waitForSelector('#home[data-page=hub]:not([hidden]):not([inert])');
      if(mobile)await page.tap('#choose-car');
      else await page.click('#choose-car');
      await page.waitForFunction(()=>window.workshopTimes.gpu&&window.workshopTimes.submitted&&
        window.workshopTimes.cards!=null,null,{timeout:90000});
      await page.waitForSelector('#hero:not([aria-busy]) #bay-photo[hidden]',{state:'attached'});
      const data=await page.evaluate(()=>{
        const canvas=document.getElementById('display');
        const cards=document.querySelector('#cars canvas');
        const sheets=performance.getEntriesByType('resource').filter(r=>r.name.includes('/art/garage-'));
        return {...window.workshopTimes,size:[canvas.width,canvas.height],triangles:+canvas.dataset.triangles,
          strip:{count:sheets.length,bytes:sheets[0]?.encodedBodySize,source:+cards.dataset.sourceWidth,
            display:Math.ceil(cards.clientWidth*devicePixelRatio)}};
      });
      const mode=mobile?'touch':'desktop';
      console.log('BAY',mode,JSON.stringify(data));
      const visible=Math.min(data.portrait??Infinity,data.fallback??Infinity);
      assert.ok(visible<data.gpu,'show the selected car before first GL completion');
      assert.ok(data.cards<data.gpu,'keep the strip ahead of the GL queue');
      assert.ok(data.triangles>700000&&data.size[0]>=viewport.width*2);
      assert.equal(data.strip.count,1);
      assert.ok(data.strip.bytes>0&&data.strip.bytes<220000);
      assert.ok(data.strip.source>=data.strip.display&&data.strip.source===432);
      assert.deepEqual(errors,[]);
      report.push('',mode+' 整车图 '+visible+' ms，选车卡片 '+data.cards+' ms，模型送显 '+data.submitted+' ms，GPU 就绪 '+data.gpu+' ms。');
    }finally{await page.close();}
  }
  await delayedModel(browser);
}

// A slow import and unavailable portrait must leave a selectable garage.
// Inspect the red car's position on screen either side of the GL hand-off.
async function delayedModel(browser){
  const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  let unlock;
  const paused=new Promise(resolve=>{unlock=resolve;});
  try{
    await openSite(page,'&mute=1');
    await page.waitForSelector('#home[data-page=hub]:not([inert])');
    await page.route('**/code/inspection-*.js',async r=>{await paused;await r.continue();});
    await page.route('**/art/bay-*.webp',r=>r.abort());
    await page.click('#choose-car');
    await page.waitForSelector('#bay-card:not([hidden])');
    await page.click('#cars [data-car=sf25]');
    await page.waitForFunction(()=>document.querySelector('#bay-card').dataset.finish===
      document.querySelector('[data-car=sf25] canvas').dataset.finish);
    assert.equal(await page.textContent('#modelName'),'SF-25');
    const clip=await page.locator('#hero').boundingBox();
    async function measure(name){
      const jpeg=await page.screenshot({clip,type:'jpeg',quality:94});
      console.log('BAY_JPEG',name,jpeg.toString('base64'));
      const {data,info}=await sharp(jpeg).raw().toBuffer({resolveWithObject:true});
      let x=0,y=0,n=0;
      for(let p=0,i=0;p<data.length;p+=info.channels,i++){
        if(data[p]<98||data[p]<1.75*data[p+1]||data[p]<1.5*data[p+2])continue;
        x+=i%info.width;y+=Math.floor(i/info.width);n++;
      }
      assert.ok(n>1000,'visible red bodywork on '+name);
      return [Math.round(x/n),Math.round(y/n),n];
    }
    const first=await measure('from-strip');
    unlock();
    await page.waitForSelector('#hero:not([aria-busy]) #display[data-quality=detail]',{timeout:60000});
    assert.ok(await page.isHidden('#bay-card')&&await page.isHidden('#bay-photo'));
    const last=await measure('interactive');
    console.log('BAY alignment',JSON.stringify({first,last}));
    assert.ok(Math.abs(first[0]-last[0])<clip.width*.026&&Math.abs(first[1]-last[1])<clip.height*.025);
  }finally{unlock();await page.close();}
}
