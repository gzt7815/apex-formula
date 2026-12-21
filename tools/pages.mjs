import { build,transform } from 'esbuild';
import {player} from './player.mjs';
import sharp from 'sharp';
import {catalogue} from './car-art.mjs';
import {menuArt} from './menu-art.mjs';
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
  entryPoints:{atlas:'drive/atlas-worker.js',coach:'drive/coach-worker.js'},plugins:[selectSurvey],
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
// Keep changing asset addresses out of the JS dependency hashes. All
// clients read these paths from the same document as the module map.
const assets=JSON.stringify({atlasWorker,coachWorker,ghost,sheets,plates,emblems}).replaceAll('<','\\u003c');
const {menuCode,studioCode,drivingCode,parents,inspectionCode,serviceCode,embedded}=await player({
  APEX_MOTOR_SOURCE:JSON.stringify(motor.code),
  APEX_HUD:JSON.stringify(await read('drive/hud.html')),
  APEX_DRIVER_STYLES:JSON.stringify(drivingStyles)
},atlasPattern);
// Inline both short document scripts. The first can run during streaming,
// before the browser has received the menu or its import map.
const modules=JSON.stringify({studio:studioCode,menu:menuCode,drive:drivingCode,parents,
  service:serviceCode,workshop:inspectionCode.filter(code=>!drivingCode.includes(code))});
async function inlineScripts(names,define={}){
  const source=(await Promise.all(names.map(name=>read('drive/'+name+'.js')))).join('\n');
  const {code}=await transform(source,{define,charset:'utf8',minify:true,target:'es2022',legalComments:'none'});
  if(/<\/script|<!--/i.test(code))throw Error('Unsafe document script '+names.join(', '));
  return code;
}
const before=await inlineScripts(['preload','arrival']);
const boot=await inlineScripts(['boot'],{APEX_STUDIO_CSS:JSON.stringify(css.slice(css.indexOf(':root'))),
  APEX_STUDIO_HTML:JSON.stringify(studio)});
// Put the self-contained opening before the fonts, UI and large engine
// bundle. It can paint and respond to a skip while the browser is streaming.
const outline=apexContours.map(path=>'M'+path.join('L')+'Z').join('');
const arrival=(await read('drive/arrival.html')).replace('APEX_PATH',outline);
const {art,previews}=await menuArt(covers);
const html=(await read('drive/index.html')).replace('REVISION',sha)
  .replace('/*ARRIVAL_CSS*/',await stylesheet(['arrival']))
  .replace('<!--ARRIVAL-->',()=>arrival)
  .replace('<!--MODULES-->',()=>modules)
  .replace('/*ARRIVAL_JS*/',()=>before)
  .replace('/*STYLE*/',()=>fonts).replace('<!--STYLES-->',()=>menuStyles.join(''))
  .replace('ART_REVISIONS',JSON.stringify(art))
  .replaceAll('EVENTS_HASH',art.events)
  .replace('PAVILION_PREVIEW',previews.pavilion)
  .replace('EVENTS_PREVIEW',previews.events)
  .replace('<!--ASSETS-->',()=>assets)
  .replace('<!--SOURCES-->',()=>Object.entries(embedded).map(([path,code])=>
    '<script type="text/plain" data-module="'+path+'">'+code+'</script>').join(''))
  .replace('/*BUNDLE*/',()=>boot);
await writeFile('dist/credits.txt',credits.join('\n'));
await mkdir('dist',{recursive:true});
await writeFile('dist/index.html',html);
await cp('src','dist/src',{recursive:true});
