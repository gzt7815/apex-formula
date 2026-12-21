import {seated} from './landscape.js';

// A broad, paved intersection between Port Hercule and the buildings
// below the Beau Rivage climb. The collision mesh is defined in quay.js
// alongside the plan. Cosmetic paint and balconies have no collision.
export function drawQuay({scene,track,light,Batch,solid,road,marking,fence,walls,crowd}){
  const map=track.quay,{world,local}=map;
  const asphalt=new Batch(light),stripe=new Batch(light),rail=new Batch();
  const b=new Batch(),screen=new Batch(),spectators=new Batch();
  const white='#e8e5d9',steel='#a7b2b7',shade='#314050',stone='#d1c4ac';
  const xyz=(q,h=0)=>[q.x,q.z+h,-q.y];
  const p=(x,y,h=0)=>{
    const v=xyz(world(x,y),h);
    // The same tiled asphalt, lit at the adjoining station. The junction
    // is flat, so a missed turn can be driven across without a bump.
    v.d=map.start+x-40;v.offset=y;
    return v;
  };
  const quad=(a,c,d,e,color)=>b.quad(p(...a),p(...c),p(...d),p(...e),color);
  const box=(x,y,z,l,w,h,color,cap=color)=>{
    const u=x-l/2,v=x+l/2,r=y-w/2,t=y+w/2;
    const side=(x,y,a,c,ink)=>quad([x,y,z],[a,c,z],[a,c,z+h],[x,y,z+h],ink);
    side(u,r,v,r,color);side(v,t,u,t,color);
    side(u,r,u,t,cap);side(v,r,v,t,cap);
    quad([u,r,z+h],[v,r,z+h],[v,t,z+h],[u,t,z+h],cap);
  };
  const paving=[[37,14],[59.8,14],[60.45,26.6],[69,28.45],[103,28.45],[115,18.2],
    [119,17.1],[146,16.06],[168,15.4]];
  for(let i=1;i<paving.length;i++){
    const [x,y]=paving[i-1],[u,v]=paving[i];
    const z=-.023;
    asphalt.quad(p(x,-8.65,z),p(u,-8.65,z),p(u,v,z),p(x,y,z),'#e5e4e1',
      u/17,v/14,x/17,-8.65/14);
    // Stone lip under the waterside rail, and the step down to the boats.
    quad([x,y,-4.2],[u,v,-4.2],[u,v,-.05],[x,y,-.05],'#888578');
    quad([x,y,-.05],[u,v,-.05],[u,v+.42,-.05],[x,y+.42,-.05],stone);
  }
  const line=(x,y,u,v,w=.13,tint=white)=>{
    const half=.5*w/Math.max(.001,Math.hypot(x-u,y-v));
    const a=(v-y)*half,c=(x-u)*half,h=.008;
    stripe.quad(p(x+a,y+c,h),p(u+a,v+c,h),p(u-a,v-c,h),p(x-a,y-c,h),tint);
  };
  // The street centre line still goes straight where the racing line
  // dives to the left. Short dashes lead around the two painted islands.
  line(39.4,0,71,0);
  for(let x=72;x<118;x+=6.1)line(x,0,x+2.87,0,.15);
  for(let x=78;x<116;x+=4.85)line(x,4.2,x+2.54,4.2,.18);
  for(let x=85;x<108;x+=5.2)line(x,8.5,x+2.9,8.5,.14);
  for(let x=95;x<114;x+=4.35){
    line(x,-6.36,x+1.42,-2.83,.16);
    line(x+1.42,-2.83,x+1.51,-1.25,.16);
  }
  line(118,-6.24,120.3,-1.5,.35);
  line(117,-6.06,119.3,-1.35,.15);
  for(let x=129;x<160;x+=5.23)line(x,3.46-(x-129)*.044,x+2.78,3.34-(x-129)*.044,.145);
  // Worn white outlines of the public-road splitter, independent of the
  // physical, raised red/white kerbs at the edges of the race surface.
  line(80,2.5,82,8.6,.18);line(82,8.6,85,11.2,.18);
  line(85,11.2,97.25,11.2,.18);line(97.25,11.2,103.6,5,.18);
  line(81.12,2.2,96.25,2.2,.18);

  for(const {a,b:d,side,type} of map.rails){
    const dx=d.x-a.x,dy=d.y-a.y,len=Math.hypot(dx,dy);
    const at=(q,h,w=0)=>[q.x-side*w*dy/len,q.z+h,-q.y-side*w*dx/len];
    const [x]=local(a),end=type==='blocks';
    const front=(z,h,col,k=0)=>b.quad(at(a,z,k),at(d,z,k),at(d,h,k),at(a,h,k),col);
    const open=side>0,tip=open&&x>60.1&&x<69.4;
    const h=end?1.19:open?.97:1.03;
    const depth=end?.79:.23;
    const tint=end?'#c92321':tip?'#54202c':open?
      (x<69?'#662039':x<82||x>108?'#07553e':'#232428'):'#09533d';
    rail.quad(at(a,-.13),at(d,-.13),at(d,h),at(a,h),tip?'#c33135':'#b7bfc6',1,.998,0,.877);
    b.quad(at(a,h),at(d,h),at(d,h,depth),at(a,h,depth),steel);
    front(-.22,h,'#646465',depth);
    if(!tip){
      front(.045,h-.032,tint,-.012);
      front(.05,.088,'#462630',-.015);
      front(h-.063,h-.054,'#cda1a1',-.015);
    }
    if(end){
      const mid=(t,z)=>{
        const m=at(a,z,-.024),n=at(d,z,-.024);
        return m.map((x,j)=>x+(n[j]-x)*t);
      };
      for(let j=0;j<2;j++){
        const f=j/2;
        for(const z of [.03,1.17])b.quad(mid(f,z),mid(f+.24,z),mid(f+.47,.59),mid(f+.23,.59),'#fff8e5');
      }
    }else if(!open||x<66||x>96&&x<111){
      const high=tip?2.53:open?2.62:3.62;
      screen.quad(at(a,h,.21),at(d,h,.21),at(d,high,.21),at(a,high,.21),'#aeb4b5',len/3,1,0,0);
      b.quad(at(a,h,.15),at(a,h,.235),at(a,high,.235),at(a,high,.15),'#474c4e');
    }
  }
  // The straight-ahead exit is marked on the *back* wall, not hung over
  // the first apex. A short black hood keeps the lenses legible.
  box(130,-4.7,.03,.17,.17,2.73,shade);
  box(130,-4.7,2.25,.43,.81,1.14,'#232929');
  for(const z of [2.56,3.08])box(129.75,-4.7,z,.14,.41,.31,z>3?'#9d3021':'#406957');

  // Long low yacht-club pontoon, narrow gangway and bollards. Vessel
  // placement is in the shared waterfront data, below the parapet.
  box(75.9,30.35,-3.5,29.5,2.95,.72,'#625545','#b19f85');
  for(let i=0;i<10;i++){
    const x=63.1+3*i;
    box(x,29.34,-3.1,.23,.24,.67,'#434b53',steel);
    box(x,29.34,-2.44,.36,.36,.08,white);
  }
  quad([64,27.6,-.09],[66.2,27.6,-.09],[70.1,30.1,-2.78],[67.9,30.1,-2.78],'#bebeb2');
  // Race-control post on the seaward side of the cutaway barrier.
  box(63.6,18.6,-.23,5.2,6.5,1.8,'#344557');
  box(63.6,18.6,1.57,5.18,6.48,2.11,'#617887');
  box(63.6,18.6,3.67,5.55,7,.23,white);
  for(const x of [61,63.65,66.2])box(x,18.6,1.57,.09,6.57,2.11,steel);

  // Shadowed podiums of Quai Kennedy, Portobello and Castellara. Keep
  // their backs clear of the upper street. Balconies face the water.
  let seed=318;
  const rng=()=>((seed=seed*16807%2147483647)/2147483647);
  for(const [x0,x1,face,depth,floors,tint] of [
    [23,55,-10.5,9.3,4,'#cfbfa4'],[55,89,-9.34,10.6,5,'#dac9b2'],
    [92,127,-9.84,9.1,6,'#c5b399'],[129,156,-10.65,8.3,8,'#ded5bf'],
    [157,202,-12.9,5.6,6,'#dcc7a8']
  ]){
    const w=x1-x0,x=(x0+x1)/2;
    box(x,face-depth/2,-2,w,depth,6.6,'#42494b','#706c63');
    for(let a=x0+.51;a<x1;a+=3.8)box(a,face+.25,-1,.52,.76,5.61,tint);
    for(let k=0;k<floors;k++){
      const z=4.57+k*3.23,y=face-(k>=floors-1?1:0);
      box(x,y-depth/2,z,w,depth,3.24,k%2?'#4c5b60':'#53656e',tint);
      box(x,y+.24,z,w,.54,.48,tint,stone);
      box(x,y+.56,z+.18,w+.38,1.46,.25,tint,white);
      box(x,y+1.17,z+.48,w,.095,.63,'#8f9e9f');
      box(x,y+1.17,z+1.16,w,.083,.076,white);
      for(let a=x0+.55;a<x1;a+=3.8){
        box(a,y+.1,z+.47,.32,.34,2.8,tint);
        if(rng()<.3)box(a+1.25,y+.14,z+2.37,2.23,.24,.51,'#9d9990');
        if(rng()<.16)seated(spectators,(u,h)=>p(a+1.3+u,y+.71,z+.78+h),rng);
        else if(rng()<.15)box(a+1.6,y+1,z+.69,1.67,.58,.62,'#566c45');
      }
    }
    box(x,face-depth/2,4.57+floors*3.23,w+.94,depth+1.2,.46,tint,white);
  }

  asphalt.mesh(scene,road);stripe.mesh(scene,marking);
  b.mesh(scene,solid);rail.mesh(scene,walls);screen.mesh(scene,fence);
  spectators.mesh(scene,crowd);
}
