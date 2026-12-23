import {catalogue,paintCar,portrait} from './plates.js';
const $=id=>document.getElementById(id);

function flat(canvas){
  canvas.width=900;canvas.height=400;
  canvas.setAttribute('aria-label','所选赛车静态展示');
  let selection;
  return {
    show(car){
      selection=car;
      catalogue(true).then(image=>{
        if(selection!==car||!canvas.isConnected)return;
        if(image)paintCar(image,canvas,car);
        else canvas.setAttribute('aria-label',car.name+' · 预览暂时无法载入');
      });
    },
    dispose(){selection=null;}
  };
}

export function carViewer(){
  const hero=$('hero'),controls=$('inspection-views'),canvas=$('display');
  let view,pending,shown=false,selection,disposed=false;
  const presented=()=>{
    portrait(null);
    hero.removeAttribute('aria-busy');
    controls.inert=false;
  };
  const mount=inspection=>{
    if(disposed||!shown)return;
    view=inspection(canvas,flat,presented);
    view.show(...selection);
    view.activate?.(true);
    if(canvas.classList.contains('flat'))presented();
  };
  return {
    show(...args){
      selection=args;
      view?.show(...args);
    },
    activate(on,cards){
      shown=on;
      if(!on)presented();
      if(view){
        if(on&&hero.hasAttribute('aria-busy'))portrait(selection[0],cards);
        return view.activate?.(on);
      }
      if(!on||disposed)return;
      hero.setAttribute('aria-busy','true');
      controls.inert=true;
      const photo=portrait(selection[0],cards);
      if(pending)return;
      // Allow a paint before expensive GL compilation. The selected car
      // and the strip stay usable while the GPU prepares the actual frame.
      // A slow or missing image must never prevent the interactive model.
      const poster=Promise.resolve(cards??photo).then(()=>
        new Promise(done=>requestAnimationFrame(()=>setTimeout(done,0))));
      const ready=Promise.race([poster,new Promise(done=>setTimeout(done,1250))]);
      document.dispatchEvent(new Event('bay-intent'));
      pending=Promise.all([import('./inspection.js'),ready]).then(([{inspection}])=>mount(inspection),e=>{
        console.warn('3D 车库暂时不可用，已使用平面视图',e);
        mount(canvas=>{
          controls.hidden=$('inspection-tags').hidden=true;
          canvas.classList.add('flat');
          return flat(canvas);
        });
      }).finally(()=>{pending=null;});
    },
    dispose(){disposed=true;selection=null;presented();view?.dispose();}
  };
}
