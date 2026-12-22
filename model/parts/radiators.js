import {S,mix,tau,spline,group,plate,patch,joined,path,rod,oval,label,gZone,title} from './studio.js';
import {foil} from './aero.js';
import {loop} from './body.js';

// The five entries per station are distance along the duct, maximum
// half-width, roof, bottom, and width at the deepest point in the undercut.
const pods={
  rb9:{inlet:.241,tail:-1.669,reach:-.039,sweep:.053,ditch:.013,
    curves:[[0,.169,.307,.141,.139],[.18,.284,.394,.115,.232],[.28,.428,.443,.138,.302],
    [.405,.574,.523,.164,.391],[.594,.665,.614,.177,.442],[.772,.712,.655,.203,.453],
    [.901,.711,.639,.285,.441],[1,.645,.598,.367,.418]]},
  mp427:{inlet:.215,tail:-1.627,reach:.024,sweep:.082,ditch:.025,
    curves:[[0,.168,.304,.13,.134],[.155,.279,.341,.123,.193],[.282,.433,.437,.135,.276],
    [.43,.591,.549,.152,.365],[.623,.682,.611,.165,.436],[.835,.701,.627,.219,.442],
    [.93,.679,.612,.301,.432],[1,.636,.571,.377,.396]]},
  bgp001:{inlet:.17,tail:-1.565,reach:-.014,sweep:.028,ditch:.005,
    curves:[[0,.156,.301,.117,.121],[.212,.247,.357,.106,.159],[.371,.384,.429,.118,.242],
    [.518,.511,.51,.131,.318],[.687,.626,.591,.174,.341],[.801,.675,.622,.216,.357],
    [.914,.699,.629,.29,.399],[1,.653,.59,.411,.427]]},
  f2004:{inlet:.266,tail:-1.488,reach:.029,sweep:.194,ditch:.004,
    curves:[[0,.143,.297,.113,.125],[.17,.246,.357,.122,.195],[.32,.39,.44,.128,.283],
    [.51,.568,.499,.145,.401],[.68,.665,.547,.167,.469],[.856,.7,.565,.183,.481],
    [.94,.702,.572,.203,.486],[1,.641,.553,.255,.462]]}
};

// Open the shell itself between the exhaust lips. McLaren's tailpipe is
// sunk into a short channel with a hard cut-off. The Red Bull ramp runs
// all the way down to the low exit ahead of the wheel.
function exhaust(o,m,s,flank,mp){
  const panel=group(o,mp?'MP4-27 · recessed exhaust pod':'RB9 · exhaust ramp and crossover');
  const at=(u,v,d=0)=>{
    const a=mix(.195,.485,u),b=mix(2.379,4.865,v);
    const [x,y,z]=flank(a,b);
    const bulge=Math.sin(Math.PI*v)*Math.sin(Math.PI*u);
    const k=(mp?.064:.048)*bulge;
    return [x,y+.571*k+d*.701,z+s*(k+d*.722)];
  };
  const window=(u,v,d=0)=>{
    const a=mp?.293:.012,b=mp?.786:.836;
    return at(mix(a,b,u),v,d);
  };
  const channel=(u,v,d=0)=>window(u,.281+.478*v,d);
  const a=mp?.293:.012,b=mp?.786:.836;
  for(const [u0,u1,v0,v1] of [[0,a,0,1],[b,1,0,1],[a,b,0,.281],[a,b,.759,1]]){
    patch(panel,m.orange,22,24,(u,v)=>at(mix(u0,u1,u),mix(v0,v1,v)));
  }
  for(const v of [0,1]){
    patch(panel,m.satin,28,10,(u,r)=>channel(u,v,-r*.045));
    path(panel,m.orange,Array.from({length:23},(_,i)=>channel(i/22,v,.0005)),.0039,.692);
  }
  patch(panel,m.carbon,36,19,(u,v)=>channel(u,v,-.041-.018*Math.sin(v*Math.PI)));
  patch(panel,m.hole,6,13,(u,v)=>channel(1,v,-u*.061));
  if(mp){
    // The groove on the chrome car opens sideways and ends at a
    // radiused cut in the teardrop rather than following the full ramp.
    patch(panel,m.satin,6,16,(u,v)=>channel(0,v,-u*.057));
    patch(panel,m.black,22,13,(u,v)=>channel(.204*u,v,-.009*u));
  }else{
    const bridge=(u,v,d=0)=>{
      const [x,y,z]=flank(mix(.091,.361,u),mix(4.895,6.251,v));
      return [x,y+d+.032*Math.sin(v*Math.PI),z+s*.112*Math.sin(u*Math.PI)*(.86+.26*v)];
    };
    patch(panel,m.orange,32,14,bridge);
    patch(panel,m.carbon,29,14,(u,v)=>bridge(u,v,-.009));
    patch(panel,m.hole,3,21,(u,v)=>{
      const p=bridge(.24,v);return [p[0],p[1]-.017*u,p[2]-.085*s*u];
    });
    path(panel,m.ember,Array.from({length:18},(_,i)=>bridge(i/17,1)),.0027);
  }
  const a0=channel(.967,.516,-.026),p=channel(.483,.581,-.002);
  const end=[p[0]-.005,p[1]+.0004,p[2]+.0017*s];
  rod(panel,m.titanium,a0,p,.042,.037,38);
  rod(panel,m.hole,p,end,.033,.033,38);
  if(!o.userData.driving)for(let i=0;i<=7;i++)
    oval(panel,m.titanium,window(i/7,.158,.0015),[.0022,.0018,.0021]);
}

