import {S,tau,mix,power,spline,group,patch,joined,rod,plate,path,box,oval,label,title,gZone} from './studio.js';
import {loop} from './body.js';
import {foil} from './aero.js';
import {intake,gills,tCamera} from './cooling.js';
import {badge} from './survival-cell.js';

// SF-26 launch body, measured in proportion to both axles in the front,
// rear and plan photographs. Zero is the seat, +X points to the nose.
// The lowest surface is continuous across the nose. The active elements
// end at the outside of the pair of arched supports.
export function activeWing(car,m,l){
  const o=group(car,'Front wing · apex'),tip=l.tip;
  const out=.646,root=.152;
  // Z, setback, chord, main plane inlet, slot 1, slot 2, upper trailing edge
  const stations=spline([
    [0,    -.039,.48,.058,.087,.113,.126],
    [.063, -.035,.49,.061,.089,.112,.129],
    [.151, -.017,.50,.069,.093,.124,.152],
    [.247,  .013,.51,.081,.103,.145,.182],
    [.389,  .065,.52,.098,.118,.162,.216],
    [.501,  .106,.52,.112,.133,.174,.229],
    [.592,  .136,.52,.119,.142,.176,.223],
    [out,   .149,.52,.122,.148,.178,.214]
  ]);
  function section(z,i,t){
    const [set,chord,...h]=stations(Math.abs(z));
    const edge=[0,.47,.742,1];
    const start=h[i]+(i===0?0:.0125);
    const fraction=mix(edge[i]-(i===0?0:.035),edge[i+1],t);
    return [tip-set-chord*fraction,mix(start,h[i+1],t*(.37+.63*t)),z];
  }
  const main=foil(o,m.carbon,(u,t)=>section((u*2-1)*out,0,t),.012,142);
  patch(o,m.satin,132,3,(u,v)=>main(u,.969+.031*v,1,.0005));
  const pivot=group(o,'Front flap');
  pivot.position.set(tip-.401,.154,0);
  const flap=group(pivot,'Moving surfaces');
  flap.position.copy(pivot.position).negate();
  const mark=label((g,w,h)=>gZone(g,w*.5,h*.5,w*.948,h*.79,'#f0f2f5'));
  const identifier=label((g,w,h)=>title(g,'GZ   /   '+m.number,w*.5,h*.5,w*.73,h*.53,'#dbdcdc',false));
  identifier.name='Endplate serial';
  for(const s of S){
    const blade=(i,u,t)=>section(s*mix(root,out-.012,u),i,t);
    const lower=foil(flap,m.black,(u,t)=>blade(1,u,t),.0071,74);
    const upper=foil(flap,m.carbon,(u,t)=>blade(2,u,t),.0073,74);
    patch(flap,m.ember,62,6,(u,v)=>upper(u,.64+v*.36,1,.0011));
    patch(flap,m.pearl,62,2,(u,v)=>lower(u,.91+v*.027,1,.00065));
    patch(flap,mark,36,12,(u,v)=>lower(.524+s*(.5-u)*.523,.19+v*.62,1,.0011));
    // Return both pylons from the side of the crash cone to the top of
    // the mainplane. Nothing spans across the opening underneath.
    const arch=(u,v,d=0)=>{
      const t=v*Math.PI*.5;
      const z=.068+.073*Math.cos(t),x=tip-.018-.263*u+.012*Math.sin(Math.PI*u)-.017*v;
      const base=main(.5+s*z/(2*out),.132+u*.838,1)[1];
      return [x,base+(.106+.033*u)*Math.sin(t)+d*Math.sin(t),s*(z+d*Math.cos(t))];
    };
    for(const d of [0,.010])patch(o,m.carbon,36,29,(u,v)=>arch(u,v,d));
    for(const u of [0,1])patch(o,m.satin,3,26,(k,v)=>arch(u,v,.01*k));
    for(const v of [0,1])patch(o,m.satin,23,3,(u,k)=>arch(u,v,.01*k));
    path(o,m.black,Array.from({length:14},(_,i)=>arch(.012,i/13,.005)),.005);
    // Hinge pins and slot-gap separators. The stays at the outer end of
    // the flap move with the blade, the saddle on the floor remains fixed.
    for(const u of [.017,.769,.975]){
      const z=mix(root,out-.012,u)*s;
      const [x,y]=blade(1,u,.127),[k,h]=blade(2,u,.618);
      plate(flap,m.satin,[[x+.01,y-.004],[x-.007,y+.022],[k+.011,h+.012],
        [k-.012,h],[k+.037,h-.012],[x-.021,y-.004]],z,.004,.0012);
      rod(flap,m.steel,[k,h+.004,z-.008],[k,h+.004,z+.008],.0043,.0043,16);
    }
    const [k,y,z]=blade(1,.786,.112);
    const [jx,jy]=blade(2,.786,.758);
    rod(flap,m.titanium,[k+.007,y-.017,z],[jx,jy+.028,z],.005,.0038);
    oval(flap,m.steel,[jx,jy+.028,z],[.011,.008,.009]);
    oval(flap,m.carbon,[jx,jy+.008,z],[.012,.018,.008]);
    const [fx,fy]=section(s*out,0,0),[rx]=section(s*out,2,1);
    const fence=spline([[0,fy-.032,fy+.004,out+.028],[.111,.088,.214,out+.016],
      [.343,.079,.294,out],[.607,.077,.302,out-.007],[.91,.073,.294,out-.014],[1,.077,.279,out-.019]]);
    const wall=(u,v,d=0)=>{
      const [base,top,w]=fence(u);
      return [mix(fx+.017,rx-.039,u),mix(base,top,v),s*(w+.012*(1-v)**2+d)];
    };
    patch(o,m.carbon,55,16,(u,v)=>wall(u,v,-.005));
    joined(o,55,u=>{
      const line=.075+.535*(1-u)**3;
      return [0,line,line+.031,1];
    },[[m.ember,5],[m.pearl,1],[m.carbon,12]],(u,v)=>wall(u,v,.005));
    for(const v of [0,1])patch(o,m.satin,55,3,(u,k)=>wall(u,v,.01*k-.005));
    for(const u of [0,1])patch(o,m.satin,3,16,(k,v)=>wall(u,v,.01*k-.005));
    patch(o,identifier,37,9,(u,v)=>wall(.566+s*(.5-u)*.61,.248+.553*v,.006));
    const track=spline([[0,0,.079],[.058,.038,.061],[.233,.077,.061],[.475,.145,.067],
      [.644,.187,.091],[.771,.213,.096],[.915,.249,.073],[1,.264,.044]]);
    // Rolled footplate, with a shallow trough then a lip outboard of
    // the fence. This is separate from the moving two-element cassette.
    const foot=(u,v,d=0)=>{
      const [offset,h]=track(v),[x,,z]=wall(u,0);
      const fade=Math.sin(Math.PI*u);
      return [x-.023*v-.051*v*u,h+.011*u+.006*fade+d, s*mix(Math.abs(z)-.005,l.span,offset/.264)];
    };
    for(const d of [-.007,0])patch(o,m.carbon,58,47,(u,v)=>foot(u,v,d));
    for(const u of [0,1])patch(o,m.satin,4,38,(k,v)=>foot(u,v,-k*.007));
    path(o,m.satin,Array.from({length:19},(_,i)=>foot(i/18,1,-.0035)),.004);
    rod(o,m.carbon,wall(.709,.705),[rx+.094,.241,s*.704],.0031);
    oval(o,m.satin,[rx+.094,.241,s*.704],[.012,.01,.007]);
  }
}

