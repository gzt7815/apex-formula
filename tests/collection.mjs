import {chromium} from 'playwright';
import {openSite} from './live.mjs';
import {garage} from '../src/cars/garage.js';
import {carLayout} from '../src/cars/car-layout.js';
import {validateBytes} from 'gltf-validator';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';
import {Matrix4,Quaternion,Vector3,Box3} from 'three';
import assert from 'node:assert/strict';

// These are frames of the deployed, interactive showroom. An image sheet
// is evidence for a human comparison, not a claim of photographic accuracy.
const dir=join(process.env.RUNNER_TEMP,'chassis');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const n=Number(process.argv[2])-1;
assert.ok(Number.isInteger(n)&&n>=0&&n<4);
// Measure real transformed vertices, independent of the GLB's declared
// min/max. Work in the unrotated car frame, not the active viewer camera.
function measureCar(data,gltf,layout){
  const start=28+data.readUInt32LE(12),p=new Vector3(),all=new Box3();
  const wheels=new Map(),outside=new Box3(),structure=new Box3();
  let vertices=0;
  function visit(i,parent,running,camera=false){
    const node=gltf.nodes[i],matrix=node.matrix?new Matrix4().fromArray(node.matrix):
      new Matrix4().compose(new Vector3(...(node.translation??[0,0,0])),
        new Quaternion(...(node.rotation??[0,0,0,1])),new Vector3(...(node.scale??[1,1,1])));
    matrix.premultiply(parent);
    camera||=node.name==='Onboard camera';
    if(/^(Front|Rear) (left|right)$/.test(node.name)){
      running=new Box3();
      wheels.set(node.name,running);
    }
    for(const part of gltf.meshes[node.mesh]?.primitives??[]){
      const a=gltf.accessors[part.attributes.POSITION],view=gltf.bufferViews[a.bufferView];
      assert.equal(a.componentType,5126);
      for(let j=0;j<a.count;j++){
        const at=start+(view.byteOffset??0)+(a.byteOffset??0)+j*(view.byteStride??12);
        p.set(data.readFloatLE(at),data.readFloatLE(at+4),data.readFloatLE(at+8)).applyMatrix4(matrix);
        all.expandByPoint(p);
        if(!camera)structure.expandByPoint(p);
        (running??outside).expandByPoint(p);
        vertices++;
      }
    }
    for(const j of node.children??[])visit(j,matrix,running,camera);
  }
  for(const i of gltf.scenes[gltf.scene??0].nodes)visit(i,new Matrix4(),null);
  const size=b=>b.getSize(new Vector3());
  const mm=b=>size(b).toArray().map(q=>Math.round(q*1000));
  const id=layout.id;
  const stats={vertices,mm:mm(all),structure:mm(structure),body:mm(outside),floor:Math.round(outside.min.y*1000),
    tyres:Array.from(wheels.values(),mm)};
  console.log('DIMENSIONS',id,JSON.stringify(stats));
  assert.equal(wheels.size,4);
  const total=size(all);
  assert.ok(total.x>4.15&&total.x<5.95&&total.z>1.73&&total.z<2.17&&total.y>.85&&total.y<1.26,id);
  assert.ok(Math.abs(all.max.z+all.min.z)<.009,id+' width symmetry');
  assert.ok(outside.min.y>=-.003,id+' underfloor');
  // Width includes all outer winglets and tyre shoulders. A centre-only
  // check passes even when the two footplates overhang equally.
  const width={apex:1900,sf25:2000,rb19:2000,rb9:1800,mp427:1800,bgp001:1800,f2004:1796,mp44:2134};
  assert.ok(total.z*1000<=width[id]+.25 && total.z*1000>=width[id]-4,id+' outer width');
  // The published 2004 and 2009 heights do not include the removable
  // broadcast camera and aerial. Log both boxes to make this explicit.
  const target={f2004:[4545,959],bgp001:[4700,950],mp44:[4394,940]}[id];
  if(target){
    const [length,height]=stats.structure;
    assert.ok(Math.abs(length-target[0])<=5,id+' overall length '+length);
    assert.ok(Math.abs(height-target[1])<=6,id+' structural height '+height);
  }
  for(const a of layout.axles){
    const name=a.front?'Front ':'Rear ';
    const left=wheels.get(name+'left'),right=wheels.get(name+'right');
    assert.ok(size(left).distanceTo(size(right))<.003,id+' rolling symmetry');
    assert.ok(Math.abs(left.min.y)<.007&&Math.abs(right.min.y)<.007,id+' contact');
    assert.ok(Math.abs(size(left).y-2*a.radius)<.009,id+' diameter');
    assert.ok(Math.abs(size(left).z-2*a.half)<.002,id+' width');
    const track=Math.abs(left.getCenter(new Vector3()).z-right.getCenter(new Vector3()).z);
    assert.ok(Math.abs(track-(a.front?layout.spec.frontTrack:layout.spec.rearTrack))<.002,id+' axle track');
    assert.ok(Math.abs(left.max.z+right.min.z)<.003,id+' centring');
  }
  // Axle spacing comes from the model coordinates, independently of
  // suspension, wings and left/right component names.
  const centre=key=>wheels.get(key).getCenter(new Vector3());
  const measured=centre('Front left').x-centre('Rear left').x;
  assert.ok(Math.abs(measured-layout.spec.wheelbase)<.003,id+' wheelbase');
}

