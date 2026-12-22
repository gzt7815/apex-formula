import {execFileSync} from 'node:child_process';
import {appendFile,readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';

const metadata=async file=>JSON.parse(await readFile(file,'utf8'));
export const {version}=await metadata('package.json');
const lock=await metadata('package-lock.json');
function parts(label){
  if(!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(label))throw Error('Expected a numeric release version');
  return label.split('.').map(Number);
}
const current=parts(version);
if(version!==lock.version||version!==lock.packages[''].version)throw Error('Update both package files');
if(process.env.GITHUB_EVENT_NAME==='push'){
  const previous=parts(JSON.parse(execFileSync('git',['show','HEAD^:package.json'],{encoding:'utf8'})).version);
  const first=current.findIndex((n,i)=>n!==previous[i]);
  if(first===-1||current[first]<previous[first])throw Error('Every published change needs a newer version');
}

// Measure the same minified files the browser receives. The actual wire
// transfer, cold and warm, is checked separately against Pages in Chrome.
export async function reportSize(html,drive,sheets){
  const gzip=data=>gzipSync(data).length;
  async function bytes(path){return gzip(await readFile('dist/'+path));}
  const engine=await Promise.all(drive.map(bytes));
  const courses=await Promise.all(Object.values(sheets).map(bytes));
  const sizes={version,html:gzip(html),drive:engine.reduce((a,b)=>a+b,0),
    files:engine.length,venues:courses.length,largestVenue:Math.max(...courses)};
  console.log('RELEASE',JSON.stringify(sizes));
  const kb=n=>(n/1024).toFixed(1)+' KiB';
  await appendFile(process.env.GITHUB_STEP_SUMMARY,[
    '### APEX Formula v'+version+' · 构建体积（gzip）','',
    '| 首页 | 驾驶新增代码 | 赛道数量 | 最大单站数据 |',
    '| --- | --- | --- | --- |',
    '| '+kb(sizes.html)+' | '+kb(sizes.drive)+' · '+sizes.files+' 个文件 | '+sizes.venues+' | '+kb(sizes.largestVenue)+' |',''
  ].join('\n'));
  if(sizes.html>244*1024||sizes.drive>450*1024||sizes.files>4||sizes.venues!==24||sizes.largestVenue>100*1024)
    throw Error('Check the release size or unexpected module dependencies');
}
