import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const digest=data=>createHash('sha256').update(data).digest('hex');
const allowed={
  cars:/^art\/(?:(?:bay|garage|entry)-[a-f0-9]{14}\.webp|ghost-[a-f0-9]{14}\.bin)$/,
  menu:/^art\/(?:\d+\/)?eau-rouge\.avif$/
};

// Only generated media is reusable. Never restore code, tests, an HTML shell
// or the deployment directory. Rebuild a whole set on any missing byte.
export async function artwork(kind,key,draw){
  const started=performance.now(),files=new Map();
  const root=key&&join(process.env.RUNNER_TEMP,'gzone-art',kind);
  const save=(path,bytes)=>{
    const file=path.replace(/^\.\//,'');
    if(!allowed[kind].test(file)||!bytes.length)throw Error('Invalid artwork '+path);
    files.set(file,bytes);
  };
  let result;
  if(root){
    try{
      const {record,checksum}=JSON.parse(await readFile(join(root,'index.json'),'utf8'));
      if(record.key!==key||digest(JSON.stringify(record))!==checksum||!record.files.length)
        throw Error('Incomplete artwork manifest');
      for(const [file,hash] of record.files){
        if(!/^[a-f0-9]{64}$/.test(hash))throw Error('Invalid artwork digest');
        const bytes=await readFile(join(root,hash));
        if(digest(bytes)!==hash)throw Error('Invalid cached artwork '+file);
        save(file,bytes);
      }
      result=record.result;
    }catch(error){
      files.clear();
      if(error.code!=='ENOENT')console.warn('Rebuilding '+kind,error.message);
    }
  }
  const reused=!!result;
  if(!reused){
    result=await draw(save);
    if(root){
      await mkdir(root,{recursive:true});
      const record={key,result,files:[]};
      for(const [file,bytes] of files){
        const hash=digest(bytes);
        await writeFile(join(root,hash),bytes);
        record.files.push([file,hash]);
      }
      const checksum=digest(JSON.stringify(record));
      await writeFile(join(root,'index.json'),JSON.stringify({record,checksum}));
    }
  }
  for(const [file,bytes] of files){
    await mkdir(join('dist',dirname(file)),{recursive:true});
    await writeFile(join('dist',file),bytes);
  }
  console.log('ARTWORK',kind,reused?'reused':'generated',files.size,'files',Math.round(performance.now()-started),'ms');
  return result;
}
