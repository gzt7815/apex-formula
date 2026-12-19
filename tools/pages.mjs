import { build } from 'esbuild';
import sharp from 'sharp';
import {catalogue} from './car-art.mjs';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hostCountry } from '../src/calendar.js';
import { venues,venue } from '../src/venues.js';
import { fitCourse } from '../src/racing-line.js';
import { heights } from '../src/earth-heights.js';
import { ridges } from '../src/earth-ridges.js';
import { places } from '../src/place-data.js';
import { waterfronts } from '../src/waterfront-data.js';
import { apexContours } from '../model/parts/wordmark.js';

const sha=process.env.GITHUB_SHA;
if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('Missing GitHub revision');
const read=file=>readFile(file,'utf8');
const font=async (name,style)=>(await readFile('node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+style+'.woff2')).toString('base64');
const credits=await Promise.all(['three','@fontsource/rajdhani','@fontsource/barlow-condensed','flag-icons']
  .map(name=>read('node_modules/'+name+'/LICENSE')));
credits.push(await read('ROUTES-LICENSE.md'));
credits.push(await read('TERRAIN-LICENSE.md'));
credits.push(await read('PLACES-LICENSE.md'));
credits.push(await read('src/width-license.txt'));
const studio=(await read('model/index.html')).split('<body>')[1].split('<script>')[0];
const css=await read('model/style.css');
const fonts=css.slice(0,css.indexOf(':root'))
  .replace('BARLOW',await font('barlow-condensed','800-italic'))
  .replace('RAJ',await font('rajdhani','600-normal'));
// Deliver the selected venue once. Revisions to another circuit, a menu
// or an unrelated shader leave the cached survey for this track intact.
const sheets={};
await mkdir('dist/survey',{recursive:true});
for(const {id,source} of venues){
  if(!heights[source]||!ridges[source]||!places[source])throw Error('Missing survey '+id);
  const file=JSON.stringify({source,heights:heights[source],ridges:ridges[source],
    places:places[source],waterfronts:waterfronts[source],line:fitCourse(venue(id))});
  const hash=createHash('sha256').update(file).digest('hex').slice(0,14);
  const path='survey/'+id+'-'+hash+'.json';
  await writeFile('dist/'+path,file);
  sheets[source]='./'+path;
}
const selectSurvey={
  name:'select-venue',
  setup(builder){
    builder.onResolve({filter:/^\.\/(earth-heights|earth-ridges|place-data|waterfront-data)\.js$/},
      ()=>({path:resolve('drive/survey-store.js')}));
  }
};
await mkdir('dist/art',{recursive:true});
const plates=await catalogue();
const {metafile:{outputs:workerFiles}}=await build({
  entryPoints:{atlas:'drive/atlas-worker.js'},plugins:[selectSurvey],define:{APEX_SURVEYS:'{}'},
  outdir:'dist/code',entryNames:'[name]-[hash]',metafile:true,bundle:true,minify:true,
  format:'iife',legalComments:'none',target:'es2022'
});
const atlasWorker=Object.keys(workerFiles).find(p=>workerFiles[p].entryPoint==='drive/atlas-worker.js')
  .replace(/^dist\//,'./');
console.log('Surface worker',atlasWorker);
// Fingerprint each module by content. Garage, track preview and cockpit
// share one copy of their dependencies, including the car and Three.js.
const {metafile:{outputs}}=await build({
  entryPoints:{garage:'drive/entry.js',exhibit:'model/viewer.js'},
  plugins:[selectSurvey],define:{APEX_ATLAS_WORKER:JSON.stringify(atlasWorker),
    APEX_SURVEYS:JSON.stringify(sheets),APEX_PLATES:JSON.stringify(plates)},
  outdir:'dist/code',entryNames:'[name]-[hash]',chunkNames:'[name]-[hash]',
  metafile:true,splitting:true,bundle:true,minify:true,format:'esm',
  legalComments:'none',target:'es2022'
});
function graph(source){
  const entry=Object.keys(outputs).find(path=>outputs[path].entryPoint===source);
  if(!entry)throw Error('Missing entry '+source);
  const files=new Set();
  const visit=file=>{
    if(files.has(file))return;
    files.add(file);
    for(const link of outputs[file].imports){
      if(!link.external&&link.kind==='import-statement')visit(link.path);
    }
  };
  visit(entry);
  const inputs=new Set([...files].flatMap(path=>Object.keys(outputs[path].inputs)));
  const bytes=[...files].reduce((n,p)=>n+outputs[p].bytes,0);
  console.log('BOOT',source,files.size,bytes);
  if([...inputs].some(p=>/^src\/(earth-heights|earth-ridges|place-data|waterfront-data)\.js$/.test(p)))
    throw Error('Whole season atlas in '+source);
  if(source==='drive/entry.js'){
    for(const input of inputs)if(/(^node_modules\/three\/|^model\/car\.js|^drive\/(?:render|scenery|main)\.js|^src\/(?:earth-heights|place-data)\.js)/.test(input))
      throw Error('Unexpected startup dependency '+input);
  }
  return [...files].map(p=>p.replace(/^dist\//,'./'));
}
const menuCode=graph('drive/entry.js'),studioCode=graph('model/viewer.js');
const drivingCode=graph('drive/main.js').filter(code=>!menuCode.includes(code));
graph('drive/inspection.js');
// Discover all static imports in parallel, while HTML is still streaming.
const before=`(()=>{
  const studio=location.hash==='#showroom';
  function preload(paths,priority){
    for(const url of paths){
      const link=document.createElement('link');
      link.rel='modulepreload';link.href=url;link.fetchPriority=priority;
      document.head.append(link);
    }
  }
  preload(studio?${JSON.stringify(studioCode)}:${JSON.stringify(menuCode)},'high');
  if(studio||navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType))return;
  // Let a deep link load the driver immediately. On the hub, give the
  // menu priority and let the browser fetch future modules in parallel
  // at low priority once it is interactive. Do not execute them yet.
  const prepare=()=>preload(${JSON.stringify(drivingCode)},'low');
  const params=new URLSearchParams(location.search);
  if(['track','activity','race','rank','academy','benchmark','drive'].some(k=>params.has(k)))prepare();
  else document.addEventListener('garage-open',prepare,{once:true});
})();`;
const boot=`(()=>{
  addEventListener('hashchange',()=>location.reload());
  const studio=location.hash==='#showroom';
  if(studio){
    document.title='APEX × SF-25 · 27 号赛车展厅';
    document.querySelector('style').textContent=${JSON.stringify(fonts+css.slice(css.indexOf(':root')))};
    document.body.innerHTML=${JSON.stringify(studio)};
  }
  import(studio?${JSON.stringify(studioCode[0])}:${JSON.stringify(menuCode[0])}).catch(error=>{
    console.error(error);
    const status=document.getElementById('arrival-status'),retry=document.getElementById('arrival-retry');
    if(status&&retry){
      document.getElementById('loading').dataset.scene='error';
      status.textContent='未能载入游戏，请检查连接后重试';
      retry.hidden=false;
    }else{
      const button=document.createElement('button');
      button.textContent='展厅载入失败，重新载入';button.onclick=()=>location.reload();
      document.body.replaceChildren(button);
    }
  });
})();`;
// Put the self-contained opening before the fonts, UI and large engine
// bundle. It can paint and respond to a skip while the browser is streaming.
const outline=apexContours.map(path=>'M'+path.join('L')+'Z').join('');
const arrival=(await read('drive/arrival.html')).replace('APEX_PATH',outline);
// Lightweight first paint travels with the menu, even before Pages has
// returned any other requests. Let the browser reuse full photos across builds.
const fingerprint=createHash('sha256');
const arrivalCar=await sharp('drive/apex-27.jpg').webp({quality:89,effort:5}).toBuffer();
fingerprint.update(arrivalCar);
await writeFile('dist/apex-27.webp',arrivalCar);
console.log('Intro car',arrivalCar.length,'bytes');
const previews={};
for(const shot of ['pavilion','cockpit','rear','events']){
  const source=await readFile('drive/art/'+shot+'.jpg');
  const photo=await sharp(source).webp({quality:89,effort:5}).toBuffer();
  fingerprint.update(photo);
  await writeFile('dist/art/'+shot+'.webp',photo);
  if(shot==='pavilion'||shot==='events'){
    const thumbnail=await sharp(source).resize({width:shot==='pavilion'?640:510}).webp({quality:67}).toBuffer();
    previews[shot]='data:image/webp;base64,'+thumbnail.toString('base64');
    console.log(shot,thumbnail.length,'inline bytes,',photo.length,'full bytes');
  }
}
const html=(await read('drive/index.html')).replace('REVISION',sha)
  .replace('/*ARRIVAL_CSS*/',await read('drive/arrival.css'))
  .replace('<!--ARRIVAL-->',()=>arrival)
  .replace('/*ARRIVAL_JS*/',before+await read('drive/arrival.js'))
  .replace('/*STYLE*/',()=>fonts).replace('/*DRIVE*/',(await Promise.all(['style','home','controller','review','tuning','graphics-check','projection','mobile','race','instruments','pavilion','workshop'].map(name=>read('drive/'+name+'.css')))).join('\n'))
  .replaceAll('ART_HASH',fingerprint.digest('hex').slice(0,14))
  .replace('PAVILION_PREVIEW',previews.pavilion)
  .replace('EVENTS_PREVIEW',previews.events)
  .replace('/*BUNDLE*/',()=>boot);
await writeFile('dist/credits.txt',credits.join('\n'));
await mkdir('dist',{recursive:true});
await mkdir('dist/flags',{recursive:true});
for(const iso of new Set(Object.values(hostCountry))){
  await cp('node_modules/flag-icons/flags/4x3/'+iso+'.svg','dist/flags/'+iso+'.svg');
}
await writeFile('dist/index.html',html);
await cp('src','dist/src',{recursive:true});
