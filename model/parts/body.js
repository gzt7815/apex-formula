import {tau,mix,S,power,spline,group,plate,patch,path,box,rod,oval,label,apex,title} from './studio.js';

const tub=spline([
  // x, lower skin, upper skin, half breadth
  [-2.341,.197,.444,.064],[-2.02,.158,.489,.138],[-1.41,.102,.523,.219],
  [-.805,.079,.589,.304],[-.319,.084,.666,.341],[-.054,.079,.624,.334],
  [.317,.078,.596,.297],[.563,.08,.613,.272],[.841,.094,.59,.234],
  [1.237,.181,.552,.192],[1.618,.246,.513,.159],[1.935,.234,.452,.138],
  [2.335,.157,.326,.112],[2.565,.135,.237,.101],[2.617,.139,.216,.084],
  [2.652,.161,.193,.049],[2.658,.174,.18,.012]
]);
const gap=spline([[-.356,0],[-.32,.143],[-.224,.216],[.103,.213],[.329,.182],
  [.486,.132],[.544,.073],[.558,0]]);
function skin(x,a,extra=0) {
  const [low,high,w]=tub(x);
  return [x,(low+high)/2+(.5*(high-low)+extra)*power(Math.cos(a),.58),
    (w+extra)*power(Math.sin(a),.62)];
}
function rim(x) {return Math.asin((gap(x)[0]/tub(x)[2])**(1/.62));}
function top(x,z,height) {
  return skin(x,Math.asin(power(z/tub(x)[2],1/.62)),height);
}

export function monocoque(car,m) {
  const frame=group(car,'Survival cell & sculpted nose');
  for(const [a,b,n,mat] of [[-2.341,-.356,79,m.carbon],[-.356,.558,74,m.orange],
    [.558,2.565,95,m.orange],[2.565,2.658,24,m.orange]]) {
    patch(frame,mat,n,64,(u,v)=>{
      const x=mix(a,b,u), edge=rim(x);
      return skin(x,mix(edge,tau-edge,v));
    },mat===m.carbon||a>.55);
  }
  oval(frame,m.orange,[2.655,.177,0],[.004,.004,.016]);
  oval(frame,m.satin,[-2.339,.319,0],[.01,.124,.064]);

  // Deep black lower section with an ascending white keyline.
  const sideLogo=label((g,w,h)=>apex(g,w/2,h/2,w*.95,h*.88,'#14171b'));
  const sub=label((g,w,h)=>title(g,'P U L S E',w/2,h/2,w*.96,h*.86,'#f9fbfe'));
  for(const s of S) {
    const edge=x=>.931+.392*Math.cos((x-1.25)*1.982)+.208*(1-x/2.629);
    patch(frame,m.carbon,96,24,(u,v)=>{
      const x=mix(-.348,2.618,u);
      return skin(x,s*mix(edge(x),Math.PI,v),.0012);
    });
    patch(frame,m.pearl,91,3,(u,v)=>{
      const x=mix(.53,2.602,u);
      return skin(x,s*(edge(x)-(.077+.054*v)*Math.sin(u*2.98)),.002);
    });
    patch(frame,sideLogo,28,8,(u,v)=>{
      const x=1.093+s*(u-.5)*.374;
      return skin(x,s*mix(1.404,.887,v),.003);
    });
    patch(frame,sub,25,5,(u,v)=>{
      const x=1.909+s*(u-.5)*.279;
      return skin(x,s*mix(1.908,1.434,v),.0039);
    });
    path(frame,m.satin,Array.from({length:21},(_,i)=>skin(1.249,s*(i/20*2.02))),.0016);
    path(frame,m.black,Array.from({length:21},(_,i)=>skin(2.246,s*(i/20*2.29))),.0013);
  }

  const no=label((g,w,h)=>{
    title(g,'27',w*.515,h*.515,w*.825,h*.852,'#fffdfa');
    title(g,'27',w*.48,h*.46,w*.825,h*.849,'#13181d');
  },512,640);
  patch(frame,no,18,28,(u,v)=>top(2.053-.321*v,(.5-u)*.202,.0028));
  const word=label((g,w,h)=>apex(g,w/2,h/2,w*.93,h*.86,'#14171c'));
  patch(frame,word,16,8,(u,v)=>top(2.395-v*.093,(.5-u)*.154,.002));
  const shield=label((g,w,h)=>{
    g.fillStyle='#17191c';g.beginPath();g.moveTo(15,18);g.lineTo(w-15,18);
    g.lineTo(w-15,h*.61);g.lineTo(w*.5,h*.94);g.lineTo(15,h*.61);g.fill();
    g.fillStyle='#fc6421';g.beginPath();g.moveTo(w*.5,h*.16);g.lineTo(w*.8,h*.59);
    g.lineTo(w*.51,h*.42);g.lineTo(w*.19,h*.59);g.fill();
  },256,256);
  patch(frame,shield,12,12,(u,v)=>top(1.611-v*.153,(.5-u)*.14,.0035));
  const crest=label((g,w,h)=>{
    title(g,'N O V A',w/2,h*.36,w*.92,h*.43,'#101418');
    title(g,'E N E R G Y',w/2,h*.805,w*.78,h*.229,'#101418',false);
  });
  patch(frame,crest,16,18,(u,v)=>top(1.207-.189*v,(.5-u)*.255,.003));
  // S-duct exit, pitot stalk and quick-release fasteners.
  oval(frame,m.hole,[.878,.587,0],[.049,.006,.11]);
  path(frame,m.orange,[[.915,.562,-.128],[.925,.597,0],[.915,.562,.128]],.012,.64);
  rod(frame,m.titanium,[.753,.59,0],[.788,.711,0],.007,.0035);
  rod(frame,m.steel,[.761,.71,0],[.841,.71,0],.004);
  for (const x of [1.203,1.327,2.192,2.295]) for(const s of S)
    oval(frame,m.titanium,skin(x,s*.273,.0015),[.005,.0017,.005]);
}

