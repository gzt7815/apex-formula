import {build,transform} from 'esbuild';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {fingerprint} from './fingerprint.mjs';
import {duel} from '../timing/worker/duel.js';
import {rounds} from '../src/venues.js';

const read=name=>readFile('drive/community/'+name,'utf8');

// No static edge from either the garage or the engine. Optional surfaces
// carry their own content and styles, and only their URLs enter the page.
async function feature(name,limit,define){
  const {outputFiles:[file]}=await build({
    entryPoints:['drive/community/'+name+'.js'],bundle:true,format:'esm',target:'es2022',
    legalComments:'none',charset:'utf8',minify:true,write:false,define
  });
  const size=gzipSync(file.contents).length;
  if(size>limit*1024)throw Error('Check optional dependencies for '+name+' '+size);
  const path='./code/'+name+'-'+fingerprint(file.contents)+'.js';
  await writeFile('dist/'+path,file.contents);
  console.log('OPTIONAL',name,file.contents.length,'gzip',size);
  return path;
}

async function css(name){
  const sheet=await transform(await read(name+'.css'),{loader:'css',minify:true,charset:'utf8'});
  return JSON.stringify(sheet.code);
}

export async function extras(version){
  const news=JSON.parse(await read('notices.json'));
  news.activities.unshift(duel);
  if(news.updates[0]?.version!==version||news.updates.some(x=>!x.title||!x.notes?.length))
    throw Error('Write a player-facing update for v'+version);
  for(const event of news.activities){
    const timed=event.start&&event.end&&[event.start,event.end].every(t=>/(Z|[+-]\d\d:\d\d)$/.test(t))&&
      Date.parse(event.start)<Date.parse(event.end);
    if(!event.title||!event.detail||!(event.idea===true?!event.start&&!event.end:timed))
      throw Error('Each event needs a proposal flag or a valid interval with time zone');
  }
  await mkdir('dist/code',{recursive:true});
  // Leave historical copy out of the current announcement. Only the
  // disclosure in the bulletin requests this content-addressed file.
  const [latest,...past]=news.updates;
  let archive='';
  if(past.length){
    const data=JSON.stringify(past);
    archive='./code/bulletins-'+fingerprint(data)+'.json';
    await writeFile('dist/'+archive,data);
    console.log('OPTIONAL bulletin history',past.length,'gzip',gzipSync(data).length);
  }
  return {
    news:await feature('news',4,{APEX_NEWS:JSON.stringify({latest,archive,activities:news.activities}),APEX_NEWS_CSS:await css('news')}),
    duel:await feature('duel',6,{APEX_DUEL_CSS:await css('duel')}),
    highlights:await feature('highlights',5,{APEX_FILMS_CSS:await css('highlights')}),
    recording:await feature('recorder',4,{}),
    submit:await feature('submission',14,{
      APEX_CIRCUITS:JSON.stringify(rounds.map(({id,name})=>[id,name])),
      APEX_SUBMIT_CSS:await css('submission'),
      APEX_SUBMIT_HTML:JSON.stringify((await read('submission.html')).replace(/>\s+</g,'><'))
    })
  };
}
