import {build} from 'esbuild';
import {chromium} from 'playwright';
import sharp from 'sharp';
import {fingerprint} from './fingerprint.mjs';
import {writeFile} from 'node:fs/promises';
import {gzipSync,gunzipSync} from 'node:zlib';
import {unpackGhost} from '../src/ghost-mesh.js';

// The compiler hands us one continuous WebGL buffer. Pack only the two
// 16-bit ranges. Compare every reconstructed byte before publishing it.
function compressGhost(raw,n,faces){
  const coded=Buffer.from(raw);
  coded.writeUInt32LE(0x41505833);
  function delta(offset,count,stride){
    for(let i=0;i<count;i++){
      const value=raw.readUInt16LE(offset+2*i)-(i<stride?0:raw.readUInt16LE(offset+2*(i-stride)));
      coded[offset+i]=value;
      coded[offset+count+i]=value>>8;
    }
  }
  delta(60,n*3,3);
  delta(60+n*10,faces,1);
  const mesh=gzipSync(coded,{level:9}),plain=gunzipSync(mesh);
  const data=unpackGhost(plain.buffer.slice(plain.byteOffset,plain.byteOffset+plain.length));
  const restored=Buffer.concat([raw.subarray(0,12),...[data.hubs,data.positions,data.normals,data.parts,data.faces]
    .map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength))]);
  if(!restored.equals(raw))throw Error('Reference car changed during compression');
  return mesh;
}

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
    outline=await graphics.evaluate(()=>Catalogue.ghostOutlines());
  }finally{await browser.close();}
  const ghost={};
  for(const {id,n,faces,bytes} of outline){
    const raw=Buffer.from(bytes,'base64'),mesh=compressGhost(raw,n,faces);
    const file='./art/ghost-'+fingerprint(mesh)+'.bin';
    await writeFile('dist/'+file,mesh);
    ghost[id]=file;
    console.log('Ghost mesh',id,n,'vertices',faces/3,'triangles',raw.length,'raw',
      gzipSync(raw).length,'gzip',mesh.length,'packed bytes');
  }
  const rows={},layers=[],portraits={},entries={};
  // One selected full-resolution car can appear before the browser has
  // finished the GL programs. No extra render, pose, or source artwork.
  for(const [i,{id,paint,rgba}] of surfaces.entries()){
    const key=id+'-'+paint,photo=sharp(Buffer.from(rgba,'base64'));
    const full=await photo.clone().webp({quality:93,alphaQuality:100,effort:5}).toBuffer();
    const file='art/bay-'+fingerprint(full)+'.webp';
    await writeFile('dist/'+file,full);
    portraits[key]=file;
    // A race entry shows just the chosen livery. Avoid fetching either
    // the workshop atlas or a GL scene to draw a 210 CSS pixel thumbnail.
    const badge=await photo.clone().resize({width:420}).webp({quality:78,alphaQuality:88}).toBuffer();
    entries[key]='art/entry-'+fingerprint(badge)+'.webp';
    await writeFile('dist/'+entries[key],badge);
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
    const file='art/garage-'+fingerprint(plate)+'.webp';
    await writeFile('dist/'+file,plate);
    console.log('Garage',layers.length+' liveries,',w+' x '+h,plate.length+' bytes');
    return {file,width:w,height:h};
  }
  return {ghost,plates:{rows,portraits,entries,full:await encode(width,height),small:await encode(432,192)}};
}
