import { build } from 'esbuild';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { hostCountry } from '../src/calendar.js';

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
// Both modes use the same car and renderer library in one revision-stamped page.
// Only the selected mode creates a canvas and registers event handlers.
const {outputFiles}=await build({stdin:{resolveDir:process.cwd(),contents:`
  addEventListener('hashchange',()=>location.reload());
  if(location.hash==='#showroom'){
    document.title='APEX × SF-25 · 27 号赛车展厅';
    document.querySelector('style').textContent=${JSON.stringify(fonts+css.slice(css.indexOf(':root')))};
    document.body.innerHTML=${JSON.stringify(studio)};
    import('./model/viewer.js');
  } else import('./drive/main.js');`},
  bundle:true,write:false,minify:true,format:'iife',legalComments:'none',target:'es2022'});
const html=(await read('drive/index.html')).replace('REVISION',sha)
  .replace('/*STYLE*/',()=>fonts).replace('/*DRIVE*/',(await Promise.all(['style','home','controller','review','tuning','graphics-check','projection','mobile','race'].map(name=>read('drive/'+name+'.css')))).join('\n'))
  .replace('/*BUNDLE*/',()=>outputFiles[0].text)
  .replace('</body>',()=>'<script type="text/plain" id="licenses">'+credits.join('\n')+'</script></body>');
await mkdir('dist',{recursive:true});
await mkdir('dist/flags',{recursive:true});
for(const iso of new Set(Object.values(hostCountry))){
  await cp('node_modules/flag-icons/flags/4x3/'+iso+'.svg','dist/flags/'+iso+'.svg');
}
await writeFile('dist/index.html',html);
await cp('src','dist/src',{recursive:true});
