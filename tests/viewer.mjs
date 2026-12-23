import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import {mkdir,readFile} from 'node:fs/promises';
import {validateBytes} from 'gltf-validator';
import assert from 'node:assert/strict';
const dir='.checks';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL || 'chrome',args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on('console',m=>{if(['error','warning'].includes(m.type())){console.log(m.text().slice(0,700));if(m.type()==='error')errors.push(m.text())}});
  page.on('pageerror',e=>{errors.push(e.message);console.log(e)});
  await openSite(page,'#showroom');
  await page.waitForSelector('#loading',{state:'detached',timeout:60000});
  await page.waitForSelector('#studio canvas',{state:'visible'});
  async function shot(name){
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    await page.screenshot({path:dir+'/'+name+'.png',animations:'disabled'});
  }
  assert.deepEqual(await page.locator('#studio canvas').evaluate(c=>[c.width,c.height]),[2880,1800]);
  assert.equal(await page.getAttribute('#turn','aria-pressed'),'false');
  assert.equal(await page.locator('body.dark').count(),1);
  await shot('main');
  // Exercise the real download. Validate the embedded textures, geometry and
  // measured pivot positions from the exported model, not a local source copy.
  const [download]=await Promise.all([
    page.waitForEvent('download',{timeout:60000}),page.click('#export')
  ]);
  assert.equal(download.suggestedFilename(),'GZone-Track-SF26-27.glb');
  const glb=await readFile(await download.path());
  const report=await validateBytes(new Uint8Array(glb),{maxIssues:1000});
  console.log('GLB:',glb.length,'bytes',report.info?.totalTriangleCount,'triangles');
  if(report.issues.numErrors) console.log(report.issues.messages.slice(0,8));
  assert.equal(report.issues.numErrors,0);
  const manifest=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
  assert.ok(manifest.images.length>=5 && manifest.images.every(image=>image.bufferView!==undefined));
  function center(name) {
    const node=manifest.nodes.find(n=>n.name===name);
    assert.ok(node, 'Missing wheel pivot '+name);
    // glTF allows both decomposed TRS and a column-major transform matrix.
    const position=node.translation ?? node.matrix?.slice(12,15);
    assert.ok(position?.length===3 && position.every(Number.isFinite), 'Missing position '+name);
    console.log(name,'pivot (m)',position);
    return position;
  }
  for(const side of ['left','right']){
    const front=center('Front '+side),rear=center('Rear '+side);
    assert.ok(Math.abs(front[0]-rear[0]-3.40)<.001);
    assert.ok(Math.abs(front[1]-.3525)<.001 && Math.abs(rear[1]-.355)<.001);
    // Check the outside of the inflated casings at both axles. The tread
    // widths alone put both wheel centres too far outboard.
    const sign=side==='left'?-1:1;
    assert.ok(Math.abs(sign*front[2]+.170-.950)<.001);
    assert.ok(Math.abs(sign*rear[2]+.215-.950)<.001);
  }
  for(const i of [1,4,2,3]){
    await page.click('[data-view="'+i+'"]');
    assert.equal(await page.getAttribute('[data-view="'+i+'"]','aria-pressed'),'true');
    await shot('view'+i);
  }
  await page.click('#reset');
  await page.click('#light');
  assert.equal(await page.locator('body.dark').count(),0);
  await shot('light');
  await page.click('#turn');
  assert.equal(await page.getAttribute('#turn','aria-pressed'),'true');
  await page.mouse.move(650,420);await page.mouse.down();await page.mouse.move(780,460,{steps:2});await page.mouse.up();
  assert.equal(await page.getAttribute('#turn','aria-pressed'),'false');
  await page.mouse.wheel(0,-240);
  await shot('orbit');
  await page.click('#light');await page.click('#reset');
  await page.setViewportSize({width:390,height:844});
  await shot('phone');
  assert.deepEqual(errors,[]);
  console.log('正式站赛车展厅测试通过。');
}finally{await browser.close()}
