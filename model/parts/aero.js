import {S, tau, mix, spline, patch, plate, rod, path, box, oval, group, label, gZone, title} from './studio.js';

// Profiles are visual fits to the 2025 launch views, in metres. Each section
// has a rounded nose and a thin trailing edge. Decals and fasteners use the
// same surface function, so they track the spanwise twist and camber.
export function foil(o, mat, section, thickness, spans = 64) {
  const face = (u,t,side=1,offset=0) => {
    const p = section(u,t);
    p[1] += side*(thickness*2*Math.sqrt(t*(1-t))*(1-.76*t)+offset);
    return p;
  };
  patch(o,mat,spans,24,(u,v)=>face(u,.5-.5*Math.cos(tau*v),v<.5?1:-1),true);
  for(const end of [0,1])
    patch(o,mat,12,1,(u,v)=>face(end,.5-.5*Math.cos(Math.PI*u),2*v-1));
  return face;
}

const wordmark = (ink='#fffdf7')=>label((g,w,h)=>gZone(g,w/2,h/2,w*.94,h*.84,ink));

// Half span, leading and trailing X, then the heights of five chord stations.
// The centre is dished below the nose, the shoulders crest inboard of the
// tyres, and the outboard sections lose incidence near the endplates.
const front = spline([
  [0,    2.790,2.357, .112,.134,.164,.201,.236],
  [.062, 2.779,2.356, .114,.137,.172,.206,.241],
  [.155, 2.748,2.351, .133,.153,.199,.234,.267],
  [.226, 2.731,2.337, .15, .157,.208,.251,.292],
  [.316, 2.697,2.311, .152,.159,.221,.27, .317],
  [.441, 2.649,2.240, .15, .167,.238,.287,.344],
  [.526, 2.617,2.183, .149,.17, .237,.284,.336],
  [.663, 2.564,2.066, .145,.166,.219,.257,.294],
  [.792, 2.510,1.977, .14, .16, .201,.231,.258],
  [.849, 2.489,1.972, .13,.152,.185,.207,.22],
  [.914, 2.463,1.981, .126,.141,.158,.172,.184],
  [.975, 2.438,2.007, .125,.139,.15, .166,.174],
]);

