import {mediaKey} from './submit.js';

// The caller must first select an authorized row for this specific request.
// A public playback URL uses a revocable key, never the private storage id.
export async function play(request,env,row,policy,label,download=false){
  const range=request.headers.get('Range'),size=row.bytes;
  const headers={...policy,'Content-Type':row.mime,'Accept-Ranges':'bytes'};
  const action=download?'attachment':'inline';
  headers['Content-Disposition']=action+'; filename="GZone-Track-'+label.slice(0,12)+'.'+row.mime.split('/')[1]+'"';
  let offset=0,length=size;
  if(range){
    const parts=/^bytes=(\d*)-(\d*)$/.exec(range);
    const invalid=()=>new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+size}});
    if(!parts||!parts[1]&&!parts[2])return invalid();
    offset=parts[1]?Number(parts[1]):Math.max(0,size-Number(parts[2]));
    const end=parts[1]&&parts[2]?Math.min(size-1,Number(parts[2])):size-1;
    if(offset>end||offset>=size)return invalid();
    length=end-offset+1;
    headers['Content-Range']='bytes '+offset+'-'+end+'/'+size;
  }
  headers['Content-Length']=String(length);
  const init={headers,status:range?206:200};
  if(request.method==='HEAD')return new Response(null,init);
  const object=await env.BUCKET.get(mediaKey(row.id),{range:{offset,length}});
  return object?new Response(object.body,init):new Response(null,{status:404,headers:policy});
}
