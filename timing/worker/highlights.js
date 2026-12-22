import {retention} from './submit.js';
import {play} from './media.js';

// No special case for an administrator, old submissions or timing probes.
// List, full playback, HEAD and every seek apply the same eligibility check.
const visible=" FROM submissions WHERE kind='file' AND ready=1 AND reviewed=1 AND link='' "+
  "AND share_track=? AND feature_key IS NOT NULL AND featured_at IS NOT NULL AND created>=? "+
  "AND bytes>0 AND mime IN ('video/webm','video/mp4')";
export async function highlights(request,env,url,{circuits,headers,reply,reject}){
  const policy={...headers,'Access-Control-Allow-Methods':'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers':'Range','Access-Control-Expose-Headers':'Content-Range, Accept-Ranges',
    'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'};
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:policy});
  if(!['GET','HEAD'].includes(request.method))return reject('method',405);
  const path=/^\/highlights\/([a-z0-9]+)(?:\/([a-f0-9]{32}))?$/.exec(url.pathname);
  if(!path||!Object.hasOwn(circuits,path[1]))return reject('not_found',404);
  const [,track,key]=path,after=Date.now()-retention;
  if(key){
    const file=await env.DB.prepare('SELECT id,bytes,mime'+visible+' AND feature_key=?')
      .bind(track,after,key).first();
    if(!file)return new Response(null,{status:404,headers:policy});
    return play(request,env,file,policy,key);
  }
  if(request.method!=='GET')return reject('method',405);
  const offset=Number(url.searchParams.get('offset')??0);
  if(!Number.isSafeInteger(offset)||offset<0||offset>4000)return reject('invalid_offset');
  const {results}=await env.DB.prepare('SELECT feature_key AS clip,author,bytes'+visible+
    ' ORDER BY featured_at DESC,feature_key LIMIT 9 OFFSET ?').bind(track,after,offset).all();
  return reply({track,items:results.slice(0,8),more:results.length>8});
}