// The 2004 car carries raised exits on the shoulders and a separate
// winglet in front of each rear tyre. Use paired skins around the edges.
function shoulder04(o,m,s){
  const vent=(u,v)=>{
    const a=v*tau;
    return [-.716-.112*u+(.103-.031*u)*Math.cos(a),.431+.205*u+.014*Math.cos(a),
      s*(.49+.029*u+(.039-.012*u)*Math.sin(a))];
  };
  patch(o,m.orange,19,49,vent,true);
  patch(o,m.dark,13,49,(u,v)=>{
    const [x,y,z]=vent(1,v);return [x+.046*u,y-.11*u,z-s*.014*u];
  },true);
  patch(o,m.hole,4,49,(u,v)=>{
    const [x,y,z]=vent(1,v);
    return [mix(x,-.828,u),y-.056,mix(z,s*.519,u)];
  },true);
  path(o,m.orange,Array.from({length:33},(_,i)=>vent(1,i/32)),.0031);
  // Vane and narrow wing over each side of the floor.
  plate(o,m.orange,[[-1.323,.201],[-1.27,.282],[-1.051,.406],
    [-.928,.461],[-.851,.44],[-.951,.328],[-1.222,.188]],s*.619,.012,.0034);
  foil(o,m.orange,(u,v)=>[-.894-.196*v-.023*u,.398+.058*v*v+.017*u,s*mix(.409,.662,u)],.008,33);
  foil(o,m.carbon,(u,v)=>[-.998-.121*v-.022*u,.442+.039*v+.006*u,s*mix(.451,.668,u)],.007,29);
  plate(o,m.orange,[[-1.14,.338],[-1.141,.507],[-.944,.487],[-.885,.393]],s*.662,.008,.0024);
  // Narrow attachment between the floor-edge flip-up and the sidepod.
  foil(o,m.orange,(u,v)=>[mix(-.059,-1.332,v),
    .168+.14*v**1.9+.063*u+.016*Math.cos(v*3.713),s*(.507+.168*u)],.008,27);
  plate(o,m.orange,[[-.247,.529],[-.363,.628],[-.47,.647],[-.398,.533]],s*.624,.011,.003);
  foil(o,m.orange,(u,v)=>[-.308-.149*v,.602+.041*v+.009*u,s*mix(.565,.706,u)],.006,21);
}

