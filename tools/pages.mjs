import { build,transform } from 'esbuild';
import {player} from './player.mjs';
import sharp from 'sharp';
import {catalogue} from './car-art.mjs';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hostCountry } from '../src/calendar.js';
import {routeModule} from './route-code.mjs';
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
const atlasPattern=/^\.\/(earth-heights|earth-ridges|place-data|waterfront-data)\.js$/;
const selectSurvey={
  name:'select-venue',
  setup(builder){
    builder.onLoad({filter:/[\\/]src[\\/]routes\.js$/},()=>({contents:routeModule(),loader:'js'}));
    builder.onResolve({filter:atlasPattern},
      ()=>({path:resolve('drive/survey-store.js')}));
  }
};
await mkdir('dist/art',{recursive:true});
const {plates,ghost,covers}=await catalogue();
// Tiny menu emblems travel with the cards. Opening the circuit list should
// not queue one network request per host ahead of a selected race.
const emblems={};
await mkdir('dist/flags',{recursive:true});
for(const iso of new Set(Object.values(hostCountry))){
  const source=await readFile('node_modules/flag-icons/flags/4x3/'+iso+'.svg');
  const thumb=await sharp(source).resize(80,60).webp({lossless:true}).toBuffer();
  emblems[iso]='data:image/webp;base64,'+thumb.toString('base64');
  await writeFile('dist/flags/'+iso+'.svg',source);
}
console.log('Host emblems',Object.keys(emblems).length,JSON.stringify(emblems).length,'inline bytes');
const {metafile:{outputs:workerFiles}}=await build({
  entryPoints:{atlas:'drive/atlas-worker.js',coach:'drive/coach-worker.js'},plugins:[selectSurvey],define:{APEX_SURVEYS:'{}'},
  outdir:'dist/code',entryNames:'[name]-[hash]',metafile:true,bundle:true,minify:true,
  format:'iife',legalComments:'none',target:'es2022'
});
const atlasWorker=Object.keys(workerFiles).find(p=>workerFiles[p].entryPoint==='drive/atlas-worker.js')
  .replace(/^dist\//,'./');
console.log('Surface worker',atlasWorker);
const coachWorker=Object.keys(workerFiles).find(p=>workerFiles[p].entryPoint==='drive/coach-worker.js')
  .replace(/^dist\//,'./');
console.log('Optional coaching worker',coachWorker);
const styles=['style','home','controller','review','tuning','graphics-check','projection','mobile','race','instruments','pavilion','workshop'];
async function stylesheet(names){
  const source=(await Promise.all(names.map(name=>read('drive/'+name+'.css')))).join('\n');
  const result=await transform(source,{loader:'css',legalComments:'none',minifyWhitespace:true,charset:'utf8'});
  return result.code;
}
// Keep cascade order without shipping driving-only rules to the hub.
// Empty slots are filled by main.js before it mounts the HUD, including
// on browsers without import maps. No extra render-blocking request.
const deferred=new Set(['review','projection','instruments']);
const drivingStyles={};
const menuStyles=await Promise.all(styles.map(async name=>{
  const css=await stylesheet([name]);
  if(!deferred.has(name))return '<style>'+css+'</style>';
  drivingStyles[name]=css;
  return '<style data-driving-style="'+name+'"></style>';
}));
// The audio thread and legacy fallback consume the same self-contained
// module. It travels with the engine, including on a cache hit.
const motor=await transform(await read('src/v6-audio.js'),{format:'esm',minify:true,target:'es2022'});
const {menuCode,studioCode,drivingCode,parents,inspectionCode,serviceCode,embedded}=await player({
  APEX_MOTOR_SOURCE:JSON.stringify(motor.code),
  APEX_HUD:JSON.stringify(await read('drive/hud.html')),
  APEX_DRIVER_STYLES:JSON.stringify(drivingStyles),
  APEX_ATLAS_WORKER:JSON.stringify(atlasWorker),
  APEX_COACH_WORKER:JSON.stringify(coachWorker),
  APEX_GHOST_MESH:JSON.stringify(ghost),
  APEX_SURVEYS:JSON.stringify(sheets),APEX_PLATES:JSON.stringify(plates),
  APEX_EMBLEMS:JSON.stringify(emblems)
},atlasPattern);
// The studio is independent. Browsers with import maps can open the garage
// even when the server stalls on every additional request.
const before=`(()=>{
  const studio=location.hash==='#showroom';
  function preload(paths,priority,parents){
    for(const [index,url] of paths.entries()){
      const link=document.createElement('link');
      link.rel='modulepreload';link.href=url;link.fetchPriority=priority;
      if(parents&&inline&&link.relList.supports?.('modulepreload')){
        link.dataset.engine='loading';
        link.dataset.parents=parents[index].join(',');
        link.onload=()=>{link.dataset.engine='ready';};
        link.onerror=()=>{link.dataset.engine='failed';};
      }
      document.head.append(link);
    }
  }
  const inline=HTMLScriptElement.supports?.('importmap');
  if(studio||!inline)preload(studio?${JSON.stringify(studioCode)}:${JSON.stringify(menuCode)},'high');
  if(studio)return;
  let started=false;
  function prepare(){
    if(started)return;
    started=true;
    preload(${JSON.stringify(drivingCode)},'auto',${JSON.stringify(parents)});
  }
  document.addEventListener('drive-intent',prepare,{once:true});
  if(navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType))return;
  document.addEventListener('bay-intent',()=>preload(${JSON.stringify(inspectionCode.filter(code=>!drivingCode.includes(code)))},'high'),{once:true});
  // A hub visit alone never fetches the 3D engine or paints road
  // textures. Event selection signals drive-intent. Deep links still
  // overlap their requests with the opening screen.
  const params=new URLSearchParams(location.search);
  if(['track','activity','race','rank','academy','benchmark','drive'].some(k=>params.has(k))){
    // A modulepreload must not resolve a dependency before the import map.
    if(inline)document.addEventListener('menu-sources',prepare,{once:true});
    else prepare();
  }

})();`;
const boot=`(()=>{
  addEventListener('hashchange',()=>location.reload());
  const studio=location.hash==='#showroom';
  if(studio){
    document.title='APEX Formula · 赛车展厅';
    document.head.append(document.getElementById('typefaces'));
    document.querySelector('style').textContent=${JSON.stringify(css.slice(css.indexOf(':root')))};
    document.body.innerHTML=${JSON.stringify(studio)};
  }
  let entry=studio?${JSON.stringify(studioCode[0])}:${JSON.stringify(menuCode[0])};
  if(!studio&&HTMLScriptElement.supports?.('importmap')){
    const imports={'apex/':'./code/'};
    for(const el of document.querySelectorAll('script[data-module]')){
      const path=el.dataset.module;
      const url=URL.createObjectURL(new Blob([el.textContent],{type:'text/javascript'}));
      // Imports from the external engine and within the document must share
      // the same survey cache, controls and audio state.
      imports[path]=imports[path.replace('./code/','apex/')]=url;
      el.remove();
    }
    const map=document.createElement('script');
    // Scope a retry to the missing branch of the graph. Unaffected
    // dependencies keep their native module cache and all existing URLs.
    const paths=${JSON.stringify(drivingCode)},scopes={};
    const groups=${JSON.stringify(parents)};
    groups.push(paths.map((_,i)=>i));
    for(const [index,indices] of groups.entries()){
      const urls=Object.fromEntries(indices.map(i=>[paths[i],paths[i]+'?retry='+index]));
      for(const name of Object.values(urls))scopes[name]=urls;
    }
    // A failed native import is cached, even if the network recovers.
    // A rehearsal retry must also include any failed child dependency.
    const service=${JSON.stringify(serviceCode)};
    const restore=Object.fromEntries(service.map(path=>[path,path+'?retry=pit']));
    for(const url of Object.values(restore))scopes[url]=restore;
    document.head.dataset.pitModule=restore[service[0]];
    map.type='importmap';map.textContent=JSON.stringify({imports,scopes});
    document.head.append(map);
    entry=imports[entry];
    document.dispatchEvent(new Event('menu-sources'));
  }
  import(entry).catch(error=>{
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
const fingerprint=data=>createHash('sha256').update(data).digest('hex').slice(0,14);
const arrivalCar=await sharp(covers.intro).webp({quality:82,effort:6,smartSubsample:true}).toBuffer();
const lightCar=await sharp(covers.intro).resize(896).webp({quality:78,effort:5}).toBuffer();
const art={intro:fingerprint(arrivalCar),light:fingerprint(lightCar)};
await writeFile('dist/art/apex-27.webp',lightCar);
await writeFile('dist/apex-27.webp',arrivalCar);
console.log('Intro car',arrivalCar.length,'bytes,',lightCar.length,'bytes on a slow connection');
const previews={};
for(const shot of ['pavilion','cockpit','rear','events']){
  const source=covers[shot]??await readFile('drive/art/'+shot+'.jpg');
  // The first frame and the full garage photograph may finish in the same
  // network round trip. Bound that pair without shrinking the 3D viewport.
  let photo;
  for(const quality of shot==='pavilion'?[82,79,76,73,69]:[89]){
    photo=await sharp(source).webp({quality,effort:5,smartSubsample:true}).toBuffer();
    if(shot!=='pavilion'||photo.length+arrivalCar.length<170*1024)break;
  }
  art[shot]=fingerprint(photo);
  await writeFile('dist/art/'+shot+'.webp',photo);
  if(shot==='pavilion'||shot==='events'){
    const thumbnail=await sharp(source).resize({width:shot==='pavilion'?640:510}).webp({quality:67}).toBuffer();
    previews[shot]='data:image/webp;base64,'+thumbnail.toString('base64');
    console.log(shot,thumbnail.length,'inline bytes,',photo.length,'full bytes');
  }
}
const html=(await read('drive/index.html')).replace('REVISION',sha)
  .replace('/*ARRIVAL_CSS*/',await stylesheet(['arrival']))
  .replace('<!--ARRIVAL-->',()=>arrival)
  .replace('/*ARRIVAL_JS*/',before+await read('drive/arrival.js'))
  .replace('/*STYLE*/',()=>fonts).replace('<!--STYLES-->',()=>menuStyles.join(''))
  .replace('ART_REVISIONS',JSON.stringify(art))
  .replaceAll('EVENTS_HASH',art.events)
  .replace('PAVILION_PREVIEW',previews.pavilion)
  .replace('EVENTS_PREVIEW',previews.events)
  .replace('<!--SOURCES-->',()=>Object.entries(embedded).map(([path,code])=>
    '<script type="text/plain" data-module="'+path+'">'+code+'</script>').join(''))
  .replace('/*BUNDLE*/',()=>boot);
await writeFile('dist/credits.txt',credits.join('\n'));
await mkdir('dist',{recursive:true});
await writeFile('dist/index.html',html);
await cp('src','dist/src',{recursive:true});
