import {tau,S,mix,spline,power,material,group,patch,joined,path,plate,rod,oval,box,label,title,gZone} from './studio.js';
import {foil} from './aero.js';

// 1988 low-line chassis. Sections fitted to Honda gallery photographs
// of the McLaren, referenced to the published axle spacing.
// In particular the wheel axles, rather than the cockpit or a modern tub,
// are the datum for locating the nose, the intercoolers and the rear wing.
const cell=spline([
  // X        keel    scuttle   half-width     contour
  [-.513,    .058,     .545,      .268,         .424],
  [-.314,    .054,     .542,      .265,         .412],
  [-.245,    .053,     .527,      .26,          .391],
  [-.105,    .051,     .493,      .251,         .338],
  [.121,     .05,      .473,      .24,          .325],
  [.274,     .05,      .486,      .229,         .295],
  [.359,     .05,      .501,      .222,         .312],
  [.436,     .05,      .508,      .215,         .335],
  [.603,     .049,     .493,      .196,         .355],
  [.818,     .05,      .452,      .174,         .403],
  [1.062,    .052,     .385,      .149,         .506],
  [1.251,    .055,     .324,      .129,         .539],
  [1.524,    .057,     .238,      .111,         .467],
  [1.736,    .059,     .177,      .103,         .463],
  [1.865,    .059,     .148,      .097,         .514],
  [1.928,    .066,     .129,      .092,         .559],
  [1.953,    .076,     .117,      .079,         .604],
  [1.965,    .088,     .105,      .062,         .735],
  [1.967,    .095,     .099,      .049,         .809]
]);
const aperture=spline([[-.245,0],[-.226,.117],[-.179,.179],[-.069,.209],[.118,.207],
  [.212,.2],[.254,.19],[.309,.138],[.346,.072],[.359,0]]);
function surface(x,t,s,d=0){
  const [y,h,w,k]=cell(x),v=power(Math.cos(t),k);
  const r=(w+d)*(1-.118*Math.max(0,-v)**1.33);
  return [x,mix(y-d,h+d,.5+.5*v),s*r*power(Math.sin(t),k)];
}
function rim(x){
  const [,,w,k]=cell(x);
  return Math.asin((aperture(x)[0]/w)**(1/k));
}
function crown(x,z,d=.002){
  const [,,w,k]=cell(x);
  return surface(x,Math.asin(power(Math.max(-.99,Math.min(.99,z/w)),1/k)),1,d);
}
const letters=(text,color='#141314',slant=false)=>label((g,w,h)=>title(g,text,w/2,h/2,w*.92,h*.79,color,slant));

export function cell44(car,m,l){
  const o=group(car,'MP4/4 · tapered lower monocoque');
  for(const s of S){
    for(const [a,b,n] of [[-.513,-.245,32],[-.245,.303,86]]) {
      patch(o,m.orange,n,78,(u,v)=>{
        const x=mix(a,b,u);
        return surface(x,mix(rim(x),Math.PI,v),s);
      });
    }
    // Share the same vertices at the painted return. An overlapping dark
    // patch on this tight radius left white slivers in a grazing view.
    for(const [a,b,n] of [[.303,.359,16],[.359,.394,10]]){
      joined(o,n,u=>[rim(mix(a,b,u)),.499*Math.PI,Math.PI],
        [[m.orange,41],[m.satin,41]],(u,t)=>surface(mix(a,b,u),t,s));
    }
    // Paint the red cowl and the white arrow on adjacent bands of the
    // same shell. Its outer edge runs diagonally down the flank.
    const pi=Math.PI;
    // Red stops on the shoulder of the tub. The exposed carbon below
    // the wishbones is continuous to the first intercooler bulkhead.
    for(const lower of [false,true]){
      const bend=u=>pi*(lower?mix(.499,1,u):.499*u);
      joined(o,41,u=>{
        const a=bend(u);
        const back=.414+.126*Math.sin(a*.5)**2;
        const fore=.874+.342*Math.pow(Math.sin(a),.692);
        return [.394,back,fore,1.3,1.781,1.923,l.tip];
      },[[lower?m.satin:m.orange,14],[lower?m.satin:m.ember,46],
        [m.orange,31],[m.orange,40],[m.orange,19],[m.orange,21]],
        (u,x)=>surface(x,bend(u),s));
    }
    for(const x of [.42,1.217,1.583]){
      path(o,m.satin,Array.from({length:25},(_,i)=>surface(x,i*.102,s,.00037)),.00069);
      oval(o,m.steel,surface(x-.018,.414,s,.0006),[.0033,.0021,.0035]);
    }
    // The nose runs between two inboard front wing roots.
    path(o,m.satin,[[1.362,.065,s*.092],[1.62,.069,s*.098],[1.823,.075,s*.091]],.0032,.63);
    for(const x of [.443,.628,.847])oval(o,m.titanium,surface(x,1.24,s,.001),[.003,.003,.003]);
  }
  oval(o,m.orange,[l.tip-.001,.097,0],[.002,.004,.051]);
  const number=letters(m.number,'#e32111',true);number.name='Nose number';
  patch(o,number,36,24,(u,v)=>crown(mix(1.761,1.548,v),(.5-u)*.177));
  const word=label((g,w,h)=>gZone(g,w*.5,h*.5,w*.85,h*.42,'#101a30'));
  patch(o,word,42,16,(u,v)=>crown(1.439-.174*v,(.5-u)*.21));
  const badge=label((g,w,h)=>{
    g.fillStyle='#b72014';g.beginPath();g.moveTo(0,h);g.lineTo(w/2,0);g.lineTo(w,h);
    g.lineTo(w/2,h*.61);g.fill();
  },256,128);
  patch(o,badge,26,12,(u,v)=>crown(1.87-.064*v,(.5-u)*.075));
}

