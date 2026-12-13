import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
const errors=[];
async function trainingPage({fallback=false,mobile=false}={}){
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1000,height:690},hasTouch:mobile});
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(({fallback})=>{
    if(fallback){
      const base=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type==='webgl2'||type==='webgl'?null:base.call(this,type,...args);
      };
    }
    let selected=false,throttle=0;
    window.trainingGas=value=>{selected=true;throttle=value;};
    Object.defineProperty(navigator,'getGamepads',{value:()=>selected?[{
      index:0,id:'Xbox Standard',mapping:'standard',connected:true,axes:[0,0],
      buttons:Array.from({length:17},(_,i)=>({value:i===7?throttle:0,pressed:i===7&&throttle>.5}))
    }]:[]});
  },{fallback});
  await openSite(p);
  await p.waitForSelector('#home');
  await p.locator('#academy-open').click();
  await p.waitForSelector('#academy-portal');
  return p;
}
async function choose(p,id,group='solo'){
  if(group==='race')await p.locator('[data-group="race"]').click();
  await p.locator('[data-challenge="'+id+'"]').click();
  await p.locator('#academy-launch').click();
  await p.waitForSelector('#academy-coach',{timeout:60000});
}
async function finishFollow(phone){
  await phone.evaluate(()=>window.trainingGas(.18));
  for(let i=0;i<75 && !await phone.locator('#academy-result').isVisible();i++){
    await phone.evaluate(()=>{
      const speed=Number(document.querySelector('#speed').textContent);
      window.trainingGas(speed>121?.06:speed<117?.32:.18);
    });
    await new Promise(r=>setTimeout(r,130));
  }
  await phone.waitForSelector('#academy-result',{timeout:4500});
  assert.match(await phone.textContent('#academy-result-title'),/练习通过/);
}
try {
  const p=await trainingPage();
  assert.equal(await p.locator('#academy-lessons button').count(),5);
  await choose(p,'upshift');
  assert.match(await p.textContent('#academy-screen-title'),/加速升挡/);
  assert.equal(await p.textContent('#shiftMode'),'手动');
  assert.ok(Number(await p.textContent('#speed'))>100);
  await p.keyboard.down('w');
  try {
    for (const gear of ['3','4']) {
      await p.waitForFunction(()=>Number(document.querySelector('#rpm').textContent)>11600,{},{timeout:9000});
      await p.keyboard.press('e');
      await p.waitForFunction(g=>document.querySelector('#gear').textContent===g,gear,{timeout:4000});
    }
  } finally {await p.keyboard.up('w');}
  await p.waitForFunction(()=>document.querySelector('#academy-metric').textContent.includes('2 / 2'));
  await p.keyboard.press('Escape');await p.locator('#backHome').click();
  await p.waitForSelector('#academy-portal');
  await p.close();
  const phone=await trainingPage({fallback:true,mobile:true});
  await phone.locator('#cars button').nth(1).click();
  const paint=await phone.textContent('#modelName');
  await choose(phone,'follow','race');
  assert.equal(await phone.getAttribute('#road','data-renderer'),'plan');
  assert.equal(await phone.getAttribute('#road','data-rivals'),'2');
  assert.match(await phone.textContent('#academy-screen-title'),/稳定跟车/);
  await finishFollow(phone);
  await phone.locator('#academy-retry').click();
  await phone.evaluate(()=>window.trainingGas(0));
  await phone.waitForSelector('#academy-coach');
  assert.match(await phone.textContent('#academy-screen-stage'),/准备/);
  await phone.waitForFunction(()=>document.querySelector('#academy-metric').textContent.includes('开始'));
  await finishFollow(phone);
  assert.match(await phone.textContent('#academy-next'),/下一关.*尾流/);
  await phone.locator('#academy-next').click();
  await phone.waitForSelector('#academy-coach',{timeout:60000});
  assert.match(await phone.textContent('#academy-screen-title'),/吸尾流/);
  assert.equal(await phone.locator('#home').count(),0);
  assert.ok((await phone.textContent('#details')).includes(paint));
  assert.equal(new URL(phone.url()).searchParams.has('drive'),false);
  await phone.keyboard.press('Escape');
  await phone.locator('#backHome').click();
  await phone.waitForSelector('#academy-portal');
  assert.match(await phone.textContent('#academy-group-note'),/已通过 1 \/ 4/);
  assert.equal(await phone.locator('[data-challenge="draft"]').getAttribute('aria-pressed'),'true');
  assert.equal(await phone.textContent('#modelName'),paint);
  await phone.close();

  const t=await trainingPage();
  await choose(t,'draft','race');
  assert.equal(await t.getAttribute('#road','data-renderer'),'3d');
  assert.equal(await t.getAttribute('#road','data-rivals'),'2');
  await t.close();
  const race=await trainingPage({fallback:true});
  await choose(race,'race','race');
  assert.equal(await race.getAttribute('#road','data-rivals'),'3');
  assert.match(await race.textContent('#track'),/红牛环/);
  await race.keyboard.down('w');
  try {await race.waitForFunction(()=>document.querySelector('#academy-metric').textContent.includes('P4 / 4'));}
  finally {await race.keyboard.up('w');}
  await race.close();
  for (const [id,name] of [['silverstone','银石'],['spa','斯帕'],['interlagos','英特拉格斯']]){
    const course=await browser.newPage({viewport:{width:1024,height:700}});
    course.on('pageerror',e=>errors.push(e.message));
    await openSite(course);
    await course.locator('[data-track="'+id+'"]').click();
    await course.locator('#launch').click();
    await course.waitForSelector('#hud',{timeout:60000});
    assert.equal(await course.getAttribute('#road','data-renderer'),'3d',name+' 三维场景');
    assert.ok((await course.textContent('#track')).includes(name));
    await course.keyboard.down('w');
    try {
      await course.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>25,{},{timeout:10000});
    } finally {await course.keyboard.up('w');}
    console.log('Official WebGL circuit smoke:',id,name);
    await course.close();
  }
  assert.deepEqual(errors,[]);
  console.log('正式站驾驶学院：滚动升挡 ×2、390px 跟车通关、重试及保留赛车直达尾流关、三维练习车、四车竞速起跑通过');
} finally {await browser.close();}
