import {build} from 'esbuild';
import {chromium} from 'playwright';
import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {writeFile} from 'node:fs/promises';

// Bake an alpha sheet once per release. The build only needs a graphics
// context. It never navigates to or serves a page, or takes a screenshot.
export async function catalogue(){
  const width=900,height=400;
  const compiled=await build({entryPoints:['tools/plates.js'],bundle:true,
    platform:'browser',format:'iife',globalName:'Catalogue',write:false,minify:true});
  const browser=await chromium.launch({channel:'chrome',headless:true,
    args:['--enable-unsafe-swiftshader','--mute-audio']});
  let surfaces;
  try{
    const graphics=await browser.newPage();
    await graphics.addScriptTag({content:compiled.outputFiles[0].text});
    surfaces=await graphics.evaluate(([w,h])=>Catalogue.plates(w,h),[width*2,height*2]);
  }finally{await browser.close();}
  const rows={},layers=[];
  for(const [i,{id,paint,rgba}] of surfaces.entries()){
    const input=await sharp(Buffer.from(rgba,'base64')).resize(width,height).png().toBuffer();
    layers.push({input,left:0,top:i*height});
    rows[id+'-'+paint]=i;
  }
  const strip=await sharp({create:{width,height:height*layers.length,channels:4,background:'#00000000'}})
    .composite(layers).png().toBuffer();
  async function encode(w,h){
    const plate=await sharp(strip).resize(w,h*layers.length)
      .webp({quality:91,alphaQuality:96,effort:5}).toBuffer();
    const file='art/garage-'+createHash('sha256').update(plate).digest('hex').slice(0,14)+'.webp';
    await writeFile('dist/'+file,plate);
    console.log('Garage',layers.length+' liveries,',w+' x '+h,plate.length+' bytes');
    return {file,width:w,height:h};
  }
  return {rows,full:await encode(width,height),small:await encode(432,192)};
}
