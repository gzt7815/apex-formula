// Run with the official deployment only. Keep time, physics, camera,
// steering and throttle on the game's normal input and rendering paths.
import {eyePaths,inspectClearance} from './sightlines.mjs';
import {watchRoad,inspectKerbs,kerbProbes} from './kerb-mesh.mjs';
import {openSite} from './live.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {appendFile,mkdir,writeFile} from 'node:fs/promises';

const {rounds,venues,venue}=await import('../src/circuits/venues.js');
const {flyingLap}=await import('./flying-lap.mjs');
const selection=rounds.map(r=>r.id);
assert.deepEqual([...selection].sort(),venues.map(t=>t.id).sort());
const group=Number(process.argv[2]);
const tracks=selection.filter((_,i)=>i%12===group);
assert.ok(tracks.length);
const folder=process.env.RUNNER_TEMP+'/onboard';
await mkdir(folder,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,
  args:['--enable-unsafe-swiftshader','--mute-audio']});
const failed=[];

function dashboard(){
  const el=id=>document.getElementById(id),rect=id=>el(id).getBoundingClientRect();
  const timing=rect('timing'),message=rect('message'),clock=rect('time');
  const issues=[];
  if(el('hud').dataset.lesson!=='follow')issues.push('steering handover');
  if(el('road').dataset.camera!=='cockpit'||el('road').dataset.renderer!=='3d')issues.push('lost cockpit');
  if(!el('menu').hidden)issues.push('paused');
  if(rect('cue').width||/按住[左右]转|松开方向/.test(el('stage').textContent))issues.push('manual cue under follow');
  if(message.height&&(message.top<timing.bottom||message.height>65))issues.push('notice on top of clock or mirror');
  const glyphs=[...el('time').children].map(s=>{
    const r=s.getBoundingClientRect();return [r.left,r.right,r.top,r.bottom];
  });
  if(glyphs.length!==9||!/^\d{2}:\d{2}\.\d{3}$/.test(el('time').textContent))issues.push('clock format');
  if(glyphs.some(([l,r,y,b])=>l<timing.left||r>timing.right||y<timing.top||b>timing.bottom))issues.push('clock overflow');
  if(!clock.width||clock.right>timing.right+1||clock.top<timing.top)issues.push('clipped clock');
  const panel=rect('car-status');
  if(panel.width&&(panel.left<0||panel.bottom>innerHeight||panel.top<innerHeight*.55||
    panel.top<message.bottom||panel.right>innerWidth*.33))issues.push('status obstructs sightline');
  if(el('shiftMode').textContent!=='自动')issues.push('not automatic');
  return {issues,glyphs,lap:el('lap').textContent,d:parseFloat(el('progress').getAttribute('stroke-dasharray'))||0,
    speed:Number(el('speed').textContent),time:el('time').textContent,sector:el('section').textContent,
    message:el('message').textContent,h:Math.ceil(message.height),projecting:!!rect('projection').width};
}