export function frontWing(car,m) {
  const o=group(car,'Swept front wing & adjusters');
  const sponsor=wordmark(), serial=label((g,w,h)=>title(g,'GZ / '+m.number,w/2,h/2,w*.89,h*.75,'#fafafa'));
  serial.name='Endplate serial';
  const chord=[0,.347,.683,.849,1];
  const span=[.97,.951,.931,.914];
  const blades=[];
  for(let i=0;i<4;i++) {
    const section=(u,t)=>{
      const z=(2*u-1)*span[i], k=Math.abs(z);
      const [a,b,...h]=front(k);
      const q=mix(chord[i],chord[i+1],t);
      const x=mix(a,b,q)+(i?.01*(1-t):0);
      const camber=mix(h[i],h[i+1],t*(.47+.53*t));
      const blend=Math.max(0,(k-span[i]+.052)/.052);
      const tip=blend**3*(.101-.017*i);
      return [x,camber+(i?.011*(1-t):0)-.005*Math.sin(Math.PI*t)+tip,z];
    };
    blades.push(foil(o,[m.carbon,m.black,m.pearl,m.pearl][i],section,[.012,.011,.007,.006][i],128));
  }
  // Leave dark exposed tips and a narrow chordwise break between both flaps.
  for(const i of [2,3]) for(const s of S) {
    patch(o,m.carbon,16,10,(u,v)=>blades[i](.5+s*mix(.403,.5,u)*.999,v,1,.0013));
    patch(o,m.black,32,2,(u,v)=>blades[i](.5+s*.474*u,.931+.069*v,1,.0014));
  }
  patch(o,m.ember,96,2,(u,v)=>blades[0](.035+.93*u,.022+.044*v,1,.0012));

  for(const s of S) {
    const skin=(i,z,t,side=1,offset=0)=>blades[i](.5+s*z/(2*span[i]),t,side,offset);
    patch(o,sponsor,32,8,(u,v)=>skin(1,.467+s*(.5-u)*.402,.16+.641*v,1,.0017));
    for(const [i,distances] of [[0,[.201,.649,.792]],[1,[.206,.506,.835]],[2,[.219,.407,.636,.843]]]) {
      for(const z of distances) {
        const a=skin(i,z,.866), b=skin(i+1,z,.14,1,.003);
        rod(o,m.titanium,a,b,.0031,.0023,9);
        for(const p of [a,b]) oval(o,m.satin,p,[.013,.0038,.007]);
      }
    }
    // The two upper flaps have a common adjustment axis and narrow local fins.
    for(const z of [.217,.844]) {
      const a=skin(1,z,.855),b=skin(3,z,.654);
      path(o,m.satin,[a,skin(2,z,.31,1,.011),b],.0038);
      rod(o,m.titanium,b,[b[0],b[1]+.022,b[2]],.0042);
      oval(o,m.black,b,[.024,.008,.009]);
    }

    // The endplate leans inward towards its top. The lower edge wraps back
    // into the four individual elements, each with a different corner radius.
    const fin=[[1.976,.155],[2.438,.153],[2.441,.216],[2.42,.27],
      [2.383,.337],[2.345,.383],[2.293,.422],[2.232,.448],
      [2.148,.472],[2.068,.485],[2.008,.493],[1.987,.493],[1.98,.357]];
    const endZ=y=>.97-(y-.15)*.134;
    const panel=plate(o,m.carbon,fin,0,.009,.003);
    const pos=panel.geometry.attributes.position;
    for(let j=0;j<pos.count;j++) pos.setZ(j,pos.getZ(j)+s*endZ(pos.getY(j)));
    panel.geometry.computeVertexNormals();
    const side=(x,y,offset=0)=>[x,y,s*(endZ(y)+offset)];
    path(o,m.black,fin.slice(1).map(([x,y])=>side(x,y)),.0045);
    path(o,m.carbon,[[1.973,.162,.97],[2.219,.147,.97],[2.43,.141,.965]].map(([x,y,z])=>[x,y,s*z]),.011,.79);
    patch(o,serial,16,4,(u,v)=>{
      const x=2.18+s*(u-.5)*.294;
      return side(x,.361+.065*v-(x-2.18)*.286,.008);
    });
    // Outside diveplane is swept up at the back and thins to either end.
    foil(o,m.carbon,(u,t)=>{
      const x=2.385-.39*t, y=.289+.083*t*t-.014*Math.sin(Math.PI*t);
      return side(x,y+.01*u,u*(.008+.043*Math.sin(Math.PI*t*.68)));
    },.004,9);
    for(const i of [1,2,3]) {
      const p=skin(i,span[i],.64);
      rod(o,m.carbon,p,side(p[0],p[1]+.006),.007);
    }
    rod(o,m.satin,side(2.327,.364,-.014),side(2.327,.364,.009),.009);
    oval(o,m.titanium,side(2.327,.364,-.015),[.006,.006,.002]);
  }
}

// A single swan neck wraps around the exhaust, then arches over the depressed
// centre of the mainplane. The link ends at the movable upper element.
function swanNeck(o,m) {
  const profile=spline([
    // height, front, rear, half-width
    [.445,-2.077,-2.223,.025],
    [.554,-2.089,-2.224,.023],
    [.632,-2.107,-2.223,.019],
    [.735,-2.13,-2.248,.017],
    [.821,-2.168,-2.322,.015],
    [.852,-2.187,-2.371,.016],
  ]);
  patch(o,m.carbon,28,24,(u,v)=>{
    const y=mix(.445,.852,u), [a,b,w]=profile(y);
    return [mix(a,b,.5-.5*Math.cos(tau*v)),y,w*Math.sin(tau*v)];
  },true);
  const pod=spline([
    [-2.513,.921,.006,.006],[-2.466,.927,.018,.016],[-2.362,.93,.022,.02],
    [-2.311,.922,.023,.02],[-2.264,.892,.023,.019],[-2.196,.811,.031,.017],
  ]);
  patch(o,m.black,42,24,(u,v)=>{
    const x=mix(-2.513,-2.196,u),[y,h,w]=pod(x);
    return [x,y+h*Math.cos(tau*v),w*Math.sin(tau*v)];
  },true);
  plate(o,m.satin,[[-2.35,.918],[-2.281,.856],[-2.25,.759],[-2.343,.735],
    [-2.355,.759],[-2.297,.838]],0,.025,.003);
  for(const s of S) {
    path(o,m.satin,[[-2.345,.576,s*.031],[-2.304,.557,s*.071],[-2.263,.49,s*.086],
      [-2.291,.436,s*.073],[-2.37,.41,s*.051]],.014);
    rod(o,m.titanium,[-2.476,.921,.012*s],[-2.564,.898,.012*s],.004);
    rod(o,m.satin,[-2.565,.899,.019*s],[-2.531,.827,.014*s],.006);
    oval(o,m.steel,[-2.564,.898,.013*s],[.008,.008,.005]);
    foil(o,m.carbon,(u,t)=>[-2.212-.121*t,.667-.018*u+.019*t,s*(.012+.219*u)],.006,16);
  }
  rod(o,m.titanium,[-2.562,.899,-.022],[-2.562,.899,.022],.005);
  path(o,m.orange,[[-2.216,.875,0],[-2.265,.923,0],[-2.317,.947,0],[-2.454,.946,0]],.0028);
}

