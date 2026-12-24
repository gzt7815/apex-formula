// Package the same modules published in the game's timing/ folder.
// Use the esbuild version pinned by the game, without a second toolchain.
import {build} from 'esbuild';
import {existsSync} from 'node:fs';
import {cp,mkdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
process.chdir(root);
await mkdir('dist/.openai',{recursive:true});
// An owner-only service checkout may include the separate private
// handler. Never copy it into the game or its Pages output.
const entry=existsSync('private/index.js')?'private/index.js':'worker/index.js';
await build({entryPoints:[entry],format:'esm',target:'es2022',platform:'neutral',
  loader:{'.html':'text','.css':'text'},
  define:{GZONE_EVENT_CLIENT:JSON.stringify(await readFile('worker/event-editor.js','utf8'))},
  bundle:true,charset:'utf8',legalComments:'none',outfile:'dist/server/index.js'});
await cp('.openai/hosting.json','dist/.openai/hosting.json');
// The publishing helper includes drizzle/ once under dist/.openai/.
