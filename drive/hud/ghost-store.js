import {courseLines} from '../startup/survey-store.js';
import {assets} from '../startup/assets.js';
import {prepareGhost as prepareModel} from '../../model/ghost-outline.js';

export const prepareGhost=vehicle=>prepareModel(vehicle,assets().ghost);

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

// Generate on demand only. Once both laps have arrived the dedicated
// worker is released. Leaving the session aborts outstanding work.
export function coachService(session,signal,refresh){
  let worker,timeout,finish,ready;
  const stop=()=>{
    clearTimeout(timeout);
    worker?.terminate();
    worker=null;
    finish?.();
    finish=null;
  };
  signal.addEventListener('abort',stop,{once:true});
  return function select(enabled,source){
    const ghost=session.ghost;
    ghost?.select(source);
    if(!ghost||!enabled||source!=='coach'){
      stop();
      return;
    }
    if(worker||ghost.coaches[2]||signal.aborted)return ready;
    ready=new Promise(resolve=>{finish=resolve;});
    ghost.unavailable=false;
    function done(){
      stop();
      ghost.unavailable=!ghost.coaches[2];
      refresh();
    }
    try{
      worker=new Worker(assets().coachWorker,{name:'GZone Track Coach'});
      worker.onmessage=({data})=>{
        if(data.done)return done();
        if(ghost.receive(data.number,data.lap))refresh();
      };
      worker.onerror=event=>{event.preventDefault();done();};
      timeout=setTimeout(done,90000);
      const {track,vehicle}=session;
      worker.postMessage({id:track.id,vehicle,qualifying:!!session.ranked,pitLane:!!track.pitLane,
        line:courseLines[track.source]});
    }catch{done();}
    return ready;
  };
}
