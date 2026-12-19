import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {openSite} from './live.mjs';

const dir=join(process.env.RUNNER_TEMP,'motion');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']});
try{
  for(const camera of ['chase','cockpit']){
    const page=await browser.newPage({viewport:{width:960,height:600},reducedMotion:'no-preference'});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e);});
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
    await page.addInitScript(()=>{
      const proto=WebGL2RenderingContext.prototype;
      const copy=proto.copyTexSubImage2D,flush=proto.flush;
      let before=null,velocity=0,copies=0,fov=0,turn=0,exposure=0,wire=0,tyre=Infinity;
      window.copies=0;
      window.lensRange=[180,0];
      // Measure the nearest wheel in camera space as well as the lens.
      // Changing the mount alone can still produce a zoom with fixed FOV.
      const uniforms=new WeakMap(),wheels=new WeakSet();
      const lookup=proto.getUniformLocation,scalar=proto.uniform1f,vector=proto.uniform3f;
      proto.getUniformLocation=function(program,name){
        const loc=lookup.call(this,program,name);
        if(name==='contact')wheels.add(program);
        if(loc)uniforms.set(loc,{name,program});
        return loc;
      };
      proto.uniform1f=function(loc,value){
        const name=uniforms.get(loc)?.name;
        if(name==='turn')turn=value;
        if(name==='exposure')exposure=value;
        return scalar.call(this,loc,value);
      };
      proto.uniform3f=function(loc,x,y,z){
        if(uniforms.get(loc)?.name==='wireSweep')wire=z;
        return vector.call(this,loc,x,y,z);
      };
      // Read the actual projection sent to the main camera. Ignore the
      // rear panorama (7:1), shadow/overlay transforms and the studio.
      const matrix=proto.uniformMatrix4fv;
      proto.uniformMatrix4fv=function(location,transpose,data,...rest){
        const item=uniforms.get(location);
        if(item?.name==='modelViewMatrix'&&wheels.has(item.program)){
          tyre=Math.min(tyre,Math.hypot(data[12],data[13],data[14]));
        }
        if(this.canvas.parentElement?.id==='road'&&data[11]===-1&&data[15]===0&&
          Math.abs(data[5]/data[0]-this.drawingBufferWidth/this.drawingBufferHeight)<.001){
          fov=360/Math.PI*Math.atan(1/data[5]);
        }
        return matrix.call(this,location,transpose,data,...rest);
      };
      const pixels=gl=>{
        const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
        const bytes=new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        return bytes;
      };
      function snapshot(gl,data){
        const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
        const canvas=document.createElement('canvas');
        canvas.width=w;canvas.height=h;
        const ctx=canvas.getContext('2d');
        const image=ctx.createImageData(w,h);
        for(let y=0;y<h;y++)image.data.set(data.subarray(y*w*4,(y+1)*w*4),(h-1-y)*w*4);
        ctx.putImageData(image,0,0);
        return canvas.toDataURL('image/jpeg',.94).split(',')[1];
      }
      // Capture the same completed main image on either side of the filter.
      // All readbacks stay in CI. The released client never reads pixels.
      proto.copyTexSubImage2D=function(...args){
        if(this.canvas.parentElement?.id==='road'){
          window.copies++;
          copies++;
          const speed=Number(document.getElementById('speed').textContent);
          if(!before&&!window.proof&&speed>=195){
            velocity=speed;
            before=pixels(this);
          }
        }
        return copy.apply(this,args);
      };
      proto.flush=function(...args){
        if(this.canvas.parentElement?.id!=='road')return flush.apply(this,args);
        const speed=Number(document.getElementById('speed').textContent);
        const brake=Number(document.getElementById('brake').style.transform.match(/scaleX\(([^)]+)\)/)?.[1]);
        if(fov>0){
          window.lensRange[0]=Math.min(window.lensRange[0],fov);
          window.lensRange[1]=Math.max(window.lensRange[1],fov);
        }
        if(!window.gridFrame&&speed===0&&fov>0){
          window.gridFrame={fov,tyre,wire,jpg:snapshot(this,pixels(this))};
        }
        if(speed>=125&&speed<175&&copies)window.mid={speed,exposure};
        if(window.proof&&window.collectTurn&&!window.bendFrame&&turn<-.06&&copies){
          window.bendFrame={fov,speed,turn,tyre,jpg:snapshot(this,pixels(this))};
        }
        if(window.proof&&!window.brakingFrame&&brake>=.65&&!copies){
          window.brakingFrame={fov,speed,brake,tyre,wire,jpg:snapshot(this,pixels(this))};
        }
        if(before){
          const w=this.drawingBufferWidth,h=this.drawingBufferHeight;
          const after=pixels(this);
          const result={left:0,right:0,centre:0,energy:0,streaks:0,velocity,w,h,copies,fov,tyre,exposure,wire};
          for(let i=0;i<after.length;i+=4){
            const diff=Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2]);
            const x=(i/4%w+.5)/w;
            if(x>=.33&&x<.67){
              if(diff)result.centre++;
            }else if(diff>8){
              result[x<.5?'left':'right']++;
              result.energy+=diff;
              if(diff>50)result.streaks++;
            }
          }
          window.proof={result,before:snapshot(this,before),after:snapshot(this,after)};
          before=null;
        }
        copies=0;tyre=Infinity;
        return flush.apply(this,args);
      };
    });
    await openSite(page,'&track=monza&mute=1');
    await page.click('#settings-open');await page.click('[data-pref=display]');
    assert.equal(await page.textContent('#motion-pref b'),'标准');
    assert.match(await page.textContent('#chase-pref'),/不变焦/);
    await page.click('#quality');
    assert.equal(await page.textContent('#quality b'),'原生');
    if(camera==='cockpit'){
      await page.click('#camera-pref');await page.click('#camera-pref');
    }
    await page.click('#preferences-back');await page.click('#launch');
    await page.waitForSelector('#hud',{timeout:60000});
    assert.equal(await page.getAttribute('#road','data-motion'),'standard');
    assert.equal(await page.getAttribute('#road','data-camera'),camera);
    await page.waitForFunction(()=>!!window.gridFrame);
    assert.equal(await page.evaluate(()=>window.copies),0);
    await page.keyboard.down('w');
    try{
      await page.waitForFunction(()=>!!window.proof,null,{timeout:45000,polling:200});
    }catch(error){
      console.error('Motion capture',await page.evaluate(()=>[window.copies,document.querySelector('#hud').innerText]));
      throw error;
    }finally{await page.keyboard.up('w');}
    if(camera==='chase'){
      await page.evaluate(()=>{window.collectTurn=true;});
      await page.keyboard.down('d');
      try{await page.waitForFunction(()=>!!window.bendFrame,null,{timeout:15000,polling:30});}
      finally{await page.keyboard.up('d');}
    }
    await page.keyboard.down('s');
    try{await page.waitForFunction(()=>!!window.brakingFrame,null,{timeout:18000});}
    finally{await page.keyboard.up('s');}
    const {result,before,after}=await page.evaluate(()=>window.proof);
    const [start,braking,bend,range,mid]=await page.evaluate(()=>
      [window.gridFrame,window.brakingFrame,window.bendFrame,window.lensRange,window.mid]);
    await writeFile(join(dir,camera+'-grid.jpg'),Buffer.from(start.jpg,'base64'));
    await writeFile(join(dir,camera+'-braking.jpg'),Buffer.from(braking.jpg,'base64'));
    await writeFile(join(dir,camera+'-before.jpg'),Buffer.from(before,'base64'));
    await writeFile(join(dir,camera+'-after.jpg'),Buffer.from(after,'base64'));
    if(bend)await writeFile(join(dir,camera+'-turn.jpg'),Buffer.from(bend.jpg,'base64'));
    console.log('MOTION centre pixels altered, visible changes on left and right',camera,result);
    console.log('LENS',camera,'FOV grid / speed / braking',start.fov,result.fov,braking.fov,'brake',braking.brake,'at',braking.speed);
    console.log('LENS range',camera,range,'speed and exposure',mid,result.velocity,result.exposure);
    assert.ok(range[0]>0&&range[1]-range[0]<.001);
    assert.ok(mid?.exposure>0&&mid.exposure<result.exposure);
    assert.equal(start.wire,0);
    assert.ok(result.wire>0&&result.wire<=18);
    assert.equal(braking.wire,0);
    if(camera==='chase'){
      console.log('LENS right turn',bend.fov,bend.speed,bend.turn,'tyre distances',start.tyre,result.tyre,bend.tyre,braking.tyre);
      assert.ok(bend.turn<-.06&&Math.abs(bend.fov-start.fov)<.001);
      assert.ok(start.tyre>3&&start.tyre<5);
      for(const frame of [result,bend,braking])assert.ok(Math.abs(frame.tyre-start.tyre)<.1);
    }
    assert.equal(result.copies,1);
    assert.equal(result.centre,0);
    assert.ok(result.exposure>.086,'must exceed even the former top-speed angular shutter at 195 km/h');
    assert.ok(result.streaks>result.w*result.h*.002,'must affect high-contrast detail, not just subpixel noise');
    assert.ok(result.left>result.w*result.h*.006&&result.right>result.w*result.h*.006);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  const reduced=await browser.newPage({viewport:{width:720,height:450},reducedMotion:'reduce'});
  await openSite(reduced,'&mute=1');
  await reduced.click('#settings-open');
  await reduced.click('[data-pref=display]');
  await reduced.waitForSelector('#motion-pref');
  assert.equal(await reduced.textContent('#motion-pref b'),'关闭');
  await reduced.click('#motion-pref');
  assert.equal(await reduced.textContent('#motion-pref b'),'标准');
  await reduced.click('#motion-pref');
  assert.equal(await reduced.textContent('#motion-pref b'),'增强');
  await reduced.click('#motion-pref');
  assert.equal(await reduced.textContent('#motion-pref b'),'关闭');
  await reduced.click('#preferences-back');await reduced.click('#drive-open');await reduced.click('#launch');
  await reduced.waitForSelector('#hud',{timeout:60000});
  assert.equal(await reduced.getAttribute('#road','data-motion'),'off');
}finally{await browser.close();}
