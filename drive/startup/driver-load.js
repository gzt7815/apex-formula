import {recover} from './network.js';

function attached(link,signal){
  if(link.dataset.engine==='ready')return Promise.resolve();
  if(link.dataset.engine==='failed')return Promise.reject(Error('Module unavailable '+link.href));
  return new Promise((resolve,reject)=>{
    link.addEventListener('load',resolve,{once:true,signal});
    link.addEventListener('error',()=>reject(Error('Module unavailable '+link.href)),{once:true,signal});
  });
}

// Prefetches never execute the module. Wait on the links themselves so even
// if two responses arrive together we evaluate only one copy of the game.
export async function loadDriver(){
  document.dispatchEvent(new Event('drive-intent'));
  const links=[...document.head.querySelectorAll('link[data-engine]')];
  if(!links.length)return import('../main.js');
  const url=await recover(async(retry,signal)=>{
    if(!retry){
      await Promise.all(links.map(link=>attached(link,signal)));
      return links[0].href;
    }
    const pending=links.filter(link=>link.dataset.engine!=='ready');
    if(!pending.length)return links[0].href;
    const group=pending.length>1?links.length:links.indexOf(pending[0]);
    const indices=pending.length>1?links.map((_,i)=>i):pending[0].dataset.parents.split(',').map(Number);
    const fresh=indices.map(i=>{
      const link=document.createElement('link');
      link.rel='modulepreload';
      link.fetchPriority='high';
      link.href=links[i].href+'?retry='+group;
      const ready=attached(link,signal);
      document.head.append(link);
      return ready;
    });
    await Promise.all(fresh);
    return links[0].href+'?retry='+group;
  });
  // The normal route must keep Rollup's native import and its bindings.
  if(url===links[0].href)return import('../main.js');
  const engine=await import(url);
  if(!['start','planCourse','drawConditions','loadRivals','showBreakdown'].every(method=>typeof engine[method]==='function'))
    throw Error('Driving entry unavailable');
  return engine;
}