// Horizontal upper deck with a square intercooler intake and a second
// recessed inlet in the side. The top stays flat until it meets the
// engine blister and has no generic grated vents.
const deck=spline([
  // X    outer    roof    lower     waist
  [-2.004,.252,   .421,     .239,     .239],
  [-1.873,.263,   .428,     .229,     .251],
  [-1.641,.289,   .429,     .196,     .273],
  [-1.474,.368,   .432,     .157,     .346],
  [-1.319,.552,   .436,     .084,     .529],
  [-1.201,.625,   .438,     .069,     .605],
  [-1.032,.671,   .44,      .064,     .658],
  [-.797, .691,   .442,     .061,     .684],
  [-.355, .693,   .442,     .06,      .691],
  [-.066, .691,   .441,     .061,     .691],
  [.112,  .69,    .441,     .061,     .689],
  [.253,  .689,   .439,     .062,     .688],
  [.312,  .683,   .436,     .064,     .684]
]);
function pod(x,t,s,d=0){
  const [w,h,f,b]=deck(x);
  // Terminate the intercooler deck inside the solid side of the tub.
  // The old constant 123 mm return went right through the opening,
  // covering the forearms and the lower quadrant of the round rim.
  const tail=.022+.101*Math.max(0,Math.min(1,(x+1.52)/.22));
  const join=Math.max(0,Math.min(1,(x+.51)/.23));
  const inner=join?mix(tail,cell(x)[2]-.017,join):tail;
  const r=.028,radial=a=>[w-r+r*Math.sin(a),h-r+r*Math.cos(a)];
  const [z,y]=t<1?[mix(inner,w-r,t),h-.001*Math.sin(Math.PI*t)]:
    t<2?radial((t-1)*Math.PI*.5):
    t<=3?[mix(w,b,t-2),mix(h-r,f+.016,t-2)]:
    t<=4?[b-.016+.016*Math.cos((t-3)*Math.PI*.5),f+.016-.016*Math.sin((t-3)*Math.PI*.5)]:
    t<=5?[mix(b-.016,inner,t-4),f]:[inner,mix(f,h,t-5)];
  return [x,y+d*Math.cos(Math.min(3,Math.max(0,t-1))*Math.PI*.5),s*(z+(t>=1&&t<4?d:0))];
}

