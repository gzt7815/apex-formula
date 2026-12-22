import {optional,contribute,draft} from './panel.js';

export function clipControls({signal,road,config,audio,pause,active,finished,withSound,redraw,notify}){
  const node=id=>document.getElementById(id);
  const action=node('record-toggle'),share=node('share-ride'),live=node('record-live'),note=node('record-note');
  const mode=config.ranked?'排位赛':config.race?'生涯模式':config.challenge?'驾驶学院':'练习模式';
  const context=[mode,config.track.name,config.car.name].filter(Boolean).join(' · ');
  const open=()=>contribute(context,paint);
  let job,loading=0,preview=false;
  const controls={toggle,interrupt,frame:null};

  function paint(message=''){
    if(signal.aborted)return;
    const busy=!!(loading||job);
    share.disabled=busy;
    action.disabled=busy||!draft.clip&&finished();
    action.textContent=busy?'正在准备…':draft.clip?'预览录像':'开始录制 · B';
    note.textContent=message;
    note.hidden=!message;
  }
  function tell(message){
    if(signal.aborted)return;
    if(active())notify(message);
    paint(message);
  }
  function interrupt(){
    loading=0;
    controls.frame=null;
    if(job)job.stop();
    live.hidden=true;
    paint(draft.clip?'有一段本页录像，刷新前请保存或投稿。':'');
  }
  async function toggle(){
    if(signal.aborted||loading)return;
    if(job||draft.clip){
      preview=!!job;
      if(active())pause(true);
      if(!job)open();
      return;
    }
    if(finished())return;
    const ticket=loading=performance.now()||1;
    paint();
    try{
      const mod=await optional('recording');
      if(loading!==ticket||signal.aborted||document.hidden||node('dispatch').open)return;
      if(!active())pause(false);
      if(!active())return;
      preview=false;
      job=mod.start(road.querySelector('canvas'),withSound()?audio:null,live);
      controls.frame=job.frame;
      redraw();
      loading=0;
      draft.clip={...await job.done,context,track:config.track.id};
      if(!signal.aborted){
        job=null;
        if(preview)open();
        else tell('录像已保留。按 B 或在暂停菜单预览。');
      }
    }catch(error){
      if(signal.aborted)return;
      job=null;
      loading=0;
      tell(error.message?.startsWith('录制')?error.message:'无法开始录制，请检查浏览器或从车库上传已有视频。');
    }finally{
      if(!job||signal.aborted)controls.frame=null;
      if(ticket===loading)loading=0;
      if(!loading&&!signal.aborted)paint(note.textContent);
    }
  }
  action.onclick=live.onclick=toggle;
  share.onclick=open;
  signal.addEventListener('abort',interrupt,{once:true});
  addEventListener('pagehide',interrupt,{signal});
  paint();
  return controls;
}
