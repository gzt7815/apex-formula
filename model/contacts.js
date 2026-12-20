import * as T from 'three';

export function contacts(layout) {
  const canvas=document.createElement('canvas');
  canvas.width=1536;
  canvas.height=1024;
  const g=canvas.getContext('2d');
  g.translate(768,512);
  g.scale(170,170);
  function patch(x,z,a,b,alpha) {
    g.save();g.translate(x,z);g.scale(a,b);
    const grad=g.createRadialGradient(0,0,0,0,0,1);
    for(const [p,v] of [[0,1],[.34,.8],[.63,.36],[.9,.035],[1,0]])
      grad.addColorStop(p,'rgba(13,13,16,'+alpha*v+')');
    g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore();
  }
  patch(-.08,0,3.95,1.9,.24);
  patch(-.25,0,2.8,1.28,.63);
  patch(-.44,0,2.2,1.05,.85);
  patch(layout.tip-.23,0,.65,1.38*layout.span,.32);
  patch(layout.tip-.11,0,.36,1.15*layout.span,.29);
  for (const sign of [-1,1]) {
    for(const {x,centre:z,half:r} of layout.axles) {
      patch(x,sign*z,.56,.54,.38);
      patch(x,sign*z,.29,r*1.6,.75);
      patch(x,sign*z,.13,r*1.29,.98);
    }
  }
  const p=new T.Mesh(new T.PlaneGeometry(1536/170,1024/170),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,toneMapped:false
  }));
  p.rotation.x=-Math.PI/2;
  p.position.y=-.001;
  return p;
}
