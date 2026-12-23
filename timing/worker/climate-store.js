import {baseline,editClimate} from './climate.js';

// Read on each departure. No timer, cross-worker cache or mid-stint change.
export async function climateProfile(db){
  const {revision,overrides,rain_enabled}=await db.prepare(
    'SELECT revision,overrides,rain_enabled FROM qualifying_climate WHERE id=1').first();
  return {revision,overrides:JSON.parse(overrides),rainEnabled:rain_enabled===1,baseline};
}

export async function changeClimate(db,data){
  if(!Number.isSafeInteger(data?.revision)||data.revision<0)
    return {status:400,error:'请先读取当前版本。'};
  const current=await climateProfile(db);
  const conflict={status:409,error:'气候设置已经更新，请刷新后再编辑。'};
  if(current.revision!==data.revision)return conflict;
  const next=editClimate(current,data);
  if(!next)return {status:400,error:'请检查雨战开关、赛道和概率。概率可填 1 至 99，最多一位小数。'};
  const {meta}=await db.prepare(
    'UPDATE qualifying_climate SET overrides=?,rain_enabled=?,revision=revision+1 WHERE id=1 AND revision=?')
    .bind(JSON.stringify(next.overrides),Number(next.rainEnabled),data.revision).run();
  if(!meta.changes)return conflict;
  return {revision:data.revision+1,...next,baseline};
}