// Swept shoulder and very deep undercut. The upper edge projects farther
// forward than the lower return; a straight extrusion makes the mouth read
// as a vertical grille from the front. Z and height in each section.
const sections=spline([
  // x    inner  crest  width  outer    belt   sill   throat  low    base
  [-1.825,.108,  .342,   .135, .32,    .305,   .277, .126,    .254,  .248],
  [-1.682,.124,  .378,   .194, .308,   .26,    .215, .169,    .17,   .141],
  [-1.53,.152,   .403,   .26,  .341,   .278,   .207, .204,    .16,   .116],
  [-1.35,.155,   .467,   .391, .393,   .321,   .201, .231,    .152,  .103],
  [-1.10,.187,   .543,   .549, .484,   .383,   .254, .274,    .184,  .132],
  [-.85, .208,   .592,   .628, .555,   .414,   .277, .305,    .194,  .133],
  [-.56, .239,   .631,   .692, .623,   .461,   .313, .321,    .201,  .14],
  [-.29, .251,   .663,   .711, .659,   .502,   .345, .329,    .218,  .151],
  [-.025,.245,   .666,   .701, .667,   .526,   .378, .328,    .258,  .161],
  [.155, .236,   .658,   .666, .67,    .544,   .423, .326,    .316,  .182],
  [.254, .227,   .654,   .643, .665,   .552,   .451, .298,    .359,  .224],
  [.338, .217,   .65,    .617, .66,    .562,   .494, .282,    .393,  .277]
]);
function body(x,t,s,d=0){
  const [k,a,w,b,c,f,r,g,h]=sections(x);
  const lift=Math.max(0,Math.min(1,(x+1.42)/1.1));
  const [z,y]=loop([
    k,a, mix(k,w,.243),mix(a,b,.485)-.016*lift, mix(k,w,.655),b-.006*lift,
    w-(w-k)*.141,b, w-.017*lift-.006,b-(b-c)*.24, w,c,
    mix(w,r,.216),f, mix(w,r,.762),f-(f-g)*.348, r,g,
    mix(k,r,.476),h+.005,k,h, k-.027,mix(h,a,.682)
  ],t);
  const front=Math.max(0,(x+.141)/.479);
  const [lip]=loop([.077,0,.081,0,.057,0,.027,0,-.014,0,-.036,0,-.079,0,-.119,0,
    -.113,0,-.053,0,-.037,0,.053,0],t);
  const theta=(t-2)*tau/12;
  return [x+lip*front**3,y+d*Math.cos(theta),s*(z+d*Math.sin(theta))];
}

