import {wetClass} from './conditions.js';

// Legacy rows have no sectors. Never union them into a weather class.
const order='ms,achieved,driver,model';
export {order};
export function classification(db,course,model,weather='dry'){
  const wet=weather!=='dry',table=wet?'wet_records':'records';
  const fields='name,ms,compound,model,lap_ms'+(wet?',weather':'');
  function candidates(part,driver){
    const terms=['course=?','part=?'],args=[course,part];
    if(wetClass(weather)){terms.push('weather=?');args.push(weather);}
    if(model){terms.push('model=?');args.push(model);}
    if(driver){terms.push('driver=?');args.push(driver);}
    let sql='SELECT driver,achieved,'+fields+' FROM '+table+' WHERE '+terms.join(' AND ');
    if(!wet&&part===0&&(!model||model==='sf25')){
      sql+=" UNION ALL SELECT driver,achieved,name,ms,compound,'sf25',ms FROM laps WHERE course=?";
      args.push(course);
      if(driver){sql+=' AND driver=?';args.push(driver);}
    }
    return {sql,args};
  }
  function ranking(part,offset){
    const {sql,args}=candidates(part);
    const sort=order+(wet?',weather':'');
    // One place per driver, including across intensities on the rain board.
    return db.prepare(`SELECT ${fields} FROM (
      SELECT *,ROW_NUMBER() OVER(PARTITION BY driver ORDER BY ${sort}) AS pos FROM (${sql})
    ) WHERE pos=1 ORDER BY ${sort} LIMIT 51 OFFSET ?`).bind(...args,offset);
  }
  function best(part,driver){
    const {sql,args}=candidates(part,driver);
    return db.prepare(`SELECT ${fields} FROM (${sql}) ORDER BY ${order}${wet?',weather':''} LIMIT 1`).bind(...args);
  }
  // Only an individual intensity can be written. The combined rain board
  // is a read-only view over the three independently stored records.
  function submit({name,compound,ms,now,claim,valid}){
    if(!model||wet&&!wetClass(weather))throw Error('Unbound lap');
    const extra=wet?[weather]:[];
    return (time,part,destination=course,params=claim,condition='')=>db.prepare(`INSERT INTO ${table}
      (course,driver,model,part,name,ms,lap_ms,compound,achieved${wet?',weather':''})
      SELECT ?,driver,?,?,?,?,?,?,?${wet?',?':''} FROM starts WHERE ${valid} ${condition}
      ON CONFLICT(course,${wet?'weather,':''}driver,model,part) DO UPDATE SET ms=excluded.ms,
        name=excluded.name,achieved=excluded.achieved,compound=excluded.compound,lap_ms=excluded.lap_ms
      WHERE excluded.ms < ${table}.ms`).bind(destination,model,part,name,time,ms,compound,now,...extra,...params);
  }
  return {ranking,best,submit};
}
