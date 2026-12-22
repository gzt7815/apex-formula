import {withdraw} from './send.js';

// Public use is a separate, optional choice for one file. A new file,
// change of mode or repeated submission always goes back to private.
export function sharing($,suggested){
  const select=$('post-circuit'),allow=$('post-share'),consent=$('post-consent');
  const courses=new Map(APEX_CIRCUITS);
  for(const [id,name] of courses)select.add(new Option(name,id));
  function options(){
    $('post-routing').hidden=!allow.checked;
    consent.checked=false;
  }
  allow.onchange=select.onchange=options;
  return {
    reset(fixed){
      allow.checked=false;
      select.disabled=courses.has(fixed);
      select.value=select.disabled?fixed:courses.has(suggested)?suggested:'';
      options();
    },
    choice(localFile){
      if(!allow.checked||!localFile)return;
      if(!courses.has(select.value))return null;
      return {allow:true,scope:'qualifying-file-v1',track:select.value};
    }
  };
}

// Do not put withdrawal credentials in a URL, page storage or telemetry.
export function receipts($){
  const proof=$('proof-value'),copy=$('copy-proof'),code=$('recall-value');
  const recall=$('recall'),remove=$('recall-action'),status=$('recall-status');
  let confirmed=false;
  proof.onclick=()=>proof.select();
  copy.onclick=async()=>{
    proof.select();
    try{
      await navigator.clipboard.writeText(proof.value);
      copy.textContent='撤回码已复制';
    }catch{copy.textContent='请手动复制上方撤回码';}
  };
  function reset(){
    confirmed=false;
    remove.textContent='撤回投稿';
    status.textContent='';
  }
  code.oninput=reset;
  recall.ontoggle=()=>{if(!recall.open){code.value='';reset();}};
  remove.onclick=async()=>{
    const value=code.value.trim().toLowerCase();
    if(!/^[a-f0-9]{64}$/.test(value)){
      status.textContent='请输入提交成功时保存的 64 位撤回码。';
      code.focus();return;
    }
    if(!confirmed){
      confirmed=true;
      status.textContent='将移除原投稿和文件。已展示的录像也会同时下架。';
      remove.textContent='确认撤回';return;
    }
    code.disabled=remove.disabled=true;
    status.textContent='正在撤回…';
    try{
      await withdraw(value);
      code.value='';reset();
      status.textContent='已撤回，原投稿已移除。';
    }catch(error){
      reset();
      status.textContent=error.message.startsWith('未找到')?error.message:'暂时无法确认撤回，请稍后重试。';
    }finally{code.disabled=remove.disabled=false;}
  };
  return value=>{
    proof.value=value??'';
    $('post-proof').hidden=!value;
    $('post-proof').open=false;
    copy.textContent='复制撤回码';
    recall.open=false;
    recall.hidden=!!value;
  };
}
