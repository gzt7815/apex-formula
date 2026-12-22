import {send,withdraw,token,inbox} from './send.js';
import {sharing,receipts} from './permissions.js';
const limit=24*1024*1024;
const size=file=>(file.size/1048576).toFixed(2)+' MiB';

function videoLink(value){
  try{
    const address=new URL(value);
    return address.protocol==='https:'&&!address.username&&!address.password;
  }catch{return false;}
}

export function show(box,{draft,context,track}){
  box.innerHTML=APEX_SUBMIT_HTML;
  const style=document.createElement('style');
  style.textContent=APEX_SUBMIT_CSS;
  box.append(style);
  const $=id=>box.querySelector('#'+id);
  const tabs=[...box.querySelectorAll('[data-kind]')],sources=[...box.querySelectorAll('[data-source]')];
  const form=$('post-form'),video=box.querySelector('video'),file=$('video-file'),link=$('video-link');
  const close=$('close-post'),notice=$('post-notice'),author=$('post-author'),message=$('post-message');
  const agree=$('post-consent'),submit=$('post-send'),withdrawButton=$('withdraw-post');
  const progress=box.querySelector('progress');
  const permission=sharing($,track),receiptCode=receipts($);
  const version=document.querySelector('meta[name=game-version]').content;
  $('inbox-link').href=inbox;
  let feedback=false,source='file',blobURL,media=draft.clip?.file,decoded=false;
  let posting=null,receipt,attempt,discard=false;
  let postingContext='';
  const texts={true:'',false:''};
  const local=()=>!feedback&&source==='file';
  const recording=()=>media&&media===draft.clip?.file;
  const say=value=>{notice.textContent=value;};
  const warn=(value,el)=>{
    say(value);
    el?.focus();
    notice.scrollIntoView({block:'nearest'});
  };
  const updateCount=()=>$('post-count').textContent=message.value.length+' / 1000';
  function presentation(){
    const feedbackLabel=feedback?'车手署名（可匿名）':'车手署名';
    form.toggleAttribute('data-feedback',feedback);
    for(const button of tabs)button.setAttribute('aria-pressed',String(feedback===(button.dataset.kind==='feedback')));
    for(const button of sources)button.setAttribute('aria-pressed',String(button.dataset.source===source));
    $('post-media').hidden=feedback;
    $('post-local').hidden=!local();
    $('post-link').hidden=feedback||local();
    link.disabled=feedback||local();
    if(!local())video.pause();
    $('choose-clip').hidden=!!media;
    $('preview-clip').hidden=!media;
    $('post-category').hidden=!feedback;
    box.querySelector('label[for=post-author]').textContent=feedbackLabel;
    box.querySelector('label[for=post-message]').textContent=feedback?'意见或问题':'片段说明（选填）';
    message.placeholder=feedback?'在哪个界面或弯道遇到问题？你希望它怎样改进？':'这段录像里，哪个瞬间最值得看？';
    $('post-public').hidden=!local()||!decoded||!media||media.size>limit;
    agree.nextElementSibling.textContent=feedback?'同意将这条反馈交给管理员查看。':'我有权提交这段录像，同意交给管理员审核。';
    postingContext=local()&&recording()?draft.clip.context:feedback?context:'';
    $('post-extra').hidden=!postingContext;
    $('attach-context').nextElementSibling.textContent='附上 '+postingContext;
    submit.disabled=local()&&(!decoded||!media||media.size>limit);
    submit.textContent=feedback?'提交意见':local()?'确认上传录像':'提交录像链接';
    updateCount();
  }
  function edit(){
    attempt=null;
    permission.reset(recording()?draft.clip.track:'');
    discard=false;
    $('discard-clip').textContent=recording()?'丢弃录像':'移除';
    agree.checked=false;
    say('');
    presentation();
  }
  function cleanup(){
    video.onloadeddata=video.onerror=null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    $('download-clip').removeAttribute('href');
    if(blobURL)URL.revokeObjectURL(blobURL);
    blobURL=null;
    decoded=false;
  }
  function preview(){
    cleanup();
    edit();
    if(!media)return;
    const ours=recording();
    const summary=$('clip-summary');
    summary.textContent='正在读取本机视频…';
    $('clip-warning').hidden=!ours;
    blobURL=URL.createObjectURL(media);
    const download=$('download-clip');
    download.href=blobURL;
    download.download=ours?media.name:'GZone-Track.'+media.type.slice(6);
    video.onloadeddata=()=>{
      if(video.currentSrc!==blobURL||video.videoWidth<1)return;
      decoded=true;
      const duration=ours?draft.clip.seconds:Math.round(video.duration);
      const dimensions=video.videoWidth+' × '+video.videoHeight;
      summary.textContent=[dimensions,Number.isFinite(duration)&&duration+' 秒',size(media),
        ours&&(draft.clip.sound?'含游戏声音':'仅画面')].filter(Boolean).join(' · ');
      if(media.size>limit)say('录像超过 24 MiB，请先保存，再裁短或提交分享链接。');
      presentation();
    };
    video.onerror=()=>{
      decoded=false;
      summary.textContent='当前浏览器无法预览，请移除后选择其他 MP4 或 WebM 视频。';
      presentation();
    };
    video.src=blobURL;
  }
  file.onchange=()=>{
    const selected=file.files?.[0];
    if(!selected)return;
    file.value='';
    if(!selected.size||selected.size>limit)return warn('请选择不超过 24 MiB 的非空视频。',file);
    if(!['video/mp4','video/webm'].includes(selected.type))return warn('请选择 MP4 或 WebM 文件。',file);
    media=selected;
    preview();
  };
  $('discard-clip').onclick=()=>{
    if(recording()&&!discard){
      discard=true;
      $('discard-clip').textContent='确认丢弃';
      say('丢弃后本页无法找回，若要留存请先保存到本机。');
      return;
    }
    if(recording())draft.clip=null;
    media=null;
    preview();
  };
  for(const button of tabs)button.onclick=()=>{
    texts[feedback]=message.value;
    feedback=button.dataset.kind==='feedback';
    message.value=texts[feedback];
    edit();
  };
  for(const button of sources)button.onclick=()=>{source=button.dataset.source;edit();};
  message.oninput=updateCount;
  form.oninput=e=>{if(e.target!==agree)attempt=null;};
  function busy(value){
    form.querySelector('fieldset').disabled=close.disabled=value;
    for(const b of tabs)b.disabled=value;
    $('post-upload').hidden=!value;
    $('recall').hidden=value||!!receipt;
    if(value){
      progress.removeAttribute('value');
      $('post-upload').scrollIntoView({block:'nearest'});
    }
  }
  function proofOfDelivery(code,sharing){
    receipt=attempt;
    attempt=null;
    $('post-tabs').hidden=form.hidden=true;
    $('post-result').hidden=false;
    box.querySelector('#post-result h3').textContent='已交给管理员审核';
    $('post-receipt').textContent='回执 '+code+' · '+(sharing?
      '目前仅管理员可见。审核通过并选入后，录像、赛道和署名将公开。':'仅管理员可见。')+'请在离开前保存撤回码，方便日后撤回。';
    receiptCode(receipt);
    say('');
    box.scrollTop=0;
    $('post-more').focus({preventScroll:true});
  }
  form.onsubmit=async event=>{
    event.preventDefault();
    if(posting||!agree.checked||submit.disabled)return;
    const name=author.value.trim(),value=message.value.trim();
    if((!feedback&&!name)||[...name].length>16)return warn('请用 1–16 个字署名。',author);
    if(feedback&&value.length<2)return warn('请至少写两个字，描述你的意见。',message);
    const address=!feedback&&!local()?link.value.trim():'';
    if(!feedback&&!local()&&!videoLink(address))return warn('请输入有效的 HTTPS 视频分享地址。',link);
    const share=permission.choice(local()&&decoded);
    if(share===null)return warn('请选择希望展示的赛道。',$('post-circuit'));
    const entry={
      kind:feedback?'feedback':source,author:name,message:value,version,link:address,consent:true,share,
      context:$('attach-context').checked?postingContext:'',
      category:feedback?$('feedback-category').value:'录像',token:attempt??=token()
    };
    video.pause();
    posting=new AbortController();
    busy(true);
    say(local()?'正在上传录像…':'正在提交…');
    try{
      const code=await send(entry,local()?media:null,fraction=>{
        progress.value=fraction;
        say(fraction<1?'正在上传 '+Math.floor(fraction*100)+'%':'已发送，正在等待回执…');
      },posting.signal);
      proofOfDelivery(code,share);
    }catch(error){
      warn(error.message);
    }finally{posting=null;busy(false);}
  };
  $('post-abort').onclick=()=>posting?.abort();
  $('post-more').onclick=()=>{
    receipt=null;
    receiptCode(null);
    $('post-tabs').hidden=form.hidden=false;
    $('post-result').hidden=true;
    withdrawButton.hidden=false;
    withdrawButton.textContent='撤回本次提交';
    if(!feedback&&!local())link.value='';
    texts[feedback]=message.value='';
    edit();
  };
  withdrawButton.onclick=async()=>{
    if(!receipt)return;
    if(withdrawButton.textContent!=='确认撤回'){
      withdrawButton.textContent='确认撤回';
      say('确认后会移除本次投稿和对应文件。');
      return;
    }
    $('post-more').disabled=withdrawButton.disabled=true;
    try{
      await withdraw(receipt);
      receipt=null;
      receiptCode(null);
      $('recall').hidden=true;
      withdrawButton.hidden=true;
      box.querySelector('#post-result h3').textContent='已撤回';
      $('post-receipt').textContent='本次提交已移除。';
      say('');
    }catch{say('未确认撤回，请稍后重试。');}
    finally{$('post-more').disabled=withdrawButton.disabled=false;}
  };
  close.onclick=()=>{if(!posting)box.close();};
  box.oncancel=event=>{if(posting)event.preventDefault();};
  preview();
  box.scrollTop=0;
  close.focus({preventScroll:true});
  return ()=>{posting?.abort();cleanup();receipt=null;attempt=null;receiptCode(null);};
}
