import {appendFile,readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {compileCatalogue} from './car-art.mjs';

// Hash the exact browser program including its transitive model imports.
// A release number or a change to the menu must not invalidate the garage.
const {packages}=JSON.parse(await readFile('package-lock.json','utf8'));
delete packages[''].version;
const common=[process.platform,process.arch,process.version,JSON.stringify(packages),
  ...await Promise.all(['tools/art-keys.mjs','tools/art-cache.mjs','tools/fingerprint.mjs'].map(f=>readFile(f)))];
function key(...inputs){
  const hash=createHash('sha256');
  for(const data of common.concat(inputs))hash.update(createHash('sha256').update(data).digest());
  return hash.digest('hex');
}
const cars=key(await readFile('tools/car-art.mjs'),await readFile('src/graphics/ghost-mesh.js'),
  execFileSync('google-chrome',['--version']),await compileCatalogue());
const menu=key(await readFile('tools/menu-art.mjs'),await readFile('drive/art/eau-rouge.png'),
  await readFile('drive/art/events.jpg'));
await appendFile(process.env.GITHUB_OUTPUT,'cars='+cars+'\nmenu='+menu+'\n');
