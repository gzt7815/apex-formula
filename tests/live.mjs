import { registerHooks } from 'node:module';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const sha = process.env.GITHUB_SHA;
if (process.env.GITHUB_ACTIONS !== 'true' || process.env.GITHUB_REPOSITORY !== 'gzt7815/gzone-track' ||
    process.env.GITHUB_REF !== 'refs/heads/main' || !/^[a-f0-9]{40}$/.test(sha)) {
  throw Error('Tests run only in the main branch GitHub Pages workflow.');
}
const site = 'https://gzt7815.github.io/gzone-track/';
const revision = '?revision=' + sha;
const sourceRoot = new URL('../src/', import.meta.url);
const files = (await readdir(sourceRoot, {recursive:true})).filter(f => f.endsWith('.js'));
const sources = new Map();

// Fetch the deployed bytes. The checkout is only used to detect stale or modified responses.
async function fromPages(path, check) {
  const url = site + path + revision;
  for (let attempt = 1; attempt <= 24; attempt++) {
    try {
      const response = await fetch(url, {redirect:'error', cache:'no-store', signal:AbortSignal.timeout(12000)});
      if (!response.ok) throw Error('HTTP ' + response.status);
      const body = await response.text();
      if (check(body)) return body;
      throw Error('Published content does not match ' + sha);
    } catch (error) {
      if (attempt === 24) throw new Error(url, {cause:error});
      console.log('Waiting for Pages:', url, error.message);
      await wait(5000);
    }
  }
}
// Also used for shared modules outside src/. Never import a checkout fallback.
export async function publishedModule(path){
  const expected=await readFile(new URL('../'+path,import.meta.url),'utf8');
  const body=await fromPages(path,text=>text===expected);
  return import('data:text/javascript;base64,'+Buffer.from(body).toString('base64'));
}
// The physics runner forks one process per test file. Only that job shares
// the response bodies, for the lifetime of one runner and one main revision.
const snapshot=join(process.env.RUNNER_TEMP,'published-'+sha+'.json');
const {version}=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
export let publishedAssets;
if(process.env.GZONE_UNIT_SNAPSHOT==='1'){
  const published=JSON.parse(await readFile(snapshot,'utf8'));
  assert.equal(published.sha,sha);
  assert.equal(published.version,version);
  assert.equal(published.files.length,files.length);
  publishedAssets=published.assets;
  for(const [url,body] of published.files)sources.set(url,body);
  await Promise.all(files.map(async file=>{
    const url=new URL(file,sourceRoot);
    // Only share bytes verified against the current checkout. No disk fallback.
    if(sources.get(url.href)!==await readFile(url,'utf8'))throw Error('Unexpected published module '+file);
  }));
}else{
  const page=await fromPages('', html => html.includes('<meta name="revision" content="' + sha + '">')&&
    html.includes('<meta name="game-version" content="'+version+'">')&&html.includes('>v'+version+'</span>'));
  publishedAssets=JSON.parse(page.match(/<script [^>]*id="game-assets"[^>]*>([^<]+)<\/script>/)[1]);
  console.log('Published GZone Track v'+version);
  await Promise.all(files.map(async file => {
    const local = new URL(file, sourceRoot);
    const expected = await readFile(local, 'utf8');
    const body = await fromPages('src/' + file, content => content === expected);
    sources.set(local.href, body);
  }));
  console.log('Testing', site, sha, sources.size, 'published modules');
  if(process.argv[2]==='--snapshot')
    await writeFile(snapshot,JSON.stringify({sha,version,assets:publishedAssets,files:[...sources]}),{flag:'wx'});
}
registerHooks({
  load(url, context, nextLoad) {
    if (!url.startsWith(sourceRoot.href)) return nextLoad(url, context);
    if (!sources.has(url)) throw Error('Unverified module: ' + url);
    return { format:'module', shortCircuit:true, source:sources.get(url) };
  }
});

// Navigation and performance suites use a returning driver. A null name
// leaves storage untouched, including for the first-visit and rename cases.
export async function openSite(page, hash='', waitUntil='load', driver='试车手') {
  if(driver)await page.addInitScript(name=>{
    try{
      if(!localStorage.getItem('apex.timing.name'))localStorage.setItem('apex.timing.name',name);
    }catch{}
  },driver);
  const response = await page.goto(site + revision + hash,{waitUntil});
  assert.equal(response.status(), 200);
  assert.equal(page.url(), site + revision + hash);
  assert.equal(await page.locator('meta[name="revision"]').getAttribute('content'), sha);
}

// Inject before navigation. Fail either immediately on a legacy engine or
// after one inline module has already been created on a modern engine.
export function restrictModules(page,partial=false){
  return page.addInitScript(partial=>{
    if(!partial){
      const supports=HTMLScriptElement.supports.bind(HTMLScriptElement);
      HTMLScriptElement.supports=key=>key==='importmap'?false:supports(key);
    }
    const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
    const probe=window.scriptProbe={created:0,released:0};
    const urls=new Set();
    URL.createObjectURL=file=>{
      if(file.type!=='text/javascript')return create(file);
      if(!partial||probe.created)throw Error('Script blob unavailable');
      const url=create(file);
      urls.add(url);probe.created++;
      return url;
    };
    URL.revokeObjectURL=url=>{
      if(urls.delete(url))probe.released++;
      return revoke(url);
    };
  },partial);
}
