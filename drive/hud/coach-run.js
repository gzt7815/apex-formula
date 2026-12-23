import { DrivingSession } from '../../src/driving/session.js';
import { academyDemoControls,academyDemoStatus } from '../../src/academy/academy-demo.js';

// Reproduce the coach with the same circuit, chassis and setup. A flying lap
// is compared with a flying lap. Simulation is isolated from lap timing,
// tyre state, aids, achievements and the controls of the paused player.
export function coachRun(session) {
  const cache=new Map();
  let pending=null;
  return {
    remember(){cache.set(0,session.telemetry);},
    cancel(){if(pending)pending.cancelled=true;pending=null;},
    get(m=session.telemetry){
      const key=m.drills?0:m.flying?2:1;
      if(cache.has(key))return Promise.resolve(cache.get(key));
      if(pending?.key===key)return pending.promise;
      this.cancel();
      const job=pending={key};
      const {track,vehicle,challenge}=session;
      job.promise=new Promise((resolve,reject)=>{
        const other=new DrivingSession('beginner',track,vehicle,challenge);
        other.ranked=!!session.ranked;
        if(challenge){
          other.demonstrating=true;
          other.setGearbox(challenge.manual?'manual':'auto');
        }else other.setLesson('demo');
        let left=240*(challenge?46:240*key);
        function finish(value){
          if(value)cache.set(key,value);
          if(pending===job)pending=null;
          resolve(value);
        }
        function drive(){
          if(job.cancelled)return finish(null);
          try{
            const until=performance.now()+7;
            do{
              for(let i=0;i<16&&left>0;i++,left--)other.step(challenge?academyDemoControls(other):{throttle:1});
              if(challenge){
                const status=academyDemoStatus(other);
                if(status.done)return finish(status.ok?other.telemetry:null);
              }else {
                if(other.hits)return finish(null);
                if(other.lastData){
                  cache.set(other.lastData.lapNumber,other.lastData);
                  if(other.lastData.lapNumber===key)return finish(other.lastData);
                }
                // A short stint only needs enough extra road to check the
                // final operation. Do not retain partial laps as full ones.
                if(!m.finished && other.lap===key && other.lapData.path>m.path+3){
                  if(pending===job)pending=null;
                  resolve(other.lapData);return;
                }
              }
              if(left<=0)return finish(null);
            }while(performance.now()<until);
            setTimeout(drive,0);
          }catch(e){reject(e);}
        }
        setTimeout(drive,0);
      }).catch(e=>{if(pending===job)pending=null;console.warn('Coach unavailable',e);return null;});
      return job.promise;
    }
  };
}
