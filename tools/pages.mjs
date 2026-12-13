import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const sha = process.env.GITHUB_SHA;
if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('Missing GitHub revision');
const viewer = await readFile('outputs/APEX-AX25.html', 'utf8');
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', viewer.replace('<head>',
  '<head><meta name="revision" content="' + sha + '"><link rel="icon" href="data:,">'));
await cp('src', 'dist/src', { recursive: true });