export function cockpit(car,m) {
  const o=group(car,'Cockpit, controls & safety structure');
  for(const s of S) {
    const edge=x=>skin(x,s*rim(x));
    patch(o,m.dark,72,4,(u,v)=>{
      const p=edge(mix(-.356,.558,u)); p[1]=mix(.169,p[1]+.001,v);return p;
    });
    const rimPts=Array.from({length:39},(_,i)=>edge(mix(-.356,.558,i/38)));
    path(o,m.carbon,rimPts,.017,.8);
    path(o,m.satin,[[.09,.584,s*.205],[-.155,.618,s*.21],[-.275,.687,s*.187],
      [-.348,.717,s*.103],[-.357,.718,0]],.045);
    // Harnesses and moulded bucket seat.
    path(o,m.ember,[[-.239,.616,s*.089],[-.184,.453,s*.082],[-.071,.291,s*.042]],.022,.6);
    box(o,m.steel,[-.141,.412,s*.072],[.021,.058,.041]).rotation.z=.312;
    oval(o,m.satin,[-.017,.337,s*.157],[.153,.151,.052]);
  }
  oval(o,m.hole,[.063,.196,0],[.479,.064,.261]);
  box(o,m.dark,[-.221,.477,0],[.061,.372,.267]).rotation.z=.381;
  oval(o,m.dark,[-.295,.69,0],[.056,.114,.113]);

  // D-shaped removable wheel, shift lights and colour-coded rotary selectors.
  const controls=group(o,'Steering wheel');
  controls.position.set(.28,.551,0); controls.rotation.z=-.221;
  rod(controls,m.satin,[.013,0,0],[.204,-.068,0],.024);
  box(controls,m.carbon,[0,0,0],[.034,.148,.224]);
  box(controls,m.hole,[-.02,.018,0],[.012,.077,.129]);
  box(controls,m.satin,[-.027,.018,0],[.004,.066,.116]);
  for(const s of S) {
    path(controls,m.dark,[[0,.061,s*.089],[0,.058,s*.129],[0,0,s*.144],
      [0,-.066,s*.133],[0,-.063,s*.091]],.017);
    box(controls,m.titanium,[.037,-.018,.098*s],[.008,.124,.051]);
    for(let i=0;i<3;i++) rod(controls,[m.orange,m.pearl,m.ember][i],
      [-.022,.046-.029*i,s*.09],[-.031,.046-.029*i,s*.09],.009);
  }
  for(let i=-1;i<=1;i++) rod(controls,[m.ember,m.satin,m.orange][i+1],
    [-.019,-.048,i*.05],[-.04,-.048,i*.05],.016);
  for(let i=0;i<13;i++) oval(controls,i<5?m.steel:m.ember,[-.019,.065,(i-6)*.011],[.003,.003,.004]);

  // A continuous U-shaped titanium halo with a flattened central pillar.
  for(const s of S) {
    const rail=[[-.264,.631,s*.271],[-.198,.749,s*.264],[.019,.792,s*.245],
      [.24,.803,s*.202],[.386,.809,s*.135],[.451,.81,s*.062],[.46,.81,0]];
    path(o,m.black,rail,.027);
    path(o,m.orange,rail.map(([x,y,z])=>[x,y+.015,z+s*.013]),.009);
    oval(o,m.carbon,[-.26,.636,s*.271],[.086,.046,.047]);
    const logo=label((g,w,h)=>apex(g,w/2,h/2,w*.98,h*.84,'#ffffff'));
    patch(o,logo,12,4,(u,v)=>{
      const x=.144+s*(u-.5)*.122;
      return [x,.769+.023*v+(x-.084)*.052,s*(.272-(x-.028)*.186)];
    });
    path(o,m.carbon,[[.438,.521,s*.196],[.427,.622,s*.345],[.421,.651,s*.514]],.015);
    path(o,m.orange,[[.407,.508,s*.619],[.425,.665,s*.61],[.4,.678,s*.539]],.012);
    oval(o,m.orange,[.419,.669,s*.533],[.052,.034,.116]);
    oval(o,m.satin,[.386,.667,s*.535],[.021,.031,.108]);
    oval(o,m.steel,[.37,.668,s*.535],[.009,.025,.092]);
    path(o,m.black,[[.454,.665,s*.428],[.443,.706,s*.538],[.424,.701,s*.65]],.009,.67);
  }
  path(o,m.carbon,[[.534,.597,0],[.492,.703,0],[.461,.803,0]],.019);
  path(o,m.orange,[[.551,.6,0],[.507,.709,0],[.477,.81,0]],.006);
  oval(o,m.satin,[.529,.611,0],[.065,.023,.048]);
}