function wingMirror(o,m,s){
  const base=group(o,'Mirror with lower aero slat');
  // In plan the glass turns in at both outer ends.
  base.position.set(.382,.727,s*.595);
  base.rotation.y=.39*s;
  const shell=(u,v,d=0)=>{
    const t=tau*v,z=.106*(2*u-1);
    const k=Math.sqrt(Math.max(.03,1-Math.abs(2*u-1)**16));
    return [(.033+d)*power(Math.cos(t),.493)*k,.005*(2*u-1)+(.028+d)*power(Math.sin(t),.479)*k,s*z];
  };
  patch(base,m.ember,48,40,shell,true);
  for(const u of [0,1])patch(base,m.ember,4,40,(a,v)=>{
    const p=shell(u,v);return [p[0]*(1-a),mix(p[1],.005*(2*u-1),a),p[2]];
  },true);
  patch(base,m.dark,39,13,(u,v)=>[-.033-.0017*Math.sin(Math.PI*u),
    .009*(u-.5)+.047*(v-.5)*Math.sqrt(1-(u*2-1)**14),s*.2*(u-.5)]);
  patch(base,m.steel,41,13,(u,v)=>[-.035-.0018*Math.sin(Math.PI*u),
    .009*(u-.5)+.04*(v-.5)*Math.sqrt(1-(u*2-1)**14),s*.192*(u-.5)]);
  box(base,m.satin,[.032,.003,s*.071],[.006,.015,.024]);
  box(base,m.steel,[.035,.003,s*.071],[.003,.01,.019]);
  path(o,m.orange,[[.413,.638,s*.214],[.413,.685,s*.219],[.408,.687,s*.36],
    [.403,.688,s*.482],[.407,.706,s*.498]],.0086,.669);
  path(o,m.carbon,[[.418,.648,s*.252],[.418,.652,s*.364],
    [.381,.649,s*.531],[.356,.629,s*.583]],.0098,.49);
  plate(o,m.orange,[[.296,.611],[.335,.712],[.421,.71],[.407,.641]],s*.563,.008,.002);
}

