import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import {assertSurveyGround} from './survey-view.mjs';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {checkPitMeshes} from './pit-mesh.mjs';
import {watchRoad} from './kerb-mesh.mjs';

// Use only the modules verified against the deployed commit by live.mjs.
const {rounds,venue}=await import('../src/circuits/venues.js');
const {fitCourse,prepareLine,racingLine,rubberLine}=await import('../src/driving/racing-line.js');
const {heights}=await import('../src/circuits/data/earth-heights.js');
const {ridges}=await import('../src/circuits/data/earth-ridges.js');
const {places}=await import('../src/circuits/data/place-data.js');
const {waterfronts}=await import('../src/circuits/data/waterfront-data.js');
const {activeLane,pitBox,pitPose,MAX_GRID}=await import('../src/circuits/pit-lane.js');
assert.equal(rounds.length,24);
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--enable-unsafe-swiftshader']});
const failures=[];
const part=Number(process.argv[2]??0);
assert.ok(Number.isInteger(part)&&part>=0&&part<=4);
const courses=part?rounds.slice((part-1)*6,part*6):rounds;
assert.equal(courses.length,part?6:24);
const folder=join(process.env.RUNNER_TEMP,'starting-straight');
await mkdir(folder,{recursive:true});
try{
  for(const {id,name,round,source} of courses){
    const page=await browser.newPage({viewport:{width:960,height:540}});
    const errors=[],surveys=[],flagRequests=[];
    page.on('request',request=>{
      if(request.url().includes('/flags/'))flagRequests.push(request.url());
    });
    await page.addInitScript(()=>{
      window.hostMaps=[];
      const gl=WebGL2RenderingContext.prototype;
      for(const name of ['texImage2D','texSubImage2D']){
        const original=gl[name];
        gl[name]=function(...args){
          const image=args.at(-1);
          if(image instanceof HTMLImageElement&&image.naturalWidth===512&&image.naturalHeight===384){
            window.hostMaps.push({source:image.src,ready:image.complete,
              beforeHUD:!!document.getElementById('hud')?.hidden});
          }
          return original.apply(this,args);
        };
      }
    });
    page.on('response',response=>{
      if(response.url().includes('/survey/'))surveys.push(response);
    });
    let failure;
    const scriptError=new Promise(resolve=>{failure=resolve;});
    page.on('pageerror',e=>{errors.push(e.message);failure(e);});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300));});
    try{
      await openSite(page,'&mute=1&track='+id);
      await page.waitForSelector('#home[data-page=drive]:not([inert])');
      assert.equal(await page.textContent('#track-name'),name);
      await page.click('#track-open');
      await page.waitForSelector('#survey-map[data-track='+id+'][data-survey=ready]');
      await assertSurveyGround(page.locator('#survey-map'));
      assert.equal(await page.textContent('#survey-name'),name);
      const preview=await page.locator('#survey-map .survey-path').evaluate(c=>({
        width:c.width,height:c.height,d:Number(c.dataset.distance),segment:Number(c.dataset.segment)
      }));
      assert.ok(preview.width>160&&preview.height>100&&Number.isFinite(preview.d)&&preview.segment>0);
      await page.keyboard.press('Escape');
      await page.waitForSelector('#entry');
      await page.evaluate(watchRoad);
      await page.evaluate(()=>{
        const stats=window.framesDrawn={chase:0,cockpit:0,invalid:0,geometry:0};
        const gl=WebGL2RenderingContext.prototype;
        const submit=gl.drawElements,matrix=gl.uniformMatrix4fv,buffer=gl.bufferData;
        function scan(values){
          for(let i=0;i<values.length;i++){
            if(!Number.isFinite(values[i])){stats.invalid++;return;}
          }
        }
        gl.bufferData=function(target,data,...rest){
          if(this.canvas.parentElement?.id==='road'&&data instanceof Float32Array){
            scan(data);stats.geometry+=data.length;
          }
          return buffer.call(this,target,data,...rest);
        };
        gl.uniformMatrix4fv=function(loc,transpose,values,...rest){
          if(this.canvas.parentElement?.id==='road')scan(values);
          return matrix.call(this,loc,transpose,values,...rest);
        };
        gl.drawElements=function(...args){
          const road=this.canvas.parentElement;
          if(road?.id==='road'&&(road.dataset.camera==='chase'||road.dataset.camera==='cockpit'))
            stats[road.dataset.camera]++;
          return submit.apply(this,args);
        };
      });
      await page.click('#launch');
      const ready=await Promise.race([scriptError,page.waitForSelector('#road[data-renderer="3d"][data-camera="chase"] canvas')]);
      if(ready instanceof Error)throw ready;
      assert.equal(await page.getAttribute('#sound','aria-pressed'),'false');
      assert.equal(await page.getAttribute('#road','aria-label'),name);
      await page.waitForFunction(()=>window.framesDrawn.chase>20);
      await page.waitForSelector('#hud');
      await page.screenshot({type:'jpeg',quality:88,path:join(folder,id+'.jpg')});
      await page.click('#camera');await page.waitForSelector('#road[data-camera="roof"]');
      await page.click('#camera');await page.waitForSelector('#road[data-camera="cockpit"]');
      await page.waitForFunction(()=>window.framesDrawn.cockpit>20);
      await page.screenshot({type:'jpeg',quality:89,path:join(folder,id+'-cockpit.jpg')});
      assert.equal(surveys.length,1,id+' should share exactly one survey between preview and grid');
      assert.ok(new URL(surveys[0].url()).pathname.startsWith('/gzone-track/survey/'+id+'-'));
      const track=venue(id),{flag,...sheet}=await surveys[0].json();
      assert.match(flag,/^data:image\/webp;base64,/);
      const uploads=await page.evaluate(()=>window.hostMaps);
      assert.deepEqual(flagRequests,[],id+' should not make a separate flag request');
      assert.ok(uploads.some(m=>m.source===flag&&m.ready&&m.beforeHUD),id+' must upload its full flag before driving');
      assert.ok(uploads.every(m=>m.beforeHUD),id+' should not replace the flag after launch');
      console.log('FLAG',id,uploads.length,'uploaded before driving');
      const reference={source,heights:heights[source],ridges:ridges[source],
        places:places[source],waterfronts:waterfronts[source],line:fitCourse(track)};
      assert.equal(JSON.stringify(sheet),JSON.stringify(reference),id+' delivered survey');
      // Cover the spline closure, corner boundaries, and braking advice at
      // every 2 m sample. Do not compare against another cached profile.
      const dynamic=racingLine(track);
      assert.ok(!prepareLine(track,{...sheet.line,knots:[]}));
      assert.ok(!prepareLine(track,{...sheet.line,id:'other'}));
      assert.ok(prepareLine(track,sheet.line));
      const rubber=rubberLine(track),prefit=racingLine(track);
      for(const d of [-100,-.1,0,track.length,track.length+1])
        assert.equal(rubber.at(d).offset,dynamic.at(d).offset,id+' rubber at '+d);
      for(const [i,p] of dynamic.points.entries()){
        const q=prefit.points[i];
        assert.equal(rubber.at((i+.5)*dynamic.step).offset,p.offset,id+' rubber sample '+i);
        assert.ok(p.x===q.x&&p.y===q.y&&p.z===q.z&&p.target===q.target&&p.braking===q.braking,
          id+' compiled line at '+i);
      }
      console.log('LINE',id,sheet.line.knots.length,prefit.points.length);
      console.log('SURVEY',id,source,(await surveys[0].body()).length);
      const counts=await page.evaluate(()=>window.framesDrawn);
      console.log('Round',round,id,JSON.stringify(counts));
      assert.ok(counts.geometry>10000);
      assert.equal(counts.invalid,0,'finite mesh and camera data');
      const cfg=activeLane(track),path=[];
      track.pitLane=true;
      // The approach and merge are shared. Inspect every distinct pull-in
      // and pull-out, plus the straight fast lane used by passing cars.
      for(let i=-1;i<MAX_GRID;i++){
        const box=i<0?null:pitBox(i);
        if(path.length)path.push(null);
        for(let d=i<0?cfg.entry:box-28;d<=(i<0?cfg.exit:box+28);d++){
          const p=pitPose(track,d,box);
          // During a diagonal pull-in on a slope the two sides of the car
          // are at different stations. Cast from the pavement under each
          // side, not the elevation under the middle of the car.
          const yaw=p.heading-p.roadHeading;
          const samples=[-.93,0,.93].map(side=>{
            const along=-side*Math.sin(yaw)/Math.max(.16,1-p.k*p.offset);
            const across=p.offset+side*Math.cos(yaw);
            const z=p.depth?p.z+side*p.cross:track.profile(d+along,across).z;
            return [p.x-side*Math.sin(p.heading),z,-p.y-side*Math.cos(p.heading)];
          });
          path.push([d,samples]);
        }
      }
      const clearance=await page.evaluate(checkPitMeshes,path);
      console.log('Pit mesh',id,JSON.stringify(clearance));
      assert.ok(clearance.groups>10&&clearance.triangles>100,'scenery captured for clearance');
      assert.equal(clearance.greenStripes,2,'both green pit bay stripes inspected');
      assert.deepEqual(clearance.hits,[],'pit lane must be clear of terrain and structures');
      assert.deepEqual(errors,[]);
    }catch(e){
      console.error('Circuit rendering failure',id,e,errors);
      failures.push(id);
    }finally{await page.close();}
  }
}finally{await browser.close();}

