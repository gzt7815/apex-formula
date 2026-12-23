import {baseline,editRates} from './climate.js';

// Read on each departure. No timer, cross-worker cache or mid-stint change.
export async function climateProfile(db){
  const {revision,overrides}=await db.prepare(
    'SELECT revision,overrides FROM qualifying_climate WHERE id=1').first();
  return {revision,overrides:JSON.parse(overrides),baseline};
}

export async function changeClimate(db,data){
  // Do not let a stale administrator tab report a successful global toggle.
  if(data?.rainEnabled!==undefined)return {status:400,error:'天气由车手自行选择，请刷新后调整各站的随机概率。'};
  if(!Number.isSafeInteger(data?.revision)||data.revision<0)
    return {status:400,error:'请先读取当前版本。'};
  const current=await climateProfile(db);
  const conflict={status:409,error:'概率已经更新，请刷新后再编辑。'};
  if(current.revision!==data.revision)return conflict;
  const overrides=editRates(current.overrides,data.changes);
  if(!overrides)return {status:400,error:'请检查赛道和概率。可填 1 至 99，最多一位小数。'};
  const {meta}=await db.prepare(
    'UPDATE qualifying_climate SET overrides=?,revision=revision+1 WHERE id=1 AND revision=?')
    .bind(JSON.stringify(overrides),data.revision).run();
  if(!meta.changes)return conflict;
  return {revision:data.revision+1,overrides,baseline};
}
