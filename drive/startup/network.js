// Retry one slow *file*, never the page or the whole menu. Let a late first
// response win. Metered and very slow connections only retry an actual error.
export async function recover(request,delay=()=>0){
  const controller=new AbortController();
  const {signal}=controller,net=navigator.connection;
  const race=!net?.saveData&&!/2g/.test(net?.effectiveType);
  const stall=net?.effectiveType==='3g'?6200:2800;
  let timer;
  const first=request(false,signal);
  const next=new Promise((resolve,reject)=>{
    let sent=false;
    function retry(){
      if(sent||signal.aborted)return;
      sent=true;
      resolve(request(true,signal));
    }
    if(race)timer=setTimeout(retry,stall);
    first.catch(error=>{
      if(sent||signal.aborted)return;
      clearTimeout(timer);
      const wait=delay(error);
      if(wait==null||navigator.onLine===false)reject(error);
      else timer=setTimeout(retry,wait);
    });
  });
  try{
    return await Promise.any([first,next]);
  }catch(error){
    throw error.errors?.at(-1)??error;
  }finally{
    clearTimeout(timer);
    controller.abort();
  }
}
