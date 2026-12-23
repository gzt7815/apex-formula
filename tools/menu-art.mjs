import {fingerprint} from './fingerprint.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import sharp from 'sharp';

// Reuse the same URL for the opening preload and the fixed background.
async function save(path,data){
  await writeFile('dist/'+path,data);
  return './'+path+'?v='+fingerprint(data);
}

export async function menuArt(){
  await Promise.all([800,1280,1600].map(w=>mkdir('dist/art/'+w,{recursive:true})));
  const intro=await readFile('drive/art/gzone-track.mp4');
  const art={intro:await save('art/gzone-track.mp4',intro)};
  // Encode the trackside photograph at its native resolution. An inline
  // thumbnail survives a stalled request.
  const master=await readFile('drive/art/eau-rouge.png');
  const {width}=await sharp(master).metadata();
  const sources=[];
  for(const w of [800,1280,1600,width]){
    const path='art/'+(w===width?'':w+'/')+'eau-rouge.avif';
    let data;
    for(const quality of [56,50,45,40]){
      data=await sharp(master).resize(w).avif({quality,effort:5,chromaSubsampling:'4:2:0'}).toBuffer();
      if(data.length<=106*1024||w===width)break;
    }
    const src=await save(path,data);
    sources.push(src+' '+w+'w');
    console.log('SPA',w,data.length);
    if(w===width)art.spa={src,srcset:sources.join(', '),
      sizes:'(orientation:portrait) 120vw, (min-aspect-ratio:2/1) 200vh, (min-aspect-ratio:16/9) 100vw, 177.77vh'};
  }
  const preview=async(source,width)=>'data:image/webp;base64,'+
    (await sharp(source).resize(width).webp({quality:60}).toBuffer()).toString('base64');
  // The event strip is shared by all menus and travels inline only.
  const previews={spa:await preview(master,420),
    events:await preview(await readFile('drive/art/events.jpg'),390)};
  return {art,previews};
}
