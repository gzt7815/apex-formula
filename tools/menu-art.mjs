import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import sharp from 'sharp';

// Each source is rendered once. Only the requested pixel density travels
// to the browser. The opening preload and the gallery use the same URLs.
const fingerprint=data=>createHash('sha256').update(data).digest('hex').slice(0,14);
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
  const src=await save((name==='apex-27'?'':'art/')+name+'.webp',full);
  urls.push(src+' '+original+'w');
  console.log('COVER',name,JSON.stringify([...sizes,[original,full.length]]));
  return {src,srcset:urls.join(', ')};
}

export async function menuArt(covers){
  const widths=[1280,1600,1920];
  await Promise.all(widths.map(w=>mkdir('dist/art/'+w,{recursive:true})));
  const intro=await sharp(covers.intro).webp({quality:82,effort:6,smartSubsample:true}).toBuffer();
  const light=await sharp(covers.intro).resize(896).webp({quality:78,effort:5}).toBuffer();
  const art={
    light:await save('art/apex-27.webp',light),
    intro:await candidates('apex-27',covers.intro,intro,2048,[1280,1600],84),
    // Mirror the cover/contain breakpoints in pavilion.css. Allow for
    // horizontal cropping when the slot is narrower than the photograph.
    sizes:'(max-aspect-ratio:3/2) 100vw, (min-aspect-ratio:19/10) 177.77vh, (min-aspect-ratio:16/9) 100vw, 177.77vh'
  };
  const previews={};
  for(const shot of ['pavilion','cockpit','rear','events']){
    const source=covers[shot]??await readFile('drive/art/'+shot+'.jpg');
    let photo;
    for(const quality of shot==='pavilion'?[82,79,76,73,69]:[89]){
      photo=await sharp(source).webp({quality,effort:5,smartSubsample:true}).toBuffer();
      if(shot!=='pavilion'||photo.length+intro.length<170*1024)break;
    }
    if(shot==='events'){
      await writeFile('dist/art/events.webp',photo);
      art.events=fingerprint(photo);
    }else art[shot]=await candidates(shot,source,photo,2880,widths,shot==='pavilion'?84:89);
    if(shot==='pavilion'||shot==='events'){
      const thumbnail=await sharp(source).resize({width:shot==='pavilion'?640:510}).webp({quality:67}).toBuffer();
      previews[shot]='data:image/webp;base64,'+thumbnail.toString('base64');
      console.log(shot,thumbnail.length,'inline bytes,',photo.length,'full bytes');
    }
  }
  return {art,previews};
}
