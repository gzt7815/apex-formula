import { build,transform } from 'esbuild';
import {player} from './player.mjs';
import {catalogue} from './car-art.mjs';
import {menuArt,openingFilm} from './menu-art.mjs';
import {artwork} from './art-cache.mjs';
import {styles} from './styles.mjs';
import {fingerprint} from './fingerprint.mjs';
import {surveys} from './surveys.mjs';
import {version,reportSize} from './release.mjs';
import {extras} from './extras.mjs';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {routeModule} from './route-code.mjs';
import { brandSvg } from '../model/parts/wordmark.js';
import {buttonRate,packButton} from '../src/button-cues.js';

const sha=process.env.GITHUB_SHA;
if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('Missing GitHub revision');
const read=file=>readFile(file,'utf8');
const font=async (name,style)=>(await readFile('node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+style+'.woff2')).toString('base64');
const credits=await Promise.all(['three','@fontsource/rajdhani','@fontsource/barlow-condensed','flag-icons']
  .map(name=>read('node_modules/'+name+'/LICENSE')));
credits.push(await read('ROUTES-LICENSE.md'));
credits.push(await read('TERRAIN-LICENSE.md'));
credits.push(await read('PLACES-LICENSE.md'));
credits.push(await read('src/circuits/data/width-license.txt'));
const studio=(await read('model/index.html')).split('<body>')[1].split('<script>')[0];
const css=await read('model/style.css');
const fonts=css.slice(0,css.indexOf(':root'))
  .replace('BARLOW',await font('barlow-condensed','800-italic'))
  .replace('RAJ',await font('rajdhani','600-normal'));
const {sheets,emblems}=await surveys();
const atlasPattern=/^\.\/data\/(earth-heights|earth-ridges|place-data|waterfront-data)\.js$/;
const selectSurvey={
  name:'select-venue',
  setup(builder){
    builder.onLoad({filter:/[\\/]src[\\/]circuits[\\/]data[\\/]routes\.js$/},()=>({contents:routeModule(),loader:'js'}));
    builder.onResolve({filter:atlasPattern},
      ()=>({path:resolve('drive/startup/survey-store.js')}));
  }
};
await mkdir('dist/art',{recursive:true});
const [{plates,ghost},{art,previews},intro]=await Promise.all([
  artwork('cars',process.env.CARS_KEY,catalogue),
  artwork('menu',process.env.MENU_KEY,menuArt),
  openingFilm()
]);
art.intro=intro;
const workers={atlas:'drive/startup/atlas-worker.js',coach:'drive/hud/coach-worker.js'};
const {metafile:{outputs:workerFiles}}=await build({
  entryPoints:workers,plugins:[selectSurvey],
  outdir:'dist/code',entryNames:'[name]-[hash]',metafile:true,bundle:true,minify:true,
  format:'iife',legalComments:'none',target:'es2022'
});
const atlasWorker=Object.keys(workerFiles).find(p=>workerFiles[p].entryPoint===workers.atlas)
  .replace(/^dist\//,'./');
console.log('Surface worker',atlasWorker);
const coachWorker=Object.keys(workerFiles).find(p=>workerFiles[p].entryPoint===workers.coach)
  .replace(/^dist\//,'./');
console.log('Optional coaching worker',coachWorker);
const sheetsCSS=await styles();
// The audio thread and legacy fallback consume the same self-contained
// module. It travels with the engine, including on a cache hit.
const motorSource=await read('src/v6-audio.js');
const motor=await transform(motorSource,{format:'esm',minify:true,target:'es2022'});
// Include the short switch recordings in the first response. Only
// accept canonical PCM WAVs so no metadata or headers play as audio.
const buttons={};
for(const name of ['move','tap','select','back']){
  const wav=await readFile('drive/audio/switches/'+name+'.wav');
  if(wav.length<=44||wav.length%2||wav.toString('ascii',0,4)!=='RIFF'||
    wav.toString('ascii',8,16)!=='WAVEfmt '||wav.readUInt32LE(16)!==16||
    wav.readUInt16LE(20)!==1||wav.readUInt16LE(22)!==1||wav.readUInt32LE(24)!==buttonRate||
    wav.readUInt16LE(34)!==16||wav.toString('ascii',36,40)!=='data'||wav.readUInt32LE(40)!==wav.length-44)
    throw Error('Expected mono 16-bit PCM at '+buttonRate+' Hz for '+name);
  const pcm=Float32Array.from({length:(wav.length-44)/2},(_,i)=>wav.readInt16LE(44+2*i)/32768);
  buttons[name]=Buffer.from(packButton(pcm)).toString('base64');
}
// Muted visits don't need to download the longer stereo pass.
const pass=await readFile('drive/audio/switches/flyby.mp3');
const flyby='./art/flyby-'+fingerprint(pass)+'.mp3';
await writeFile('dist/'+flyby,pass);
const audio={
  buttons,flyby,
  music:'./src/menu-score.js?v='+fingerprint(await read('src/menu-score.js')),
  motor:'./src/v6-audio.js?v='+fingerprint(motorSource)
};
// Keep changing asset addresses out of the JS dependency hashes. All
// clients read these paths from the same document as the module map.
const panels=await extras(version);
const assets=JSON.stringify({atlasWorker,coachWorker,ghost,sheets,plates,emblems,audio,panels}).replaceAll('<','\\u003c');
const {menuCode,studioCode,drivingCode,parents,inspectionCode,serviceCode,embedded}=await player({
  APEX_STUDIO_HTML:JSON.stringify(studio),
  APEX_STUDIO_CSS:JSON.stringify((await transform(css.slice(css.indexOf(':root')),{loader:'css',minify:true})).code),
  APEX_MOTOR_SOURCE:JSON.stringify(motor.code),
  APEX_HUD:JSON.stringify(await read('drive/hud/hud.html')),
  APEX_TUNING_HTML:JSON.stringify((await read('drive/garage/tuning.html')).replace(/>\s+</g,'><')),
  APEX_TUNING_CSS:JSON.stringify(sheetsCSS.panels.tuning),
  APEX_TECHNICAL_CSS:JSON.stringify(sheetsCSS.panels.technical),
  APEX_GRAPHICS_CSS:JSON.stringify(sheetsCSS.panels['graphics-check']),
  APEX_REVIEW_CSS:JSON.stringify(sheetsCSS.charts),
  APEX_REVIEW_HTML:JSON.stringify((await read('drive/hud/review.html')).replace(/>\s+</g,'><')),
  APEX_DRIVER_STYLES:JSON.stringify(sheetsCSS.driving)
},atlasPattern);
// Inline both short document scripts. The first can run during streaming,
// before the browser has received the menu or its import map.
const modules=JSON.stringify({studio:studioCode,menu:menuCode,drive:drivingCode,parents,
  service:serviceCode,workshop:inspectionCode.filter(code=>!drivingCode.includes(code))});
async function inlineScripts(names,define={}){
  const source=(await Promise.all(names.map(name=>read('drive/startup/'+name+'.js')))).join('\n');
  const {code}=await transform(source,{define,charset:'utf8',minify:true,target:'es2022',legalComments:'none'});
  if(/<\/script|<!--/i.test(code))throw Error('Unsafe document script '+names.join(', '));
  return code;
}
const before=await inlineScripts(['preload','arrival']);
const boot=await inlineScripts(['boot']);
// Put the self-contained opening before the fonts, UI and large engine
// bundle. It can paint and respond to a skip while the browser is streaming.
const arrival=(await read('drive/startup/arrival.html')).replace('<!--WORDMARK-->',()=>brandSvg());
const icon='data:image/svg+xml,'+encodeURIComponent(brandSvg(true));
// Trim only line indentation in the static shell. Keep word boundaries in
// button labels and never rewrite inlined scripts, CSS or asset metadata.
const html=(await read('drive/index.html')).replace(/\r?\n[ \t]+(?=<)/g,'\n').replace('REVISION',sha)
  .replaceAll('GAME_VERSION',version)
  .replace('GAME_ICON',icon)
  .replace('/*ARRIVAL_CSS*/',()=>sheetsCSS.arrival)
  .replace('<!--ARRIVAL-->',()=>arrival)
  .replace('<!--MODULES-->',()=>modules)
  .replace('/*ARRIVAL_JS*/',()=>before)
  .replace('/*STYLE*/',()=>fonts).replace('<!--STYLES-->',()=>sheetsCSS.menu)
  .replace('ART_REVISIONS',JSON.stringify(art))
  .replace('SPA_PREVIEW',previews.spa)
  .replace('EVENTS_PREVIEW',previews.events)
  .replace('<!--ASSETS-->',()=>assets)
  .replace('<!--SOURCES-->',()=>Object.entries(embedded).map(([path,code])=>
    '<script type="text/plain" data-module="'+path+'">'+code+'</script>').join(''))
  .replace('/*BUNDLE*/',()=>boot);
await reportSize(html,drivingCode,sheets);
await writeFile('dist/credits.txt',credits.join('\n'));
await mkdir('dist',{recursive:true});
await writeFile('dist/index.html',html);
await cp('src','dist/src',{recursive:true});
// The live weather suite reads the exact same module as the game and worker.
await cp('timing/worker/climate.js','dist/timing/worker/climate.js');