// Radiator bodywork. Cross-sections flare outward at the shoulder and
// recede sharply underneath, with a descending coke-bottle tail.
const pod=spline([
  // x, breadth centre, shoulder height, keel height, radius, undercut
  [-1.648,.158,.276,.154,.031,.016],[-1.48,.22,.286,.134,.111,.036],
  [-1.26,.294,.319,.117,.168,.061],[-1.087,.367,.395,.123,.218,.089],
  [-.831,.451,.515,.155,.258,.101],[-.527,.495,.581,.197,.289,.115],
  [-.189,.515,.605,.248,.291,.122],[.113,.522,.592,.312,.274,.088],
  [.336,.509,.571,.381,.239,.042],[.455,.502,.55,.418,.218,.012],
]);
function surface(s,x,a,e=0) {
  const [z,top,bottom,w,d]=pod(x),k=power(Math.cos(a),.65), l=power(Math.sin(a),.72);
  const inset=d*Math.max(0,-k)**1.34;
  const valley=.027*Math.sin((x+1.648)/2.103*Math.PI)*Math.max(0,k)**2*Math.exp(-((l/.49)**2));
  return [x,(top+bottom)/2+((top-bottom)/2+e)*k-valley,s*(z+(w+e)*l-inset)];
}

export function sidepods(car,m) {
  const o=group(car,'Undercut radiator ducts');
  const word=label((g,w,h)=>apex(g,w/2,h/2,w*.954,h*.888,'#101318'));
  const inmark=label((g,w,h)=>title(g,'V O L T A',w/2,h/2,w*.91,h*.811,'#12171c'));

  for(const s of S) {
    patch(o,m.orange,112,80,(u,v)=>surface(s,mix(-1.648,.455,u),tau*v),true);
    // Wrap the livery around the undercut. A narrow white flash separates
    // the gloss paint and exposed carbon.
    const stripe=x=>1.64+.677*Math.tanh((x+.949)*3.94)-.162*Math.sin((x+.4)*4.1);
    patch(o,m.carbon,106,32,(u,v)=>{
      const x=mix(-1.642,.449,u);return surface(s,x,mix(stripe(x),4.64,v),.0021);
    });
    patch(o,m.pearl,103,6,(u,v)=>{
      const x=mix(-1.543,.413,u);
      return surface(s,x,stripe(x)-.032-(1-v)*.149*Math.sin(u*Math.PI),.0035);
    });
    patch(o,m.black,83,12,(u,v)=>{
      const x=mix(-1.456,.376,u);
      return surface(s,x,-.066-.405*u+v*(.026+.327*Math.sin(u*Math.PI)),.0022);
    });
    patch(o,word,64,12,(u,v)=>{
      const x=-.289+s*(u-.5)*.827;
      return surface(s,x,mix(1.923,.939,v),.0034);
    });
    patch(o,inmark,32,10,(u,v)=>{
      const x=-.256+.374*(u-.5)*s;
      return surface(s,x,mix(.805,.453,v),.0038);
    });
    // Recessed black inlet, leading lip and vertical flow divider.
    const mouth=(v,k=1)=>{
      const [,y,z]=surface(s,.455,tau*v);
      return [.478+.022*(y-.484)/.07,.484+(y-.484)*k,s*.502+(z-s*.502)*k];
    };
    patch(o,m.orange,6,64,(u,v)=>{
      const a=surface(s,.455,tau*v),b=mouth(v,.935);
      return a.map((n,i)=>mix(n,b[i],u));
    },true);
    patch(o,m.carbon,8,64,(u,v)=>{
      const p=mouth(v,.934-u*.161);p[0]+=.003*Math.sin(u*Math.PI)-.014*u*u;return p;
    },true);
    patch(o,m.hole,4,64,(u,v)=>{
      const p=mouth(v,.795*u);p[0]-=.013;return p;
    },true);
    path(o,m.satin,[[.46,.435,s*.516],[.49,.537,s*.516]],.0056);
    path(o,m.orange,[[.498,.548,s*.334],[.522,.56,s*.505],[.503,.536,s*.699]],.009,.72);
    // Slots follow the top surface of each duct.
    for(let i=0;i<9;i++) {
      const h=-.683-.047*i;
      const p=[.064,.172,.321,.471,.581].map(a=>surface(s,h-.063*a,a,.004));
      path(o,m.dark,p,.012,.36);
    }
  }
}

