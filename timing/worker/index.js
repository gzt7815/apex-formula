// Only the public game origin needs browser access. No GitHub credentials,
// cookies, contact details or full telemetry are used by the timing service.
const origin='https://gzt7815.github.io';
const lengths={
  bahrain:5412,jeddah:6175,melbourne:5278,suzuka:5807,shanghai:5451,miami:5412,
  montreal:4361,monaco:3337,portimao:4653,silverstone:5891,spielberg:4326,spa:7004,
  hungary:4381,monza:5793,madrid:5414,baku:6003,istanbul:5338,singapore:4927,
  austin:5513,mexico:4304,interlagos:4309,vegas:6201,lusail:5419,abudhabi:5281
};
const headers={
  'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers':'Content-Type','Cache-Control':'no-store',
  'Content-Security-Policy':"default-src 'none'",'X-Content-Type-Options':'nosniff'
};
const reply=(body,status=200)=>Response.json(body,{headers,status});
const reject=(code,status=400)=>reply({error:code},status);
const hash=async value=>{
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
};
const ttl=3600000;
function validTime(ms,splits,length) {
  if(!Number.isSafeInteger(ms)||ms<length*11||ms>1800000||
    !Array.isArray(splits)||splits.length!==12||splits[11]!==ms)return false;
  return splits.every((s,i)=>Number.isInteger(s)&&s-(splits[i-1]??0)>=length/12*9);
}
async function handle(request,db) {
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  const url=new URL(request.url),match=/^\/v1\/(\w+)$/.exec(url.pathname);
  if(!match||!Object.hasOwn(lengths,match[1]))return reject('unknown_circuit',404);
  const id=match[1],now=Date.now();
  // Random isolated key for a CI round trip. Never insert a simulated lap
  // into a player's board. Diagnostic rows expire after one hour.
  const probe=url.searchParams.get('probe');
  if(probe!==null&&!/^[a-f0-9]{32}$/.test(probe))return reject('invalid_probe');
  const course=probe?'~'+id+probe:id;
  if(request.method==='GET'){
    const offset=Number(url.searchParams.get('offset')??0);
    if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)return reject('invalid_offset');
    const result=await db.prepare('SELECT name, ms, compound FROM laps WHERE course=? ORDER BY ms, achieved, driver LIMIT 51 OFFSET ?')
      .bind(course,offset).all();
    return reply({track:id,rows:result.results.slice(0,50),more:result.results.length>50});
  }
  if(request.method!=='POST')return reject('method',405);
  if(request.headers.get('Origin')!==origin)return reject('origin',403);
  if(!/^text\/plain\b/i.test(request.headers.get('Content-Type')||''))return reject('content_type',415);
  if(Number(request.headers.get('Content-Length'))>2048)return reject('too_large',413);
  let data;
  try{
    const raw=await request.text();
    if(raw.length>2048)return reject('too_large',413);
    data=JSON.parse(raw);
  }catch{return reject('bad_json');}
  if(typeof data?.key!=='string'||!/^[a-f0-9]{64}$/.test(data.key))return reject('driver_key');
  const driver=await hash(data.key);
  if(data.action==='start'){
    const ticket=crypto.randomUUID();
    await db.batch([
      db.prepare('DELETE FROM starts WHERE opened < ?').bind(now-ttl),
      db.prepare("DELETE FROM laps WHERE course >= '~' AND achieved < ?").bind(now-ttl),
      db.prepare('INSERT INTO starts VALUES(?,?,?,?)').bind(ticket,course,driver,now)
    ]);
    return reply({ticket});
  }
  if(data.action!=='finish'||typeof data.ticket!=='string'||data.ticket.length!==36)return reject('invalid_ticket');
  const name=typeof data.name==='string'?data.name.normalize('NFKC').trim():'';
  if(!/^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,15}$/u.test(name))return reject('invalid_name');
  const {ms,splits,ticket}=data;
  // Previously published clients sent no compound. A missing value stays
  // unknown until the driver improves the time on a known set of tyres.
  const compound=data.compound??null;
  if(compound!==null&&!['soft','medium','hard'].includes(compound))return reject('invalid_compound');
  if(!validTime(ms,splits,lengths[id]))return reject('invalid_lap');
  // Validate and consume the one-time start, compare and save atomically.
  // Tolerate transient latency on launch. A slower lap never replaces a PB.
  const [saved,used,personal]=await db.batch([
    db.prepare(`INSERT INTO laps (course,driver,name,ms,achieved,compound)
      SELECT course,driver,?,?,?,? FROM starts WHERE ticket=? AND course=? AND driver=? AND opened BETWEEN ? AND ?
      ON CONFLICT(course,driver) DO UPDATE SET ms=excluded.ms, name=excluded.name,
        achieved=excluded.achieved, compound=excluded.compound
      WHERE excluded.ms < laps.ms`).bind(name,ms,now,compound,ticket,course,driver,now-ttl,now-ms+3200),
    db.prepare('DELETE FROM starts WHERE ticket=? AND course=? AND driver=? AND opened BETWEEN ? AND ?')
      .bind(ticket,course,driver,now-ttl,now-ms+3200),
    db.prepare('SELECT ms,compound FROM laps WHERE course=? AND driver=?').bind(course,driver)
  ]);
  if(!used.meta.changes)return reject('invalid_start',409);
  return reply({improved:!!saved.meta.changes,best:personal.results[0].ms,compound:personal.results[0].compound});
}
export default {async fetch(request,env) {
  try{return await handle(request,env.DB);}catch{return reject('timing_unavailable',503);}
}};

