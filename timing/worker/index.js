import {submit} from './submit.js';
import {inbox} from './inbox.js';
import {cars,ensureSchedule,schedule,phase,present} from './duel.js';
import {events} from './events.js';
import {highlights} from './highlights.js';

// Only the public game origin needs browser access to timing and submissions.
// The review pages do not share these CORS headers.
const origin='https://gzt7815.github.io';
const lengths={
  bahrain:5412,jeddah:6175,melbourne:5278,suzuka:5807,shanghai:5451,miami:5412,
  montreal:4361,monaco:3337,portimao:4653,silverstone:5891,spielberg:4326,spa:7004,
  hungary:4381,monza:5793,madrid:5414,baku:6003,istanbul:5338,singapore:4927,
  austin:5513,mexico:4304,interlagos:4309,vegas:6201,lusail:5419,abudhabi:5281
};
// Sector lines in metres, from the same 24 deployed layouts as the HUD.
// Twelve equal-distance checks are for validation only, never the splits.
const gates={
  bahrain:[1769.39,3984.08],jeddah:[2134.22,4148.81],melbourne:[1753.00,3166.00],
  suzuka:[2184.00,4710.00],shanghai:[1430.00,2999.00],miami:[1866.00,3596.00],
  montreal:[1092.00,2488.00],monaco:[1072.73,2470.66],portimao:[1446.28,3101.92],
  silverstone:[1823.00,4287.00],spielberg:[1215.00,2912.00],spa:[2254.00,5074.00],
  hungary:[1736.00,3278.00],monza:[1909.00,3732.00],madrid:[1839.00,3888.00],
  baku:[2033.00,4058.00],istanbul:[1984.27,4011.51],singapore:[1639.00,3421.00],
  austin:[1658.00,3924.55],mexico:[1914.00,3408.00],interlagos:[1236.00,3179.00],
  vegas:[1693.00,3428.00],lusail:[2073.00,3667.00],abudhabi:[1203.00,3552.00]
};
const models=Object.keys(cars);
const boards=['lap','s1','s2','s3'];
const legacy='sf25';
function validSectors(id,ms,times,splits){
  if(!Array.isArray(times)||times.length!==3||!times.every(Number.isSafeInteger)||
    times[0]+times[1]+times[2]!==ms)return false;
  const line=[0,...gates[id],lengths[id]];
  if(times.some((t,i)=>t<(line[i+1]-line[i])*9))return false;
  return gates[id].every((d,i)=>{
    const pos=d/lengths[id]*12,lo=Math.floor(pos);
    const cumulative=times[0]+(i?times[1]:0);
    // Near-coincident lines can land on the same simulation step. Allow
    // for frame-sampled checkpoints used by previous mobile clients.
    return cumulative>=(splits[lo-1]??0)-150&&cumulative<=splits[lo]+150;
  });
}