// Start and flying laps for every vehicle on the very same published
// road, with the instructor's ordinary steering, pedals and gearbox.
const {platforms}=await import('../src/physics/formula-specs.js');
const {garage}=await import('../src/cars/garage.js');
const {coachLaps}=await import('../src/academy/coach-ghost.js');
for(const {id} of courses){
  const track=venue(id);track.pitLane=true;
  for(const model of Object.keys(platforms)){
    const car=garage.find(v=>v.model===model);
    assert.ok(car,'Selectable production model '+model);
    // Only the 2026 map varies between qualifying and free practice.
    for(const qualifying of model==='apex'?[true,false]:[true]){
      const diagnostics=[],reports=[];
      const onLap=({state:s,lastData:data,hits})=>{
        const v=Math.max(...data.samples.map(p=>p.v));
        const sectors=data.splits.map(t=>Math.round(1000*t.time));
        const status={sectors,hits,v:Math.round(v),fuel:+s.fuel.toFixed(3),temp:Math.round(s.engineTemp),
          batt:Math.round(s.charge*100),regen:Math.round(s.ersIn/1000),allowed:s.rechargeLimit/1000};
        reports.push(status);
        if(hits||s.damage.engine||!(s.fuel>0)||!(v>100&&v<415)||s.ersIn>s.rechargeLimit+.01||
          sectors.length!==3||!sectors.every(t=>t>0))diagnostics.push(status);
      };
      const times=Array.from(coachLaps(track,car,info=>diagnostics.push(info),{qualifying,onLap}),({lap})=>lap.ms);
      console.log(qualifying?'REFERENCE':'PRACTICE',id,model,JSON.stringify(times),JSON.stringify(diagnostics),JSON.stringify(reports));
      if(diagnostics.length||times.length!==2||!times.every(v=>Number.isInteger(v)&&v>30000&&v<240000))
        failures.push(id+'/'+model+(qualifying?'/Q':'/FP'));
    }
  }
}
assert.deepEqual(failures,[]);
