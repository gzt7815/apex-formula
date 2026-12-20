import assert from 'node:assert/strict';
import {openSite} from './live.mjs';

// Observe the WebGL work submitted by the published game. No alternate
// renderer, replacement assets or timing thresholds on a software GPU.
async function measure(browser,quality){
  const page=await browser.newPage({viewport:{width:1120,height:660}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/WebGL|Shader|THREE/.test(m.text()))errors.push(m.text());});
  try{
    await page.addInitScript(quality=>{
      localStorage.setItem('apex.driver',JSON.stringify({quality,camera:0,motion:'standard'}));
      const proto=WebGL2RenderingContext.prototype,frames=[];
      let total=0,grid=0,trimmed=0,half=false,light=false,mirror=0,lcd=0;
      const ctx=CanvasRenderingContext2D.prototype,fill=ctx.fillText;
      ctx.fillText=function(value,...args){
        if(value==='KM/H'&&this.canvas.width*9===this.canvas.height*16)lcd=this.canvas.width;
        return fill.call(this,value,...args);
      };
      const observe=(name,fn)=>{
        const original=proto[name];
        proto[name]=function(...args){
          if(this.canvas.parentNode?.id==='road')fn(this,args);
          return original.apply(this,args);
        };
      };
      observe('vertexAttribPointer',(gl,[,size,type,normalized])=>{
        if(size===3&&type===gl.HALF_FLOAT)half=true;
        if(size===2&&type===gl.UNSIGNED_SHORT&&normalized)light=true;
      });
      observe('viewport',(_, [,,w,h])=>{if(w===7*h&&h>0)mirror=w;});
      observe('drawElements',(gl,[mode,n,,offset])=>{
        if(mode===gl.TRIANGLES){total+=n/3;if(offset>0)trimmed++;}
      });
      observe('drawArrays',(gl,[mode,,n])=>{if(mode===gl.TRIANGLES)total+=n/3;});
      observe('drawElementsInstanced',(gl,[mode,n,,,count])=>{
        if(mode===gl.TRIANGLES){grid+=n/3*count;total+=n/3*count;}
      });
      observe('fenceSync',()=>{
        if(total)frames.push({total,grid,trimmed,half,light,mirror,lcd});
        total=grid=trimmed=0;
      });
      window.budgetFrames=frames;
    },quality);
    await openSite(page,'&race=1&track=bahrain&size=12&grid=mid&compound=medium&mute=1');
    await page.click('#race-launch');
    await page.waitForSelector('#hud:not([hidden]) #race-overlay[data-phase=grid]',{timeout:65000});
    const data=await page.locator('#road').evaluate(el=>{
      const canvas=el.querySelector('canvas'),gl=canvas.getContext('webgl2');
      return {...window.budgetFrames.at(-1),w:canvas.width,h:canvas.height,
        mode:el.dataset.quality,aa:gl.getContextAttributes().antialias,
        size:+el.dataset.gridModels,bodyFaces:+el.dataset.gridTriangles,levels:el.dataset.gridDetail.split('/').map(Number)};
    });
    assert.equal(data.mode,quality);
    assert.equal(data.size,11);
    assert.ok(data.half&&data.light);
    assert.ok(data.grid>0&&data.total>data.grid);
    assert.ok(data.levels.reduce((a,b)=>a+b,0)>0);
    await page.keyboard.press('c');
    await page.keyboard.press('c');
    await page.waitForSelector('#hud[data-camera=cockpit]');
    await page.waitForFunction(()=>window.budgetFrames.at(-1)?.mirror>0,null,{timeout:35000});
    const rear=await page.evaluate(()=>window.budgetFrames.at(-1));
    assert.equal(rear.mirror,quality==='fast'?560:896);
    assert.equal(rear.lcd,quality==='fast'?320:512);
    assert.equal(await page.textContent('#time'),'00:00.000');
    assert.deepEqual(errors,[]);
    console.log('GRID BUDGET',JSON.stringify({chase:data,cockpit:rear}));
    return data;
  }finally{await page.close();}
}
export async function compareGrid(browser){
  const normal=await measure(browser,'auto'),fast=await measure(browser,'fast');
  assert.equal(fast.aa,false);
  assert.ok(fast.w*fast.h<normal.w*normal.h);
  assert.ok(fast.levels.reduce((a,b)=>a+b,0)<fast.size,'Reject the cars behind the chase camera');
  assert.ok(fast.bodyFaces>45000&&fast.bodyFaces<normal.bodyFaces,'Reduce the actual close rival mesh, keeping a complete car');
  assert.ok(fast.grid<normal.grid*.7,'Reduce instanced grid triangles by at least 30%');
  assert.ok(fast.total<normal.total);
  assert.ok(fast.trimmed>normal.trimmed,'Draw indexed course windows in the published smooth preset');
  assert.ok(fast.total-fast.grid<normal.total-normal.grid,'Reduce the player and other non-instanced geometry too');
}
