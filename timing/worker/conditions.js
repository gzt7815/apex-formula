import {drawWeather,wetTyres} from './climate.js';
import {climateProfile} from './climate-store.js';

export const lifetime=3600000;
export const wetClass=value=>typeof value==='string'&&Object.hasOwn(wetTyres,value);
const passKey=id=>'weather:'+id;
const assignment=(course,model,weather)=>[course,model,weather].join('/');

// Weather passes are reusable only for successive laps in one stint.
// They cannot be redeemed as 36-character lap tickets. Issuing one does
// not start a lap clock, including during an automatic flying approach.
export async function dispatchWeather(db,{course,model,id,driver,now},previous,weatherMode='random'){
  const rate=weatherMode==='random'?(await climateProfile(db)).overrides[id]:undefined;
  const {weather,percent}=drawWeather(id,rate,weatherMode);
  const pass=weather==='dry'?null:crypto.randomUUID();
  const work=[];
  if(typeof previous==='string'&&previous.length===36)
    work.push(db.prepare('DELETE FROM starts WHERE ticket=? AND driver=?').bind(passKey(previous),driver));
  if(pass){
    work.push(db.prepare('DELETE FROM starts WHERE opened < ?').bind(now-lifetime),
      db.prepare('INSERT INTO starts VALUES(?,?,?,?)')
        .bind(passKey(pass),assignment(course,model,weather),driver,now));
  }
  if(work.length)await db.batch(work);
  return {weather,pass,percent,weatherMode};
}

export function lapCourse(course,model,weather){
  if(wetClass(weather))return assignment(course,model,weather);
  return model==='sf25'?course:course+'/'+model;
}

export async function startLap(db,{course,driver,now,weather,pass}){
  const ticket=crypto.randomUUID(),cutoff=now-lifetime;
  const work=[
    db.prepare('DELETE FROM starts WHERE opened < ?').bind(cutoff),
    db.prepare("DELETE FROM laps WHERE course >= '~' AND achieved < ?").bind(cutoff),
    db.prepare("DELETE FROM records WHERE course >= '~' AND achieved < ?").bind(cutoff),
    db.prepare("DELETE FROM wet_records WHERE course >= '~' AND achieved < ?").bind(cutoff)
  ];
  if(wetClass(weather)){
    if(typeof pass!=='string'||pass.length!==36)return null;
    const valid='ticket=? AND course=? AND driver=? AND opened>=?';
    const args=[passKey(pass),course,driver,cutoff];
    work.push(db.prepare('UPDATE starts SET opened=? WHERE '+valid).bind(now,...args),
      db.prepare('INSERT INTO starts SELECT ?,course,driver,? FROM starts WHERE '+valid).bind(ticket,now,...args));
  }else work.push(db.prepare('INSERT INTO starts VALUES(?,?,?,?)').bind(ticket,course,driver,now));
  const results=await db.batch(work);
  return results.at(-1).meta.changes?ticket:null;
}