// Read vertex buffers from the actual download, including node transforms.
// The movable inboard edge must clear the nose laterally throughout the
// sweep. Also reject any flap that goes through the ground or into a tyre.
function checkFlap(data,gltf){
  const start=28+data.readUInt32LE(12);
  const points=[];
  function visit(i,basis){
    const node=gltf.nodes[i],m=node.matrix?new Matrix4().fromArray(node.matrix):
      new Matrix4().compose(new Vector3(...(node.translation??[0,0,0])),
        new Quaternion(...(node.rotation??[0,0,0,1])),new Vector3(...(node.scale??[1,1,1])));
    m.premultiply(basis);
    for(const p of gltf.meshes[node.mesh]?.primitives??[]){
      const a=gltf.accessors[p.attributes.POSITION],view=gltf.bufferViews[a.bufferView];
      assert.equal(a.componentType,5126);
      for(let j=0;j<a.count;j++){
        const off=start+(view.byteOffset??0)+(a.byteOffset??0)+j*(view.byteStride??12);
        points.push(new Vector3(data.readFloatLE(off),data.readFloatLE(off+4),data.readFloatLE(off+8)).applyMatrix4(m));
      }
    }
    for(const j of node.children??[])visit(j,m);
  }
  const root=gltf.nodes.find(n=>n.name==='Front flap');
  for(const j of root.children)visit(j,new Matrix4());
  assert.ok(points.length>100);
  const pivot=root.translation??root.matrix.slice(12,15);
  const min=[Infinity,Infinity,Infinity];
  for(let step=0;step<=16;step++){
    const a=.34*step/16,c=Math.cos(a),s=Math.sin(a);
    for(const p of points){
      const x=pivot[0]+p.x*c-p.y*s,y=pivot[1]+p.x*s+p.y*c;
      min[0]=Math.min(min[0],y);
      min[1]=Math.min(min[1],Math.abs(p.z)-.125);
      min[2]=Math.min(min[2],x-(1.41+.3525));
    }
  }
  console.log('Flap sweep minimums (m), ground / nose envelope / tyre',min);
  assert.ok(min[0]>.043 && min[1]>.008 && min[2]>.03);
}
// Re-enter via the public career page with a fresh player. This exercises
// the rolling assembly, grid atlas, steering display, mirrors and driver,
// none of which can be checked by just looking at the static export.
async function drive(vehicle){
  const id=vehicle.model,errors=[];
  const p=await browser.newPage({viewport:{width:1360,height:810}});
  p.on('pageerror',err=>errors.push(err.message));
  const stills=[];
  async function photograph(which){
    await p.waitForSelector('#hud[data-camera="'+which+'"]',{timeout:35000});
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const raw=await p.screenshot({animations:'disabled'});
    await writeFile(join(dir,id+'-'+which+'.jpg'),await sharp(raw).jpeg({quality:94}).toBuffer());
    const input=await sharp(raw).resize(840).toBuffer();
    stills.push({input,top:500*stills.length,left:0});
    return (await sharp(input).stats()).channels[0].stdev;
  }
  try{
    await openSite(p,'&race=1&track=monza&size=4&grid=last&car='+id+'&mute=1');
    await p.click('#race-launch',{timeout:50000});
    await p.waitForSelector('#hud:not([hidden]) #race-overlay[data-phase=grid]',{timeout:75000});
    const info=await p.locator('#road').evaluate(e=>({...e.dataset}));
    console.log('DRIVER',id,info.chassis,info.gridChassis,info.gridModels,info.gridTriangles,info.renderer);
    assert.equal(info.renderer,'3d');
    assert.equal(info.chassis,id);
    assert.equal(info.gridChassis,id);
    assert.equal(+info.gridModels,3);
    assert.ok(+info.gridTriangles>0);
    const outside=await photograph('chase');
    await p.keyboard.press('c');await p.keyboard.press('c');
    const inside=await photograph('cockpit');
    const pair=await sharp({create:{width:840,height:1000,channels:3,background:'#101219'}})
      .composite(stills).jpeg({quality:86}).toBuffer();
    console.log('FLEET',id,pair.toString('base64'));
    assert.ok(inside>10 && outside>10 && outside!==inside);
    await p.keyboard.down('w');
    await p.waitForSelector('#race-overlay[data-phase=running]',{timeout:80000});
    await p.waitForFunction(()=>Number(document.querySelector('#speed').textContent)>=40,null,{timeout:65000});
    await p.keyboard.up('w');
    const speed=await p.textContent('#speed');
    await p.keyboard.press('c');await p.keyboard.press('c');
    await p.waitForSelector('#hud[data-moving][data-camera=chase]');
    assert.equal(await p.getAttribute('#road','data-renderer'),'3d');
    console.log('ROLLOUT',id,speed,'km/h',await p.textContent('#time'));
    assert.deepEqual(errors,[]);
  }catch(e){
    console.log(id,errors,(await p.locator('body').innerText()).slice(-360));
    throw e;
  }finally{await p.close();}
}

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
    [2,272,185,896,530,0,1091,660],
    [3,272,185,896,530,660,1091,660],
    [6,221,112,998,704,161,1482,998]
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
  const sheet=await sharp({create:{width:1320,height:2186,channels:3,background:'#d5d8db'}})
    .composite(sheets).jpeg({quality:89,chromaSubsampling:'4:4:4'}).toBuffer();
  await writeFile(join(dir,id+'.jpg'),sheet);
  console.log('CHASSIS',id,(await sharp(sheet).resize(1100).jpeg({quality:84}).toBuffer()).toString('base64'));

  const mirror=[];
  await page.click('#flank');
  assert.equal(await page.getAttribute('#flank','aria-pressed'),'true');
  for(const [v,x,y] of [[0,0,0],[5,660,0],[1,0,286]]){
    const [,left,top,width,height,,,w]=bounds.find(b=>b[0]===v);
    await page.click('[data-view="'+v+'"]');
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const raw=await page.screenshot({animations:'disabled'});
    await writeFile(join(dir,id+'-opposite-'+v+'.jpg'),await sharp(raw).jpeg({quality:95}).toBuffer());
    const input=await sharp(raw).extract({left,top,width,height}).resize(w).toBuffer();
    assert.ok((await sharp(input).stats()).channels[0].stdev>18);
    assert.ok(!input.equals(sheets[bounds.findIndex(b=>b[0]===v)].input),'Opposite view '+id);
    mirror.push({input,left:x,top:y});
  }
  const right=await sharp({create:{width:1320,height:623,channels:3,background:'#d5d8db'}})
    .composite(mirror).jpeg({quality:92,chromaSubsampling:'4:4:4'}).toBuffer();
  console.log('FLANK',id,(await sharp(right).resize(1100).jpeg({quality:87}).toBuffer()).toString('base64'));
  await page.click('#reset');
  assert.equal(await page.getAttribute('#flank','aria-pressed'),'false');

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
  measureCar(data,gltf,layout);
  if(layout.active)checkFlap(data,gltf);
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
    try{await inspect(vehicle);await drive(vehicle);}
    catch(e){console.error(vehicle.name,e);failures.push(vehicle.name);}
  }
  assert.deepEqual(failures,[]);
}finally{await browser.close()}
