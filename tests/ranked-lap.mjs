import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {openSite} from './live.mjs';

// Race using the same published page and keyboard bindings as a player.
// Read direction cues from the deployed course and distance / speed from
// the dashboard. Neither the simulation clock nor lap state is overridden.
export async function rankedLap(browser,origin,duel=false){
  const {venue}=await import('../src/venues.js');
  const {formatLap}=await import('../src/timing.js');
  const track=venue(duel?'bahrain':'monaco'),probe=randomBytes(16).toString('hex');
  const path=origin+'v1/'+track.id,actions=[],errors=[];
  const name=duel?'巴林圈速':'街道圈速';
  const isolate=async (page,expectEmpty=true)=>{
    page.on('pageerror',e=>errors.push(e.message));
    // Send *all* timing requests from this test to a short-lived partition.
    // Fail closed if the game ever targets a different route.
    await page.route(origin+'**',route=>{
      const req=route.request(),url=new URL(req.url());
      if(req.method()==='GET'&&url.pathname==='/events/feed')return route.continue();
      if(url.origin+url.pathname!==path){
        errors.push('Unexpected timing route');return route.abort();
      }
      if(req.method()==='POST'){
        const {action,compound,ms,splits,sectors,model}=JSON.parse(req.postData());
        actions.push({action,compound,ms,splits,sectors,model});
      }
      url.searchParams.set('probe',probe);
      return route.continue({url:url.href});
    });
    await openSite(page,'&mute=1&rank=1&track='+track.id+(duel?'&event=bahrain-20261222':''),'load',expectEmpty?name:null);
    await page.waitForSelector('#rank-updated:not(:empty)');
    if(expectEmpty)assert.equal(await page.locator('#rank-list li').count(),0);
  };
  const context=await browser.newContext({viewport:{width:954,height:537}});
  const driver=await context.newPage();
  const spectator=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  try{
    // This suite exercises real-time controls in the lightweight renderer.
    // WebGL is covered separately on every round in season-browser.mjs.
    await driver.addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type.startsWith('webgl')?null:get.call(this,type,...args);
      };
    });
    await Promise.all([isolate(driver),isolate(spectator)]);
    if(duel){
      await driver.click('#rank-duel');
      await driver.waitForSelector('#duel-refresh:enabled');
      assert.equal(await driver.textContent('#duel-phase'),'进行中');
      await driver.click('#duel-join');
      await driver.waitForFunction(()=>document.getElementById('rank-car').textContent.includes('MP4/4'));
    }
    await driver.click('#rank-car');
    await driver.click('#tune-open');
    if(duel)assert.match(await driver.textContent('#tune-note'),/顺滑.*防甩尾/);
    await driver.click('[data-setup=qualifying]');
    assert.match(await driver.textContent('#tune-note'),/飞驰圈/);
    assert.equal(await driver.getAttribute('#setup-compound','aria-valuetext'),'软胎');
    await driver.click('#tune-save');await driver.click('#car-apply');
    assert.match(await driver.textContent('#rank-car'),/软胎/);
    assert.equal(await driver.locator('#qualifying input[type=text]').count(),0);
    await driver.click(duel?'#rank-flying':'#rank-launch');
    await driver.waitForSelector('#rank-status');
    assert.equal(await driver.getAttribute('#sound','aria-pressed'),'false');
    assert.equal(await driver.getAttribute('#road','data-renderer'),'plan');
    if(duel){
      await driver.waitForSelector('#race-notice[data-mode=pilot]:visible');
      assert.equal(actions.length,0,'A flying approach must not open a timed lap');
      await driver.keyboard.down('w');
      await driver.waitForFunction(()=>document.getElementById('time').textContent!=='00:00.000');
      console.log('Bahrain flying start km/h',await driver.textContent('#speed'));
    }
    await driver.evaluate(({turns,length})=>{
      const el=id=>document.getElementById(id);
      let held=0;
      const direction=(side,on)=>{
        if(!side)return;
        const key=side>0?'a':'d';
        document.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{
          key,code:'Key'+key.toUpperCase(),bubbles:true,cancelable:true
        }));
      };
      const drive=()=>{
        const lap=el('lap').textContent;
        if(lap!=='LAP 01'||el('valid').textContent==='本圈无效'){
          direction(held,false);return;
        }
        const d=Number.parseFloat(el('progress').getAttribute('stroke-dasharray'));
        const v=Number(el('speed').textContent)/3.6;
        const b=turns.find(t=>t.end>d)??turns[0];
        const gap=d>=b.start&&d<b.end?0:(b.start-d+length)%length;
        const side=gap<v*.65?b.side:0;
        if(side!==held){direction(held,false);direction(side,true);held=side;}
        requestAnimationFrame(drive);
      };
      requestAnimationFrame(drive);
    },{turns:track.turns,length:track.length});
    if(!duel)await driver.keyboard.down('w');
    await driver.waitForFunction(()=>document.getElementById('lap').textContent==='LAP 02'||
      document.getElementById('valid').textContent==='本圈无效',null,{timeout:195000});
    await driver.keyboard.up('w');
    const status=await driver.evaluate(()=>['lap','valid','time','meters','best','rank-status']
      .map(id=>document.getElementById(id).textContent));
    console.log(duel?'Bahrain keyboard lap':'Monaco keyboard lap',status);
    assert.equal(status[0],'LAP 02');
    await driver.waitForSelector('#reference-gap:not(:empty)');
    assert.match(await driver.textContent('#reference-gap'),/^[+−]\d+\.\d{3}$/);
    await driver.keyboard.press('Escape');
    await driver.waitForFunction(()=>/已上榜|未上传|活动个人最快/.test(document.getElementById('rank-status').textContent));
    const result=await driver.textContent('#rank-status');
    assert.match(result,duel?/活动个人最快/:/已上榜.*软胎|活动个人最快/);
    const finishes=actions.filter(a=>a.action==='finish');
    assert.equal(finishes.length,1);
    const [{ms,compound,splits,sectors,model}]=finishes;
    assert.equal(sectors.length,3);assert.equal(sectors.reduce((t,s)=>t+s,0),ms);
    assert.ok(model);console.log('Real lap, timed at control lines',model,ms,sectors);
    assert.equal(compound,'soft');assert.equal(splits.length,12);assert.equal(splits.at(-1),ms);
    assert.ok(result.includes(formatLap(ms)));
    assert.ok((await driver.textContent('#reference-time')).includes(formatLap(ms)));
    await driver.click('#backHome');
    await spectator.click('#rank-refresh');
    for(const page of [spectator,driver]){
      await page.waitForSelector('#rank-list li');
      assert.equal(await page.locator('#rank-list li').count(),1);
      const row=page.locator('#rank-list li');
      assert.ok((await row.textContent()).includes(name));
      assert.equal(await row.locator('strong').textContent(),formatLap(ms));
      assert.deepEqual(await page.locator('#rank-parts b').allTextContents(),
        [formatLap(ms),...sectors.map(t=>t>=60000?formatLap(t):(t/1000).toFixed(3))]);
      assert.equal(await row.locator('.rank-tyre').textContent(),'软胎');
      assert.equal(await row.locator('.rank-tyre').getAttribute('data-compound'),'soft');
    }
    if(duel){
      assert.equal(model,'mp44');
      await spectator.tap('#rank-duel');
      await spectator.waitForSelector('#duel-list li');
      assert.deepEqual(await spectator.locator('#duel-list li span').allTextContents(),['01',name,formatLap(ms)]);
      assert.deepEqual(errors,[]);
      console.log('DUEL real MP4/4 flying lap confirmed on the second browser',formatLap(ms));
      return;
    }
    // A fresh WebGL page in the same browser must restore the preceding
    // plan-view lap from disk. A short lift lets its car pull visibly ahead.
    async function replay(blocked){
      const repeat=await context.newPage();
      let requests=0;
      repeat.on('console',m=>{
        if(/幽灵车|ghost|shader/i.test(m.text()))console.log('Replay notice',m.text().slice(0,520));
        if(m.type()==='error'&&/shader|webgl|three\./i.test(m.text())){
          errors.push(m.text().slice(0,1200));
          console.error(m.text().slice(0,1200));
        }
      });
      try{
        await repeat.route('**/art/ghost-*.bin',route=>{
          requests++;
          return blocked?route.abort():route.continue();
        });
        await repeat.setViewportSize({width:710,height:440});
        await repeat.addInitScript(()=>{
          const current=JSON.parse(localStorage.getItem('apex.driver')||'{}');
          localStorage.setItem('apex.driver',JSON.stringify({...current,quality:'fast',camera:2,carStatus:true,ghost:true}));
        });
        await isolate(repeat,false);
        assert.equal(await repeat.evaluate(()=>localStorage.getItem('apex.timing.name')),name);
        await repeat.click('#rank-launch');
        await repeat.waitForSelector('#hud:not([hidden]) #reference');
        await repeat.waitForFunction(time=>document.getElementById('reference-time').textContent.includes(time),formatLap(ms));
        await repeat.waitForSelector('#hud[data-camera=cockpit] #car-status');
        await repeat.evaluate(()=>{
          // Read the displayed WebGL buffer directly after the game paints
          // the first nearby ghost. No clock or playback changes.
          const el=document.getElementById('road');
          // Verify the translucent pass changes real pixels. A compiled
          // program or a non-zero triangle count alone is insufficient.
          const gl=WebGL2RenderingContext.prototype,draw=gl.drawElements;
          gl.drawElements=function(...args){
            if(this.canvas.parentElement!==el||!el.hasAttribute('data-ghost-clear')||
               args[1]!==3*Number(el.dataset.ghostFaces)||this.getParameter(this.DEPTH_WRITEMASK)||
               this.getParameter(this.DRAW_FRAMEBUFFER_BINDING)||window.ghostSample)
              return draw.apply(this,args);
            const w=this.drawingBufferWidth,h=this.drawingBufferHeight;
            const read=()=>{
              const out=new Uint8Array(w*h*4);
              this.readPixels(0,0,w,h,this.RGBA,this.UNSIGNED_BYTE,out);
              return out;
            };
            const a=read();
            draw.apply(this,args);
            const b=read();
            let changed=0;const bounds=[w,h,0,0];
            for(let i=0;i<a.length;i+=4){
              if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>12){
                changed++;
                const x=i/4%w,y=h-1-Math.floor(i/4/w);
                bounds[0]=Math.min(x,bounds[0]);bounds[2]=Math.max(x,bounds[2]);
                bounds[1]=Math.min(y,bounds[1]);bounds[3]=Math.max(y,bounds[3]);
              }
            }
            window.ghostSample={w,h,changed,bounds};
            const crop=document.createElement('canvas');
            crop.width=528;crop.height=312;
            const ctx=crop.getContext('2d');
            ctx.drawImage(this.canvas,(bounds[0]+bounds[2])/2-44,(bounds[1]+bounds[3])/2-26,88,52,0,0,528,312);
            window.ghostDetail=crop.toDataURL('image/jpeg',.92).split(',')[1];
            gl.drawElements=draw;
          };
          const observe=new MutationObserver(()=>{
            if(!el.hasAttribute('data-ghost-clear'))return;
            observe.disconnect();
            window.firstGhost=el.querySelector('canvas').toDataURL('image/jpeg',.82).split(',')[1];
          });
          observe.observe(el,{attributes:true,attributeFilter:['data-ghost-clear']});
        });
        await repeat.keyboard.down('w');
        await repeat.waitForFunction(()=>+document.querySelector('#speed').textContent>=12,null,{polling:25});
        await repeat.keyboard.up('w');
        await repeat.waitForFunction(()=>!!document.querySelector('#road[data-renderer="3d"][data-ghost]'),null,{polling:25})
          .catch(async e=>{
            console.error('Replay stalled',blocked,requests,errors,await repeat.evaluate(()=>[
              {...document.querySelector('#road').dataset},document.querySelector('#reference').textContent,
              document.querySelector('#hud').innerText.slice(0,340)
            ]));
            throw e;
          });
        if(!blocked)await repeat.waitForFunction(()=>!!window.firstGhost);
        const mesh=await repeat.locator('#road').evaluate(({dataset:d})=>({
          source:d.ghostMesh,faces:Number(d.ghostFaces),shading:d.ghostShading,wheels:Number(d.ghostAxles),ms:Number(d.ghostMs)
        }));
        const packed=await repeat.evaluate(()=>performance.getEntriesByType('resource')
          .find(r=>r.name.includes('/art/ghost-'))?.decodedBodySize);
        console.log('GHOST BUILD',JSON.stringify({...mesh,requests,blocked,packed}));
        if(!blocked)assert.ok(packed>0&&packed<200000,'Keep the reference mesh below 200 kB');
        if(!blocked)console.log('GHOST PIXELS',await repeat.evaluate(()=>window.ghostSample));
        assert.equal(requests,1);
        assert.equal(mesh.source,blocked?'generated':'asset');
        assert.equal(mesh.shading,'surface');assert.equal(mesh.wheels,4);
        assert.ok(mesh.faces>19013&&mesh.ms>=0);
        assert.ok(parseFloat(await repeat.textContent('#reference-gap'))>0);
        if(!blocked){
          const frame=await repeat.screenshot({type:'jpeg',quality:84});
          console.log('::group::View from the second qualifying run');
          console.log('DETAIL_GHOST '+await repeat.evaluate(()=>window.ghostDetail));
          console.log('FIRST_GHOST '+await repeat.evaluate(()=>window.firstGhost));
          console.log('GHOST_JPEG '+frame.toString('base64'));
          console.log('::endgroup::');
        }
        await repeat.keyboard.press('j');
        await repeat.waitForSelector('#road:not([data-ghost])');
        assert.equal(await repeat.isVisible('#reference'),false);
        assert.equal(await repeat.getAttribute('#road','data-rivals'),null);
        if(!blocked){
          const sample=await repeat.evaluate(()=>window.ghostSample);
          assert.ok(sample?.changed>100,'Transparent car must appear over the track '+JSON.stringify(sample));
          await repeat.click('#pause');
          // Record the real hand-off to the isolated coach. Compare both
          // complete traces with the same published worker fitting its
          // line from scratch. No timing-service calls are made by either.
          await repeat.evaluate(()=>{
            const post=Worker.prototype.postMessage;
            Worker.prototype.postMessage=function(request,...args){
              if(request?.vehicle&&request.id==='monaco'){
                Worker.prototype.postMessage=post;
                const probe=window.coachProbe={request,laps:[]};
                this.addEventListener('message',({data})=>{if(data.lap)probe.laps.push(data.lap);});
              }
              return post.call(this,request,...args);
            };
          });
          await repeat.click('#ghost-source');
          await repeat.waitForFunction(()=>/^教练 \d+:/.test(document.querySelector('#reference-time').textContent),null,{timeout:45000});
          assert.equal(await repeat.getAttribute('#reference','data-source'),'coach');
          assert.match(await repeat.textContent('#reference-action'),/km\/h.*教练/);
          console.log('COACH',await repeat.textContent('#reference'));
          await repeat.waitForFunction(()=>window.coachProbe?.laps.length===2,null,{timeout:45000});
          const match=await repeat.evaluate(async()=>{
            const {request,laps}=window.coachProbe;
            const {coachWorker}=JSON.parse(document.getElementById('game-assets').textContent);
            const worker=new Worker(coachWorker);
            try{
              const results=[];
              await new Promise((resolve,reject)=>{
                worker.onmessage=({data})=>data.done?resolve():results.push(data.lap);
                worker.onerror=()=>reject(Error('Coach comparison failed'));
                worker.postMessage({...request,line:null});
              });
              const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
              return {course:request.line?.id,knots:request.line?.knots.length,
                times:laps.map(l=>l.ms),computed:results.map(l=>l.ms),
                exact:results.length===2&&results.every((r,i)=>['points','controls','brakes']
                  .every(k=>same(r[k],laps[i][k])))};
            }finally{worker.terminate();}
          });
          console.log('COACH LINE',JSON.stringify(match));
          assert.equal(match.course,'monaco');
          assert.ok(match.knots>400);
          assert.deepEqual(match.times,match.computed);
          assert.ok(match.exact,'The cached course must preserve the full coach trajectory');
          await repeat.click('#ghost-source');
          assert.ok((await repeat.textContent('#reference-time')).includes(formatLap(ms)));
          assert.equal(await repeat.getAttribute('#reference','data-source'),'personal');
          assert.equal(actions.filter(a=>a.action==='finish').length,1);
        }
        return [mesh.faces,mesh.shading,mesh.wheels];
      }finally{await repeat.close();}
    }
    const asset=await replay(false);
    assert.deepEqual(await replay(true),asset);
    console.log('Live ghost recovered on a new WebGL page, positive gap on lift, J hides the car and delta.');
    assert.deepEqual(errors,[]);
    console.log('Live ranked finish, tyre and milliseconds confirmed on a second browser',formatLap(ms),compound);
  }finally{await Promise.all([context.close(),spectator.close()]);}
}

