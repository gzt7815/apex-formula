import * as T from 'three';

// Local coordinates in the same metres as the exterior. R is diffuse
// occlusion, G and B are silhouettes at different heights above the road.
// Projecting them separately keeps the tyre shadows under the contact
// patches and lets the upper wing cast a longer shadow as the car turns.
import {sun} from '../src/lighting.js';

// This mask is identical across liveries. Only the sun and the pose
// change. Give each renderer a new texture over the same source pixels.
let silhouette;
function masks() {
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
  const tyres=[[1.49,.82,.18],[-2.09,.775,.225]];
  ellipse(-.28,0,3.58,1.57,.53);
  ellipse(-.5,0,2.68,1.04,.92);
  ellipse(1.72,0,1.22,.48,.36);
  ellipse(2.42,0,.58,1.32,.68);
  ellipse(-2.37,0,.86,.74,.63);
  for(const s of [-1,1])for(const [x,z,r] of tyres){
    ellipse(x,s*z,.59,.52,.48);
    ellipse(x,s*z,.29,r*1.67,.95);
    ellipse(x,s*z,.17,r*1.23,1);
  }
  finish(1.2);
  g.fillStyle='#0f0';
  for(const s of [-1,1]){
    shape([[-2.7,0],[-2.7,s*.38],[-2,s*.46],[-1.62,s*.41],
      [-1.48,s*.77],[.23,s*.80],[.54,s*.46],[1.1,s*.23],[2.63,s*.11],[2.69,0]]);
    shape([[2.21,0],[2.03,s*.98],[2.45,s*.98],[2.75,s*.24],[2.78,0]]);
    for(const [x,z,r] of tyres){
      box(x,s*z,.74,2*r,.071);
      for(const sign of [-1,1]){
        g.strokeStyle='#0f0';g.lineWidth=.055;
        g.beginPath();g.moveTo(x+sign*.36,s*.15);g.lineTo(x,s*z);g.stroke();
      }
    }
    box(-2.48,s*.58,.3,.098,.025);
  }
  finish(2.6);
  g.fillStyle='#00f';
  box(-2.5,0,.48,1.26,.083);
  box(-1.12,0,2.54,.37,.165);
  box(-.24,0,.84,.63,.28);
  finish(5);
  return out;
}

export function groundShadow() {
  const shift={value:new T.Vector2()},light={value:1};
  const map=new T.CanvasTexture(silhouette??=masks());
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
