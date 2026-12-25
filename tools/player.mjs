import {surveyModule} from './route-code.mjs';
import {rollup} from '@rollup/wasm-node';
import {build,transform as compile} from 'esbuild';
import {resolve,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';

// Each dependency is evaluated once, including modules reused by the race.
// The same menu can start from the document or from ordinary external files.
// Blob modules have no base URL, so route only their literal imports through
// a bare prefix. Keep dynamic imports native, with no eval or global exports.
async function embeddedMenu(paths){
  const modules={};
  for(const path of paths){
    const {outputFiles}=await build({
      entryPoints:[resolve('dist',path)],write:false,bundle:true,minify:true,
      legalComments:'none',target:'es2022',format:'esm',charset:'utf8',
      plugins:[{name:'embedded-imports',setup(builder){
        builder.onResolve({filter:/^\.\//},({path})=>({path:'apex/'+path.slice(2),external:true}));
      }}]
    });
    const code=outputFiles[0].text;
    if(/<\/script|<!--/i.test(code))throw Error('Unsafe inline module '+path);
    modules[path]=code;
  }
  return modules;
}
export async function player(define,atlasPattern){
  const menu=resolve('drive/entry.js'),studio=resolve('model/viewer.js');
  const drive=resolve('drive/main.js'),inspect=resolve('drive/garage/inspection.js'),service=resolve('drive/garage/service-demo.js');
  // The race entry is optional, but the event picker also needs its grid
  // choices. Classify the common dependencies without preloading the AI.
  const sharedWith=[drive,inspect,service,resolve('src/race/race.js')];
  const vendor=resolve('node_modules/three')+sep;
  const path=id=>relative(process.cwd(),id).split(sep).join('/');
  const optimize={format:'esm',legalComments:'none',target:'es2022',charset:'utf8'};
  const bundle=await rollup({
    // The recovery URL uses a native import of the output file. Keep
    // the same public exports on that file as on the source entry.
    input:{garage:menu,exhibit:studio,main:drive,service},preserveEntrySignatures:'allow-extension',
    plugins:[{
      name:'player',
      resolveId(source){
        if(atlasPattern.test(source))return resolve('drive/startup/survey-store.js');
        if(source==='three'||source.startsWith('three/'))return fileURLToPath(import.meta.resolve(source));
      },
      async transform(code,id){
        for(const name of ['routes','widths'])if(id===resolve('src/circuits/data/'+name+'.js'))
          return {code:surveyModule(name),map:null};
        if(!code.includes('APEX_'))return;
        const result=await compile(code,{...optimize,sourcefile:id,define});
        return {code:result.code,map:null};
      },
      async renderChunk(code){
        const result=await compile(code,{...optimize,minify:true});
        return {code:result.code,map:null};
      }
    }]
  });
  const roots=new Map();
  function membership(entry,id,graph){
    if(!roots.has(entry)){
      const seen=new Set();
      const visit=key=>{
        if(seen.has(key))return;
        seen.add(key);
        // Never follow a dynamic import from the initial menu.
        for(const link of graph.getModuleInfo(key)?.importedIds??[])visit(link);
      };
      visit(entry);
      roots.set(entry,seen);
    }
    return roots.get(entry).has(id);
  }
  const {output}=await bundle.write({
    dir:'dist/code',format:'es',onlyExplicitManualChunks:true,
    entryFileNames:'[name]-[hash].js',chunkFileNames:'[name]-[hash].js',
    manualChunks(id,graph){
      const exhibition=membership(studio,id,graph);
      if(membership(menu,id,graph)){
        // The menu imports the engine on demand. Importing the menu back
        // from the engine makes an unrelated menu edit rotate every URL
        // in that cycle. Keep shared data independent of both entry points.
        if(exhibition)return 'common';
        if(sharedWith.some(entry=>membership(entry,id,graph)))return 'shared';
        return 'garage';
      }
      if(id.startsWith(vendor))return membership(drive,id,graph)?'three':undefined;
      if(membership(drive,id,graph)){
        if(exhibition)return 'bodywork';
        if(membership(inspect,id,graph))return 'vehicle';
        return 'main';
      }
    }
  });
  await bundle.close();
  const chunks=output.filter(c=>c.type==='chunk');
  // The totals use the final minified files. List the largest contributors
  // before minification so new accidental dependencies show up in Pages.
  for(const c of chunks){
    const top=Object.entries(c.modules).filter(([id])=>!id.startsWith(vendor))
      .sort((a,b)=>b[1].renderedLength-a[1].renderedLength).slice(0,12)
      .map(([id,m])=>path(id)+' '+m.renderedLength);
    console.log('BUNDLE',c.fileName,Buffer.byteLength(c.code),'raw',gzipSync(c.code).length,'gzip',top.join(', '));
  }
  const byName=new Map(chunks.map(c=>[c.fileName,c]));
  function graph(entry){
    const root=chunks.find(c=>c.facadeModuleId===entry)??chunks.find(c=>c.moduleIds.includes(entry));
    if(!root)throw Error('Missing entry '+path(entry));
    const files=new Set();
    function visit(chunk){
      if(files.has(chunk))return;
      files.add(chunk);
      for(const name of chunk.imports){
        if(!byName.has(name))throw Error('Unexpected external import '+name);
        visit(byName.get(name));
      }
    }
    visit(root);
    const bytes=[...files].reduce((n,c)=>n+Buffer.byteLength(c.code),0);
    console.log('BOOT',path(entry),files.size,bytes,[...files].map(c=>c.name).join(' '));
    if(entry===menu&&bytes>240*1024)throw Error('Unexpected menu growth '+bytes);
    for(const chunk of files)for(const id of chunk.moduleIds){
      const name=path(id);
      if(/^src\/circuits\/data\/(earth-heights|earth-ridges|place-data|waterfront-data)\.js$/.test(name))
        throw Error('Whole season atlas in '+path(entry));
      if(entry===menu&&/^(node_modules\/three\/|model\/car\.js|drive\/((hud|view|track)\/|main\.js|audio\/sound\.js)|src\/(race\/race-traffic|academy\/(coach-data|academy)|driving\/instructor|physics\/(tires|powertrain)|circuits\/lighting|v6-audio)\.js)/.test(name))
        throw Error('Unexpected startup dependency '+name);
      if(/^(drive\/community\/(recorder|news|submission|send)|drive\/garage\/(tune-diagram|technical))\.js$/.test(name))
        throw Error('Keep optional modules outside the boot graph: '+name);
      if(name.startsWith('drive/beta/')||name.startsWith('timing/private/'))
        throw Error('Player access must stay outside the default module graph');
      if(entry===menu&&/^(drive|src)\/controls\/(tilt|surface-pulse)\.js$/.test(name))
        throw Error('Keep live sensor sampling off the menu: '+name);
      if(entry===drive&&/^src\/race\/(race|race-traffic|traffic-plan|race-craft|race-contact)\.js$/.test(name))
        throw Error('Keep rivals outside the solo driving graph: '+name);
      if(entry===drive&&/^drive\/view\/(graphics-check|rain|precipitation)\.js$/.test(name))
        throw Error('Unexpected optional rendering dependency '+name);
      if(entry===drive&&['drive/hud/review.js','src/academy/review-events.js'].includes(name))
        throw Error('Review charts must load outside the driving graph');
      if(entry===studio&&id===menu)throw Error('Showroom should not initialise the game');
    }
    return [...files].map(c=>'./code/'+c.fileName);
  }
  const menuCode=graph(menu),studioCode=graph(studio);
  // These three modules are embedded in the document. Only the
  // compatibility path without import maps uses their external URLs.
  if(menuCode.length>3)throw Error('Unexpected additional menu dependency');
  const garage=byName.get(menuCode[0].slice(7));
  for(const chunk of chunks){
    if(chunk!==garage&&[...chunk.imports,...chunk.dynamicImports].includes(garage.fileName))
      throw Error('Unexpected dependency on menu from '+chunk.name);
  }
  const extra=entry=>graph(entry).filter(code=>!menuCode.includes(code));
  // A failed module is sticky in the document's module map. Give only
  // that file and its importing ancestors fresh URLs for a single retry.
  // No second engine build, and no new URL for the menu's shared state.
  const drivingCode=extra(drive);
  const entry=byName.get(drivingCode[0].slice('./code/'.length));
  const methods=['start','planCourse','drawConditions','loadRivals','showBreakdown'];
  if(entry?.facadeModuleId!==drive||!methods.every(name=>entry.exports.includes(name)))
    throw Error('Driving entry must expose '+methods.join(', ')+' for a network retry');
  console.log('Drive entry',entry.fileName,'exports',methods.join(', '));
  const parents=drivingCode.map((_,missing)=>{
    const refresh=new Set([missing]);
    for(const i of refresh)drivingCode.forEach((file,j)=>{
      if(byName.get(file.slice(7)).imports.includes(drivingCode[i].slice(7)))refresh.add(j);
    });
    if(!refresh.has(0))throw Error('Driving module is not reachable from main');
    return [...refresh].sort((a,b)=>a-b);
  });
  const serviceCode=extra(service);
  if(!byName.get(serviceCode[0].slice(7))?.exports.includes('serviceDemo'))
    throw Error('The pit rehearsal needs a public entry point for retry');
  return {menuCode,studioCode,drivingCode,parents,inspectionCode:extra(inspect),serviceCode,
    embedded:await embeddedMenu(menuCode)};
}
