// Package the same modules published in the game's timing/ folder.
// Use the esbuild version pinned by the game, without a second toolchain.
import {build} from 'esbuild';
import {cp,mkdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
process.chdir(root);
await mkdir('dist/.openai',{recursive:true});
await build({entryPoints:['worker/index.js'],format:'esm',target:'es2022',platform:'neutral',
  loader:{'.html':'text','.css':'text'},
  define:{GZONE_EVENT_CLIENT:JSON.stringify(await readFile('worker/event-editor.js','utf8'))},
  bundle:true,charset:'utf8',legalComments:'none',outfile:'dist/server/index.js'});
await cp('.openai/hosting.json','dist/.openai/hosting.json');
// The publishing helper includes drizzle/ once under dist/.openai/.
