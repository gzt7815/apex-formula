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
      let before=null,velocity=0,copies=0;
      window.copies=0;
      const pixels=gl=>{
        const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
        const bytes=new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        return bytes;
      };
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
        if(before&&this.canvas.parentElement?.id==='road'){
          const w=this.drawingBufferWidth,h=this.drawingBufferHeight;
          const after=pixels(this);
          const result={left:0,right:0,centre:0,velocity,w,h,copies};
          for(let i=0;i<after.length;i+=4){
            const diff=Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2]);
            const x=(i/4%w+.5)/w;
            if(x>=.33&&x<.67){
              if(diff)result.centre++;
            }else if(diff>8)result[x<.5?'left':'right']++;
          }
          function snapshot(data){
            const canvas=document.createElement('canvas');
            canvas.width=w;canvas.height=h;
            const ctx=canvas.getContext('2d');
            const image=ctx.createImageData(w,h);
            for(let y=0;y<h;y++)image.data.set(data.subarray(y*w*4,(y+1)*w*4),(h-1-y)*w*4);
            ctx.putImageData(image,0,0);
            return canvas.toDataURL('image/jpeg',.94).split(',')[1];
          }
          window.proof={result,before:snapshot(before),after:snapshot(after)};
          before=null;
        }
        if(this.canvas.parentElement?.id==='road')copies=0;
        return flush.apply(this,args);
      };
    });
    await openSite(page,'&track=monza&mute=1');
    await page.click('#settings-open');await page.click('[data-pref=display]');
    assert.equal(await page.textContent('#motion-pref b'),'标准');
    await page.click('#quality');
    assert.equal(await page.textContent('#quality b'),'原生');
    if(camera==='cockpit'){
      await page.click('#camera-pref');await page.click('#camera-pref');
    }
    await page.click('#preferences-back');await page.click('#launch');
    await page.waitForSelector('#hud',{timeout:60000});
    assert.equal(await page.getAttribute('#road','data-motion'),'standard');
    assert.equal(await page.getAttribute('#road','data-camera'),camera);
    assert.equal(await page.evaluate(()=>window.copies),0);
    await page.keyboard.down('w');
    try{
      await page.waitForFunction(()=>!!window.proof,null,{timeout:45000,polling:200});
    }catch(error){
      console.error('Motion capture',await page.evaluate(()=>[window.copies,document.querySelector('#hud').innerText]));
      throw error;
    }finally{await page.keyboard.up('w');}
    const {result,before,after}=await page.evaluate(()=>window.proof);
    await writeFile(join(dir,camera+'-before.jpg'),Buffer.from(before,'base64'));
    await writeFile(join(dir,camera+'-after.jpg'),Buffer.from(after,'base64'));
    console.log('MOTION centre pixels altered, visible changes on left and right',camera,result);
    assert.equal(result.copies,1);
    assert.equal(result.centre,0);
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
  await reduced.click('#preferences-back');await reduced.click('#launch');
  await reduced.waitForSelector('#hud',{timeout:60000});
  assert.equal(await reduced.getAttribute('#road','data-motion'),'off');
}finally{await browser.close();}