export function intakes26(car,m){
  const o=group(car,'SF-26 · undercut intakes and mirrors');
  // Wrap over the outside shoulder towards the rear tyre. Leave the
  // straight section between the two sweeps clear for the side lettering.
  const shoulder=spline([[0,3.56,.44],[.26,4.84,1.07],[.40,4.52,.68],
    [.53,3.86,.34],[.73,3.32,.27],[.9,2.53,.29],[1,1.84,.39]]);
  const mark=label((g,w,h)=>gZone(g,w*.5,h*.5,w*.92,h*.72,m.orange.color.getHSL({}).l<.52?'#f5faff':'#0b1931'));
  for(const s of S){
    const skin=(u,v,d=0)=>body(mix(-1.825,.338,u),v,s,d);
    joined(o,146,u=>{
      const edge=6.33-.921*u**2+.098*Math.sin(u*Math.PI);
      const [band,hem]=shoulder(u);
      return [0,band,band+.107,edge-hem,edge,9.047,12];
    },[[m.ember,38],[m.pearl,2],[m.orange,28],[m.ember,6],[m.carbon,31],[m.satin,33]],skin,true);
    const lip=(v,depth,k)=>{
      const [x,y,z]=skin(1,12*v);
      return [x-depth,mix(.526,y,k),s*mix(.392,Math.abs(z),k)];
    };
    patch(o,m.black,11,132,(u,v)=>lip(v,.013*u-.008*Math.sin(Math.PI*u),1-.09*u),true);
    patch(o,m.hole,26,132,(u,v)=>lip(v,.013+.272*u,.91-.278*u),true);
    patch(o,m.hole,5,132,(u,v)=>lip(v,.285+.022*(1-u),.632*u),true);
    // A narrow turning vane is visible deep in the intake. No grille
    // across the opening or invented bars at the lower edge.
    patch(o,m.dark,34,18,(u,v)=>[.182-.161*v-.043*u,.411+.133*Math.sin(u*1.38)+.009*v,s*(.272+.321*u)]);
    path(o,m.carbon,Array.from({length:19},(_,i)=>skin(1,.05+i*.18,.002)),.0068,.818);
    patch(o,mark,64,19,(u,v)=>skin(.694+s*(u-.5)*.341,mix(5.561,4.356,v),.0032));
    if(!o.userData.driving){
      path(o,m.satin,Array.from({length:38},(_,i)=>body(.028,i*.167,s,.001)),.00094);
      for(let j=0;j<7;j++)oval(o,m.titanium,body(-.845+j*.111,1.655,s,.001),[.003,.0016,.003]);
    }
    wingMirror(o,m,s);
  }
}

// Wide, thin hot-air exit with the exhaust shoulder raised around a round
// pipe. The crest, lower ridge and rounded shoulder each follow a separate
// row of longitudinal landmarks, so the fins die into the upper surface.
const cowl=spline([
  // x     top   neck   shoulder  height  waist   flange  spine height
  [-2.02,.64,  .036,   .249,     .536,   .202,   .381,  .597],
  [-1.83,.666, .031,   .287,     .545,   .231,   .302,  .636],
  [-1.62,.713, .021,   .297,     .559,   .246,   .274,  .688],
  [-1.51,.785, .016,   .313,     .571,   .255,   .257,  .728],
  [-1.22,.866, .022,   .348,     .6,     .267,   .222,  .801],
  [-.91, .939, .036,   .385,     .661,   .277,   .192,  .847],
  [-.692,.979, .055,   .408,     .697,   .28,    .186,  .878],
  [-.539,.985, .074,   .415,     .704,   .293,   .21,   .901],
  [-.454,.982, .079,   .408,     .706,   .296,   .249,  .915],
  [-.327,.835, .117,   .397,     .694,   .323,   .271,  .809],
  [-.213,.734, .142,   .378,     .684,   .306,   .281,  .713],
  [.038, .675, .202,   .339,     .657,   .303,   .3,    .665]
]);
function cowling(x,t,s,d=0){
  const [top,neck,w,h,k,base,fin]=cowl(x);
  const [z,y]=spline([
    [0,0,top],[.626,neck*.612,top-.004],[1,neck,top-.024],
    [1.934,neck+.013,fin],[2.541,neck+.036,mix(h,fin,.248)],
    [3,neck+.085,h+.015],[3.75,w*.751,h+.004],[4.34,w*.978,h-.006],
    [4.82,w,h-.061],[5.5,w-.022,mix(h,base,.545)],
    [6,k,base],[7,.089,base-.015],[8,0,base-.024]
  ])(t);
  // The number sits on the vertical fin where outward is +Z, while
  // the louvre blades on the shoulder rise normally towards +Y.
  const a=t<2.74?Math.PI*.5:(t-3.28)*Math.PI*.333;
  return [x,y+d*Math.cos(a),s*(z+d*Math.sin(a))];
}

