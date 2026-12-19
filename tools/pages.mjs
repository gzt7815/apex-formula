import { build } from 'esbuild';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { hostCountry } from '../src/calendar.js';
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
// Fingerprint each module by content. Garage, track preview and cockpit
// share one copy of their dependencies, including the car and Three.js.
const {metafile:{outputs}}=await build({
  entryPoints:{garage:'drive/entry.js',exhibit:'model/viewer.js'},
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
  if(source==='drive/entry.js'){
    for(const input of inputs)if(/(^node_modules\/three\/|^model\/car\.js|^drive\/(?:render|scenery|main)\.js|^src\/(?:earth-heights|place-data)\.js)/.test(input))
      throw Error('Unexpected startup dependency '+input);
  }
  return [...files].map(p=>p.replace(/^dist\//,'./'));
}
const menuCode=graph('drive/entry.js'),studioCode=graph('model/viewer.js');
// Discover all static imports in parallel, while HTML is still streaming.
const before=`(()=>{
  const paths=location.hash==='#showroom'?${JSON.stringify(studioCode)}:${JSON.stringify(menuCode)};
  for(const url of paths){
    const link=document.createElement('link');
    link.rel='modulepreload';link.href=url;
    document.head.append(link);
  }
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
await mkdir('dist/art',{recursive:true});
const fingerprint=createHash('sha256');
fingerprint.update(await readFile('drive/apex-27.jpg'));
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
await cp('drive/apex-27.jpg','dist/apex-27.jpg');
await cp('src','dist/src',{recursive:true});
