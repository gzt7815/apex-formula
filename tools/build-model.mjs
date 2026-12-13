import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const font=async (name,style)=> (await readFile('node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+style+'.woff2')).toString('base64');
const css=(await readFile('model/style.css','utf8'))
  .replace('BARLOW',await font('barlow-condensed','800-italic'))
  .replace('RAJ',await font('rajdhani','600-normal'));
const {outputFiles,metafile}=await build({entryPoints:['model/viewer.js'],bundle:true,write:false,
  minify:true,metafile:true,format:'iife',legalComments:'none',target:'es2022'});
if (Object.keys(metafile.inputs).some(f=>f.startsWith('src/'))) throw Error('Viewer must be independent of physics');
const credits=await Promise.all(['three','@fontsource/rajdhani','@fontsource/barlow-condensed']
  .map(name=>readFile('node_modules/'+name+'/LICENSE','utf8')));
const html=(await readFile('model/index.html','utf8')).replace('/*STYLE*/',()=>css)
  .replace('/*BUNDLE*/',()=>outputFiles[0].text)
  .replace('</body>',()=>'<script type="text/plain" id="licenses">'+credits.join('\n')+'</script></body>');
await mkdir('outputs',{recursive:true});
await writeFile('outputs/APEX-SF25.html',html);
console.log('Standalone viewer',Math.round(Buffer.byteLength(html)/1024),'KiB');