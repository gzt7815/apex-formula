const hour=3600000,MiB=1024*1024;
const limit=24*MiB;
const kinds=['feedback','file','link'];
const categories=['建议','性能','操作','画面与声音','规则','其他'];
const text=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(s.replaceAll('\r\n','\n'));
const key=id=>'reviews/'+id;
const token=t=>typeof t==='string'&&/^[0-9a-f]{64}$/.test(t);
const ref=id=>({receipt:id.slice(0,12).toUpperCase()});
export const retention=30*24*hour;
export const mediaKey=key;

function valid(data){
  const {kind,author,message,version,context,link,category}=data;
  if(!kinds.includes(kind)||!token(data.token)||data.consent!==true||
     !text(author,32)||/[\r\n]/.test(author)||[...author.trim()].length>16||
     !text(message,1000)||!text(version,24)||!/^\d+\.\d+\.\d+$/.test(version)||
     !text(context,150)||!text(link,1500))return false;
  if(kind==='feedback')return !link&&categories.includes(category)&&message.trim().length>=2;
  if(category!=='录像'||!author.trim())return false;
  if(kind==='file')return !link;
  try{
    const url=new URL(link);
    return url.protocol==='https:'&&!url.username&&!url.password&&!!url.hostname;
  }catch{return false;}
}

// The browser's filename and content type are not authorities. Ignore the
// supplied name completely and check both the type and the container header.
async function typeOf(file){
  if(!file||file.size<64||file.size>limit)return '';
  const bytes=new Uint8Array(await file.slice(0,128).arrayBuffer());
  const prefix=new TextDecoder().decode(bytes);
  const signature=new DataView(bytes.buffer).getUint32(0);
  const kind=file.type.split(';')[0].toLowerCase();
  if(kind==='video/webm'&&signature===0x1a45dfa3&&prefix.includes('webm'))return kind;
  if(kind==='video/mp4'&&signature>=16&&signature<=file.size&&
    String.fromCharCode(...bytes.subarray(4,8))==='ftyp'&&
    /^(isom|iso[2-9]|mp4[12]|avc1|M4V |dash|MSNV|cmfc)/.test(String.fromCharCode(...bytes.subarray(8,12))))return kind;
  return '';
}

async function drop(env,row){
  if(row.bytes)await env.BUCKET.delete(key(row.id));
  await env.DB.prepare('DELETE FROM submissions WHERE id=?').bind(row.id).run();
}

// A crashed upload stays invisible. Reclaim the exact object before dropping
// its database pointer so an R2 outage never leaves an untraceable object.
export async function trim(env,now){
  const {results}=await env.DB.prepare(
    'SELECT id,bytes FROM submissions WHERE created<? OR (ready<>1 AND created<?) LIMIT 12')
    .bind(now-retention,now-hour).all();
  for(const row of results)await drop(env,row);
}

async function permit(request,db,hash,now){
  const bin=Math.floor(now/hour);
  const network=request.headers.get('CF-Connecting-IP');
  const period=await hash(bin+'|'+(network||'anonymous'));
  const [,counter]=await db.batch([
    db.prepare('DELETE FROM submission_limits WHERE expires<?').bind(now),
    db.prepare('INSERT INTO submission_limits(period,count,expires) VALUES(?,1,?) '+
      'ON CONFLICT(period) DO UPDATE SET count=count+1 RETURNING count')
      .bind(period,(bin+1)*hour)
  ]);
  return counter.results[0].count<=(network?18:100);
}

export async function submit(request,env,path,{hash,reply,reject,circuits}){
  const db=env.DB,now=Date.now(),size=Number(request.headers.get('Content-Length'));
  const type=request.headers.get('Content-Type')||'';
  if(!Number.isSafeInteger(size)||size<1)return reject('length_required',411);
  if(path.endsWith('/withdraw')){
    if(size!==64||!type.startsWith('text/plain'))return reject('invalid_receipt');
    const proof=await request.text();
    if(!token(proof))return reject('invalid_receipt');
    const row=await db.prepare('UPDATE submissions SET ready=-1 WHERE receipt_hash=? AND ready<>0 RETURNING id,bytes')
      .bind(await hash(proof)).first();
    if(!row)return reject('not_found',404);
    await drop(env,row);
    return reply({withdrawn:true});
  }
  if(size>limit+16384)return reject('too_large',413);
  if(!type.startsWith('multipart/form-data;'))return reject('form_required',415);
  if(!await permit(request,db,hash,now))return reject('rate_limited',429);
  let form,data;
  try{
    form=await request.formData();
    const raw=form.get('entry');
    if(typeof raw!=='string'||raw.length>8192)return reject('invalid_entry');
    data=JSON.parse(raw);
    if(!data||!valid(data))return reject('invalid_entry');
  }catch{return reject('invalid_entry');}
  const file=form.get('video'),clip=data.kind==='file';
  if([...form.keys()].length!==(clip?2:1)||clip!==(file!==null)||clip&&typeof file!=='object')return reject('invalid_file',415);
  // Old clients only asked for private review. Nothing inferred from a
  // nickname, description, track context or generic submission consent.
  const share=data.share;
  if(share!==undefined&&(!clip||share?.scope!=='qualifying-file-v1'||
    share.allow!==true||typeof share.track!=='string'||!Object.hasOwn(circuits,share.track)))
    return reject('invalid_sharing');
  const publicTrack=share?.track??null;
  const mime=clip?await typeOf(file):'';
  if(clip&&!mime)return reject('invalid_file',415);
  if(clip&&!env.BUCKET)return reject('storage_unavailable',503);

  await trim(env,now);
  const id=crypto.randomUUID().replaceAll('-','');
  const proof=await hash(data.token);
  const bytes=file?.size??0;
  const {kind,author,category,message,link,version,context}=data;
  // One SQL statement claims the capacity and an idempotency key before R2.
  const claim=await db.prepare('INSERT OR IGNORE INTO submissions '+
    '(id,receipt_hash,kind,author,category,message,link,version,context,mime,bytes,created,ready,share_track) '+
    'SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM submissions)<4000 '+
    'AND (?=0 OR (SELECT COALESCE(SUM(bytes),0) FROM submissions)+?<=?)')
    .bind(id,proof,kind,author.trim(),category,message.trim(),link,version,context,mime,bytes,now,clip?0:1,
      publicTrack,bytes,bytes,768*MiB).run();
  if(!claim.meta.changes){
    const prev=await db.prepare('SELECT id,ready,share_track FROM submissions WHERE receipt_hash=?').bind(proof).first();
    if(!prev)return reject('capacity',507);
    if(prev.share_track!==publicTrack)return reject('different_sharing',409);
    return prev.ready===1?reply(ref(prev.id)):reject('in_progress',409);
  }
  if(clip){
    try{
      const result=await env.BUCKET.put(key(id),file.stream(),{httpMetadata:{contentType:mime}});
      if(!result||result.size!==bytes)throw Error('Incomplete media');
    }catch{
      await drop(env,{id,bytes});
      return reject('storage_unavailable',503);
    }
    await db.prepare('UPDATE submissions SET ready=1 WHERE id=?').bind(id).run();
  }
  return reply(ref(id),201);
}
