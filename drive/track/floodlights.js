import * as T from 'three';
import {texture} from '../../model/parts/studio.js';

// Lens glints and white panels are batched separately from the shaded
// trusses. Pools of light share the road light map with the tyre marks.
export function floodlights(scene,track,posts,Batch,mat,loc){
  if(!posts.length)return;
  const beam=new Batch(),lenses=new Batch(),glare=new Batch();
  const ink='#222a3a',steel='#677790';
  for(const {d,y,h,side:s,reach} of posts){
    const road=track.at(d);
    const p=(a,v,b)=>loc(road,s*v,b,a);
    if(track.id==='jeddah'&&s===-1&&d>3950&&d<5520){
      // Blue light wash on the palms and lamp standards facing the sea.
      for(const u of [-1,1]){
        const k=.132*u;
        lenses.quad(p(k,y-.14,1.1),p(k,y+.14,1.1),p(k,y+.08,h-.7),p(k,y-.08,h-.7),'#5669fa');
      }
      glare.quad(p(-.19,y-1.33,1),p(-.19,y+1.33,1),
        p(-.19,y+1.33,h+1),p(-.19,y-1.33,h+1),'#2432ff');
    }
    // Mast, cantilever and diagonal tie. All heads tilt down to the apex.
    for(const sign of [-1,1]){
      const a=.106*sign;
      beam.quad(p(a,y-.119,-1.2),p(a,y+.119,-1.2),p(a,y+.067,h+.46),p(a,y-.067,h+.46),sign>0?ink:steel);
      beam.quad(p(-.106,y+a,-1.2),p(.106,y+a,-1.2),p(.072,y+.68*a,h+.46),p(-.072,y+.68*a,h+.46),ink);
      beam.quad(p(a,y+.13,h),p(a,y-reach-1.08,h),p(a,y-reach-1.08,h+.128),p(a,y+.13,h+.128),steel);
    }
    beam.quad(p(0,y,h-1.9),p(0,y,h-1.74),p(0,y-reach+.22,h+.03),p(0,y-reach+.22,h-.063),steel);
    const lamp=(x,k,z)=>p(x,y-reach+k,h+z+.24*k);
    for(const sign of [-1,1]){
      const a=-1.27,b=1.27,dx=.295*sign;
      beam.quad(lamp(dx,a,-.56),lamp(dx,b,-.56),lamp(dx,b,.064),lamp(dx,a,.064),ink);
      for(let i=0;i<4;i++){
        const u=-1.225+i*.62;
        lenses.quad(lamp(dx*1.055,u,-.494),lamp(dx*1.055,u+.558,-.494),
          lamp(dx*1.055,u+.558,-.042),lamp(dx*1.055,u,-.042),i%2?'#fffdf5':'#e6f4ff');
      }
      glare.quad(lamp(dx*1.4,-3.7,-2.35),lamp(dx*1.4,3.7,-2.35),
        lamp(dx*1.4,3.7,1.8),lamp(dx*1.4,-3.7,1.8),'#e4eeff');
    }
    lenses.quad(lamp(-.26,-1.21,-.56),lamp(-.26,1.21,-.56),lamp(.26,1.21,-.56),lamp(.26,-1.21,-.56),'#e1edff');
  }
  beam.mesh(scene,mat(null));
  lenses.mesh(scene,mat(null,{fog:false}));
  const halo=texture(128,64,(g,w,h)=>{
    g.scale(w,h);
    const glow=g.createRadialGradient(.5,.5,0,.5,.5,.5);
    glow.addColorStop(0,'#ebfaffbb');glow.addColorStop(.19,'#b2dfff65');
    glow.addColorStop(.43,'#9bd6ff22');glow.addColorStop(1,'#87baff00');
    g.fillStyle=glow;g.fillRect(0,0,1,1);
  });
  glare.mesh(scene,mat(halo,{transparent:true,depthWrite:false,forceSinglePass:true,
    blending:T.AdditiveBlending,opacity:.74}));
}
