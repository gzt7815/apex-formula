import {build,transform} from 'esbuild';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {brandSvg} from '../model/parts/wordmark.js';

// A public login page with its own lifecycle. No private artwork,
// gameplay or roster data goes into the Pages deployment.
export async function betaPage({sha,version,icon,art}){
  const [page,css,script]=await Promise.all([
    readFile('drive/beta/index.html','utf8'),
    readFile('drive/beta/entry.css','utf8').then(s=>transform(s,{loader:'css',minify:true})),
    build({entryPoints:['drive/beta/entry.js'],bundle:true,write:false,minify:true,
      format:'iife',charset:'utf8',target:'es2022',legalComments:'none'})
  ]);
  const code=script.outputFiles[0].text;
  if(/<\/script|<!--/i.test(code))throw Error('Unsafe beta page script');
  const brand='data:image/svg+xml,'+encodeURIComponent(brandSvg());
  const html=page.replace('REVISION',sha).replace('GAME_VERSION',version).replace('GAME_ICON',icon)
    .replace('<!--WORDMARK-->','<img src="'+brand+'" alt="GZone Track">')
    .replace('COVER',art.spa.src).replace('CANDIDATES',art.spa.srcset)
    .replace('/*ENTRY_STYLE*/',()=>css.code).replace('/*ENTRY_JS*/',()=>code);
  await mkdir('dist/beta',{recursive:true});
  await writeFile('dist/beta/index.html',html);
}
