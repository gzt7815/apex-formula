import { registerHooks } from 'node:module';
import { readdir, readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import assert from 'node:assert/strict';

const sha = process.env.GITHUB_SHA;
if (process.env.GITHUB_ACTIONS !== 'true' || process.env.GITHUB_REPOSITORY !== 'gzt7815/apex-formula' ||
    process.env.GITHUB_REF !== 'refs/heads/main' || !/^[a-f0-9]{40}$/.test(sha)) {
  throw Error('Tests run only in the main branch GitHub Pages workflow.');
}
const site = 'https://gzt7815.github.io/apex-formula/';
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
await fromPages('', html => html.includes('<meta name="revision" content="' + sha + '">'));
await Promise.all(files.map(async file => {
  const local = new URL(file, sourceRoot);
  const expected = await readFile(local, 'utf8');
  const body = await fromPages('src/' + file, content => content === expected);
  sources.set(local.href, body);
}));
console.log('Testing', site, sha, sources.size, 'published modules');
registerHooks({
  load(url, context, nextLoad) {
    if (!url.startsWith(sourceRoot.href)) return nextLoad(url, context);
    if (!sources.has(url)) throw Error('Unverified module: ' + url);
    return { format:'module', shortCircuit:true, source:sources.get(url) };
  }
});

export async function openSite(page, hash='', waitUntil='load') {
  const response = await page.goto(site + revision + hash,{waitUntil});
  assert.equal(response.status(), 200);
  assert.equal(page.url(), site + revision + hash);
  assert.equal(await page.locator('meta[name="revision"]').getAttribute('content'), sha);
}
