import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';

// These slots follow the CSS cascade. The game fills the empty ones before
// displaying the first frame, without inserting another stylesheet request.
const order=['style','hud','home','controller','review','tuning','graphics-check',
  'projection','mobile','tilt','race','race-hud','instruments','pavilion','workshop'];
const track=new Set(['hud','review','projection','mobile','race-hud','instruments']);

async function stylesheet(name){
  const source=await readFile('drive/'+name+'.css','utf8');
  const result=await transform(source,{loader:'css',legalComments:'none',minifyWhitespace:true,charset:'utf8'});
  return result.code;
}

export async function styles(){
  // Do I/O in parallel, but serialize in declaration order. Assigning keys
  // inside concurrent reads makes the engine URL depend on disk timing.
  const [arrival,...sheets]=await Promise.all(['arrival',...order].map(stylesheet));
  const driving={};
  const menu=order.map((name,i)=>{
    if(!track.has(name))return '<style>'+sheets[i]+'</style>';
    driving[name]=sheets[i];
    return '<style data-driving-style="'+name+'"></style>';
  }).join('');
  console.log('STYLES',Buffer.byteLength(menu),'menu',Buffer.byteLength(JSON.stringify(driving)),
    'driving',Object.keys(driving).join(' '));
  return {arrival,menu,driving};
}
