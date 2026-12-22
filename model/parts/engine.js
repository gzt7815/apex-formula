import {tau,mix,S,power,spline,group,plate,patch,joined,path,box,rod,oval,label,title,gZone} from './studio.js';
import {cascade} from './cooling.js';

// The SF-25 high-cooling cowling includes the centre ridge in the shell.
// From the centre ridge outward each section rolls onto a broad shoulder,
// then back to a narrower waist just above the floor.
const skin=spline([
  // x, crest, first turn z/y, shoulder z/y, base z/y
  [-2.069,.652, .069,.634, .211,.579, .209,.364],
  [-1.942,.68,  .058,.654, .207,.601, .201,.345],
  [-1.711,.735, .05,.687,  .237,.581, .213,.284],
  [-1.507,.782, .047,.689, .282,.563, .262,.224],
  [-1.275,.825, .052,.689, .322,.554, .312,.193],
  [-1.06,.864,  .056,.704, .35,.57, .368,.191],
  [-.833,.913,  .062,.737, .379,.604, .396,.218],
  [-.692,.941,  .068,.761, .391,.63,  .41,.251],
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
    [4,c,d],[5,Math.max(e,c)+.041,d-.105],[6,e,f],[7,.098,f-.042],[8,0,f-.06]
  ];
  const [z,y]=spline(points)(t);
  const angle=t<2.25?t*.623:t<4.62?1.402-(t-2.25)*.338:.6+(t-4.62)*.752;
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
  const o=group(car,'SF-25 · engine cover and triangular intake');
  const no=label((g,w,h)=>title(g,m.number,w/2,h/2,w*.882,h*.836,'#ffffff'),512,368);
  no.name='Fin number';
  const brand=label((g,w,h)=>gZone(g,w/2,h/2,w*.92,h*.737,'#1a2437'));
  const stripe=label((g,w,h)=>title(g,'S T R A T A',w/2,h/2,w*.958,h*.746,'#fcfbf5',false));
  for(const s of S) {
    // The white band around the induction trunk flows all the way to
    // the shoulder. Its lower half is open between the two jambs.
    const edges=t=>{
      const v=Math.min(1,Math.max(0,(t-2.26)/2.35));
      const bend=Math.sin(v*Math.PI);
      const a=-1.327-.105*v+.047*bend+.172*Math.max(0,1-t/2.26);
      const b=-.704+.079*v+.036*bend+.162*Math.max(0,1-t/2.26);
      return [a,b];
    };
    for(const [start,stop,n,cut] of [[0,2.26,31,false],[2.26,4.61,36,true],
      [4.61,4.97,9,false],[4.97,8,23,false]]){
      const t=u=>mix(start,stop,u);
      const face=(u,x)=>panel(x,t(u),s);
      if(start>=4.97){
        patch(o,m.carbon,112,n,(v,u)=>face(u,mix(-2.069,-.224,v)));
        continue;
      }
      joined(o,n,u=>{
        const [a]=edges(t(u));
        return [-2.069,-1.967,a-.051,a];
      },[[m.carbon,8],[m.orange,50],[m.pearl,6]],face);
      if(!cut){
        patch(o,m.pearl,n,54,(u,v)=>{
          const [a,b]=edges(t(u));return face(u,mix(a,b,v));
        });
      }else{
        cascade(o,m,'SF-25 · five engine cover outlets',(u,v,d)=>{
          const a=t(v),[back,fore]=edges(a);
          return panel(mix(back,fore,u),a,s,d);
        },5,.056);
      }
      joined(o,n,u=>{
        const [,b]=edges(t(u));
        return [b,b+.019,b+.041,b+.053,-.45,-.386,-.224];
      },[[m.pearl,2],[m.orange,2],[m.pearl,2],[m.orange,21],[m.orange,12],[m.orange,19]],face);
    }
    patch(o,no,35,22,(u,v)=>panel(-1.631+s*(u-.5)*.304,mix(3.368,1.314,v),s,.0032));
    patch(o,brand,34,23,(u,v)=>panel(-.96+s*(u-.5)*.398,mix(2.172,1.235,v),s,.0034));
    patch(o,stripe,34,9,(u,v)=>panel(-1.591+s*(u-.5)*.258,mix(4.537,3.731,v),s,.0034));
    path(o,m.satin,Array.from({length:20},(_,i)=>panel(-.464,i*.249,s,.001)),.00082);
    // Flared exit around the exhaust, with a visible inner liner.
    patch(o,m.carbon,7,70,(u,v)=>{
      const p=panel(-2.069,v*8,s);
      return [p[0]+.127*u,mix(p[1],.481,.282*u),p[2]*(1-.19*u)];
    });
    patch(o,m.hole,6,70,(u,v)=>{
      const p=panel(-2.069,v*8,s);
      return [p[0]+.127,mix(p[1],.481,.282+.718*u),p[2]*(1-u)*.81];
    });
    path(o,m.carbon,Array.from({length:41},(_,i)=>panel(-2.068,i/5,s)),.0048);
    // Small airstream guide beside the driver's head. The nose of the
    // vane turns inwards, keeping the exit clear of the halo attachment.
    const cobra=(u,v)=>{
      const z=.365+.051*u-.091*u**4+.024*u*v;
      return [-.176-.089*v+.007*Math.sin(u*Math.PI),.63+.13*u-.016*v,s*z];
    };
    patch(o,m.orange,22,16,cobra);
    patch(o,m.carbon,22,12,(u,v)=>{
      const [x,y,z]=cobra(u,v);return [x,y,z-s*.011*Math.sin(v*Math.PI)];
    });
    path(o,m.black,Array.from({length:11},(_,i)=>cobra(1,i/10)),.003);
  }
  // Short bleed vents across the spine have raised trailing lips.
  for(let i=0;i<7;i++) {
    const x=-.7-i*.041,h=skin(x)[0];
    oval(o,m.hole,[x,h-.001,0],[.012,.004,.018]).rotation.z=.196;
    path(o,m.orange,[[x-.001,h-.003,-.018],[x-.008,h+.003,0],[x-.001,h-.003,.018]],.0025);
  }
  induction(o,m);
}
