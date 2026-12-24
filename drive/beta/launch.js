// Fetch the common game shell only after the timing service accepts a
// play credential. Use its markup, never execute scripts from the response.
// The game and the beta stay on the same set of versioned engine files.
export async function launch(access,resume){
  const revision=document.querySelector('meta[name="revision"]').content;
  const from=new URL('./',document.baseURI);
  from.searchParams.set('revision',revision);
  const response=await fetch(from,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('Game assets unavailable');
  const game=new DOMParser().parseFromString(await response.text(),'text/html');
  const files=JSON.parse(game.getElementById('game-code').textContent);
  const menu=new URL(files.menu[0],document.baseURI);
  if(menu.origin!==location.origin||!menu.href.startsWith(new URL('./code/',document.baseURI).href))throw Error('Missing game module');
  const latest=game.querySelector('meta[name="revision"]')?.content;
  if(latest!==revision)throw Error('Game revision changed');
  game.querySelectorAll('script:not([type="application/json"])').forEach(s=>s.remove());
  document.addEventListener('private-lobby',event=>{
    const host=event.detail;
    const next=new URL(location.href);
    const back=next.searchParams.get('returnMode')??resume;
    if(next.searchParams.has('returnMode')){
      next.searchParams.delete('returnMode');history.replaceState(null,'',next);
    }
    resume=null;
    host.controls=access.program.mount({...host,info:access.info,call:access.call,logout:access.logout,resume:back});
  });
  document.documentElement.dataset.edition='beta';
  document.head.querySelector('#entry-style').remove();
  for(const el of [...game.head.querySelectorAll('style,meta[name="art"]')])document.head.append(el);
  document.body.replaceChildren(...game.body.childNodes);
  await import('../startup/preload.js');
  await import('../startup/arrival.js');
  document.dispatchEvent(new Event('menu-sources'));
  await import(menu.href);
}