async function onboard(id){
  const track=venue(id),errors=[],issues=new Set(),sectors=[],frames=[];
  const special=id==='monaco'?[track.tunnel[1]-55,track.turns[9].apex-98,track.turns[9].apex-27,
    track.turns[10].apex-10,track.turns[10].end+5,
    track.quay.entry-3,track.quay.first+6,track.quay.inside+5,track.quay.second+4,track.quay.last+5]:id==='madrid'?
    [track.turns[4].apex-13,track.turns[5].apex-6,...Array.from({length:10},(_,i)=>
      track.turns[11].start-64+i*(track.turns[11].end-track.turns[11].start+90)/9),
      track.turns[15].apex-18,track.turns[19].apex-14]:[];
  const views=special.map((d,j)=>({d,name:(id==='monaco'?'harbour-':'bank-')+(j+1)}));
  if(id==='monaco')for(const distance of [147,137,102,91,78,43])
    views.push({d:track.quay.entry-distance,name:'brake-'+distance});
  if(id==='madrid')for(const gap of [110,81,45,28,16])
    views.push({d:track.fromSurvey(1924)-gap,name:'bridge-'+gap});
  if(id==='vegas')for(const n of [200,150,100,50]){
    const board=track.brakeBoard(track.turns[13],n);
    if(board)for(const offset of [42,26,15])
      views.push({d:board.d-offset,name:'marker-'+n+'-'+offset});
  }
  for(const [n,[a,b]] of (track.crossings??[]).entries()){
    for(const [j,d] of [a-39,(a+b)*.5,b+24].entries())views.push({d,name:'M11-'+n+'-'+j});
  }
  const sections={
    monaco:id==='monaco'?[352,605,812,901,1005,1154,1224,1266,1322,1424,1478,
      2394,2612,2825,2925,3035,3218].map(track.fromSurvey):[],
    madrid:id==='madrid'?[1860,1915,1945,2045,2090,2110,2140,2180,2200].map(track.fromSurvey):[],
    portimao:[470,650,953,1090,1190,1280,1620,1742,2221,2396,2440,2543,2691,2945,3210,3660,4110,4330],
    istanbul:[334,455,1100,1347,1795,2048,2284,2488,2569,2700,2852,2930,3100,3510,4060,4198,4843,5130],
    vegas:[1041,1422,1542,1953,2141,2216,2502,3085,3188,3250,3456,3975,4350,4620,5030,5110,5160,5190,5240,5280,5659,6030],
    lusail:[240,628,779,1113,1690,1822,2189,2524,3095,3722,3916,4110,4200,4422,4897,5113],
    abudhabi:[350,539,750,913,1180,1360,1430,2551,2650,2678,2800,3240,3603,3833,4302,4410,4470,4666,4800,5086],
    singapore:[280,650,733,977,1050,1519,2790,2830,2860,2900,2940,2990,3040,3540,4335,4390],
    austin:[380,506,603,713,1000,1270,1810,2500,3820,4232,4750,5180,5272,5370],
    mexico:[1030,1190,1270,2090,2232,2751,3542,3627,3690,3768,3820,3920,3974,4088],
    interlagos:[305,365,418,497,545,594,750,1400,2180,2690,2768,3242,3375,3480,3690,3710,3730,3750],
    baku:[1511,2055,2106,2515,2696,2722,2745,2770,2802,2825,2865,3712,3806,4352,3630,3680,3730,3750,3770,3890],
    monza:[845,901,927,951,1380,2103,2149,3411,3480,3501,3521,3530,3960,4134,5075],
    hungary:[649,997,1115,1400,2327,2391,2424,2460,3186,3790,4072],
    silverstone:[892,1032,2155,2240,2818,3960,5520,5585,3055,3110,3170,5650,5695,5760],
    spielberg:[407,1295,1380,1440,1970,2150,3805,3850,3955,3992],
    spa:[372,762,931,1030,1110,1185,1260,1401,3510,6752,6808],
    montreal:[791,830,1860,1908,2663,3860,3885,3910,3935,3960,3985],
    miami:[1560,1650,3320,3410,3443,3461,3485,3510,3540,3580,3620],
    suzuka:[track.bridge?.[0]-55,track.bridge?.[0]-14,track.bridge?.[1]-38,track.bridge?.[1]+16,2240,2290,2340,2370,2425,2490],
    bahrain:[795,2245,2687,2770,4910,2130,2180,2710],jeddah:[2390,2440,4277,4340,5574],
    melbourne:[730,2750,3486,4680,4740,1740,1797,1830,1860,1900,1945,3150,3230,3270,3300,3330,3385,3420,3450,3505],shanghai:[875,1564,3490,4780,1490,1530,1590]
  };
  for(const [i,d] of (sections[id]??[]).entries())views.push({d,name:'ref-'+(i+1)});
  for(const [i,turn] of track.turns.entries())
    views.push({d:Math.max(12,turn.apex-Math.min(61,Math.max(18,turn.radius*.52))),
      name:'T'+String(i+1).padStart(2,'0')});
  views.sort((a,b)=>a.d-b.d);
  const narrow=['spa','baku','istanbul'].includes(id);
  const wide=['monaco','montreal','miami','madrid','austin','suzuka'].includes(id);
  const width=narrow?560:wide?710:640,height=narrow?350:wide?440:400;
  const carStatus=['monaco','spa','singapore','miami','silverstone'].includes(id);
  const projection=!['portimao','interlagos','istanbul','montreal'].includes(id);
  const page=await browser.newPage({viewport:{width,height}});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().includes('apex-formula-timing.'))errors.push('unexpected timing service call');});
  const capture=async(name,read)=>{
    const file=id+'-'+name+'.jpg';
    const shot=await page.screenshot({path:folder+'/'+file,type:'jpeg',quality:82});
    frames.push({file,d:read.d,speed:read.speed,clock:read.time});
    if(name==='lap'&&['monaco','miami','montreal'].includes(id)||
       name==='05'&&['baku','madrid','spa','suzuka','austin'].includes(id)||
       name==='00'&&['bahrain','suzuka','melbourne','hungary','monza','vegas','miami','singapore'].includes(id)){
      console.log('::group::Visual review '+file);
      console.log('COCKPIT_JPEG '+file+' '+shot.toString('base64'));
      console.log('::endgroup::');
    }
  };
  try{
    await page.addInitScript(({projection,carStatus})=>{
      localStorage.setItem('apex.driver',JSON.stringify({camera:2,mode:'beginner',
        quality:'fast',instruments:'focus',sound:false,music:'off',projection,carStatus}));
    },{projection,carStatus});
    await openSite(page,'&mute=1&activity=follow&track='+id);
    // The load event can precede resolution of the dynamic menu import.
    // Wait for actual readiness, then independently check the selected venue.
    await page.waitForSelector('#home[data-page=drive]:not([inert]), #loading[data-scene=error]');
    assert.equal(await page.isVisible('#loading[data-scene=error]'),false,'menu failed to load');
    assert.equal(await page.textContent('#track-name'),track.name);
    await page.evaluate(watchRoad);
    await page.click('#launch');
    await page.waitForSelector('#hud:not([hidden])[data-lesson="follow"][data-camera="cockpit"]',{timeout:65000});
    assert.equal(await page.getAttribute('#road','data-renderer'),'3d');
    assert.equal(await page.isVisible('#dash .numbers'),false,'wheel LCD must stand alone on the grid');
    if(carStatus)await page.waitForSelector('#status-car',{timeout:12000});
    const grid=await page.evaluate(dashboard);
    assert.equal(grid.time,'00:00.000');
    assert.equal(grid.lap,'LAP 01');
    assert.deepEqual(grid.issues,[]);
    await capture('00',grid);
    // The software compositor may present a page screenshot several
    // seconds after the requested station. Capture each corner approach
    // at the game's normal WebGL frame boundary, before the buffer clears.
    // This observes the same pass, with no changes to the camera or clock.
    if(views.length)await page.evaluate(stations=>{
      const canvas=document.querySelector('#road canvas'),gl=canvas.getContext('webgl2');
      const send=gl.flush,photos=window.cornerShots=[];
      gl.flush=function(){
        send.call(this);
        queueMicrotask(()=>{
          const d=parseFloat(document.getElementById('progress').getAttribute('stroke-dasharray'));
          if(!(d>=stations[photos.length]))return;
          const snapshot={d,speed:Number(document.getElementById('speed').textContent),
            clock:document.getElementById('time').textContent,
            jpeg:canvas.toDataURL('image/jpeg',.94).split(',')[1]};
          // Some stations share one presented frame, especially when
          // crossing two close targets at 300 km/h. Keep their real distance.
          while(d>=stations[photos.length])photos.push(snapshot);
          if(photos.length===stations.length)gl.flush=send;
        });
      };
    },views.map(p=>p.d));
    await page.keyboard.down('w');
    const start=Date.now();
    let peak=0,projected=0,last=0,stamp=Date.now(),sample=1,maxMessage=0,finish;
    while(Date.now()-start<360000){
      await page.waitForTimeout(220);
      const read=await page.evaluate(dashboard);
      for(const reason of read.issues)issues.add(reason);
      if(JSON.stringify(read.glyphs)!==JSON.stringify(grid.glyphs))issues.add('moving digits');
      if(errors.length)throw Error(errors.join(', '));
      maxMessage=Math.max(maxMessage,read.h);
      if(read.projecting)projected++;
      if(read.lap==='LAP 02'){finish=read;break;}
      if(read.sector!==sectors.at(-1)?.label)sectors.push({label:read.sector,d:Math.round(read.d)});
      peak=Math.max(peak,read.speed);
      if(read.d>last+1){last=read.d;stamp=Date.now();}
      if(Date.now()-stamp>18000)throw Error('No progress: '+JSON.stringify(read));
      if(read.d>=track.length*sample/10&&sample<=9)await capture(String(sample++).padStart(2,'0'),read);
    }
    await page.keyboard.up('w');
    assert.ok(finish,'lap timeout');
    await capture('lap',finish);
    if(views.length){
      const photos=await page.evaluate(()=>window.cornerShots);
      const comparison={portimao:6,istanbul:9,lusail:13,abudhabi:16,singapore:9,
        mexico:10,interlagos:3,monza:12,hungary:7,spielberg:9,spa:4,montreal:10,miami:7,jeddah:2};
      for(const [j,{jpeg,d,speed,clock}] of photos.entries()){
        const file=id+'-'+views[j].name+'.jpg';
        const bytes=Buffer.from(jpeg,'base64');
        assert.ok(bytes.length>6000,'blank cockpit at '+d);
        await writeFile(folder+'/'+file,bytes);
        frames.push({file,d,speed,clock});
        console.log('CORNER',file,Math.round(d),speed,clock);
        // Keep the full series as workflow artifacts without duplicating
        // every single frame into the textual job log.
        if(views[j].name==='ref-'+comparison[id]||views[j].name.startsWith('marker-')||
           ['baku','melbourne','monaco','madrid'].includes(id)&&!views[j].name.startsWith('T')||
           ['silverstone','suzuka','bahrain','austin','vegas','shanghai'].includes(id)&&views[j].name.startsWith('ref-'))console.log('COCKPIT_JPEG '+file+' '+jpeg);
      }
    }
    {
      const {openPit}=await import('../src/circuits/pit-lane.js');
      track.pitLane=true;
      const sight=await page.evaluate(inspectClearance,eyePaths(track));
      console.log('SIGHTLINES',id,JSON.stringify(sight));
      const audit=await page.evaluate(inspectKerbs,kerbProbes(track,openPit));
      console.log('KERB MESH',id,JSON.stringify(audit));
      await writeFile(folder+'/'+id+'-audit.json',JSON.stringify({
        sha:process.env.GITHUB_SHA,id,sight,kerbs:audit
      },null,2));
      assert.ok(audit.total>3000,'insufficient kerb probes');
      assert.equal(audit.missed,0,'uploaded kerb paint missing');
      assert.equal(audit.covered,0,'turf above a kerb');
      assert.ok(sight.checked>track.length&&sight.batches>1,'missing scenery uploads');
      assert.equal(sight.crossings,0,'static geometry blocks the driving corridor');
    }
    const summary={id,width,height,projection,projected,peak,sectors,lap:finish.lap,banner:finish.message,
      maxMessage,seconds:+((Date.now()-start)/1000).toFixed(2),frames:frames.length,errors,issues:[...issues]};
    console.log('ONBOARD',JSON.stringify(summary));
    await writeFile(folder+'/'+id+'.json',JSON.stringify({sha:process.env.GITHUB_SHA,...summary,frames},null,2));
    await appendFile(process.env.GITHUB_STEP_SUMMARY,'### '+track.name+' · '+finish.lap+'\n\n'+
      width+'×'+height+' · '+peak+' km/h · '+frames.length+' 帧 · '+errors.length+' 条脚本错误 · '+issues.size+' 项显示异常\n\n');
    assert.ok(peak>200&&last>.95*track.length);
    assert.equal(frames.length,11+views.length);
    assert.deepEqual(sectors.map(s=>s.label),['S1','S2','S3']);
    assert.equal(projected>0,projection);
    assert.deepEqual(errors,[]);
    assert.deepEqual([...issues],[]);
    assert.match(finish.message,/上一圈/);
    const flying=flyingLap(venue(id));
    await writeFile(folder+'/'+id+'-qualifying.json',JSON.stringify({sha:process.env.GITHUB_SHA,...flying}));
  }catch(e){
    await page.screenshot({path:folder+'/'+id+'-failure.jpg',type:'jpeg'}).catch(()=>{});
    console.error('ONBOARD FAILURE',id,e,errors);
    failed.push(id);
  }finally{await page.close();}
}

try{for(const id of tracks)await onboard(id);}
finally{await browser.close();}
assert.deepEqual(failed,[]);
