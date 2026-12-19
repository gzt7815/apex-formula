import {tau,mix,S,power,spline,group,plate,patch,joined,path,box,rod,oval,label,title} from './studio.js';

// SF-25 launch profile: the spine is part of the cover, not a separate fin.
// From the centre ridge outward each section rolls onto a broad shoulder,
// then back to a narrower waist just above the floor.
const skin=spline([
  // x, crest, first turn z/y, shoulder z/y, base z/y
  [-2.069,.645, .079,.634, .198,.593, .196,.388],
  [-1.942,.68,  .058,.654, .207,.601, .201,.345],
  [-1.711,.735, .05,.687,  .237,.581, .213,.284],
  [-1.507,.78,  .049,.681, .264,.582, .254,.237],
  [-1.275,.825, .052,.659, .294,.566, .314,.206],
  [-1.06,.864,  .057,.68,  .326,.562, .368,.224],
  [-.833,.913,  .062,.723, .354,.596, .396,.264],
  [-.692,.941,  .068,.764, .347,.64,  .403,.279],
  [-.567,.958,  .089,.792, .332,.665, .4,.317],
  [-.467,.955,  .106,.777, .32,.693,  .351,.377],
  [-.432,.728,  .112,.716, .316,.698, .341,.417],
  [-.393,.717,  .112,.705, .307,.703, .325,.466],
  [-.329,.709,  .111,.698, .291,.694, .308,.532],
  [-.224,.693,  .138,.68,  .266,.667, .292,.556]
]);

function panel(x,t,s,offset=0) {
  const [h,a,b,c,d,e,f]=skin(x);
  const round=Math.max(0,Math.min(1,(x+.871)/.477));
  const top=.011+.013*round;
  const points=[
    [0,0,h],[1,top,h-.006],[2,a,b],[3,a+(c-a)*.335,b-(b-d)*.691],
    [4,c,d],[5,Math.max(e,c)+.031,d-.053],[6,e,f],[7,.098,f-.042],[8,0,f-.06]
  ];
  const [z,y]=spline(points)(t);
  const angle=Math.PI*t/8;
  return [x,y+Math.cos(angle)*offset,s*(z+Math.sin(angle)*offset)];
}

function induction(o,m) {
  // Narrow radiused triangular roll-hoop opening. The two lower corners
  // sit much wider than the upper radius and the throat recedes aft.
  const lip=(t,k,x)=>{
    const c=power(Math.cos(t),.881), q=power(Math.sin(t),.833);
    return [x-.014*c,.84+.117*k*c,k*.087*q*(1-.777*c)];
  };
  patch(o,m.orange,13,72,(u,v)=>{
    const a=tau*v;
    const p=lip(a,1,-.388);
    const q=panel(-.508,Math.min(a,tau-a)/Math.PI*3.41,a<Math.PI?1:-1);
    const weight=Math.sin(v*Math.PI)**9;
    q[2]*=1-weight;
    return p.map((n,j)=>mix(n,q[j],u));
  },true);
  patch(o,m.orange,10,72,(u,v)=>lip(v*tau,1-.137*u,-.388+.012*Math.sin(2.84*u)),true);
  patch(o,m.carbon,11,72,(u,v)=>lip(v*tau,.865-.122*u,-.384-.027*u),true);
  patch(o,m.hole,7,72,(u,v)=>lip(v*tau,.746*u,-.409),true);
  rod(o,m.carbon,[-.373,.754,-.086],[-.373,.754,.086],.006);
  rod(o,m.satin,[-.398,.925,0],[-.388,.775,0],.006,.004);
  // The T-camera spans 0.26 m across the roll hoop.
  plate(o,m.black,[[-.597,.923],[-.469,.919],[-.45,1.027],[-.559,1.034]],0,.043,.005);
  const top=group(o,'Camera and aerials');
  box(top,m.satin,[-.52,1.032,0],[.104,.035,.252]);
  box(top,m.orange,[-.52,1.049,0],[.101,.005,.252]);
  for(const s of S) {
    box(top,m.black,[-.519,1.032,s*.091],[.138,.044,.075]);
    oval(top,m.hole,[-.448,1.031,s*.092],[.006,.017,.022]);
    oval(top,m.steel,[-.443,1.035,s*.094],[.0017,.004,.005]);
    rod(top,m.satin,[-.526,1.049,s*.056],[-.532,1.084,s*.056],.0034,.0021);
    // Small vanes that straddle the camera mount, independent of the halo.
    const vane=(u,v)=>[-.435-.108*v+.021*u,.886+.015*u+.014*v-.006*v*v,
      s*(.026+.136*u)];
    patch(o,m.carbon,14,8,vane);
    patch(o,m.satin,14,8,(u,v)=>{
      const p=vane(u,v);
      p[1]-=.006*Math.sin(v*Math.PI);
      return p;
    });
    path(o,m.carbon,[[-.466,.852,s*.06],[-.48,.886,s*.092],vane(.63,.59)],.005);
    oval(o,m.gold,[-.412,.783,s*.131],[.02,.021,.023]);
    path(o,m.satin,[[-.412,.783,s*.149],[-.448,.749,s*.182],[-.491,.735,s*.194]],.009);
  }
  oval(o,m.hole,[-.641,.951,0],[.064,.013,.021]);
}

