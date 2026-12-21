(()=>{
  const files=JSON.parse(document.getElementById('game-code').textContent);
  const studio=location.hash==='#showroom';
  function preload(paths,priority,parents){
    for(const [index,url] of paths.entries()){
      const link=document.createElement('link');
      link.rel='modulepreload';link.href=url;link.fetchPriority=priority;
      if(parents&&inline&&link.relList.supports?.('modulepreload')){
        link.dataset.engine='loading';
        link.dataset.parents=parents[index].join(',');
        link.onload=()=>{link.dataset.engine='ready';};
        link.onerror=()=>{link.dataset.engine='failed';};
      }
      document.head.append(link);
    }
  }
  const inline=HTMLScriptElement.supports?.('importmap');
  if(studio||!inline)preload(studio?files.studio:files.menu.slice(1),'high');
  if(studio)return;
  let started=false;
  function prepare(){
    if(started)return;
    started=true;
    preload(files.drive,'auto',files.parents);
  }
  document.addEventListener('drive-intent',prepare,{once:true});
  if(navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType))return;
  document.addEventListener('bay-intent',()=>preload(files.workshop,'high'),{once:true});
  // A hub visit alone never fetches the 3D engine or paints road
  // textures. Event selection signals drive-intent. Deep links still
  // overlap their requests with the opening screen.
  const params=new URLSearchParams(location.search);
  if(['track','activity','race','rank','academy','benchmark','drive'].some(k=>params.has(k))){
    // A modulepreload must not resolve a dependency before the import map.
    if(inline)document.addEventListener('menu-sources',prepare,{once:true});
    else prepare();
  }
})();
