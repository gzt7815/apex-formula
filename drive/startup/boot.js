(()=>{
  addEventListener('hashchange',()=>location.reload());
  const files=JSON.parse(document.getElementById('game-code').textContent);
  const studio=location.hash==='#showroom';
  if(studio){
    document.title='GZone Track · 赛车展厅';
    document.head.append(document.getElementById('typefaces'));
    document.body.replaceChildren();
  }
  let entry=studio?files.studio[0]:files.menu[0];
  const inline=HTMLScriptElement.supports?.('importmap');
  function embedded(scripts){
    const imports={'apex/':'./code/'};
    const urls=[];
    try{
      for(const el of scripts){
        const path=el.dataset.module;
        const url=URL.createObjectURL(new Blob([el.textContent],{type:'text/javascript'}));
        urls.push(url);
        // The engine and menu must share the same controls and survey.
        imports[path]=imports[path.replace('./code/','apex/')]=url;
      }
      return imports;
    }catch{
      // A partial import map can split a session across two caches. Drop
      // all of it and load the ordinary module tree from the same release.
      for(const url of urls)URL.revokeObjectURL(url);
      return {};
    }finally{
      for(const el of scripts)el.remove();
    }
  }
  if(!studio&&inline){
    const imports=embedded(document.querySelectorAll('script[data-module]'));
    const map=document.createElement('script');
    // Scope a retry to the missing branch of the graph. Unaffected
    // dependencies keep their native module cache and all existing URLs.
    const paths=files.drive,scopes={};
    const groups=files.parents;
    groups.push(paths.map((_,i)=>i));
    for(const [index,indices] of groups.entries()){
      const urls=Object.fromEntries(indices.map(i=>[paths[i],paths[i]+'?retry='+index]));
      for(const name of Object.values(urls))scopes[name]=urls;
    }
    // A failed native import is cached, even if the network recovers.
    // A rehearsal retry must also include any failed child dependency.
    const service=files.service;
    const restore=Object.fromEntries(service.map(path=>[path,path+'?retry=pit']));
    for(const url of Object.values(restore))scopes[url]=restore;
    document.head.dataset.pitModule=restore[service[0]];
    map.type='importmap';map.textContent=JSON.stringify({imports,scopes});
    document.head.append(map);
    entry=imports[entry]??entry;
    document.dispatchEvent(new Event('menu-sources'));
  }
  async function launch(){
    if(studio||inline)return import(entry);
    // Older browsers cannot map the shared dependencies to blobs. The
    // garage is an entry only, so it can still run from the document.
    // Its imports must resolve to the same URLs as the external engine.
    let url;
    const scripts=document.querySelectorAll('script[data-module]');
    try{
      const root=new URL('./code/',document.baseURI).href;
      const script=[...scripts].find(el=>el.dataset.module===entry);
      const source=script.textContent.replace(/(["'])apex\//g,(_,quote)=>quote+root);
      url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
      return await import(url);
    }catch{
      // Keep the ordinary entry for browsers that reject blob modules.
      return import(entry);
    }finally{
      for(const el of scripts)el.remove();
      if(url)URL.revokeObjectURL(url);
    }
  }
  launch().catch(error=>{
    console.error(error);
    const status=document.getElementById('arrival-status'),retry=document.getElementById('arrival-retry');
    if(status&&retry){
      const loading=document.getElementById('loading');
      loading.dispatchEvent(new Event('arrival-dispose'));
      loading.dataset.scene='error';
      status.textContent='未能载入游戏，请检查连接后重试';
      retry.hidden=false;
    }else{
      const button=document.createElement('button');
      button.textContent='展厅载入失败，重新载入';button.onclick=()=>location.reload();
      document.body.replaceChildren(button);
    }
  });
})();