export function radiators(car,m,l){
  const {id}=l,v10=id==='f2004',brawn=id==='bgp001',mp=id==='mp427';
  const o=group(car,'Radiator ducts and return lips · '+id);
  const {inlet,tail,reach,ditch,sweep,curves}=pods[id],profile=spline(curves);
  const word=label((g,w,h)=>gZone(g,w/2,h/2,w*.927,h*.776,brawn?'#15181a':'#f6f7f8'));
  const code=label((g,w,h)=>title(g,'V E C T O R',w*.5,h*.5,w*.921,h*.724,brawn||mp?'#151a1c':'#f5f7fb',false));
  for(const s of S){
    const flank=(u,t,delta=0)=>{
      const [w,top,bottom,k]=profile(u),h=top-bottom;
      const inner=Math.min(w*.535,.135+.124*u);
      const channel=ditch*Math.sin(Math.PI*u);
      const roll=brawn?.056:v10?.025:mp?.021:.045;
      const inletFace=Math.max(0,Math.min(1,(u-.791)/.209));
      const toe=(brawn?.061:v10?.018:mp?.008:.027)*inletFace;
      const [z,y]=loop([
        inner,top-.008, mix(inner,w,.351),top-channel, mix(inner,w,.74),top,
        w-roll,top-h*.043,w,top-h*.254, w-.004-toe*.33,top-h*.576,
        w-.024-toe,bottom+h*.154,mix(w,k,.791),bottom+h*.014,k,bottom,
        mix(k,inner,.51),bottom+h*.015,inner,bottom+h*.113,
        inner*.98,bottom+h*.664
      ],t);
      const x=mix(tail,inlet,u)+(reach*(y-bottom)/h-sweep*(z-inner)/(w-inner))*u**7;
      return [x,y+delta*Math.cos((t-2.028)*tau/12),s*(z+delta*Math.sin((t-2.028)*tau/12))];
    };
    const ramp=id==='rb9'||mp;
    const panels=ramp?[[0,.195,27],[.195,.485,39],[.485,.796,42],[.796,1,32]]:
      [[0,.22,31],[.22,.571,43],[.571,.805,29],[.805,1,34]];
    for(const [a,b,n] of panels){
      const window=ramp&&a===.195;
      const f=(u,t)=>flank(mix(a,b,u),t),start=window?4.865:0;
      if(window)patch(o,m.orange,n,31,(u,v)=>f(u,v*2.379));
      if(mp){
        joined(o,n,u=>{
          const t=mix(a,b,u),fade=Math.max(0,Math.min(1,(.816-t)/.53));
          const end=6.829-.424*(1-t);
          const stripe=3.267+(end-3.29)*fade**1.46;
          return [start,Math.max(start,stripe),end,8.089,12];
        },[[m.orange,41],[m.ember,22],[m.carbon,16],[m.orange,30]],f,!window);
      }else if(brawn){
        joined(o,n,u=>{
          const t=mix(a,b,u),k=1-t;
          // In plan the paired arcs leave the cockpit rim, broaden
          // above the radiator, then come together at the exhaust.
          const r=.019+.91*k+.463*Math.sin(k*Math.PI);
          const width=.084+.868*Math.sin(Math.PI*(.021+.979*k))**2;
          return [0,r,r+width*.44,r+width,7.381,9.77,12];
        },[[m.orange,17],[m.ember,8],[m.black,9],[m.orange,48],[m.carbon,22],[m.orange,22]],f,true);
      }else{
        joined(o,n,u=>{
          const t=6.427+.287*Math.cos(Math.PI*mix(a,b,u));
          return [start,t-.074,t,9.427,12];
        },[[m.orange,42],[v10?m.orange:m.ember,2],[m.carbon,26],[m.orange,21]],f,!window);
      }
    }
    if(ramp)exhaust(o,m,s,flank,mp);
    const [w,y,b]=profile(1),mid=(w+.253)*.5,height=(y+b)*.5;
    const rim=(v,depth,k)=>{
      const [x,h,z]=flank(1,v*12);
      return [x-depth,mix(height,h,k),mix(mid*s,z,k)];
    };
    const aperture=brawn?.724:v10?.778:mp?.777:.817;
    patch(o,m.orange,12,108,(u,v)=>rim(v,.012*u-.016*Math.sin(Math.PI*u),mix(1,aperture,u)),true);
    patch(o,m.satin,6,108,(u,v)=>rim(v,.012+.009*u,aperture-.029*u),true);
    patch(o,m.dark,18,108,(u,v)=>rim(v,.021+.184*u,aperture-.029-.14*u),true);
    patch(o,m.hole,6,108,(u,v)=>rim(v,.205+.013*(1-u),u*(aperture-.169)),true);
    if(!o.userData.driving){
      for(let n=0;n<19;n++){
        const u=(n+1)/20;
        const z=(.352+u*(w-.459))*s;
        const x=inlet-.16-sweep*u+reach*.5;
        rod(o,m.dark,[x,b+.062,z],[x-.008,y-.061,z],.0022,.0022,8);
      }
      path(o,m.satin,Array.from({length:28},(_,i)=>flank(.871,i*.231,.0012)),.00079);
    }
    patch(o,word,48,18,(u,v)=>{
      const t=(v10?.701:brawn?.698:.716)+s*(u-.5)*(v10?.319:.346);
      const bottom=brawn?5.669:mp?6.163:5.697;
      const top=brawn?3.291:mp?4.433:3.812;
      return flank(t,mix(bottom,top,v),.0041);
    });
    if(!v10&&!brawn)patch(o,code,29,9,(u,v)=>flank(.723+s*(u-.5)*.14,mix(2.648,1.693,v),.0027));
    if(v10)shoulder04(o,m,s);
  }
}
