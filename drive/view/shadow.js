import * as T from 'three';

// Local coordinates in the same metres as the exterior. R is diffuse
// occlusion, G and B are silhouettes at different heights above the road.
// Projecting them separately keeps the tyre shadows under the contact
// patches and lets the upper wing cast a longer shadow as the car turns.
import {sun} from '../../src/circuits/lighting.js';

// This mask is identical across liveries. Only the sun and the pose
// change. Give each renderer a new texture over the same source pixels.
let silhouette,identity;
function masks({axles,tip,rearEdge,tailSpan,span,spec}) {
  const out=document.createElement('canvas'),layer=document.createElement('canvas');
  out.width=layer.width=1024;out.height=layer.height=512;
  const dst=out.getContext('2d'),g=layer.getContext('2d');
  dst.fillStyle='black';dst.fillRect(0,0,1024,512);
  dst.globalCompositeOperation='lighter';
  g.translate(512,256);g.scale(128,128);
  function finish(blur){
    dst.filter='blur('+blur+'px)';
    dst.drawImage(layer,0,0);
    g.clearRect(-4,-2,8,4);
  }
  function ellipse(x,z,w,h,a){
    g.save();g.translate(x,z);g.scale(w,h);
    const mask=g.createRadialGradient(0,0,0,0,0,1);
    for(const [d,o] of [[0,1],[.32,.98],[.65,.53],[.9,.09],[1,0]])
      mask.addColorStop(d,'rgba(255,0,0,'+o*a+')');
    g.fillStyle=mask;g.fillRect(-1,-1,2,2);g.restore();
  }
  function shape(points){
    g.beginPath();
    for(const [x,z] of points)g.lineTo(x,z);
    g.closePath();g.fill();
  }
  function box(x,z,w,h,r){
    g.beginPath();g.roundRect(x-w/2,z-h/2,w,h,r);g.fill();
  }
  const tyres=axles.map(a=>[a.x,a.centre,a.half,a.radius]);
  ellipse(-.28,0,spec.wheelbase,1.57,.53);
  ellipse(-.5,0,2.68,1.04,.92);
  ellipse(1.72,0,1.22,.48,.36);
  ellipse(tip-.28,0,.58,span*1.32,.68);
  ellipse(rearEdge+.39,0,.86,tailSpan*1.2,.63);
  for(const s of [-1,1])for(const [x,z,r] of tyres){
    ellipse(x,s*z,.59,.52,.48);
    ellipse(x,s*z,.29,r*1.67,.95);
    ellipse(x,s*z,.17,r*1.23,1);
  }
  finish(1.2);
  g.fillStyle='#0f0';
  for(const s of [-1,1]){
    shape([[rearEdge,0],[rearEdge,s*.38],[axles[1].x,s*.46],[axles[1].x+.47,s*.41],
      [axles[1].x+.61,s*.77],[.23,s*.80],[.54,s*.46],[1.1,s*.23],[tip-.075,s*.11],[tip,0]]);
    shape([[tip-.495,0],[tip-.675,s*span],[tip-.255,s*span],[tip+.045,s*.24],[tip+.075,0]]);
    for(const [x,z,r,radius] of tyres){
      box(x,s*z,2*radius,2*r,.071);
      for(const sign of [-1,1]){
        g.strokeStyle='#0f0';g.lineWidth=.055;
        g.beginPath();g.moveTo(x+sign*.36,s*.15);g.lineTo(x,s*z);g.stroke();
      }
    }
    box(rearEdge+.24,s*(tailSpan-.04),.3,.098,.025);
  }
  finish(2.6);
  g.fillStyle='#00f';
  box(rearEdge+.24,0,.48,tailSpan*2,.083);
  box(-1.12,0,2.54,.37,.165);
  box(-.24,0,.84,.63,.28);
  finish(5);
  return out;
}

export function groundShadow(layout) {
  if(identity!==layout.id){
    identity=layout.id;
    silhouette=masks(layout);
  }
  const shift={value:new T.Vector2()},light={value:1};
  const map=new T.CanvasTexture(silhouette);
  map.anisotropy=2;
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,
    toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.sunShift=shift;shader.uniforms.directLight=light;
    shader.fragmentShader='uniform vec2 sunShift; uniform float directLight;\n'+
      shader.fragmentShader.replace('#include <map_fragment>',`
        float occlusion=texture2D(map,vMapUv).r;
        float low=texture2D(map,vMapUv+sunShift*.31).g;
        float high=texture2D(map,vMapUv+sunShift*.86).b;
        float shadow=.49*directLight*max(low,high);
        diffuseColor=vec4(.0028,.0042,.0079,1.-(1.-shadow)*(1.-occlusion*.89));
      `);
  };
  const mesh=new T.Mesh(new T.PlaneGeometry(8,4),mat);
  mesh.rotation.x=-Math.PI/2;
  mesh.renderOrder=1;
  mesh.position.y=.022;
  return {mesh,update(heading,strength=1){
    const c=Math.cos(heading),s=Math.sin(heading);
    shift.value.set((sun[0]*c-sun[2]*s)/(8*sun[1]),-(sun[0]*s+sun[2]*c)/(4*sun[1]));
    light.value=strength;
  }};
}