export function rearWing(car,m) {
  const o=group(car,'Single-pylon rear wing & DRS');
  const sponsor=wordmark('#25354e'), number=label((g,w,h)=>title(g,m.number,w*.5,h*.5,w*.86,h*.85),384,256);
  number.name='Endplate number';
  sponsor.name='Rear identity';
  const crown=spline([
    [0,.715,.768],[.12,.718,.773],[.26,.739,.793],[.392,.776,.827],
    [.475,.797,.849],[.513,.801,.847],[.572,.809,.833],[.603,.804,.805],
  ]);
  const main=foil(o,m.carbon,(u,t)=>{
    const z=(u-.5)*1.206, k=Math.abs(z);
    const [a,b]=crown(k);
    return [mix(-2.274+.029*k,-2.506-.049*k,t),mix(a,b,t*t)-.005*Math.sin(Math.PI*t),z];
  },.021,84);
  const pivot=group(o,'DRS hinge');
  pivot.position.set(-2.65,.92,0);
  const wing=group(pivot,'Movable upper flap');
  wing.position.copy(pivot.position).negate();
  const flap=foil(wing,m.pearl,(u,t)=>{
    const z=(u-.5)*.93;
    const start=crown(Math.abs(z))[1]+.018;
    const notch=.009*Math.max(0,1-Math.abs(z)/.014);
    return [mix(-2.485-.049*Math.abs(z),-2.683+notch,t),mix(start,.949-notch,.79*t+.21*t*t),z];
  },.012,78);
  patch(wing,m.orange,70,2,(u,v)=>flap(u,.933+.067*v,1,.0018));
  patch(wing,sponsor,48,12,(u,v)=>flap(.048+u*.904,.119+.746*v,-1,.0016));

  for(const s of S) {
    patch(wing,sponsor,28,10,(u,v)=>flap(.5+.264*s+(.5-u)*.312,.15+.578*v,1,.0019));
    const edge=(u,v,offset=0)=>{
      const x=mix(-2.399+.142*v,-2.723-.05*v,u);
      const y=mix(.417+.028*u,.802+.007*u,v);
      const z=.449+.15*v+.011*v**3-.013*Math.sin(Math.PI*v);
      return [x,y,s*(z+offset)];
    };
    // Canted endplates slope outward from the beam wing and fold over into
    // the mainplane. A slit separates the static tips from the movable flap.
    for(const d of [-.004,.004]) patch(o,m.carbon,14,24,(u,v)=>edge(u,v,d));
    for(const k of [0,1]){
      patch(o,m.satin,18,2,(u,v)=>edge(k,u,.008*v-.004));
      patch(o,m.satin,18,2,(u,v)=>edge(u,k,.008*v-.004));
    }
    patch(o,m.black,20,9,(u,v)=>edge(.015+.965*u,.51+.46*v+.02*u,.0056));
    patch(o,number,13,9,(u,v)=>edge(.474-s*(u-.5)*.337,.559+.305*v,.0074));
    path(o,m.black,Array.from({length:12},(_,i)=>edge(i/11,.994)),.006);
    const tip=foil(o,m.black,(u,t)=>{
      const blend=u*u;
      const x=mix(-2.509+.082*blend,-2.684,t);
      const y=mix(.861-.052*blend,.949,t)-.013*Math.sin(Math.PI*t);
      return [x,y,s*(.472+.121*u+.012*u*(1-t))];
    },.009,18);
    patch(o,m.black,5,9,(u,v)=>tip(.007+.197*u,v,1,.0017));
    const hinge=flap(s<0?0:1,.834);
    rod(o,m.satin,hinge,tip(.174,.851),.009);
    oval(o,m.titanium,hinge,[.009,.009,.006]);
    for(const t of [.14,.42,.72,.93]){
      const p=edge(t,.953,.006);
      rod(o,m.titanium,p,[p[0],p[1],p[2]+s*.002],.004,.0035,12);
    }
    const base=edge(.91,.41);
    path(o,m.satin,[base,[base[0]+.02,base[1]-.018,s*.47],[-2.53,.462,s*.43]],.007);
    for(const k of [.207,.397]){
      rod(o,m.satin,main(.5+s*k/1.206,.89),flap(.5+s*k/.93,.127),.0038);
    }
    // Thin side rain lights run diagonally up the trailing edges.
    const led=t=>edge(1.018,mix(.055,.47,t));
    rod(o,m.dark,led(-.06),led(1.06),.0115);
    for(let i=0;i<15;i++) {
      const [x,y,z]=led(i/14);
      oval(o,m.lamp,[x-.0115,y,z],[.0038,.0046,.0045]);
    }
  }
  swanNeck(o,m);
  for(const i of [0,1]) foil(o,m.carbon,(u,t)=>{
    const z=(2*u-1)*(.45+.013*i), c=Math.abs(z);
    const lift=.032*Math.exp(-((c-.123)**2)/.005);
    return [-2.365-.137*t-.121*i,.36+.061*i+.041*t*t+lift+.021*c,z];
  },.009,60);
}

