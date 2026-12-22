const maximumSeconds=150;
const maximumBytes=23*1024*1024;
const clock=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');

function encoder(stream){
  const audio=stream.getAudioTracks().length>0;
  const kinds=['video/webm;codecs=vp8'+(audio?',opus':''),'video/webm','video/mp4'];
  for(const mimeType of kinds){
    if(!MediaRecorder.isTypeSupported(mimeType))continue;
    try{
      return new MediaRecorder(stream,{mimeType,videoBitsPerSecond:1150000,audioBitsPerSecond:64000});
    }catch{}
  }
  throw Error('录制格式不受支持，可从车库上传已有视频。');
}

// Capture the render surface and optional engine bus directly. No screen,
// microphone, or second per-frame draw. Native capture runs only on request.
export function start(canvas,audio,live){
  if(!canvas?.captureStream||!window.MediaRecorder?.isTypeSupported)
    throw Error('录制不可用，可从车库上传已有视频。');
  const manual=typeof window.CanvasCaptureMediaStreamTrack?.prototype.requestFrame==='function';
  const stream=canvas.captureStream(manual?0:24);
  const track=stream.getVideoTracks()[0];
  let tap,recorder,timer,timeout,stopped=false,settled=false;
  const chunks=[];
  let bytes=0;
  function release(){
    clearInterval(timer);
    clearTimeout(timeout);
    live.hidden=true;
    stream.getTracks().forEach(t=>t.stop());
    tap?.detach();
  }
  try{
    tap=audio?.capture();
    if(tap?.track)stream.addTrack(tap.track);
    recorder=encoder(stream);
  }catch(error){release();throw error;}
  const startTime=performance.now();
  const elapsed=()=>Math.max(0,Math.floor((performance.now()-startTime)/1000));
  function stop(){
    if(stopped||settled)return;
    stopped=true;
    if(recorder.state!=='inactive')recorder.stop();
    live.hidden=true;
    clearInterval(timer);
  }
  const done=new Promise((resolve,reject)=>{
    function fail(){
      if(settled)return;
      settled=true;
      release();
      reject(Error('录制中断，请重试或上传已有视频。'));
    }
    recorder.ondataavailable=event=>{
      if(!event.data.size||settled)return;
      chunks.push(event.data);
      bytes+=event.data.size;
      if(bytes>=maximumBytes)stop();
    };
    recorder.onerror=fail;
    recorder.onstop=()=>{
      if(settled)return;
      if(!bytes)return fail();
      settled=true;
      const type=recorder.mimeType.split(';')[0];
      const file=new File(chunks,'GZone-Track-'+Date.now()+'.'+type.split('/')[1],{type});
      release();
      resolve({file,seconds:elapsed(),sound:!!tap?.track});
    };
    track.onended=stop;
    try{recorder.start(500);}catch{return fail();}
    function tick(){
      const time=clock(elapsed());
      live.textContent=time;
      live.setAttribute('aria-label','停止并预览，已录制 '+time);
    }
    live.hidden=false;
    tick();
    timer=setInterval(tick,1000);
    timeout=setTimeout(stop,maximumSeconds*1000);
  });
  // Request a sample after the final render pass and before the canvas
  // is composited. Don't run a second clock or read pixels back to JS.
  let previous=-Infinity;
  const frame=manual?now=>{
    if(stopped||settled||now-previous<1000/24)return;
    previous=now;
    track.requestFrame();
  }:null;
  return {stop,done,frame};
}