export function deck44(car,m,l){
  const o=group(car,'MP4/4 · intercooler boxes');
  const crest=label((g,w,h)=>gZone(g,w*.5,h*.5,w*.89,h*.78,'#101113'));
  for(const s of S){
    const p=(x,t,d=0)=>pod(x,t,s,d);
    const bands=[[0,1,42],[1,2,18],[2,3,32],[3,4,12],[4,5,18],[5,6,18]];
    for(const [t0,t1,n] of bands){
      const face=(u,x)=>p(x,mix(t0,t1,u));
      joined(o,n,u=>{
        const t=mix(t0,t1,u);
        const edge=-1.367+.299*Math.min(t,1)+.066*Math.max(0,Math.min(1,t-1))
          +.247*Math.max(0,Math.min(1,t-2));
        return [-2.004,-1.432,edge,-.417,-.23];
      },[[t0>=2?m.carbon:m.ember,38],[m.ember,35],[m.orange,41],[m.orange,14]],face);
      if(t0!==2)patch(o,m.orange,n,24,(u,v)=>face(u,mix(-.23,.111,v)));
      patch(o,m.orange,n,15,(u,v)=>face(u,mix(.111,.312,v)));
    }
    const mouth=(v,u)=>{
      // Quarter-round returns at the top corners of a rectangular inlet.
      const t=tau*v,k=.245,z=power(Math.sin(t),k),y=power(Math.cos(t),k);
      return [.312-u,.227+y*(.148-.014*u),s*(.413+(.172-.027*u)*z)];
    };
    patch(o,m.dark,24,84,(u,v)=>mouth(v,.236*u),true);
    patch(o,m.hole,4,84,(u,v)=>{
      const [x,y,z]=mouth(v,.236);
      return [x-.018*u,mix(y,.235,u),mix(z,.413*s,u)];
    },true);
    // The outer perimeter is the exact final deck section. Matching
    // just its bounding box left open corners behind the rolled rim.
    patch(o,m.orange,10,144,(u,v)=>{
      const [x,y,z]=mouth(v,0);
      const t=8*v,part=Math.min(7,Math.floor(t)),corners=[.5,1,2.5,4,4.5,5,5.5,6,6.5];
      const outer=p(.312,mix(corners[part],corners[part+1],t-part)%6);
      return [x+Math.sin(Math.PI*u)*.0047,mix(y,outer[1],u),mix(z,outer[2],u)];
    },true);
    // The aft wall scoops in. Behind the forward jamb the throat turns
    // into the intercooler instead of ending in a painted rectangle.
    const slot=(u,v,depth=0)=>{
      const [x,y,z]=p(mix(-.23,.111,u),3-v);
      return [x,y,z-s*depth];
    };
    const depth=u=>.035*u*u*(1.5-.5*u);
    patch(o,m.orange,24,32,(u,v)=>slot(u*.29,v,depth(u)));
    patch(o,m.hole,13,32,(u,v)=>slot(.29+u*.71,v,.035+.09*u));
    patch(o,m.orange,14,32,(u,v)=>slot(.74+u*.26,v));
    patch(o,m.satin,6,32,(u,v)=>slot(.74,v,.09*u));
    patch(o,m.dark,16,32,(u,v)=>slot(.74+.26*u,v,.09));
    for(const v of [0,1]){
      patch(o,m.orange,24,5,(u,q)=>slot(u*.29,v,q*depth(u)));
      patch(o,m.dark,16,6,(u,q)=>slot(.29+u*.71,v,q*(.035+.09*u)));
    }
    // Leave the core behind the lip. It must be visible from the
    // rear three-quarter angle, including in the driving mesh.
    const rows=o.userData.driving?8:25;
    for(let j=0;j<rows;j++){
      const v=.024+.95*j/(rows-1);
      patch(o,m.satin,8,2,(u,t)=>slot(.298+.44*u,v+.006*t,.034+.056*u));
    }
    patch(o,crest,42,18,(u,v)=>p(-.509+s*(u-.5)*.493,mix(2.762,2.223,v),.0023));
    path(o,m.dark,Array.from({length:22},(_,i)=>p(.134,2.029+.96*i/21,.0011)),.00087);
    if(!o.userData.driving){
      for(let j=0;j<8;j++)oval(o,m.titanium,p(-.978+j*.162,.94,.0014),[.003,.0016,.003]);
    }
  }
}

