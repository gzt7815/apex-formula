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
  let surfaces,outline;
  try{
    const graphics=await browser.newPage();
    await graphics.addScriptTag({content:compiled.outputFiles[0].text});
    surfaces=await graphics.evaluate(()=>Catalogue.plates());
    outline=await graphics.evaluate(()=>Catalogue.ghostOutline());
  }finally{await browser.close();}
  const {positions,faces,lines}=outline;
  const mesh=Buffer.concat([
    Buffer.from(new Uint32Array([positions.length/3,faces.length,lines.length]).buffer),
    Buffer.from(new Float32Array(positions).buffer),
    Buffer.from(new Uint16Array(faces).buffer),
    Buffer.from(new Uint16Array(lines).buffer)
  ]);
  const ghost='./art/ghost-'+createHash('sha256').update(mesh).digest('hex').slice(0,14)+'.bin';
  await writeFile('dist/'+ghost,mesh);
  console.log('Ghost mesh',positions.length/3,'vertices',faces.length/3,'triangles',lines.length/2,'edges',mesh.length,'bytes');
  const rows={},layers=[],portraits={};
  // One selected full-resolution car can appear before the browser has
  // finished the GL programs. No extra render, pose, or source artwork.
  for(const [i,{id,paint,rgba}] of surfaces.entries()){
    const key=id+'-'+paint,photo=sharp(Buffer.from(rgba,'base64'));
    const full=await photo.clone().webp({quality:93,alphaQuality:100,effort:5}).toBuffer();
    const file='art/bay-'+createHash('sha256').update(full).digest('hex').slice(0,14)+'.webp';
    await writeFile('dist/'+file,full);
    portraits[key]=file;
    console.log('Workshop',key,full.length,'bytes');
    const input=await photo.resize(width,height,{fit:'contain',background:'#00000000'}).png().toBuffer();
    layers.push({input,left:0,top:i*height});
    rows[key]=i;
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
  return {ghost,plates:{rows,portraits,full:await encode(width,height),small:await encode(432,192)}};
}
