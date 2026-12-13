// Exercise the browser module graph on the published site.
import { chromium } from 'playwright';
import { openSite } from './live.mjs';
import assert from 'node:assert/strict';
const { FormulaCar } = await import('../src/index.js');

const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',headless:true});
try {
  const page=await browser.newPage();
  await openSite(page);
  const result=await page.evaluate(async ()=>{
    const {FormulaCar,PhysicsClock,GamepadDriver}=await import('./src/index.js');
    const car=new FormulaCar(), clock=new PhysicsClock(car), driver=new GamepadDriver();
    const pad = {id:'test',index:0,connected:true,mapping:'standard',axes:[0],
      buttons:Array.from({length:8},(_,i)=>({value:i===7?1:0}))};
    const source={getGamepads:()=>[pad]};
    for(let frame=0;frame<300;frame++) clock.advance(1/60,driver.poll(0,source));
    const initialSpeed=car.state.speed;
    pad.axes[0]=-.34;
    pad.buttons[7].value=0;
    pad.buttons[6].value=.87;
    for(let frame=0;frame<24;frame++) clock.advance(1/60,driver.poll(0,source));
    return {initialSpeed,tick:car.state.tick, speed:car.state.speed, heading:car.state.heading,
      gamepadAPI:typeof navigator.getGamepads==='function'};
  });
  const node=new FormulaCar();
  for(let i=0; i<1200; i++) node.step({throttle:1});
  assert.ok(Math.abs(node.state.speed-result.initialSpeed)<1e-6);
  assert.equal(result.tick,1296);
  assert.ok(result.gamepadAPI && result.heading>0 && result.speed < result.initialSpeed);
  console.log('正式站物理内核及模拟手柄测试通过。',result);
} finally { await browser.close(); }