// The oval hoop is an exposed tube rising from a narrow headrest. The
// longer, lower engine blister flows into the flat top on either side.
const blister=spline([
  // x        high   neck    blend point   blend radius
  [-1.881,  .429,    .057,    .161,          .06],
  [-1.536,  .478,    .116,    .257,          .06],
  [-1.217,  .57,     .147,    .298,          .086],
  [-.978,   .623,     .126,    .306,          .124],
  [-.765,   .669,    .096,    .311,          .134],
  [-.584,   .691,    .091,    .296,          .122],
  [-.472,   .696,    .094,    .281,          .118],
  [-.345,   .697,    .103,    .253,          .101],
  [-.301,   .691,    .097,    .246,          .098],
  [-.274,   .667,    .074,    .236,          .088],
  [-.255,   .609,    .061,    .219,          .064]
]);
function blisterPoint(x,t,s,d=0){
  const [h,r,b,k]=blister(x),bottom=deck(x)[1]-.003;
  const [w,y]=spline([[0,0,h],[1,r*.675,h-.009],[2,r,mix(h,bottom,.182)],
    [3,r+k*.413,mix(h,bottom,.656)],[4,mix(b,r,.28),mix(h,bottom,.924)],[5,b,bottom]])(t);
  return [x,y+d*Math.cos((t-1.86)*.694),s*(w+d*Math.sin(t*.566))];
}
export function engine44(car,m){
  const o=group(car,'MP4/4 · low cover and roll-over bar');
  const mark=label((g,w,h)=>gZone(g,w*.5,h*.5,w*.91,h*.82,'#101a30'));
  const type=letters('V 6   /   T U R B O','#16181c');
  for(const s of S){
    // Both colour boundaries continue into the deck at the same X.
    joined(o,59,u=>[-1.881,-1.378+.114*u,-1.043,-.587,-.301,-.255],
      [[m.ember,35],[m.orange,31],[m.orange,46],[m.orange,28],[m.orange,16]],
      (u,x)=>blisterPoint(x,5*u,s));
    patch(o,mark,46,23,(u,v)=>blisterPoint(-.726+s*(u-.5)*.634,mix(2.948,1.528,v),s,.0031));
    patch(o,type,43,13,(u,v)=>blisterPoint(-.859+s*(u-.5)*.46,mix(4.544,3.334,v),s,.0042));
    patch(o,m.orange,15,52,(u,v)=>{
      const p=blisterPoint(-.255,5*v,s);
      return [p[0]+.009*Math.sin(Math.PI*u),mix(p[1],.481,u),p[2]*(1-u)];
    });
    const duct=(u,v)=>{
      const t=tau*v;
      return [-.236-.008*u,.585+.047*power(Math.cos(t),.57)*u,s*.052+.012*power(Math.sin(t),.604)*u];
    };
    patch(o,m.hole,3,40,duct,true);
    path(o,m.satin,Array.from({length:21},(_,i)=>duct(1,i/20)),.0016);
    // Sheet at the bottom of the hoop, with two small air slots below.
    rod(o,m.titanium,[-.352,.671,.089*s],[-.356,.699,.088*s],.0174,.0164,24);
    rod(o,m.satin,[-.356,.7,s*.087],[-.533,.655,s*.078],.0056);
  }
  path(o,m.orange,[[-.351,.665,-.088],[-.363,.745,-.081],[-.381,.829,-.062],[-.386,.853,-.04],
    [-.388,.867,0],[-.386,.853,.04],[-.381,.829,.062],[-.363,.745,.081],[-.351,.665,.088]],.0137,1,20);
  for(const s of S)rod(o,m.black,[-.375,.827,.019*s],[-.365,.697,.019*s],.0026);
  box(o,m.satin,[-.321,.697,0],[.059,.006,.058]);
  for(const s of S)oval(o,m.steel,[-.307,.7,.019*s],[.004,.002,.004]);
}

