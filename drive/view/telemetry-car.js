import * as T from 'three';

// Save only the neutral transforms. Share the actual body, rim, suspension,
// driver and tyre buffers with the player's car, before cockpit visibility,
// tyre deformation or a pit crew can remove parts from the driver's view.
export function telemetryCar(renderer,base,shade){
  const panel=document.getElementById('car-status'),canvas=document.getElementById('status-car');
  if(!canvas||!renderer)return;
  const parts=[];
  base.updateMatrixWorld(true);
  base.traverseVisible(obj=>{
    if(obj.isMesh&&obj!==shade)parts.push([obj.geometry,obj.material,obj.matrixWorld.clone()]);
  });
  // One orthographic pass on first use. The live heat/wear and damage
  // channels are separate, so this never runs again while driving.
  function capture(){
    if(panel.hidden)return;
    observer.disconnect();
    renderPortrait(renderer,canvas,parts).catch(()=>{}); // Keep the vector view on context loss.
  }
  // A stationary grid does not redraw until the car moves.
  const observer=new MutationObserver(capture);
  observer.observe(panel,{attributes:true,attributeFilter:['hidden']});
  capture();
}

async function renderPortrait(renderer,canvas,parts){
  const scene=new T.Scene();
  for(const [geometry,material,matrix] of parts){
    const piece=new T.Mesh(geometry,material);
    piece.matrix.copy(matrix);
    piece.matrixAutoUpdate=false;
    scene.add(piece);
  }
  const box=new T.Box3().setFromObject(scene);
  const {x,z}=box.getCenter(new T.Vector3());
  const {width:w,height:h}=canvas;
  const span=Math.max(box.max.x-box.min.x,(box.max.z-box.min.z)*h/w)*.52;
  const camera=new T.OrthographicCamera(-span*w/h,span*w/h,span,-span,.1,15);
  camera.up.set(1,0,0);
  camera.position.set(x,7,z);camera.lookAt(x,0,z);
  const key=new T.DirectionalLight(0xfff7ed,2.5),rim=new T.DirectionalLight(0xc1dcff,2.9);
  key.position.set(2,5,-3);rim.position.set(-1,1,4);
  scene.add(key,rim,new T.HemisphereLight(0xffffff,0x8495ac,1.8));
  const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();
  const target=new T.WebGLRenderTarget(w,h,{colorSpace:T.SRGBColorSpace});
  try{
    try{
      renderer.setRenderTarget(target);
      renderer.setClearAlpha(0);
      renderer.render(scene,camera);
    }finally{
      renderer.setRenderTarget(previous);
      renderer.setClearAlpha(alpha);
    }
    const pixels=new Uint8Array(4*w*h);
    await renderer.readRenderTargetPixelsAsync(target,0,0,w,h,pixels);
    if(renderer.getContext().isContextLost())return;
    const ctx=canvas.getContext('2d');
    // Framebuffer rows start at the bottom. The CSS flips the canvas
    // once so the nose points up and FL remains on the driver's left.
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),w,h),0,0);
    canvas.hidden=false;
  }finally{
    target.dispose();
  }
}
