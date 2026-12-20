import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import {garage} from '../src/garage.js';
import {carLayout} from '../src/car-layout.js';
import {validateBytes} from 'gltf-validator';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';
import assert from 'node:assert/strict';

// These are frames of the deployed, interactive showroom. An image sheet
// is evidence for a human comparison, not a claim of photographic accuracy.
const dir=join(process.env.RUNNER_TEMP,'chassis');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const n=Number(process.argv[2])-1;
assert.ok(Number.isInteger(n)&&n>=0&&n<4);
async function inspect(vehicle){
  const id=vehicle.model,errors=[];
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.on('pageerror',err=>errors.push(err.message));
  page.on('response',r=>{if(r.status()>=400)console.log('HTTP',r.status(),r.url())});
  await openSite(page,'&car='+id+'#showroom');
  await page.waitForSelector('#studio canvas[data-chassis="'+id+'"]',{timeout:60000});
  await page.waitForSelector('#loading',{state:'detached',timeout:60000});
  const sheets=[];
  // Layout in pairs. Crop only header, footer and surrounding empty space.
  const bounds=[
    [0,0,151,1440,624,0,0,660],
    [5,0,138,1440,624,660,0,660],
    [1,24,270,1392,355,0,286,1320],
    [4,24,203,1392,494,0,623,1320],
    [2,310,209,820,486,0,1091,660],
    [3,310,209,820,486,660,1091,660],
    [6,262,135,916,630,203,1482,916]
  ];
  const hashes=new Set();
  for(const [v,left,top,width,height,x,y,w] of bounds){
    const selector='[data-view="'+v+'"]';
    await page.click(selector);
    assert.equal(await page.getAttribute(selector,'aria-pressed'),'true');
    assert.equal(await page.getAttribute('#turn','aria-pressed'),'false');
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    });
    const raw=await page.screenshot({animations:'disabled'});
    await writeFile(join(dir,id+'-'+v+'.jpg'),await sharp(raw).jpeg({quality:96,chromaSubsampling:'4:4:4'}).toBuffer());
    const input=await sharp(raw).extract({left,top,width,height}).resize(w).toBuffer();
    const stats=await sharp(input).stats();
    const sd=stats.channels[0].stdev;
    assert.ok(sd>18,id+' empty render '+v);
    hashes.add(sd);
    sheets.push({input,left:x,top:y});
  }
  assert.equal(hashes.size,bounds.length);
  const sheet=await sharp({create:{width:1320,height:2112,channels:3,background:'#d5d8db'}})
    .composite(sheets).jpeg({quality:89,chromaSubsampling:'4:4:4'}).toBuffer();
  await writeFile(join(dir,id+'.jpg'),sheet);
  console.log('CHASSIS',id,sheet.toString('base64'));

  // Check the exported production model as an independent consumer. Validate
  // every skin and UV buffer, articulated wheel location and expected era.
  const [download]=await Promise.all([page.waitForEvent('download',{timeout:90000}),page.click('#export')]);
  const data=await readFile(await download.path());
  const gltf=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
  const layout=carLayout(vehicle);
  const names=gltf.nodes.map(o=>o.name);
  const report=await validateBytes(new Uint8Array(data),{maxIssues:500});
  console.log('EXPORT',id,data.length,report.info?.totalTriangleCount,report.issues.numErrors,report.issues.numWarnings);
  if(report.issues.numErrors)console.log(report.issues.messages.slice(0,12));
  assert.equal(report.issues.numErrors,0,id);
  assert.equal(names.includes('Halo centre pillar'),layout.modern);
  assert.equal(names.includes('Front flap'),layout.active);
  for(const axle of layout.axles)for(const side of ['left','right']){
    const pivot=gltf.nodes.find(node=>node.name===(axle.front?'Front ':'Rear ')+side);
    const [x,y,z]=pivot.translation??pivot.matrix.slice(12,15);
    assert.ok(Math.abs(x-axle.x)<.0001 && Math.abs(y-axle.radius)<.0001 &&
      Math.abs(Math.abs(z)-axle.centre)<.0001,id+' pivot '+pivot.name);
  }
  assert.deepEqual(errors,[]);
  await page.close();
}
try{
  const failures=[];
  for(const vehicle of garage.filter((_,i)=>i%4===n)){
    try{await inspect(vehicle);}
    catch(e){console.error(vehicle.name,e);failures.push(vehicle.name);}
  }
  assert.deepEqual(failures,[]);
}finally{await browser.close()}