// Older clients knew only one generation and stored no sectors. Keep
// their times in the original table without inventing any splits.
function candidates(course,model,part,driver=null){
  const terms=['course=?','part=?'],args=[course,part];
  if(model){terms.push('model=?');args.push(model);}
  if(driver){terms.push('driver=?');args.push(driver);}
  let sql='SELECT driver,name,ms,compound,model,lap_ms,achieved FROM records WHERE '+terms.join(' AND ');
  if(part===0&&(!model||model===legacy)){
    sql+=" UNION ALL SELECT driver,name,ms,compound,'sf25',ms,achieved FROM laps WHERE course=?";
    args.push(course);
    if(driver){sql+=' AND driver=?';args.push(driver);}
  }
  return {sql,args};
}
const order='ms,achieved,driver,model';
function ranking(db,course,model,part,offset){
  const {sql,args}=candidates(course,model,part);
  // One row per driver in the combined classification, even when a driver
  // sets records with several different cars. Stable order for equal times.
  return db.prepare(`SELECT name,ms,compound,model,lap_ms FROM (
    SELECT *,ROW_NUMBER() OVER(PARTITION BY driver ORDER BY ${order}) AS pos FROM (${sql})
  ) WHERE pos=1 ORDER BY ${order} LIMIT 51 OFFSET ?`).bind(...args,offset);
}
function best(db,course,model,part,driver){
  const {sql,args}=candidates(course,model,part,driver);
  return db.prepare(`SELECT name,ms,compound,model,lap_ms FROM (${sql}) ORDER BY ${order} LIMIT 1`).bind(...args);
}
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
  if(url.pathname==='/events/feed'&&request.method==='GET'){
    return reply(await schedule(db,Date.now(),(url.searchParams.get('event')||'').slice(0,64)));
  }
  if(!match||!Object.hasOwn(lengths,match[1]))return reject('unknown_circuit',404);
  const id=match[1],now=Date.now();
  // Random isolated key for a CI round trip. Never insert a simulated lap
  // into a player's board. Diagnostic rows expire after one hour.
  const probe=url.searchParams.get('probe');
  if(probe!==null&&!/^[a-f0-9]{32}$/.test(probe))return reject('invalid_probe');
  const course=probe?'~'+id+probe:id;
  // Reuse the board index without mixing event laps, personal records or
  // the isolated diagnostic partition. Clients cannot specify a write key.
  const eventCourse=key=>probe?'~@'+key+probe:'@'+key;
  if(request.method==='GET'){
    const offset=Number(url.searchParams.get('offset')??0);
    if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)return reject('invalid_offset');
    if(url.searchParams.has('event')){
      await ensureSchedule(db,now);
      const event=await db.prepare('SELECT * FROM track_events WHERE id=? AND track=? AND cancelled=0')
        .bind(url.searchParams.get('event'),id).first();
      if(!event)return reject('unknown_event',404);
      const duel=present(event);
      const query=skip=>db.prepare(`SELECT name,ms${duel.model?'':',model'} FROM (
        SELECT *,ROW_NUMBER() OVER(PARTITION BY driver ORDER BY ${order}) AS pos
        FROM records WHERE course=? AND part=0 AND (?='' OR model=?)
      ) WHERE pos=1 ORDER BY ${order} LIMIT 11 OFFSET ?`).bind(eventCourse(duel.id),duel.model,duel.model,skip);
      const [page,top]=await db.batch(offset?[query(offset),query(0)]:[query(0)]);
      return reply({...duel,event:duel.id,now,phase:phase(event,now),
        leader:(top??page).results[0]??null,rows:page.results.slice(0,10),more:page.results.length>10});
    }
    const board=url.searchParams.get('board'),model=url.searchParams.get('model');
    const part=board===null?0:boards.indexOf(board);
    if(part<0||model!==null&&!models.includes(model))return reject('invalid_board');
    const summary=board!==null||model!==null;
    const queries=[ranking(db,course,model,part,offset)];
    if(summary)for(let s=0;s<4;s++)queries.push(best(db,course,model,s));
    const [result,...top]=await db.batch(queries);
    const rows=result.results.slice(0,50),more=result.results.length>50;
    if(!summary)return reply({track:id,rows:rows.map(({name,ms,compound})=>({name,ms,compound})),more});
    return reply({track:id,board:boards[part],model,rows,more,leaders:top.map(r=>r.results[0]??null)});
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
  const model=data.model===undefined?legacy:data.model;
  if(!models.includes(model))return reject('invalid_model');
  const startCourse=model===legacy?course:course+'/'+model;
  if(data.action==='start'){
    const ticket=crypto.randomUUID();
    await db.batch([
      db.prepare('DELETE FROM starts WHERE opened < ?').bind(now-ttl),
      db.prepare("DELETE FROM laps WHERE course >= '~' AND achieved < ?").bind(now-ttl),
      db.prepare("DELETE FROM records WHERE course >= '~' AND achieved < ?").bind(now-ttl),
      db.prepare('INSERT INTO starts VALUES(?,?,?,?)').bind(ticket,startCourse,driver,now)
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
  const modern=data.model!==undefined||data.sectors!==undefined;
  if(modern&&!validSectors(id,ms,data.sectors,splits))return reject('invalid_sectors');
  const marks=modern?[ms,...data.sectors]:[ms];
  const claim=[ticket,startCourse,driver,now-ttl,now-ms+3200];
  const valid='ticket=? AND course=? AND driver=? AND opened BETWEEN ? AND ?';
  // All four comparisons and ticket consumption share one transaction.
  // A slower valid lap can improve individual sectors, with the correct
  // tyre, name and source lap retained for each of them.
  const record=(time,part,destination=course,params=claim,condition='')=>db.prepare(`INSERT INTO records
    (course,driver,model,part,name,ms,lap_ms,compound,achieved)
    SELECT ?,driver,?,?,?,?,?,?,? FROM starts WHERE ${valid} ${condition}
    ON CONFLICT(course,driver,model,part) DO UPDATE SET ms=excluded.ms,
      name=excluded.name, achieved=excluded.achieved, compound=excluded.compound, lap_ms=excluded.lap_ms
    WHERE excluded.ms < records.ms`).bind(destination,model,part,name,time,ms,compound,now,...params);
  const writes=marks.map((time,part)=>record(time,part));
  // Every matching edition is independent, even on the same circuit.
  // Only modern finishes with validated sector times enter event boards.
  await ensureSchedule(db,now);
  const eligible=modern?(await db.prepare(`SELECT id,title,opens FROM track_events
    WHERE cancelled=0 AND track=? AND (model='' OR model=?) AND opens<=? AND closes>?
    ORDER BY opens DESC,id`).bind(id,model,now,now).all()).results:[];
  for(const event of eligible){
    const since=claim.slice();
    since[3]=Math.max(since[3],event.opens);
    const key=eventCourse(event.id);
    // A slower first lap in another car is not an event improvement.
    writes.push(record(ms,0,key,[...since,key,driver,ms],
      'AND NOT EXISTS (SELECT 1 FROM records WHERE course=? AND driver=? AND part=0 AND ms<=?)'));
  }
  const [before,...results]=await db.batch([
    best(db,course,model,0,driver),...writes,
    db.prepare('DELETE FROM starts WHERE '+valid).bind(...claim),
    best(db,course,model,0,driver)
  ]);
  const personal=results.pop().results[0],used=results.pop();
  if(!used.meta.changes)return reject('invalid_start',409);
  const winners=eligible.filter((_,i)=>results[marks.length+i].meta.changes>0);
  const improved=ms<(before.results[0]?.ms??Infinity);
  return reply({improved,best:personal.ms,compound:personal.compound,
    ...(winners.length?{eventBest:winners[0].title}:{}),
    ...(modern?{model,segments:results.slice(1,marks.length).map(r=>!!r.meta.changes)}:{})});
}
export default {async fetch(request,env) {
  const url=new URL(request.url);
  if(url.pathname==='/events'||url.pathname==='/events/'){
    try{return await events(request,env,url);}
    catch{return new Response('暂时无法读取活动，请刷新赛程后再试。',{status:503,headers:{'Cache-Control':'no-store'}});}
  }
  if(url.pathname==='/inbox'||url.pathname.startsWith('/inbox/')){
    try{return await inbox(request,env,url,lengths);}
    catch{return new Response('暂时无法读取审核箱。',{status:503,headers:{'Cache-Control':'no-store'}});}
  }
  if(url.pathname.startsWith('/highlights/')){
    try{return await highlights(request,env,url,{circuits:lengths,headers,reply,reject});}
    catch{return reject('highlights_unavailable',503);}
  }
  if(url.pathname==='/submissions'||url.pathname==='/submissions/withdraw'){
    try{
      if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
      if(request.method!=='POST'||request.headers.get('Origin')!==origin)return reject('not_allowed',403);
      return await submit(request,env,url.pathname,{reply,reject,hash,circuits:lengths});
    }catch{return reject('submission_unavailable',503);}
  }
  try{return await handle(request,env.DB);}catch{return reject('timing_unavailable',503);}
}};