export function cockpit44(car,m,l){
  const o=group(car,'MP4/4 · open cockpit');
  o.position.y=-l.drop;
  const pads=group(o,'Outer headrest pads');
  const p=(x,s)=>{const a=surface(x,rim(x),s);a[1]+=l.drop;return a;};
  for(const s of S){
    const edge=u=>p(mix(-.245,.359,u),s);
    patch(o,m.dark,84,16,(u,v)=>{
      const [x,h,z]=edge(u);return [x,mix(h,.24,v),z*(1-.114*v)];
    });
    path(o,m.black,Array.from({length:56},(_,i)=>edge(i/55)),.0062,.814);
    path(pads,m.dark,[[-.212,.64,s*.115],[-.229,.652,s*.08],[-.238,.66,0]],.0165,.791);
    path(o,m.satin,[[-.176,.579,s*.081],[-.119,.449,s*.077],[-.012,.319,s*.032]],.022,.53);
    box(o,m.titanium,[-.118,.438,s*.074],[.018,.041,.036]).rotation.z=.32;
    const mount=p(.277,s);
    path(o,m.satin,[[mount[0],mount[1]-.022,s*.216],[.295,.63,s*.269],[.3,.682,s*.277]],.0057,.867);
    const mirror=group(o,'Mirror with lower aero slat');
    mirror.position.set(.298,.695,s*.28);
    mirror.rotation.y=.139*s;
    mirror.scale.set(.76,.935,.41);
    box(mirror,m.ember,[0,0,0],[.064,.049,.193]);
    oval(mirror,m.ember,[.018,0,0],[.036,.027,.105]);
    for(const z of S)rod(mirror,m.ember,[-.026,0,z*.091],[.016,0,z*.091],.024,.025,24);
    box(mirror,m.dark,[-.034,.001,0],[.008,.043,.196]);
    box(mirror,m.titanium,[-.039,.003,0],[.003,.035,.191]);
  }
  oval(o,m.hole,[.04,.242,0],[.285,.079,.189]);
  box(pads,m.dark,[-.203,.551,0],[.026,.244,.208]).rotation.z=.128;
  // Vacuum-formed tinted windscreen. Follow the scuttle at the bottom,
  // taper at each side and slope backward toward the driver's face.
  const screen=material(0x252b32,.195,.35,{transparent:true,opacity:.639,depthWrite:false});
  const glass=(u,v)=>{
    const t=u*2-1,k=1-t*t;
    const x=.192+.274*k;
    const [,y,z]=crown(x,t*.186);
    return [x-.109*k*v,y+l.drop+(.089*k+.013*Math.sqrt(k))*v,z*(1-.089*v)];
  };
  patch(o,screen,86,15,glass);
  for(const v of [0,1])path(o,v?m.titanium:m.dark,Array.from({length:31},(_,i)=>glass(i/30,v)),v?.0014:.0031);
  for(let i=0;i<7;i++)oval(o,m.steel,glass(.09+.138*i,.048),[.0029,.0021,.0028]);
  // Instrument pack and tachometer stay fixed when the wheel turns.
  box(o,m.dark,[.344,.634,0],[.06,.131,.268]);
  box(o,m.satin,[.319,.65,0],[.014,.094,.235]);
  box(o,m.hole,[.311,.649,0],[.007,.083,.222]);
  box(o,material(0x8e8267,.43,.19),[.306,.651,0],[.004,.04,.146]);
  const arc=(u,v)=>[.307,.69+.01*Math.cos(Math.PI*(u-.5))+.011*v,.242*(u-.5)];
  patch(o,m.hole,38,5,arc);
  for(let i=0;i<=36;i++){
    const [x,y,z]=arc(i/36,.15);
    rod(o,m.pearl,[x-.001,y,z],[x-.001,y+(i%6?.004:.008),z],.00059);
  }
  const c=group(o,'Display and controls');
  c.position.set(.21,.6,0);c.rotation.z=-.247;
  c.userData.gripInset=.007;
  rod(c,m.satin,[.01,0,0],[.243,-.072,0],.018);
  rod(c,m.titanium,[-.009,0,0],[.021,0,0],.026,.036,32);
  plate(c,m.satin,[[.133,.021],[-.133,.021],[-.133,-.023],[-.058,-.023],
    [-.036,-.037],[-.021,-.075],[-.016,-.143],[.016,-.143],[.021,-.075],[.036,-.037],
    [.058,-.023],[.133,-.023]],0,.012,.002).geometry.rotateY(-Math.PI/2);
  const blue=material(0x199ca9,.27,.18);
  for(const s of S){
    rod(c,m.dark,[0,0,s*.076],[0,0,s*.143],.022,.018,26);
    rod(c,m.titanium,[-.008,0,s*.057],[-.012,0,s*.057],.008,.008);
    rod(c,s>0?m.ember:blue,[-.012,0,s*.057],[-.016,0,s*.057],.007,.006);
    rod(c,m.steel,[-.008,.007,s*.026],[-.011,.007,s*.026],.004,.0035,12);
  }
  rod(c,m.steel,[-.008,-.034,0],[-.011,-.034,0],.004,.0035,12);
  rod(c,m.dark,[.001,-.082,0],[.001,-.14,0],.018,.017,24);
  path(c,m.dark,Array.from({length:53},(_,i)=>[0,.143*Math.sin(i*tau/52),.143*Math.cos(i*tau/52)]),.0147,1,16);
  if(!o.userData.driving){
    for(let j=0;j<96;j++){
      const p=t=>[-.01,.132*Math.sin(t*tau/96),.132*Math.cos(t*tau/96)];
      rod(c,m.titanium,p(j),p(j+.618),.00051,.00051,6);
    }
  }
  // Exposed right-hand gate and left-hand anti-roll adjustment.
  box(o,m.satin,[.114,.425,.178],[.179,.019,.064]);
  box(o,m.hole,[.112,.436,.179],[.072,.003,.029]);
  rod(o,m.steel,[.128,.437,.179],[.107,.528,.176],.0061,.0049);
  oval(o,m.titanium,[.107,.532,.176],[.012,.02,.012]);
  rod(o,m.steel,[.081,.402,-.172],[.112,.514,-.179],.0042,.0031);
  oval(o,m.dark,[.112,.514,-.179],[.012,.014,.012]);
}

