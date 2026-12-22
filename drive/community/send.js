import {serviceOrigin} from '../../src/service.js';

export const inbox=serviceOrigin+'/inbox';
const url=serviceOrigin+'/submissions';
export const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');

function failure(status){
  return new Error(({
    400:'请检查文字、署名和视频链接后重试。',
    403:'请从游戏正式页面提交。',
    409:'上一份还在处理中，请稍后重试。',
    413:'视频文件过大，请裁短或改用链接。',
    415:'无法识别视频格式，请选用 MP4 或 WebM。',
    429:'提交次数较多，请稍后再试。',
    507:'审核箱暂时已满，请先保存到本机。'
  })[status]||'暂未收到回执。请保留原内容，网络恢复后重试。');
}

export async function send(entry,file,progress,signal){
  const payload=new FormData();
  payload.append('entry',JSON.stringify(entry));
  if(file)payload.append('video',file,'lap.'+(file.type==='video/mp4'?'mp4':'webm'));
  return new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    xhr.open('POST',url);
    xhr.responseType='json';
    xhr.timeout=file?180000:25000;
    if(file)xhr.upload.onprogress=e=>{if(e.lengthComputable)progress(e.loaded/e.total);};
    xhr.onerror=xhr.ontimeout=()=>reject(failure(0));
    xhr.onabort=()=>reject(new Error('已停止等待。若上传已经完成，原内容重试可取回回执。'));
    xhr.onload=()=>{
      const code=xhr.response?.receipt;
      if([200,201].includes(xhr.status)&&/^[0-9A-F]{12}$/.test(code))resolve(code);
      else reject(failure(xhr.status));
    };
    signal.addEventListener('abort',()=>xhr.abort(),{once:true});
    xhr.send(payload);
  });
}

export async function withdraw(proof){
  const r=await fetch(url+'/withdraw',{method:'POST',body:proof,credentials:'omit',
    redirect:'error',signal:AbortSignal.timeout(20000)});
  if(r.status===404)throw Error('未找到该投稿，请核对撤回码。投稿可能已被撤回或过期。');
  if(!r.ok||!(await r.json()).withdrawn)throw Error('暂时无法撤回，请稍后重试。');
}
