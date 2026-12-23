import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {openSite} from './live.mjs';

const browser=await chromium.launch({channel:'chrome',headless:true,
  args:['--enable-unsafe-swiftshader','--mute-audio']});

// Exercise the visible part of one real button, including the bottom strip
// of a partially visible row. An off-screen row needs a scroll before a tap.
async function tapRow(p,id){
  const row=p.locator('#tracks button[data-track='+id+']');
  const visible=()=>row.evaluate(button=>{
    const area=button.parentElement.getBoundingClientRect();
    const b=button.getBoundingClientRect();
    const top=Math.max(0,b.top,area.top),bottom=Math.min(innerHeight,b.bottom,area.bottom);
    const x=Math.round(b.x+b.width*.5),y=Math.round((top+bottom)*.5);
    return {x,y,height:bottom-top,target:document.elementFromPoint(x,y)?.closest('button')?.dataset.track};
  });
  let box=await visible();
  if(box.height<16){
    await row.scrollIntoViewIfNeeded();
    box=await visible();
  }
  assert.ok(box.height>=16&&box.target===id,JSON.stringify({id,box}));
  await p.touchscreen.tap(box.x,box.y);
}

// Changing the map renderer must not shift the target. Hold the actual
// Pages response until the fallback route and selected row are visible.
async function anchor(p,release){
  const bounds=()=>p.locator('#tracks').evaluate(list=>{
    const row=list.querySelector('[aria-pressed=true]');
    return [list.getBoundingClientRect().top,row.getBoundingClientRect().top,
      list.clientHeight,document.getElementById('survey-map').clientHeight];
  });
  await p.waitForSelector('#survey-map:not([data-survey]) > svg');
  const initial=await bounds();
  release();
  await p.waitForSelector('#survey-map[data-track=monza][data-survey=ready]');
  const loaded=await bounds();
  console.log('PREVIEW',initial,loaded);
  assert.deepEqual(loaded,initial);
}

async function checkPicker(width,height,touch){
  const p=await browser.newPage({viewport:{width,height},hasTouch:touch,reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const delayed=touch&&height>width;
  let release;
  if(delayed){
    const gate=new Promise(resolve=>{release=resolve;});
    await p.route('**/survey/**',async route=>{await gate;await route.continue();});
  }
  try{
    await openSite(p,'&mute=1&size=12&grid=last','domcontentloaded');
    await p.waitForSelector('#home:not([inert])');
    assert.equal(await p.locator('#tracks > *').count(),0);
    await p.evaluate(()=>{
      window.picks=[];
      for(const type of ['pointerdown','pointerup','pointercancel','click']){
        document.addEventListener(type,e=>{
          const track=e.target.closest('button')?.dataset.track;
          if(track)window.picks.push([type,track]);
        },true);
      }
    });
    await p.emulateMedia({reducedMotion:'no-preference'});
    const click=selector=>touch?p.tap(selector):p.click(selector);
    await click('#drive-open');
    const trace=[];
    let current='monza';
    for(const id of ['singapore','vegas','austin','vegas','abudhabi','bahrain']){
      await click('#track-open');
      if(delayed&&!trace.length)await anchor(p,release);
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
      console.log('SELECT',width,height,current,id);
      if(!touch&&id==='vegas'){
        // On an ultrawide, R22 must be hittable immediately after R18/R19.
        const targetTop=Math.max(pick.height*.38,pick.height-pick.below);
        assert.ok(Math.abs(pick.top-targetTop)<4,JSON.stringify(pick));
        assert.ok(pick.centre,JSON.stringify(pick));
        await p.mouse.click(pick.x,pick.y);
      }else if(touch)await tapRow(p,id);
      else await click('#tracks [data-track='+id+']');
      await p.waitForSelector('#entry');
      assert.equal(await p.textContent('#track-name'),pick.name);
      current=id;
      trace.push([pick.from,pick.top,pick.id]);
    }
    if(touch){
      // The same picker can return to qualifying without overwriting practice.
      await click('#rank-open');await click('#rank-track');
      await tapRow(p,'silverstone');
      await p.waitForSelector('#rank-launch');
      assert.match(await p.textContent('#rank-name'),/银石/);
      assert.ok(await p.isHidden('#rank-weather'));
      await click('#drive-open');
      assert.match(await p.textContent('#track-name'),/巴林/);
    }
    const taps=await p.evaluate(()=>window.picks.filter(([type])=>type==='click').map(([,id])=>id));
    assert.deepEqual(taps,[...trace.map(row=>row[2]),...(touch?['silverstone']:[])]);
    assert.deepEqual(errors,[]);
    console.log('PICKER',width,height,JSON.stringify(trace));
  }catch(e){
    console.error('Picker state',width,height,await p.evaluate(()=>({
      page:document.getElementById('home')?.dataset.page,picks:window.picks,
      selected:document.querySelector('#tracks [aria-pressed=true]')?.dataset.track
    })),errors);
    await p.screenshot({path:join(process.env.RUNNER_TEMP,'picker-failure.jpg'),quality:90});
    throw e;
  }finally{release?.();await p.close();}
}
try{
  await checkPicker(3440,1305,false);
  await checkPicker(390,844,true);
  await checkPicker(667,375,true);
}finally{await browser.close();}