// Station, outside edge, roof by the centreline, tunnel arch, outer lip.
// The tunnel throat is just forward of the rear axle. Its unseen underside
// is an approximation, not a measured floor or an aerodynamic simulation.
const floorProfile=spline([
  [-2.645,.438,.291,.308,.318],
  [-2.498,.437,.267,.286,.298],
  [-2.344,.427,.229,.243,.254],
  [-2.091,.413,.173,.175,.151],
  [-1.87, .451,.139,.141,.095],
  [-1.764,.52, .136,.135,.092],
  [-1.687,.622,.127,.137,.09 ],
  [-1.306,.658,.114,.142,.084],
  [-1.041,.682,.118,.152,.098],
  [-.694, .704,.139,.166,.095],
  [-.417, .706,.172,.186,.092],
  [-.215, .711,.206,.204,.081],
  [-.074, .695,.212,.221,.085],
  [.125,  .676,.239,.247,.115],
  [.386,  .661,.272,.281,.175],
  [.651,  .627,.279,.278,.232],
  [.871,  .599,.262,.245,.213],
]);

function roof(s,x,v) {
  const [w,h,c,y]=floorProfile(x);
  const z=mix(.089,w,v);
  const arch=mix(h,y,v*v)+(c-mix(h,y,.25))*Math.sin(Math.PI*v);
  return [x,arch,s*z];
}

