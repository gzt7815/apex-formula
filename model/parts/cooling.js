import {S,mix,tau,power,patch,group,path,rod,oval,box,plate} from './studio.js';

// Replace a bounded region of the cowling. The surrounding skin must end
// at the four edges passed here. Each blade turns up from the leading edge
// above a recessed liner, leaving a real opening at its rearward end.
export function gills(o,m,point,count,depth,rise,paint=m.orange){
  const well=group(o,'Cooling louvres');
  patch(well,m.hole,32,22,(u,v)=>point(u,v,-depth));
  for(const a of [0,1]){
    patch(well,m.dark,4,24,(u,v)=>point(a,v,-u*depth));
    patch(well,m.satin,38,4,(u,v)=>point(u,a,-v*depth));
  }
  for(let j=0;j<count;j++){
    const blade=(u,v,d=0)=>{
      const end=Math.sin(Math.PI*v)**.56;
      const x=(j+1-u*(1-.18*end))/count;
      return point(x,v,end*rise*u**1.41+d);
    };
    patch(well,paint,10,22,blade);
    patch(well,m.carbon,6,20,(u,v)=>blade(u,v,-.0031));
    patch(well,m.satin,3,22,(u,v)=>blade(1,v,-.0031*u));
    if(!o.userData.driving)path(well,m.satin,Array.from({length:11},(_,i)=>blade(.99,i/10)),.00068);
  }
  if(!o.userData.driving)for(const t of [0,1])
    path(well,m.satin,Array.from({length:21},(_,i)=>point(i/20,t,.0005)),.001);
}

// Return the lip into an open duct. With an axisymmetric cap or an uncut
// engine skin under the lip the front opening fills with body colour.
export function intake(o,m,lip,throat,{depth=.183,paint=m.orange,split=false,divider=false}={}){
  const scoop=group(o,'Induction duct');
  const rim=(v,k,x=0)=>{
    const a=tau*v,p=lip(a,k);
    return [p[0]+x,p[1],p[2]];
  };
  patch(scoop,paint,26,108,(u,v)=>{
    const a=tau*v,p=rim(v,1),q=throat(a);
    const t=.5-.5*Math.cos(Math.PI*u);
    return p.map((x,i)=>mix(x,q[i],i===0?u:t));
  },true);
  patch(scoop,paint,8,108,(u,v)=>rim(v,1-.062*u,.005*Math.sin(u*Math.PI*.74)),true);
  patch(scoop,m.black,9,108,(u,v)=>rim(v,.938-.072*u,.00364-.019*u*u),true);
  patch(scoop,m.dark,21,108,(u,v)=>rim(v,.866-.252*u,-.01536-depth*u),true);
  patch(scoop,m.hole,3,108,(u,v)=>rim(v,u*.614,-.01536-depth),true);
  if(split)rod(scoop,m.carbon,rim(.5,.95,-.01),rim(0,.95,-.01),.0055);
  if(divider){
    const p=rim(.326,.965,-.014),q=rim(.674,.965,-.014);
    rod(scoop,m.satin,p,q,.004,.004,20);
    for(const a of [p,q])rod(scoop,m.carbon,a,[a[0]-.087,a[1],a[2]*.75],.004);
  }
}

export function tCamera(o,m,x,h,span=.142,paint=m.black){
  const pod=group(o,'Onboard camera');
  plate(pod,m.carbon,[[x-.049,h-.017],[x+.039,h-.017],[x+.021,h+.068],[x-.021,h+.068]],0,.02,.0031);
  patch(pod,paint,50,46,(u,v)=>{
    const s=u*2-1,t=tau*v;
    const k=Math.sqrt(Math.max(.001,1-s**48));
    return [x+.049*k*power(Math.sin(t),.521),h+.055+.016*k*power(Math.cos(t),.629),s*span];
  },true);
  for(const s of S){
    box(pod,m.satin,[x+.045,h+.055,s*span*.6],[.013,.025,.035]);
    oval(pod,m.hole,[x+.051,h+.055,s*span*.6],[.008,.01,.012]);
    oval(pod,m.titanium,[x+.057,h+.057,s*span*.6],[.002,.005,.006]);
  }
  rod(pod,m.satin,[x,h+.055,0],[x-.003,h+.103,0],.004,.0017);
}

// A continuous vent panel with N openings separated by N-1 free blades.
// Used for a high-temperature race configuration. The two curved returns
// are structural edges of the cut in the parent shell.
export function cascade(parent,m,name,point,count,depth){
  const o=group(parent,name);
  patch(o,m.hole,36,32,(u,v)=>point(u,v,-depth));
  for(const side of S){
    const edge=(side+1)/2;
    patch(o,m.carbon,34,4,(u,v)=>point(u,edge,-v*depth));
    patch(o,m.dark,6,30,(u,v)=>point(edge,v,-u*depth));
    path(o,m.black,Array.from({length:29},(_,j)=>point(j/28,edge,.0008)),.0018);
    if(!o.userData.driving)for(let j=0;j<=count;j++){
      const p=point((j+.31)/(count+.62),edge,.0016);
      oval(o,m.titanium,p,[.0033,.0024,.0033]);
    }
  }
  for(let j=1;j<count;j++){
    // The leading end sinks inside the duct. The trailing edge turns
    // upwards with a small rolled carbon lip and a shaded underside.
    const vane=(u,v,e=0)=>{
      const bend=.118*Math.sin(Math.PI*v);
      const k=(j+.656-.962*u+bend)/count;
      const h=depth*(.18-.99*(1-u)**1.83)*(.73+.27*Math.sin(v*Math.PI));
      return point(k,v,h+e);
    };
    const blade=group(o,'Outlet vane '+j);
    patch(blade,m.carbon,16,26,vane);
    patch(blade,m.hole,9,26,(u,v)=>vane(u,v,-.003));
    patch(blade,m.satin,3,26,(u,v)=>vane(1,v,-.003*u));
    path(blade,m.satin,Array.from({length:17},(_,i)=>vane(1,i/16)),.0011);
  }
}
