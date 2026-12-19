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
    if(document.querySelector('#bay-photo[src]:not([hidden])'))mark('portrait');
    if(document.querySelectorAll('#cars [data-finish]').length===6)mark('cards');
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
        return {...window.workshopTimes,size:[canvas.width,canvas.height],triangles:+canvas.dataset.triangles};
      });
      const mode=mobile?'touch':'desktop';
      console.log('BAY',mode,JSON.stringify(data));
      assert.ok(data.portrait<data.gpu,'show the selected car before first GL completion');
      assert.ok(data.cards<data.gpu,'keep the strip ahead of the GL queue');
      assert.ok(data.triangles>700000&&data.size[0]>=viewport.width*2);
      assert.deepEqual(errors,[]);
      report.push('',mode+' 整车图 '+data.portrait+' ms，选车卡片 '+data.cards+' ms，模型送显 '+data.submitted+' ms，GPU 就绪 '+data.gpu+' ms。');
    }finally{await page.close();}
  }
}