function floorInlet(o,m,s,skin,mark) {
  // The leading lip runs back to the outer fence. Three internal guide
  // vanes pierce it, opening into the dark tunnel instead of a flat plate.
  const lip=v=>roof(s,.871-.231*v,v);
  patch(o,skin,30,14,(u,v)=>{
    const x=mix(.552,.871-.231*v,u);
    return roof(s,x,v);
  });
  path(o,m.satin,Array.from({length:13},(_,i)=>lip(i/12)),.007);
  patch(o,m.hole,20,5,(u,v)=>{
    const [x,y,z]=lip(u);
    return [x-.177+.013*v,mix(.081,y,v),z];
  });
  for(let i=0;i<3;i++) {
    const divider=(u,v)=>{
      const x=mix(.973-.069*i,.27,u)-v*.033;
      const z=mix(.249+.116*i,.256+.151*i,u)+.036*Math.sin(Math.PI*u);
      const y=mix(.067,.269+.02*i+.057*Math.sin(Math.PI*u),v);
      return [x,y,s*z];
    };
    patch(o,m.carbon,18,6,divider);
    path(o,m.satin,Array.from({length:8},(_,j)=>divider(j/7,1)),.003);
    path(o,m.carbon,[divider(0,0),divider(0,.5),divider(0,1)],.004);
  }

  // The tall, swept outboard fence ends in three descending steps.
  const guide=spline([
    [-.107,.704,.09,.089],[-.047,.708,.105,.086],[.052,.701,.143,.087],
    [.236,.685,.222,.089],[.493,.662,.313,.098],
    [.745,.623,.389,.109],[.96,.601,.407,.125],
  ]);
  const wall=(t,v,lift=0)=>{
    const x=mix(-.107,.96,t)+.095*(v-1)*t*t;
    const [z,h,b]=guide(x);
    return [x,mix(b,h,v),s*(z+.019*v+.021*Math.sin(v*Math.PI)+lift)];
  };
  patch(o,skin,49,13,wall);
  patch(o,mark,18,8,(u,v)=>wall(.706+s*(u-.5)*.348,.198+.196*v,.002));
  path(o,m.carbon,Array.from({length:17},(_,i)=>wall(i/16,1)),.006);
  path(o,m.black,Array.from({length:8},(_,i)=>wall(1,i/7)),.006);
  for(let i=0;i<3;i++) {
    const t=.24+.045*i;
    patch(o,m.satin,10,6,(u,v)=>{
      const p=wall(t-.068*u,1-.029*v);
      return [p[0],p[1]+.006*v,s*(Math.abs(p[2])+.036*v*(.2+.8*u))];
    });
  }
}

function floorEdge(o,m,s) {
  // Separate forward and rearward slots, with a rolled edge and stays.
  const edge=spline([
    // Station, bridge radius, outside radius, inner and outer height
    [-1.707,.605,.644,.083,.09],[-1.615,.628,.667,.091,.125],
    [-1.411,.649,.708,.084,.146],[-1.334,.654,.715,.082,.143],
    [-1.273,.674,.727,.079,.121],[-1.114,.683,.731,.091,.109],
    [-.847,.696,.738,.093,.112],[-.503,.709,.739,.089,.098],
    [-.322,.716,.742,.08,.092],[-.173,.721,.744,.078,.115],
    [.051,.702,.746,.088,.175],[.264,.683,.719,.11,.206],
  ]);
  const rolled=(x,v)=>{
    const [zi,zo,yi,yo]=edge(x);
    return [x,mix(yi,yo,v*v)+.012*Math.sin(Math.PI*v),s*mix(zi,zo,v)];
  };
  for(const [a,b] of [[-1.707,-1.345],[-1.323,-.17],[-.146,.264]]) {
    foil(o,m.carbon,(u,t)=>rolled(mix(a,b,u),t),.005,28);
    path(o,m.satin,Array.from({length:12},(_,i)=>rolled(mix(a,b,i/11),1)),.0035);
  }
  for(const x of [-1.566,-1.435,-1.259,-.96,-.579,-.263,-.066,.077,.191]) {
    const foot=roof(s,x,.952);
    const tip=rolled(x-.033,.716);
    path(o,m.titanium,[foot,[foot[0]-.013,tip[1]+.013,tip[2]-s*.021],tip],.006,.44);
    oval(o,m.satin,tip,[.011,.005,.007]);
  }
  for(const x of [-1.271,-.071,.028,.127]){
    path(o,m.carbon,[rolled(x,.15),rolled(x-.036,.542),rolled(x-.077,1)],.006);
  }
}

