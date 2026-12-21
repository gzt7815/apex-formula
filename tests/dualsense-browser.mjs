import assert from 'node:assert/strict';

// Real menu and game, simulated I/O only. No physical device or WebHID
// permission is needed by the published Pages suite.
export async function exerciseDualSense(browser,openSite){
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.addInitScript(()=>{
      const trace=window.ds={writes:[],basic:0,requests:0,rt:0,lt:0,refuse:true};
      const pad={index:0,id:'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
        connected:true,mapping:'standard',axes:[0,0,0,0],
        vibrationActuator:{async playEffect(){trace.basic++;return 'complete';},reset(){}}};
      Object.defineProperty(navigator,'getGamepads',{value:()=>[{
        ...pad,buttons:Array.from({length:17},(_,i)=>({value:i===6?trace.lt:i===7?trace.rt:0}))
      }]});
      const hid=new EventTarget();
      hid.requestDevice=async()=>{
        trace.requests++;
        if(trace.refuse)throw new DOMException('no','NotAllowedError');
        const bt=trace.bluetooth,offset=bt?2:0;
        return [{vendorId:0x054c,productId:0x0ce6,collections:[{usagePage:1,usage:5,
          outputReports:[{reportId:bt?49:2,items:[{reportSize:8,reportCount:bt?77:47}]}]}],
          async open(){this.opened=true;},async close(){this.opened=false;},
          async sendReport(id,data){
            trace.writes.push([id,...[2,3,10,21].map(i=>data[offset+i])]);
          }
        }];
      };
      Object.defineProperty(navigator,'hid',{value:hid});
    });
    await openSite(page,'&mute=1');
    await page.click('#settings-open');await page.click('#controls-tab');
    const connect=page.locator('#dualsense-connect');
    const last=()=>page.evaluate(()=>window.ds.writes.at(-1));
    const off=[2,0,0,5,5];
    await page.waitForSelector('#dualsense-connect:enabled');
    assert.equal(await page.textContent('#pad-preview .ctrl-lt b'),'L2');
    assert.equal(await page.textContent('#pad-preview .ctrl-rt b'),'R2');
    assert.equal(await page.evaluate(()=>ds.requests),0);
    await connect.click();
    await page.waitForFunction(()=>document.querySelector('#dualsense-state').innerText.includes('未获授权'));
    await page.click('#rumble-test');
    assert.equal(await page.evaluate(()=>ds.basic),1);
    await page.evaluate(()=>{ds.refuse=false;});
    await connect.click();
    await page.waitForSelector('#dualsense-controls');
    assert.deepEqual(await last(),off);
    assert.equal(await page.locator('#pad-preview .zones>i').count(),10);
    await page.evaluate(()=>{ds.lt=.28;ds.rt=.84;});
    await page.waitForFunction(()=>document.querySelectorAll('#pad-preview .zones .pressed').length===2);
    await page.evaluate(()=>{ds.lt=ds.rt=0;});
    await page.click('#test-brake');
    assert.deepEqual(await last(),[2,0,0,5,33]);
    await page.click('#test-throttle');
    assert.deepEqual(await last(),[2,0,0,33,5]);
    await page.click('#rumble-test');
    assert.deepEqual(await last(),[2,154,184,5,5]);
    await page.waitForFunction(()=>ds.writes.at(-1)[1]===0);
    assert.deepEqual(await last(),off);
    await page.click('#rumble');await page.click('#rumble');
    assert.equal(await page.textContent('#rumble b'),'0%');
    await page.click('#test-brake');
    assert.deepEqual(await last(),[2,0,0,5,33]);
    await page.click('#preferences-back');
    assert.deepEqual(await last(),off);
    await page.click('#drive-open');await page.click('#launch');
    await page.waitForSelector('#hud',{timeout:60000});
    await page.evaluate(()=>{ds.rt=.65;});
    await page.waitForFunction(()=>ds.writes.at(-1)[3]!==5&&Number(document.querySelector('#speed').textContent)>10);
    const driving=await last();
    assert.deepEqual(driving.slice(0,3),[2,0,0]);
    assert.equal(driving[4],0x21);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#menu');
    assert.deepEqual(await last(),off);
    await page.evaluate(()=>{ds.rt=0;});
    await page.click('#backHome');await page.click('#settings-open');await page.click('#controls-tab');
    await page.waitForSelector('#dualsense-controls');
    assert.equal(await page.textContent('#rumble b'),'0%');
    await connect.click();
    assert.equal(await page.isVisible('#dualsense-controls'),false);
    await page.evaluate(()=>{ds.bluetooth=true;});
    await connect.click();
    await page.waitForSelector('#dualsense-controls');
    assert.match(await page.textContent('#dualsense-state'),/蓝牙/);
    await page.click('#test-throttle');
    assert.deepEqual(await last(),[49,0,0,33,5]);
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    assert.deepEqual(await last(),[49,0,0,5,5]);
    await page.click('#test-brake');
    await page.waitForFunction(()=>ds.writes.at(-1)[4]===5);
    await page.click('#brake-force');await page.click('#brake-force');
    assert.equal(await page.isDisabled('#test-brake'),true);
    assert.equal(await page.isDisabled('#test-throttle'),false);
    await page.waitForFunction(()=>[...document.querySelectorAll('#pad-preview .zones>i>i:first-child')]
      .every(b=>b.style.height==='0%'));
    await page.click('#test-throttle');
    await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
    assert.deepEqual(await last(),[49,0,0,5,5]);
    await page.waitForSelector('#dualsense-controls',{state:'hidden'});
    assert.equal(await page.evaluate(()=>ds.basic),1);
    assert.deepEqual(errors,[]);
    console.log('DualSense · denied permission, test outputs, independent gains, driving, pause and garage handover');
  }finally{await page.close();}
}
