import * as T from 'three';
import {raceLight} from '../../src/circuits/lighting.js';

// Ripple the view-dependent surface reflection without another camera or
// render target. A world-space pattern keeps adjacent polygons continuous.
export function waterMaterial(track,mat){
  const phase={value:0},lighting=raceLight(track.id);
  const night=lighting==='night',dusk=lighting==='dusk';
  const water=mat(null);
  const tone=new T.Color(night?'#365178':dusk?'#eda17f':'#b6dfe9');
  const lamp=new T.Color(night?'#ffdace':dusk?'#ffe2b1':'#ecfcff');
  water.onBeforeRender=()=>{phase.value=performance.now()*.001;};
  water.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{phase,waterSky:{value:tone},glint:{value:lamp}});
    shader.vertexShader='varying vec3 waterPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwaterPosition=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader='varying vec3 waterPosition; uniform float phase; uniform vec3 waterSky, glint;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=waterPosition.xz;
      vec3 e=cameraPosition-waterPosition;
      float range=max(length(e),.01);
      e/=range;
      float ripple=sin(dot(p,vec2(1.86,4.2))+.9*phase+
        .87*sin(p.x*.99-p.y*.3+phase));
      float chop=sin(dot(p,vec2(-2.3,7.1))-1.34*phase+.45*ripple);
      float amp=1.-smoothstep(.38,2.5,length(fwidth(p)));
      float fresnel=pow(1.-clamp(abs(e.y)+(.03*ripple+.015*chop)*amp,0.,1.),3.);
      float shine=pow(max(0.,ripple*chop),5.)*amp;
      diffuseColor.rgb=mix(diffuseColor.rgb,waterSky,fresnel*.48)
        *(1.+.04*sin(dot(p,vec2(.74,-.5)))+.14*ripple*amp)+glint*shine*.26;
      `);
  };
  return water;
}

// Local x is forward. Keep the waterline and the hard chine stationary,
// shape the cabin inboard and taper both rails to the stem.
export function yacht(batch,boat,index){
  const {x,y,z,c,s,span}=boat;
  const p=(u,v,h)=>[x+span*(c*u-s*v),z+span*h,-y-span*(s*u+c*v)];
  const paint=['#e8eef0','#e4dfd1','#eff4fb','#3d5369','#f8f7f3'][index%5];
  const deck='#c69b6b',trim='#d6dfe1',glass='#243d55',white='#fcfcf8';
  const face=(a,b,c,d,tint)=>batch.quad(p(...a),p(...b),p(...c),p(...d),tint);
  const bow=[[-.5,.076,0],[-.39,.097,0],[.08,.099,.001],[.32,.075,.012],[.46,.029,.027],[.5,.001,.033]];
  for(let i=1;i<bow.length;i++){
    const a=bow[i-1],b=bow[i];
    const edge=([u,w,r],side,shape,h)=>[u,w*side*shape,h+r];
    for(const side of [-1,1]){
      const strip=(at,f,to,g,tint)=>face(edge(a,side,f,at),edge(b,side,f,at),edge(b,side,g,to),edge(a,side,g,to),tint);
      strip(-.05,.68,.005,.86,'#354559');
      strip(.005,.86,.053,1,paint);
      strip(.053,1,.062,1,glass);
      strip(.062,1,.073,1.01,white);
      strip(.073,.98,.075,0,deck);
      strip(.093,.97,.096,.97,trim);
      const [u,v,h]=edge(a,side,.97,.072);
      face([u,v,h],[u+.003,v,h],[u+.003,v,h+.023],[u,v,h+.023],white);
    }
  }
  face([-.5,-.076,0],[-.5,.076,0],[-.5,.076,.073],[-.5,-.076,.073],paint);
  const cabin=(u,v,h,w,rise)=>{
    const a=u+.018,b=v-.056,z=h+rise;
    for(const side of [-1,1]){
      const l=side*w,r=l*.87;
      face([u,l,h],[v,l,h],[b,r,z],[a,r,z],glass);
      face([u-.022,l*1.06,z],[v-.025,l*1.06,z],[v-.025,l*1.06,z+.01],[u-.022,l*1.06,z+.01],white);
      for(let i=0;i<4;i++){
        const x=u+(v-u)*i/4;
        face([x,l*1.01,h],[x+.009,l*1.01,h],[x-.012,r*1.01,z],[x-.021,r*1.01,z],trim);
      }
    }
    for(const [x,y] of [[u,a],[v,b]])face([x,-w,h],[x,w,h],[y,.87*w,z],[y,-.87*w,z],glass);
    face([u-.022,-w*1.06,z+.01],[u-.022,w*1.06,z+.01],[v-.025,w*1.06,z+.01],[v-.025,-w*1.06,z+.01],white);
  };
  cabin(-.36,.24,.073,.078,.064);
  if(span>15)cabin(-.271,.134,.147,.062,.052);
  const base=span>15?.209:.147;
  face([-.18,0,base],[-.135,0,base],[-.113,0,base+.079],[-.128,0,base+.079],white);
  face([-.15,-.038,base+.05],[-.15,.038,base+.05],[-.15,.038,base+.062],[-.15,-.038,base+.062],trim);
  face([-.12,0,base+.065],[-.117,0,base+.065],[-.117,0,base+.133],[-.12,0,base+.133],glass);
  face([-.48,-.081,.012],[-.48,.081,.012],[.42,.044,.012],[.42,-.044,.012],'#112f41');
}