function diffuser(o,m) {
  // Two open exits, rounded shoulders and an inset strake in each channel.
  for(const s of S) {
    for(const k of [.799,1]) {
      const vane=(u,v)=>{
        const x=mix(-1.927,-2.645,u);
        const [,y,z]=roof(s,x,k);
        const low=k===1?.081:.045;
        return [x,mix(y,low,v),z+s*.017*Math.sin(Math.PI*v)*u];
      };
      patch(o,m.carbon,34,9,vane);
      path(o,m.satin,Array.from({length:12},(_,i)=>vane(i/11,1)),.0045);
      rod(o,m.satin,vane(1,0),vane(1,1),.0045);
    }
    patch(o,m.dark,20,4,(u,v)=>{
      const [x,y,z]=roof(s,-2.112,u);
      return [x,mix(.078,y,v),z];
    });
    path(o,m.satin,Array.from({length:16},(_,i)=>roof(s,-2.645,i/15)),.006);
  }
  // Rear crash structure, exposed pipe and rolled exhaust lip.
  const tail=spline([
    [-2.774,.153,.299,.051],[-2.706,.131,.329,.065],[-2.622,.105,.382,.083],
    [-2.452,.098,.424,.103],[-2.209,.088,.417,.108],
  ]);
  patch(o,m.carbon,32,32,(u,v)=>{
    const x=mix(-2.774,-2.209,u),[b,t,w]=tail(x);
    const corner=a=>Math.sign(a)*Math.abs(a)**.459;
    return [x,mix(b,t,.5+.5*corner(Math.cos(v*tau))),w*corner(Math.sin(v*tau))];
  },true);
  box(o,m.black,[-2.769,.226,0],[.033,.147,.108]);
  box(o,m.hole,[-2.786,.226,0],[.006,.114,.091]);
  for(let col=-1;col<=1;col++) for(let row=-2;row<=2;row++) {
    const p=[-2.791,.226+.02*row,.024*col];
    rod(o,m.dark,[p[0]+.002,p[1],p[2]],p,.0098,.009,16);
    rod(o,m.lamp,p,[p[0]-.004,p[1],p[2]],.0073,.0065,12);
  }
  for(const s of S) for(const side of S) {
    const [x,y,z]=[-2.785,.226+s*.064,side*.041];
    rod(o,m.titanium,[x,y,z],[x-.003,y,z],.0034,.0031,8);
  }
  // Open bore, rolled lip and two heat-stained welds. A dark recessed
  // throat remains visible when looking into the pipe at an oblique angle.
  const lip=(metal,x0,x1,r0,r1)=>{
    patch(o,metal,2,72,(u,v)=>{
      const x=mix(x0,x1,u),r=mix(r0,r1,u);
      return [x,.482-(x+2.029)*.0392+r*Math.cos(v*tau),r*Math.sin(v*tau)];
    },true);
  };
  lip(m.titanium,-2.029,-2.636,.074,.056);
  for(const x of [-2.486,-2.583]){
    const r=.074+.0296*(x+2.029);
    lip(m.gold,x+.009,x-.009,r+.0009,r+.0007);
    lip(m.steel,x+.002,x-.002,r+.0015,r+.0011);
  }
  lip(m.steel,-2.634,-2.647,.057,.056);
  lip(m.titanium,-2.647,-2.65,.056,.053);
  lip(m.dark,-2.65,-2.622,.053,.054);
  lip(m.hole,-2.622,-2.502,.054,.047);
  rod(o,m.hole,[-2.501,.5005,0],[-2.504,.5005,0],.047,.048,48);
}

export function floor(car,m) {
  const o=group(car,'Floor fences, venturi tunnels & diffuser');
  const skin=m.carbon.clone();
  skin.envMapIntensity=.35;
  skin.color.setHex(0xa6a7a9);
  skin.roughness=.52;
  const mark=wordmark();
  const edge=[[1.173,.094],[1.09,.137],[.762,.157],[-1.581,.149],[-2.094,.073]];
  plate(o,m.dark,[...edge,...edge.slice().reverse().map(([x,z])=>[x,-z])],.051,.017,.003,true);
  for(const s of S) {
    patch(o,skin,127,22,(u,v)=>roof(s,mix(-2.645,.552,u),v));
    patch(o,m.carbon,94,5,(u,v)=>{
      const [x,y,z]=roof(s,mix(-2.645,.866,u),0);
      return [x,mix(.054,y,v),z+s*.013*(1-v)];
    });
    patch(o,m.carbon,94,6,(u,v)=>{
      const [x,y,z]=roof(s,mix(-1.922,.64,u),1);
      return [x,mix(.076,y,v),z-s*.023*(1-v)**2];
    });
    // A narrow central keel blends into the front of the survival cell.
    plate(o,m.carbon,[[.735,.073],[1.112,.061],[1.173,.089],[1.18,.216],
      [1.129,.222],[.879,.254],[.732,.246]],.068*s,.097,.008);
    floorInlet(o,m,s,skin,mark);
    floorEdge(o,m,s);
  }
  diffuser(o,m);
}
