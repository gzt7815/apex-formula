// The old Bahrain key is also its timing partition. Preserve it, including
// laps already set before switching from a single hard-coded event to D1.
export const cars={apex:'GZone 27',sf25:'SF-25',rb19:'RB19',rb9:'RB9',mp427:'MP4-27',
  bgp001:'BGP 001',f2004:'F2004',mp44:'MP4/4'};
export const tracks={
  bahrain:'巴林国际赛车场',jeddah:'吉达滨海赛道',melbourne:'阿尔伯特公园赛道',suzuka:'铃鹿赛道',
  shanghai:'上海国际赛车场',miami:'迈阿密国际赛车场',montreal:'吉尔·维伦纽夫赛道',monaco:'摩纳哥街道赛道',
  portimao:'阿尔加维国际赛车场',silverstone:'银石赛道',spielberg:'红牛环',spa:'斯帕-弗朗科尔尚赛道',
  hungary:'亨格罗林赛道',monza:'蒙扎国家赛车场',madrid:'马德里城市赛道',baku:'巴库城市赛道',
  istanbul:'伊斯坦布尔公园赛道',singapore:'滨海湾街道赛道',austin:'美洲赛道',mexico:'罗德里格斯兄弟赛道',
  interlagos:'英特拉格斯赛道',vegas:'拉斯维加斯大道赛道',lusail:'卢赛尔国际赛车场',abudhabi:'亚斯码头赛道'
};
export const phase=(event,now)=>now<event.opens?'upcoming':now<event.closes?'live':'ended';
const iso=ms=>new Date(ms+28800000).toISOString().slice(0,19)+'+08:00';
export const present=({id,title,detail,track,model,opens,closes,revision})=>({
  id,title,detail,track,model,car:cars[model]||'不限车型',circuit:tracks[track],
  start:iso(opens),end:iso(closes),revision
});

const insert='INSERT INTO track_events (id,title,detail,track,model,opens,closes) VALUES (?,?,?,?,?,?,?)';
let ready;
// Bootstrap once per isolate, never replace a published row. The Monza
// window starts when the service first serves the new schedule.
export async function ensureSchedule(db,now){
  if(!ready){
    const initial=(...values)=>db.prepare(insert+' ON CONFLICT(id) DO NOTHING').bind(...values);
    const end=Date.parse('2026-12-28T00:00:00+08:00');
    const rows=[
      initial('bahrain-20261222','决战巴林','驾驶 MP4/4 参加巴林排位赛。同毫秒时先提交者优先。',
        'bahrain','mp44',Date.parse('2026-12-22T12:00:00+08:00'),Date.parse('2026-12-29T12:00:00+08:00'))
    ];
    if(now<end)rows.push(initial('monza-20261223','蒙扎刷圈赛',
      '八款赛车任选，换车也能继续刷圈。所有车型同榜，每位车手只取最快有效圈。','monza','',now,end));
    await db.batch(rows);
    ready=true;
  }
}

export async function schedule(db,now,selected=''){
  await ensureSchedule(db,now);
  const {results}=await db.prepare(`SELECT * FROM track_events WHERE cancelled=0 AND
    (closes>? OR id=? OR id IN (SELECT id FROM track_events WHERE cancelled=0 AND closes<=?
      ORDER BY closes DESC LIMIT 20))
    ORDER BY CASE WHEN closes<=? THEN 2 WHEN opens>? THEN 1 ELSE 0 END,
      CASE WHEN opens>? THEN opens END, CASE WHEN closes<=? THEN closes END DESC, opens DESC, id`)
    .bind(now-86400000,selected,now,now,now,now,now).all();
  return {now,events:results.map(present)};
}

function parseClock(s){
  if(typeof s!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s))return NaN;
  const ms=Date.parse(s+':00+08:00');
  return Number.isFinite(ms)&&iso(ms).slice(0,16)===s?ms:NaN;
}
const plain=(s,max)=>typeof s==='string'&&s.trim().length<=max&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(s);

// All mutations pass the same administrator + same-origin checks in events.js.
// A unique form id makes a retried create safe. A stale edit cannot overwrite
// another tab's change or change eligibility once the event has started.
export async function changeEvent(db,data,now){
  const fail=(error,status=400)=>({error,status});
  const stale=()=>fail('活动已变更或已结束，请刷新赛程后重试。',409);
  const {action,id,revision,title,track,model,detail}=data??{};
  if(typeof id!=='string'||!/^[a-z0-9-]{8,64}$/.test(id)||!['create','edit','cancel'].includes(action))
    return fail('活动编号或操作无效。');
  await ensureSchedule(db,now);
  const get=()=>db.prepare('SELECT * FROM track_events WHERE id=?').bind(id).first();
  const prior=action==='create'?null:await get();
  if(action!=='create'&&(!prior||prior.cancelled||prior.revision!==revision||prior.closes<=now))return stale();
  if(action==='cancel'){
    const result=await db.prepare('UPDATE track_events SET cancelled=1,revision=revision+1 WHERE id=? AND revision=? AND opens>?')
      .bind(id,revision,now).run();
    return result.meta.changes?{cancelled:id}:stale();
  }
  if(!plain(title,24)||!title.trim()||!plain(detail,160))return fail('请填写 1 至 24 字的名称，说明限 160 字且不换行。');
  if(typeof track!=='string'||!Object.hasOwn(tracks,track)||typeof model!=='string'||model!==''&&!Object.hasOwn(cars,model))
    return fail('请选择赛道与参赛车型。');
  const live=prior&&prior.opens<=now;
  const opens=live?prior.opens:data.start==='now'?now:parseClock(data.start);
  const closes=parseClock(data.end);
  if(!Number.isFinite(opens)||!Number.isFinite(closes)||!live&&opens<now||closes<=opens||closes<=now)
    return fail('请核对北京时间。开赛时间不能早于现在，截止时间须晚于开赛时间。');
  if(live&&(prior.track!==track||prior.model!==model||closes<prior.closes))
    return fail('已开赛的活动只能改名称、说明或延长截止时间。');
  const fields=[title.trim(),detail.trim(),track,model,opens,closes];
  if(!prior){
    if(!/^[0-9a-f]{32}$/.test(id))return fail('请重新打开发布页。');
    const added=await db.prepare(insert+' ON CONFLICT(id) DO NOTHING').bind(id,...fields).run();
    if(!added.meta.changes){
      const saved=await get();
      if(!saved||saved.cancelled||saved.title!==fields[0]||saved.detail!==fields[1]||
        saved.track!==track||saved.model!==model||saved.closes!==closes||data.start!=='now'&&saved.opens!==opens)return stale();
    }
  }else{
    const result=await db.prepare(`UPDATE track_events SET title=?,detail=?,track=?,model=?,opens=?,closes=?,
      revision=revision+1 WHERE id=? AND revision=? AND cancelled=0 AND closes>?`)
      .bind(...fields,id,revision,now).run();
    if(!result.meta.changes)return stale();
  }
  return {event:present(await get())};
}
