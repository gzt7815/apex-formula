import sharp from 'sharp';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {hostCountry} from '../src/circuits/calendar.js';
import {venues,venue} from '../src/circuits/venues.js';
import {fitCourse} from '../src/driving/racing-line.js';
import {heights} from '../src/circuits/data/earth-heights.js';
import {ridges} from '../src/circuits/data/earth-ridges.js';
import {places} from '../src/circuits/data/place-data.js';
import {waterfronts} from '../src/circuits/data/waterfront-data.js';
import {fingerprint} from './fingerprint.mjs';

async function flag(source,width){
  const data=await sharp(source).resize(width,width*3/4).webp({lossless:true}).toBuffer();
  return 'data:image/webp;base64,'+data.toString('base64');
}

export async function surveys(){
  // The small icons live with the circuit cards. Bake the larger texture
  // into its own venue, so it arrives without another connection or decode
  // callback mutating a live WebGL texture after the driver takes control.
  const emblems={},cloth={},sheets={};
  for(const iso of new Set(Object.values(hostCountry))){
    const svg=await readFile('node_modules/flag-icons/flags/4x3/'+iso+'.svg');
    emblems[iso]=await flag(svg,80);
    cloth[iso]=await flag(svg,512);
  }
  console.log('Host emblems',Object.keys(emblems).length,JSON.stringify(emblems).length,'inline bytes');
  await mkdir('dist/survey',{recursive:true});
  for(const {id,source} of venues){
    const flag=cloth[hostCountry[id]];
    if(!flag||!heights[source]||!ridges[source]||!places[source])throw Error('Missing survey '+id);
    const file=JSON.stringify({source,heights:heights[source],ridges:ridges[source],
      places:places[source],waterfronts:waterfronts[source],line:fitCourse(venue(id)),flag});
    const path='survey/'+id+'-'+fingerprint(file)+'.json';
    await writeFile('dist/'+path,file);
    sheets[source]='./'+path;
    console.log('SURVEY',id,Buffer.byteLength(file),'bytes',flag.length,'flag characters');
  }
  return {emblems,sheets};
}
