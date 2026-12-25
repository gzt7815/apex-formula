import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';

// These slots follow the CSS cascade. The game fills the empty ones before
// displaying the first frame, without inserting another stylesheet request.
const order=['style','hud/hud','garage/home','controls/controller','hud/review',
  'garage/tuning','garage/benchmark-button','view/graphics-check','hud/projection','hud/mobile','controls/tilt',
  'garage/race','hud/race-hud','hud/instruments','hud/weather','garage/pavilion','garage/workshop',
  'garage/technical','controls/buttons','garage/paddock','garage/modes','garage/qualifying','garage/track-picker'];

async function stylesheet(name){
  const source=await readFile('drive/'+name+'.css','utf8');
  const result=await transform(source,{loader:'css',legalComments:'none',minify:true,charset:'utf8'});
  return result.code;
}

export async function styles(){
  // Do I/O in parallel, but serialize in declaration order. Assigning keys
  // inside concurrent reads makes the engine URL depend on disk timing.
  const [arrival,charts,...sheets]=await Promise.all(['startup/arrival','hud/review-charts',...order].map(stylesheet));
  const driving={},panels={};
  const onDemand=['garage/technical','garage/tuning','view/graphics-check'];
  const menu=order.map((path,i)=>{
    if(onDemand.includes(path)){
      const name=path.split('/')[1];
      panels[name]=sheets[i];
      return '<style data-panel-style="'+name+'"></style>';
    }
    if(!path.startsWith('hud/'))return '<style>'+sheets[i]+'</style>';
    const name=path.slice(4);
    driving[name]=sheets[i];
    return '<style data-driving-style="'+name+'"></style>';
  }).join('');
  console.log('STYLES',Buffer.byteLength(menu),'menu',Buffer.byteLength(JSON.stringify(driving)),
    'driving',Buffer.byteLength(JSON.stringify(panels)),'on demand',Object.keys(panels).join(' '));
  return {arrival,menu,driving,charts,panels};
}