export function powerUnit(car,m) {
  const o=group(car,'Integral engine cover and triangular intake');
  const no=label((g,w,h)=>title(g,m.number,w/2,h/2,w*.829,h*.84,'#ffffff'),512,368);
  no.name='Fin number';
  const brand=label((g,w,h)=>title(g,'S T R A T A',w/2,h/2,w*.977,h*.724,'#16181c'));
  for(const s of S) {
    // Split the cover along the colour breaks. All stations sample the
    // same sweep across the ridge including the return to the undercut.
    for(const [start,stop,n] of [[0,5.17,49],[5.17,8,22]]){
      const lower=start>0;
      const bands=[[m.orange,9],[m.black,60],[m.orange,4],[m.pearl,3],[m.orange,103]];
      joined(o,n,u=>{
        const edge=-1.153-.289*mix(start,stop,u)/4.766;
        return [-2.069,-1.987,edge,edge+.048,edge+.085,-.224];
      },lower?bands.map(([,k])=>[m.carbon,k]):bands,(u,x)=>panel(x,mix(start,stop,u),s));
    }
    patch(o,no,22,20,(u,v)=>{
      const x=-1.602+s*(u-.5)*.309;
      return panel(x,mix(3.906,1.278,v),s,.0045);
    });
    patch(o,brand,27,18,(u,v)=>{
      const x=-.817+s*(u-.5)*.443;
      return panel(x,mix(3.613,1.913,v),s,.0046);
    });
    // Pair of swept outlets just aft of the high shoulders.
    patch(o,m.hole,18,12,(u,v)=>{
      const x=-1.349+.061*Math.sin(Math.PI*u)*v-.043*u;
      return panel(x,2.148+1.745*u,s,.005);
    });
    path(o,m.orange,Array.from({length:12},(_,i)=>{
      const t=i/11;
      return panel(-1.349+.061*Math.sin(Math.PI*t)-.043*t,2.148+1.745*t,s,.005);
    }),.006);
    path(o,m.satin,Array.from({length:18},(_,i)=>panel(-.589,i*.297,s,.0013)),.0013);
    // Recessed black aft cooling exit around the central exhaust mounting.
    patch(o,m.hole,9,41,(u,v)=>{
      const p=panel(-2.069,v*8,s);
      return [p[0]+.004*u,mix(p[1],.489,u),p[2]*(1-u)];
    });
    path(o,m.carbon,Array.from({length:23},(_,i)=>panel(-2.068,i*8/22,s)),.006);
  }
  // Centreline bleed slots, kept close to the surface rather than raised fins.
  for(let i=0;i<8;i++) {
    const x=-.708-i*.038;
    const h=skin(x)[0];
    const slit=oval(o,m.dark,[x,h+.0008,0],[.009,.002,.013]);
    slit.rotation.z=.203;
  }
  induction(o,m);
}
