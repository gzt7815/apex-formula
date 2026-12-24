import {transform} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {fingerprint} from './fingerprint.mjs';
import {buttonRate,packButton} from '../src/button-cues.js';

export async function audioAssets(){
  const read=file=>readFile(file,'utf8');
  // The audio thread and legacy fallback consume the same self-contained
  // module. It travels with the engine, including on a cache hit.
  const motorSource=await read('src/v6-audio.js');
  const motor=await transform(motorSource,{format:'esm',minify:true,target:'es2022'});
  // Include the short switch recordings in the first response. Only
  // accept canonical PCM WAVs so no metadata or headers play as audio.
  const buttons={};
  for(const name of ['move','tap','select','back']){
    const wav=await readFile('drive/audio/switches/'+name+'.wav');
    if(wav.length<=44||wav.length%2||wav.toString('ascii',0,4)!=='RIFF'||
      wav.toString('ascii',8,16)!=='WAVEfmt '||wav.readUInt32LE(16)!==16||
      wav.readUInt16LE(20)!==1||wav.readUInt16LE(22)!==1||wav.readUInt32LE(24)!==buttonRate||
      wav.readUInt16LE(34)!==16||wav.toString('ascii',36,40)!=='data'||wav.readUInt32LE(40)!==wav.length-44)
      throw Error('Expected mono 16-bit PCM at '+buttonRate+' Hz for '+name);
    const pcm=Float32Array.from({length:(wav.length-44)/2},(_,i)=>wav.readInt16LE(44+2*i)/32768);
    buttons[name]=Buffer.from(packButton(pcm)).toString('base64');
  }
  // Muted visits don't need to download the longer stereo pass.
  const pass=await readFile('drive/audio/switches/flyby.mp3');
  const flyby='./art/flyby-'+fingerprint(pass)+'.mp3';
  await writeFile('dist/'+flyby,pass);
  return {motor,audio:{
    buttons,flyby,
    music:'./src/menu-score.js?v='+fingerprint(await read('src/menu-score.js')),
    motor:'./src/v6-audio.js?v='+fingerprint(motorSource)
  }};
}