// The 1988 car sits on a flat floor, terminating in a short, narrow tray
// under the transaxle. No front floor fences or full-width modern diffuser.
export function floor44(car,m,l){
  const o=group(car,'MP4/4 · flat bottom and transaxle');
  const half=[[1.116,.117],[.51,.175],[.314,.257],[.298,.679],[.242,.695],
    [-.864,.699],[-1.081,.684],[-1.294,.611],[-1.42,.528],
    [-1.504,.399],[-1.644,.284],[-2.338,.267]];
  plate(o,m.black,[...half,...half.slice().reverse().map(([x,z])=>[x,-z])],.047,.019,.003,true);
  for(const s of S){
    path(o,m.dark,half.slice(3).map(([x,z])=>[x,.055,s*z]),.0042);
    plate(o,m.carbon,[[-1.235,.053],[-1.455,.142],[-1.887,.168],[-2.285,.059],[-2.285,.043]],
      s*.263,.008,.0017);
    // The floor widens beneath the rear of the sidepods. Two short
    // ramps end in the shadow of the brake ducts and exhaust outlets.
    const ramp=(u,v)=>[mix(-1.144,-1.722,v),.057+.116*v*v+.011*u,
      s*mix(.262,.589-.086*v,u)];
    patch(o,m.carbon,22,33,ramp);
    patch(o,m.dark,22,33,(u,v)=>{
      const [x,y,z]=ramp(u,v);return [x,y-.009,z];
    });
    for(const u of [0,.97]){
      patch(o,m.satin,24,6,(v,k)=>{
        const [x,y,z]=ramp(u,v);return [x,mix(.052,y,k),z];
      });
    }
    // Slot for the rear links to exit the body and two thin black stays.
    box(o,m.hole,[-1.864,.297,s*.249],[.269,.114,.018]);
    for(const [x,h] of [[-1.694,.39],[-1.815,.235]]){
      rod(o,m.titanium,[x,h,s*.164],[l.rear,h,s*.636],.0079);
      rod(o,m.dark,[x,h,s*.439],[l.rear,h,s*.503],.011);
    }
    rod(o,m.dark,[-1.461,.19,s*.219],[-1.885,.213,s*.215],.037,.032,24);
    rod(o,m.titanium,[-1.884,.213,s*.215],[-1.971,.217,s*.212],.032,.034,24);
    rod(o,m.hole,[-1.97,.217,s*.212],[-1.976,.217,s*.212],.031,.031,24);
  }
  rod(o,m.satin,[-1.208,.222,0],[-2.062,.214,0],.186,.102,12);
  box(o,m.satin,[-2.039,.221,0],[.178,.223,.139]);
  // Open rear carrier. A finned heat exchanger and a central lamp are
  // mounted above the ribbed case. Stays attach to the casting rather
  // than continuing through the exhaust outlets.
  const cast=material(0x5c5853,.44,.68);
  rod(o,cast,[-2.059,.221,0],[-2.172,.213,0],.103,.075,12);
  box(o,cast,[-2.145,.161,0],[.066,.118,.122]);
  box(o,m.hole,[-2.031,.352,0],[.055,.122,.291]);
  const braces=group(o,'MP4/4 · transaxle braces and cooler');
  for(const s of S){
    box(braces,m.satin,[-2.065,.354,s*.115],[.056,.104,.078]);
    box(braces,m.titanium,[-2.066,.355,s*.151],[.057,.112,.007]);
    for(let j=0;j<11;j++)
      box(braces,j%3?m.steel:m.titanium,[-2.097,.31+j*.0086,s*.114],[.006,.0023,.077]);
    for(let j=0;j<4;j++){
      const h=.126+j*.031;
      rod(braces,m.titanium,[-2.115,h,s*.065],[-2.194,h,s*.049],.0048,.0067,10);
      rod(braces,m.steel,[-2.194,h,s*.049],[-2.204,h,s*.049],.0057,.0057,6);
    }
    // Gearbox rear casing ribs, split-line and bosses.
    rod(braces,cast,[-2.176,.118,s*.06],[-2.181,.274,s*.052],.006,.007);
    rod(braces,m.titanium,[-2.123,.23,s*.086],[-2.13,.329,s*.205],.013,.017);
    rod(braces,m.steel,[-2.13,.329,s*.205],[-2.149,.329,s*.205],.016,.016,8);
    path(braces,m.dark,[[-2.077,.362,s*.136],[-2.146,.355,s*.101],[-2.198,.171,s*.091],
      [-2.245,.098,s*.071],[-2.284,.07,s*.009]],.0102,1,10);
    rod(braces,m.satin,[-2.048,.304,s*.072],[-2.243,.092,s*.033],.009,.012);
    const link=[-2.234,.114,s*.051];
    rod(braces,m.titanium,[-2.059,.318,s*.082],link,.0051,.0064);
    rod(braces,m.black,link,[-2.28,.054,s*.046],.009,.011);
    plate(braces,m.black,[[-1.752,.12],[-2.311,.104],[-2.318,.031],[-2.067,.038]],.297*s,.005,.001);
    box(braces,m.black,[-2.11,.058,.289*s],[.318,.011,.074]);
  }
  rod(o,m.ember,[-2.032,.365,0],[-2.154,.365,0],.041,.038,36);
  rod(o,m.dark,[-2.147,.365,0],[-2.163,.365,0],.037,.039,36);
  oval(o,m.lamp,[-2.163,.365,0],[.015,.031,.031]);
  for(const s of S)rod(o,m.black,[-2.08,.334,s*.039],[-2.201,.783,s*.026],.004,.005);
  if(!o.userData.driving){
    for(let j=-3;j<4;j++)rod(o,m.titanium,[-2.178,.126,j*.012],[-2.183,.234,j*.012],.0024);
    for(let i=0;i<10;i++){
      const y=Math.sin(i*tau/10)*.068,z=Math.cos(i*tau/10)*.066;
      rod(o,m.steel,[-2.17,.213+y,z],[-2.184,.213+y,z],.0044,.004,6);
    }
  }
}
export function wings44(car,m,l){
  const f=group(car,'MP4/4 · short flat front wing');
  const width=l.span-.004;
  const word=label((g,w,h)=>gZone(g,w*.5,h*.5,w*.91,h*.74,'#101a30'));
  for(const s of S){
    const edge=(u,v)=>[1.924-.032*u-.308*v,.092+.023*v*v+.001*u,s*(.076+u*(width-.076))];
    const plane=foil(f,m.orange,edge,.0214,72);
    const flap=foil(f,m.orange,(u,v)=>[1.656-.036*u-.162*v,.129+.058*v+.022*v*v,s*mix(.114,width,u)],.0094,65);
    patch(f,m.satin,52,3,(u,v)=>plane(u,.963+.037*v,1,.00086));
    patch(f,word,36,11,(u,v)=>flap(.472+s*(.5-u)*.617,.119+.749*v,1,.0011));
    // Thin swept endplates rising sharply towards the wheel. Their inner
    // surfaces are bare composite and the outer faces carry the stencil.
    const edgePlate=[[1.911,.043],[1.934,.071],[1.929,.098],[1.895,.121],
      [1.767,.203],[1.664,.316],[1.52,.461],[1.489,.476],[1.468,.466],
      [1.49,.326],[1.496,.145],[1.483,.048]];
    plate(f,m.orange,edgePlate,s*l.span,.006,.0017);
    plate(f,m.black,edgePlate,s*(l.span-.0047),.0019,.00065);
    patch(f,letters('VECTOR','#131416',true),25,7,(u,v)=>[1.69+s*(u-.5)*.293,.071+.064*v,s*(l.span+.006)]);
    for(const [x,y] of [[1.591,.147],[1.51,.188],[1.818,.095]]){
      rod(f,m.satin,[x,y,s*l.span],[x,y,s*(l.span+.005)],.0037,.0034,12);
    }
    plate(f,m.titanium,[[1.944,s*(l.span+.007)],[1.938,s*(l.span+.027)],
      [1.531,s*(l.span+.03)],[1.472,s*(l.span+.013)],[1.472,s*(l.span-.008)],
      [1.932,s*(l.span-.007)]],.045,.004,.001,true);
    path(f,m.dark,[[1.936,.053,s*l.span],[1.73,.046,s*l.span],[1.485,.048,s*l.span]],.0038);
  }
  const r=group(car,'MP4/4 · transaxle mounted rear wing');
  const x=l.rearEdge,w=l.tailSpan;
  const brand=label((g,width,height)=>{
    gZone(g,width*.5,height*.5,width*.56,height*.71,'#101a30',true);
    g.fillStyle='#ed3315';
    for(const centre of [.114,.886]){
      const at=width*centre;
      g.beginPath();g.moveTo(at-.081*width,.098*height);g.lineTo(at+.081*width,.098*height);
      g.lineTo(at+.081*width,.88*height);g.lineTo(at,.51*height);
      g.lineTo(at-.081*width,.88*height);g.fill();
    }
  });
  brand.name='Rear identity';
  const serial=letters(m.number,'#fbfaf6');serial.name='Endplate number';
  const top=foil(r,m.ember,(u,t)=>[x+.451-.343*t,.775+.027*t+.047*t*t,
    (2*u-1)*(w-.004)],.025,84);
  const flap=foil(r,m.orange,(u,t)=>[x+.153-.15*t,.845+.085*t,
    (2*u-1)*(w-.004)],.009,78);
  patch(r,m.black,60,3,(u,v)=>top(u,.955+.045*v,1,.0007));
  patch(r,brand,76,16,(u,v)=>flap(.975-.95*u,.033+.942*v,1,.0018));
  patch(r,m.ember,76,4,(u,v)=>flap(u,.917+.083*v,-1,.0009));
  patch(r,brand,76,18,(u,v)=>flap(.025+.95*u,.046+.811*v,-1,.0019));
  for(const s of S){
    const outline=[[x,.938],[x+.44,.938],[x+.469,.929],[x+.481,.904],
      [x+.481,.463],[x+.449,.431],[x+.358,.404],[x+.327,.391],
      [x+.318,.375],[x+.283,.376],[x+.264,.378],[x+.23,.379],[x+.026,.382]];
    plate(r,m.ember,outline,s*w,.007,.0019);
    plate(r,m.black,outline,s*(w-.005),.002,.00074);
    patch(r,serial,23,18,(u,v)=>[x+.117+s*(u-.5)*.172,.564+.19*v,s*(w+.0058)]);
    plate(r,m.satin,[[-2.016,.396],[x+.236,.817],[x+.349,.805],[-1.928,.399]],s*.034,.01,.002);
    foil(r,m.carbon,(u,v)=>[x+.491-.237*v,.334+.056*v*v,s*mix(.205,w,u)],.008,32);
    for(const [u,v] of [[.023,.966],[.96,.793],[.234,.718],[.886,.623],[.336,.278]])
      rod(r,m.titanium,[x+.441*u,.37+.556*v,s*w],[x+.441*u,.37+.556*v,s*(w+.006)],.0035,.0033,8);
  }
}
