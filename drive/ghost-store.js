// IndexedDB keeps the ghost away from the driver's small synchronous
// preferences store. No trace, account name or identifier goes to timing.
let opening;
function database(){
  return opening??=new Promise((resolve,reject)=>{
    const request=indexedDB.open('apex-ghosts',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('laps');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=request.onblocked=()=>reject(new Error('Ghost storage unavailable'));
  });
}

export const ghostStore={
  async read(key){
    const db=await database();
    return new Promise((resolve,reject)=>{
      const request=db.transaction('laps').objectStore('laps').get(key);
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
  },
  async write(key,lap){
    const db=await database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('laps','readwrite'),table=tx.objectStore('laps');
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
      // Another tab may already have gone quicker while we were driving.
      const old=table.get(key);
      old.onsuccess=()=>{
        if(!(old.result?.ms<=lap.ms&&old.result?.points instanceof Int32Array&&
          old.result.points.at(-3)===lap.points.at(-3)))table.put(lap,key);
      };
    });
  }
};