export function cowling26(car,m,l){
  const o=group(car,'SF-26 · spine, radiator outlets and exhaust');
  const from=-2.02,at=-.539;
  const ridge=spline([[from,2.88],[-1.76,2.66],[-1.47,1.54],[-1.22,1.12],[-.78,.93],[at,.52]]);
  const number=badge(m,'Fin number');
  for(const s of S){
    const surface=(x,t,d=0)=>cowling(x,t,s,d);
    // The front of the cowl ends at the induction aperture. Closing
    // this with a transverse cap would block the intake above the halo.
    for(const [a,b,nu] of [[from,-1.55,44],[-1.55,-1.038,49],[-1.038,-.677,41],[-.677,at,21]]){
      const p=(u,v,d=0)=>surface(mix(a,b,u),v,d);
      joined(o,nu,u=>{
        const [edge]=ridge(mix(a,b,u));
        return [0,edge,edge+.064,3.22];
      },[[m.ember,10],[m.pearl,2],[m.orange,32]],p);
      if(b===-.677){
        gills(o,m,(u,v,d)=>p(u,mix(3.22,4.26,v),d),5,.019,.009);
      }else patch(o,m.orange,nu,21,(u,v)=>p(u,mix(3.22,4.26,v)));
      joined(o,nu,()=>[4.26,5.089,5.145,6.37,8],[[m.orange,18],[m.ember,2],[m.orange,19],[m.carbon,18]],p);
    }
    // Shrink the shoulder into a narrow strip following the headrest.
    patch(o,m.orange,50,37,(u,v)=>{
      const x=mix(at,.056,u);
      const p=surface(x,2.83+v*2.981);
      const rail=.29+.022*Math.sin(Math.PI*u);
      return [x,mix(p[1],.661-.026*v,u**1.44),s*mix(Math.abs(p[2]),rail+.004*v,u**1.44)];
    });
    // Bridge only the part *below* the intake. The engine cover itself
    // starts at its throat. A panel up to the crest occludes the aperture.
    patch(o,m.orange,28,23,(u,v)=>{
      const p=surface(at,3.08+v*.701);
      return [at+.292*u,mix(p[1],.71-.03*v,u),mix(p[2],s*.262*v,u)];
    });
    patch(o,m.orange,22,38,(u,v)=>{
      const t=Math.PI*(.586+.414*v);
      const [x,y,z]=[-.351-.016*power(Math.cos(t),.724),
        .876+.101*power(Math.cos(t),.724),.088*power(Math.sin(t),.691)*(1-.395*power(Math.cos(t),.724))];
      return [x+.08*u,mix(y,.69,u),s*mix(z,.189*(1-v),u)];
    });
    // Space the glyph by height. The tightly curved crest consumes more
    // surface parameters per millimetre than the nearly flat lower panel.
    const vertical=(u,v)=>{
      const x=-1.196+s*(u-.5)*.244;
      const y=mix(.708,.821,v)+.214*(x+1.196);
      let a=.79,b=2.754;
      for(let i=0;i<10;i++){
        const t=(a+b)/2;
        if(surface(x,t)[1]>y)a=t;else b=t;
      }
      return surface(x,(a+b)/2,.0049);
    };
    patch(o,number,32,24,vertical);
    path(o,m.satin,Array.from({length:35},(_,i)=>surface(-.577,i*.153,.0012)),.00091);
    path(o,m.ember,Array.from({length:46},(_,i)=>surface(-1.54+i*.019,2.783,.0019)),.0037,.688);
    // Recess the rear face and line its entire outer rim, including
    // the portion that curves down on the inboard side of each duct.
    const opening=(v,u)=>{
      const [,y,z]=surface(from,8*v);
      return [from+u*.098,mix(y,.474,u*.35),z*(1-.187*u)];
    };
    patch(o,m.carbon,16,84,(u,v)=>opening(v,u));
    patch(o,m.hole,5,84,(u,v)=>{
      const [x,y,z]=opening(v,1);return [x+.018*u,mix(y,.474,u),z*(1-u)];
    });
    path(o,m.black,Array.from({length:48},(_,i)=>surface(from,8*i/47)),.0043);
    for(let j=0;j<4;j++)rod(o,m.satin,[from+.011,.404,s*(.133+.031*j)],[from+.052,.525,s*(.133+.027*j)],.0025);
  }
  const lip=(a,k)=>{
    const t=power(Math.cos(a),.724);
    return [-.351-.016*t,.876+.101*t*k,.088*power(Math.sin(a),.691)*(1-.395*t)*k];
  };
  intake(o,m,lip,a=>cowling(at,Math.min(a,tau-a)/Math.PI*3.091,a<Math.PI?1:-1),{divider:true});
  tCamera(o,m,-.486,.979,.142);
  const x=l.rear-.329,y=.482;
  rod(o,m.titanium,[l.rear+.205,y-.042,0],[x,y,0],.071,.056,60);
  rod(o,m.hole,[x,y,0],[x-.004,y,0],.052,.052,60);
  path(o,m.steel,Array.from({length:33},(_,i)=>[x-.001,y+.055*Math.sin(tau*i/32),.055*Math.cos(tau*i/32)]),.0018);
}
