import {protection} from '../../src/circuits/barriers.js';

// The wall follows the climbing LEFT side of the street. Use separate
// stone courses, projecting tower faces and the opposite urban frontage.
// Offsets approximate the Old City footprint around the T8/T9 bottleneck.
export function drawOldCity(scene,track,Batch,loc,solid,masonry){
  const [a,b]=track.castle,blocks=new Batch(),details=new Batch();
  const base=track.at(a).z;
  const stone='#ffdcac',shade='#bca789',slit='#443c39';
  function course(batch,d,e,side,y,u,v,w,h,color,s=0,r=1){
    const point=(x,o,z)=>loc(track.at(x),side*o,z);
    batch.quad(point(d,y,v),point(e,u,v),point(e,u,h),point(d,y,w),color,r,(w-v)/6,s,0);
  }
  const yAt=d=>{
    const taper=Math.min(1,Math.max(0,(a+23-d)/47,(d-b+4)/21));
    return protection(track,d,1).width+4.86+taper*4.15;
  };
  const hAt=d=>base+14.56+Math.floor((d-a+42)/24)*.67-track.at(d).z;
  const curve=d=>Math.max(0,...[a+29,a+50,b-3].map(mid=>Math.sqrt(Math.max(0,3.84**2-(d-mid)**2))));
  let s=0;
  for(let i=-30;i<116;i++){
    const d=a+i,e=d+1;
    const y=yAt(d)-curve(d),u=yAt(e)-curve(e);
    const w=hAt(d),h=hAt(e);
    const span=Math.hypot(u-y,1)/5;
    const tower=curve(d)>0||curve(e)>0;
    const end=w+(tower?2.1:0),top=h+(tower?2.1:0);
    const ink=u-y>.3?'#c6a789':y-u>.3?'#ffe2bb':stone;
    course(blocks,d,e,1,y,u,-3,end,top,ink,s,s+span);
    for(const level of [.3,1.25]){
      const low=end-level;
      course(details,d,e,1,y-.12,u-.12,low,low+.21,top-level+.21,level===.3?stone:shade);
    }
    if(i%2===0){
      course(blocks,d,e,1,y,u,end-.23,end+.8,top+.8,ink,s,s+span);
      details.quad(loc(track.at(d),y,end+.8),loc(track.at(e),u,top+.8),
        loc(track.at(e),u+.62,top+.8),loc(track.at(d),y+.62,end+.8),'#dec096');
      for(const [x,t,z] of [[d,y,end],[e,u,top]]){
        const p=track.at(x);
        details.quad(loc(p,t,z-.25),loc(p,t+.62,z-.25),loc(p,t+.62,z+.8),loc(p,t,z+.8),shade);
      }
    }
    if(i%4===0)course(details,d+.36,d+.54,1,.64*y+.36*u-.065,.46*y+.54*u-.065,
      end-2.63,end-1.98,end-1.98,slit);
    s+=span;
  }
  // Four levels of limestone, tall recessed bays facing the castle.
  for(let i=-7;i<24;i++){
    const d=a+4*i,e=d+4;
    const y=protection(track,d,-1).width+8.53,u=protection(track,e,-1).width+8.53;
    const h=15.75+(i<0?-2:0);
    course(blocks,d,e,-1,y,u,-4,h,h,'#d4c8bc',0,.77);
    for(let j=0;j<4;j++){
      const z=1.42+j*3.37;
      course(details,d+.69,e-.69,-1,.83*y+.17*u-.21,.17*y+.83*u-.21,z,z+2.36,z+2.36,'#38404b');
      course(details,d+1.92,d+2.08,-1,(y+u)/2-.25,(y+u)/2-.25,z,z+2.36,z+2.36,'#bcbab6');
      course(details,d,e,-1,y-.25,u-.25,z-.44,z-.18,z-.18,'#b4a798');
    }
    course(details,d,e,-1,y-.53,u-.53,h-.64,h,h,'#dfd4c5');
  }
  blocks.mesh(scene,masonry);details.mesh(scene,solid);
}
