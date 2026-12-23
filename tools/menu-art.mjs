import {fingerprint} from './fingerprint.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import sharp from 'sharp';

// Each source is rendered once. Only the requested pixel density travels
// to the browser. The opening preload and the gallery use the same URLs.
async function save(path,data){
  await writeFile('dist/'+path,data);
  return './'+path+'?v='+fingerprint(data);
}

async function candidates(name,source,full,original,widths,quality){
  const urls=[],sizes=[];
  for(const width of widths){
    const data=await sharp(source).resize(width)
      .webp({quality,effort:5,smartSubsample:true}).toBuffer();
    const url=await save('art/'+width+'/'+name+'.webp',data);
    urls.push(url+' '+width+'w');
    sizes.push([width,data.length]);
  }
  const src=await save('art/'+name+'.webp',full);
  urls.push(src+' '+original+'w');
  console.log('COVER',name,JSON.stringify([...sizes,[original,full.length]]));
  return {src,srcset:urls.join(', ')};
}

export async function menuArt(covers){
  const widths=[1280,1600,1920];
  await Promise.all(widths.map(w=>mkdir('dist/art/'+w,{recursive:true})));
  // Publish exactly the supplied four-second film, including its mixed audio.
  const intro=await readFile('drive/art/gzone-track.mp4');
  const art={
    intro:await save('art/gzone-track.mp4',intro),
    // Mirror the cover/contain breakpoints in pavilion.css. Allow for
    // horizontal cropping when the slot is narrower than the photograph.
    sizes:'(max-aspect-ratio:3/2) 100vw, (min-aspect-ratio:19/10) 177.77vh, (min-aspect-ratio:16/9) 100vw, 177.77vh'
  };
  // Encode the trackside photograph at its native resolution. An inline
  // thumbnail survives a stalled request. The other views remain opt-in.
  const master=await readFile('drive/art/eau-rouge.png');
  const {width}=await sharp(master).metadata();
  const sources=[];
  for(const w of [800,1280,1600,width]){
    const path='art/'+(w===width?'':w+'/')+'eau-rouge.avif';
    if(w===800)await mkdir('dist/art/800',{recursive:true});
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
  const previews={spa:await preview(master,420)};
  for(const shot of ['pavilion','cockpit','rear','events']){
    const source=covers[shot]??await readFile('drive/art/'+shot+'.jpg');
    let photo;
    for(const quality of shot==='pavilion'?[82,79,76,73,69]:[89]){
      photo=await sharp(source).webp({quality,effort:5,smartSubsample:true}).toBuffer();
      if(shot!=='pavilion'||photo.length<120*1024)break;
    }
    if(shot==='events'){
      await writeFile('dist/art/events.webp',photo);
      art.events=fingerprint(photo);
    }else art[shot]=await candidates(shot,source,photo,2880,widths,shot==='pavilion'?84:89);
    if(shot==='events')previews.events=await preview(source,390);
  }
  return {art,previews};
}
