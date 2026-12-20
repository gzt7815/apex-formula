import {tau,mix,S,power,spline,group,plate,patch,joined,path,box,rod,oval,label,apex,title} from './studio.js';

// Launch-car side and plan silhouettes, rescaled against the wheel centres.
// X points toward the front wing. All sections are in metres, not CAD data.
const sections = spline([
  // x, keel, top, half-width, radius exponent
  [-2.278,.182,.401,.092,.74],[-2.095,.158,.431,.139,.66],
  [-1.762,.115,.421,.165,.67],[-1.362,.086,.426,.206,.64],
  [-.885,.062,.499,.265,.62],[-.645,.058,.584,.312,.61],
  [-.432,.058,.692,.336,.59],[-.283,.059,.705,.326,.56],
  [-.041,.06,.686,.321,.55],[.179,.059,.667,.298,.54],
  [.366,.061,.663,.272,.46],[.518,.062,.668,.249,.42],
  [.733,.083,.654,.238,.4],[.955,.121,.643,.218,.41],
  [1.132,.181,.609,.208,.46],[1.216,.224,.583,.205,.49],
  [1.356,.276,.553,.178,.55],[1.488,.308,.531,.158,.55],
  [1.668,.283,.493,.142,.53],[1.947,.239,.432,.134,.57],
  [2.231,.19,.356,.128,.59],[2.416,.162,.303,.125,.58],
  [2.567,.146,.262,.122,.6],[2.63,.141,.238,.117,.64],
  [2.672,.145,.224,.096,.75],[2.697,.158,.206,.052,.89],
  [2.705,.174,.185,.012,.96]
]);
const opening=spline([
  [-.278,0],[-.257,.111],[-.211,.165],[-.124,.2],[.025,.223],
  [.153,.222],[.243,.203],[.303,.142],[.347,.064],[.358,0]
]);
export const cellSection=sections;
export const cellOpening=lip;
function skin(x,a,e=0) {
  const [low,high,width,r]=sections(x);
  const t=power(Math.cos(a),r);
  const chamfer=1-.201*Math.max(0,-t)**2*Math.max(0,Math.min(1,(2.25-x)/.91));
  return [x,(low+high)/2+((high-low)/2+e)*t,(width+e)*power(Math.sin(a),r)*chamfer];
}
function lip(x) {
  const [,,width,r]=sections(x);
  return Math.asin((opening(x)[0]/width)**(1/r));
}
function bonnet(x,z,e) {
  const [,,width,r]=sections(x);
  return skin(x,Math.asin(power(z/width,1/r)),e);
}
// Cockpit trim uses the same body section as the painted survival cell.
export const rimPoint=(x,side)=>skin(x,side*lip(x));
export function haloLine(){
  const half=[[-.173,.687,.243],[-.122,.754,.252],[-.011,.796,.263],
    [.148,.83,.252],[.263,.849,.207],[.332,.854,.139],[.37,.857,.074]];
  return [...half.map(([x,y,z])=>[x,y,-z]),[.378,.857,0],...half.reverse()];
}

export function monocoque(car,m) {
  const o=group(car,'Tapered nose and survival cell');
  patch(o,m.carbon,64,64,(u,v)=>skin(mix(-2.278,-.433,u),tau*v),true);
  const key=spline([[-.36,1.63],[.11,1.27],[.46,1.106],[.911,1.074],
    [1.346,1.45],[1.85,1.821],[2.184,2.268],[2.599,2.016],[2.683,1.936]]);
  for(const [a,b,n] of [[-.433,-.278,12],[-.278,.358,72],[.358,1.359,64],
    [1.359,2.566,68],[2.566,2.705,28]]){
    joined(o,n,u=>{
      const x=mix(a,b,u),cut=lip(x),edge=key(x)[0];
      const stripe=.011+.034*Math.sin(Math.max(0,Math.min(1,(x-.224)/2.48))*Math.PI);
      return [cut,edge-stripe,edge,tau-edge,tau-edge+stripe,tau-cut];
    },[[m.orange,25],[m.pearl,2],[m.carbon,44],[m.pearl,2],[m.orange,25]],
      (u,a0)=>skin(mix(a,b,u),a0),a!==-.278);
  }
  oval(o,m.orange,[2.704,.179,0],[.0016,.006,.015]);
  oval(o,m.dark,[-2.277,.291,0],[.008,.114,.091]);
  const mark=label((g,w,h)=>apex(g,w/2,h/2,w*.96,h*.86,'#181a1b'));
  const partners=label((g,w,h)=>title(g,'V O L T A',w/2,h/2,w*.921,h*.78,'#f3f4f7'));
  for (const s of S) {
    patch(o,mark,30,7,(u,v)=>{
      const x=.804+s*(u-.5)*.472;
      return skin(x,s*mix(1.028,.492,v),.0026);
    });
    patch(o,partners,24,6,(u,v)=>{
      const x=.819+s*(u-.5)*.321;
      return skin(x,s*mix(1.595,1.37,v),.0036);
    });
    // Keep the marking on the visible flank, clear of the carbon return.
    patch(o,mark,28,10,(u,v)=>{
      const x=2.114+s*(u-.5)*.242;
      return skin(x,s*mix(1.648,1.409,v),.004);
    });
    // Thin removable-panel grooves and camera stalks behind the front axle.
    for(const station of [.612,1.287,1.822,2.514])
      path(o,m.satin,Array.from({length:19},(_,i)=>skin(station,s*i*.134,.0006)),.00115);
    const stalk=group(o,'Travel camera');
    plate(stalk,m.satin,[[1.214,.468],[1.298,.466],[1.288,.513],[1.228,.518]],
      s*.276,.104,.006);
    box(stalk,m.carbon,[1.246,.492,s*.219],[.044,.028,.072]);
    oval(stalk,m.hole,[1.299,.487,s*.278],[.006,.011,.013]);
    oval(stalk,m.steel,[1.304,.489,s*.278],[.002,.004,.005]);
    oval(o,m.gold,[1.684,.411,s*.141],[.012,.012,.004]);
  }
  const no=label((g,w,h)=>{
    title(g,m.number,w*.51,h*.526,w*.825,h*.861,'#fff');
    title(g,m.number,w*.48,h*.475,w*.825,h*.859,'#11151b');
  },512,576);
  no.name='Nose number';
  patch(o,no,20,24,(u,v)=>bonnet(1.618-v*.264,(.5-u)*.264,.0027));
  patch(o,mark,18,7,(u,v)=>bonnet(2.538-.073*v,(.5-u)*.163,.0026));
  const logo=label((g,w,h)=>{
    g.fillStyle='#15161a';g.beginPath();g.moveTo(7,12);g.lineTo(w-7,12);
    g.lineTo(w-7,h*.59);g.lineTo(w*.5,h*.97);g.lineTo(7,h*.59);g.fill();
    g.fillStyle='#ff641b';g.beginPath();g.moveTo(w*.5,h*.17);g.lineTo(w*.8,h*.65);
    g.lineTo(w*.51,h*.447);g.lineTo(w*.19,h*.65);g.fill();
  },256,256);
  patch(o,logo,16,16,(u,v)=>bonnet(1.914-.204*v,(.5-u)*.168,.002));
  const crest=label((g,w,h)=>{
    title(g,'N O V A',w/2,h*.325,w*.94,h*.489,'#13171c');
    title(g,'E N E R G Y',w/2,h*.804,w*.797,h*.218,'#121519',false);
  });
  patch(o,crest,16,15,(u,v)=>bonnet(1.211-.212*v,(.5-u)*.287,.0027));
  patch(o,crest,22,14,(u,v)=>bonnet(2.233-.136*v,(.5-u)*.165,.0024));
  // The forward pitot is a slim U-bracket rather than a solid mast.
  path(o,m.titanium,[[1.578,.511,0],[1.571,.67,0],[1.593,.688,0],[1.634,.688,0]],.0037);
  rod(o,m.steel,[1.55,.681,0],[1.651,.681,0],.0024);
  rod(o,m.steel,[1.582,.618,0],[1.65,.618,0],.002);
  rod(o,m.titanium,[1.576,.535,0],[1.579,.618,0],.003);
  for(const x of [.719,.903]) {
    oval(o,m.black,bonnet(x,0,.002),[.021,.004,.011]);
    rod(o,m.satin,bonnet(x,0,.003),[x-.009,.764,0],.003,.001);
  }
  for(const x of [.579,.644,1.317,1.874,2.465]) for(const s of S)
    oval(o,m.titanium,skin(x,s*.246,.001),[.004,.0015,.004]);
}

function steering(o,m) {
  const c=group(o,'Display and controls');
  c.position.set(.221,.6,0); c.rotation.z=-.247;
  rod(c,m.satin,[.013,0,0],[.204,-.068,0],.024);
  rod(c,m.titanium,[.019,0,0],[.051,0,0],.031,.028,36);
  const half=[[0,.073],[.074,.073],[.081,.064],[.107,.061],[.113,.049],
    [.107,.018],[.113,-.022],[.107,-.05],[.085,-.058],[.076,-.071],[0,-.074]];
  const rim=[...half,...half.slice(1,-1).reverse().map(([x,y])=>[-x,y])];
  const panel=plate(c,m.carbon,rim,0,.031,.0035).geometry.rotateY(-Math.PI/2);
  const uv=panel.attributes.uv;
  for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getX(k)*5,uv.getY(k)*5);
  box(c,m.hole,[-.02,.018,0],[.012,.077,.129]);
  box(c,m.satin,[-.027,.018,0],[.004,.066,.116]);
  for(const s of S) {
    path(c,m.dark,[[0,.055,s*.088],[0,.059,s*.128],[0,.043,s*.142],[0,.014,s*.146],
      [0,-.04,s*.141],[0,-.061,s*.125],[0,-.053,s*.088]],.016);
    box(c,m.titanium,[.037,-.018,.098*s],[.008,.118,.049]);
    box(c,m.carbon,[.039,.038,.104*s],[.01,.043,.062]).rotation.x=-s*.112;
    for(let i=0;i<3;i++){
      const y=.045-.029*i,z=s*(.088+(i===1?.003:0));
      rod(c,m.satin,[-.018,y,z],[-.022,y,z],.011,.010,32);
      rod(c,[m.ember,m.pearl,m.orange][i],[-.022,y,z],[-.029,y,z],.0092,.008,32);
      rod(c,m.dark,[-.029,y,z],[-.031,y,z],.0063,.006,32);
    }
    for(const y of [-.018,.054]){
      rod(c,m.steel,[-.018,y,s*.068],[-.0208,y,s*.068],.0021,.0018,24);
      rod(c,m.hole,[-.0208,y,s*.068],[-.0212,y,s*.068],.0009,.0009,12);
    }
  }
  for(let i=-1;i<=1;i++){
    const y=-.046,z=i*.05;
    rod(c,m.dark,[-.018,y,z],[-.026,y,z],.017,.016,44);
    rod(c,[m.ember,m.satin,m.orange][i+1],[-.026,y,z],[-.039,y,z],.014,.012,48);
    rod(c,m.hole,[-.039,y,z],[-.040,y,z],.010,.009,40);
    rod(c,m.pearl,[-.041,y,z],[-.041,y+.011,z+i*.006],.0016,.0016);
  }
  for(let i=0;i<13;i++)oval(c,i<5?m.steel:m.ember,[-.019,.065,(i-6)*.011],[.003,.003,.004]);
}

export function cockpit(car,m,layout) {
  const {modern=true,low=false,drop=0}=layout??{};
  const o=group(car,modern?'Cockpit and halo':'Open cockpit');
  o.position.y=-drop;
  const inset=label((g,w,h)=>apex(g,w/2,h/2,w*.947,h*.874,'#f7f8fa'));
  const padding=group(o,'Headrest and harness');
  const bolsters=group(padding,'Outer headrest pads');
  for(const s of S) {
    const inner=x=>rimPoint(x,s);
    patch(o,m.dark,64,6,(u,v)=>{
      const p=inner(mix(-.278,.358,u));p[1]=mix(.16,p[1],v);return p;
    });
    path(o,m.carbon,Array.from({length:35},(_,i)=>inner(mix(-.278,.358,i/34))),.011,.59);
    path(bolsters,m.dark,[[.127,.616,s*.241],[.084,.646,s*.225],[-.076,.687,s*.209],[-.189,.714,s*.17],
      [-.263,.73,s*.076],[-.271,.73,0]],.036);
    oval(bolsters,m.dark,[.127,.616,s*.241],[.031,.036,.036]);
    path(padding,m.ember,[[-.187,.632,s*.084],[-.136,.456,s*.081],[-.058,.34,s*.033]],.021,.62);
    box(padding,m.steel,[-.122,.428,s*.071],[.02,.055,.043]).rotation.z=.302;
    oval(padding,m.satin,[-.045,.351,s*.134],[.121,.164,.046]);
    if(!modern){
      // No halo mounts or wheel eyebrows on the open-cockpit cars.
      const foot=low?.265:.35,reach=low?.454:.526;
      path(o,m.black,[[foot,.62,s*.214],[foot,.693,s*.315],[foot-.019,.704,s*reach]],.011,.79);
      const frame=group(o,'Mirror with lower aero slat');
      frame.position.set(foot-.019,.716,s*reach);
      frame.rotation.y=s*.142;
      frame.scale.set(1,low?.93:1,low?.61:.78);
      box(frame,m.orange,[.001,0,0],[.066,.057,.218]);
      oval(frame,m.orange,[.032,.001,0],[.026,.028,.109]);
      box(frame,m.dark,[-.034,.001,0],[.009,.046,.205]);
      box(frame,m.steel,[-.04,.003,0],[.003,.034,.199]);
      continue;
    }
    // The central arch below spans both rear mounts.
    oval(o,m.orange,[-.155,.69,s*.244],[.09,.049,.053]);
    patch(o,inset,21,5,(u,v)=>{
      const x=.068+s*(u-.5)*.126;
      return [x,.774+.026*v+.209*x,s*(.29-.008*x-.382*x*x)];
    });
    if(layout?.active)continue; // cantilever and housing are part of the SF-26 inlet
    // Inboard mirror end fence and the separate lower slot.
    path(o,m.black,[[.361,.613,s*.207],[.386,.64,s*.321],[.407,.637,s*.455]],.014,.56);
    plate(o,m.satin,[[.352,.622],[.442,.625],[.443,.699],[.384,.709],[.352,.679]],s*.471,.009);
    const frame=group(o,'Mirror with lower aero slat');
    frame.position.set(.397,.668,s*.586);
    frame.rotation.y=s*.13;
    box(frame,m.satin,[-.006,-.041,0],[.082,.009,.237]);
    box(frame,m.orange,[.002,.004,0],[.067,.046,.22]);
    oval(frame,m.orange,[.031,.005,0],[.024,.023,.109]);
    box(frame,m.dark,[-.034,.003,0],[.009,.044,.214]);
    box(frame,m.steel,[-.04,.003,0],[.003,.035,.199]);
    box(frame,m.carbon,[-.008,-.016,s*.11],[.072,.057,.008]);
    patch(frame,inset,12,4,(u,v)=>[.019-.04*v,.028,(.5-u)*.139]);
    path(o,m.carbon,[[.388,.575,s*.596],[.398,.604,s*.602],[.39,.63,s*.599]],.008);
  }
  oval(o,m.hole,[.046,.204,0],[.37,.091,.209]);
  box(padding,m.dark,[-.178,.461,0],[.044,.389,.233]).rotation.z=.32;
  oval(padding,m.dark,[-.238,.671,0],[.054,.097,.111]);
  if(low){
    const c=group(o,'Display and controls');
    c.position.set(.221,.6,0);c.rotation.z=-.247;
    rod(c,m.satin,[.01,0,0],[.243,-.072,0],.018);
    rod(c,m.titanium,[-.012,0,0],[.021,0,0],.033,.039,36);
    rod(c,m.hole,[-.016,0,0],[-.011,0,0],.023,.022,32);
    for(const side of S){
      box(c,m.satin,[.002,0,.082*side],[.018,.035,.123]);
      rod(c,m.ember,[-.016,.004,.096*side],[0,.004,.096*side],.0095);
      rod(c,m.steel,[-.011,0,.055*side],[-.009,0,.055*side],.005);
    }
    box(c,m.satin,[.001,-.08,0],[.018,.032,.113]).rotation.x=Math.PI/2;
    path(c,m.dark,Array.from({length:41},(_,i)=>[0,.142*Math.sin(i*tau/40),.142*Math.cos(i*tau/40)]),.014,1,14);
    box(o,m.carbon,[.327,.66,0],[.033,.14,.326]);
    // Exposed change lever on the right of the tub.
    rod(o,m.steel,[.128,.369,.174],[.156,.572,.181],.007,.005);
    oval(o,m.black,[.156,.572,.181],[.017,.023,.017]);
  }else steering(o,m);
  if(!modern){
    const line=(u,v)=>{
      const t=(u-.5)*2;
      return [.382-.236*t*t-.036*v,.658+.066*(1-.6*t*t)*v,.232*t];
    };
    const screen=m.satin.clone();
    screen.transparent=true;screen.opacity=low?.36:.5;screen.depthWrite=false;
    patch(o,screen,44,6,line);
    path(o,m.titanium,Array.from({length:25},(_,i)=>line(i/24,1)),.0024);
    return;
  }
  // Sweep one continuous section through the centre. The two halves used
  // to meet with twisted tube normals right in the driver's field of view.
  const rail=group(o,'Continuous halo fairing');
  const hoop=haloLine();
  path(rail,m.black,hoop,.027,1,18);
  if(layout?.active){
    const arc=hoop.slice(2,-2);
    path(rail,m.carbon,arc.map(([x,y,z])=>[x+.006,y+.025,z*1.025]),.021,.38,12);
    path(rail,m.satin,arc.map(([x,y,z])=>[x-.011,y+.041,z*.971]),.014,.29,12);
    for(const s of S){
      path(rail,m.carbon,[[.118,.843,s*.25],[.129,.875,s*.247],[.182,.88,s*.239]],.0036);
      path(rail,m.ember,[[.024,.822,s*.265],[.177,.849,s*.237],[.305,.872,s*.156]],.0023,.59);
    }
  }else path(rail,m.orange,hoop.map(([x,y,z])=>[x+.004,y+.015,z*1.045]),.013,.94,10);
  path(rail,m.carbon,hoop.slice(1,-1).map(([x,y,z])=>[x+.011,y-.018,z*1.056]),.008,.59,8);
  const pillar=group(o,'Halo centre pillar');
  path(pillar,m.carbon,[[.489,.665,0],[.428,.746,0],[.375,.857,0]],.016);
  path(pillar,layout?.active?m.black:m.orange,[[.501,.664,0],[.439,.758,0],[.389,.863,0]],.011);
  oval(o,m.orange,[.463,.669,0],[.084,.019,.067]);
}


// A section is a continuous loop around the radiator. The inner branch of the
// opening extends down the chassis while the outboard branch remains horizontal.
// Its X coordinate varies around the perimeter, giving the overhanging upper lip.
const radiator=spline([
  // x         inboard     channel    crown       shoulder     side         lower rail   undercut      throat       stem         return       heel         root
  [-1.711, .116,.303, .166,.311, .196,.306, .217,.291, .224,.267, .221,.245, .211,.229, .203,.212, .193,.199, .179,.182, .124,.162, .106,.239],
  [-1.524, .128,.378, .214,.377, .294,.375, .337,.341, .348,.291, .335,.227, .306,.195, .273,.177, .259,.163, .236,.141, .158,.126, .124,.231],
  [-1.309, .147,.464, .261,.428, .376,.433, .446,.403, .468,.336, .453,.241, .403,.207, .334,.18, .292,.146, .258,.123, .166,.11, .152,.233],
  [-1.055, .173,.528, .303,.451, .47,.469, .554,.447, .597,.385, .582,.277, .532,.229, .417,.19, .332,.15, .293,.13, .194,.112, .17,.242],
  [-.838, .182,.571, .332,.493, .536,.533, .635,.521, .681,.459, .671,.336, .604,.269, .445,.21, .362,.173, .327,.137, .211,.107, .179,.259],
  [-.56, .193,.653, .392,.551, .605,.594, .716,.589, .772,.525, .77,.39, .71,.308, .509,.237, .371,.192, .336,.143, .222,.123, .177,.323],
  [-.339, .21,.669, .417,.586, .634,.623, .743,.606, .784,.547, .775,.423, .701,.351, .484,.282, .369,.216, .333,.176, .223,.141, .197,.317],
  [-.129, .227,.659, .438,.598, .622,.633, .725,.616, .773,.556, .751,.461, .646,.402, .441,.345, .348,.254, .31,.178, .221,.166, .197,.354],
  [.064, .239,.631, .436,.608, .613,.619, .697,.594, .728,.545, .695,.479, .592,.445, .406,.407, .332,.331, .302,.209, .239,.205, .213,.385],
  [.181, .254,.601, .429,.605, .56,.61, .618,.599, .639,.552, .609,.513, .548,.498, .409,.488, .374,.433, .351,.307, .297,.298, .264,.441]
]);

export function loop(values,t) {
  const n=values.length/2;
  t=(t%n+n)%n;
  const k=Math.floor(t),f=t-k;
  return [0,1].map(axis=>{
    const at=i=>values[((k+i+n)%n)*2+axis];
    const a=at(-1),b=at(0),c=at(1),d=at(2);
    return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
  });
}

function flank(x,t,s,offset=0) {
  const [z,y]=loop(radiator(x),t);
  const slope=Math.max(0,Math.min(1,(x+.136)/.317));
  const delta=loop([.092,0,.122,0,.12,0,.073,0,.018,0,0,0,-.029,0,-.038,0,
    -.023,0,-.017,0,.008,0,.017,0],t)[0];
  const a=t*tau/12;
  return [x+delta*slope*slope,y+offset*Math.cos(a),s*(z+offset*Math.sin(a))];
}

function duct(o,m,s) {
  // Draw the mouth as a rolled carbon lip with a recessed, curved back wall.
  const inlet=(t,thin,depth)=>{
    const [x,y,z]=flank(.181,t,s);
    const h=Math.max(0,1-Math.abs(t-9.2)*.63);
    return [x+depth,mix(y,.545-.177*h,thin),mix(z,s*(.451-.126*h),thin)];
  };
  patch(o,m.orange,9,96,(u,v)=>inlet(v*12,.063*u,.006*Math.sin(u*2.8)),true);
  patch(o,m.carbon,9,96,(u,v)=>inlet(v*12,.06+u*.111,.002-.054*u),true);
  patch(o,m.hole,14,96,(u,v)=>{
    const [x,y,z]=inlet(v*12,.168,-.052);
    return [mix(x,.073,u),mix(y,.525,u),mix(z,.308*s,u)];
  },true);
  path(o,m.satin,[[.166,.491,s*.398],[.216,.538,s*.404],[.271,.6,s*.413]],.004);
  // Cambered mid-wing, including its angled triangular tip and inboard support.
  const shelf=(u,v)=>{
    const z=.222+u*.474;
    const x=.29+.208*v-.056*u-.069*Math.max(0,u-.716)**1.4;
    const y=.602-.036*u+.017*Math.sin(u*Math.PI)+.017*v-.014*v*v;
    return [x,y,s*z];
  };
  patch(o,m.orange,32,18,shelf);
  patch(o,m.carbon,32,14,(u,v)=>{
    const p=shelf(u,v);p[1]-=.016*Math.sin(v*Math.PI)**.58;return p;
  });
  path(o,m.ember,Array.from({length:12},(_,i)=>shelf(i/11,1)),.0036);
  plate(o,m.black,[[.22,.536],[.232,.569],[.427,.569],[.393,.553],[.269,.529]],
    s*.694,.005,.0015);
  path(o,m.satin,[[.258,.502,s*.655],[.231,.557,s*.688],[.233,.569,s*.693]],.009);
  path(o,m.carbon,[[.183,.307,s*.263],[.258,.438,s*.279],[.447,.601,s*.274]],.011);
}

export function sidepods(car,m) {
  const o=group(car,'Overbite sidepod intakes and downwash channels');
  const mark=label((g,w,h)=>apex(g,w/2,h/2,w*.94,h*.856,'#101319'));
  const alt=label((g,w,h)=>title(g,'V O L T A',w/2,h/2,w*.923,h*.817,'#16181d'));
  for(const s of S) {
    joined(o,128,u=>{
      const x=mix(-1.711,.181,u);
      const rise=4.62+1.39/(1+Math.exp(-(x+1.051)*7));
      const fade=Math.max(0,Math.min(1,(-x-.52)/.33,(x+1.706)/.27));
      return [0,1.05-.48*fade,1.061+.69*fade,rise-.024-.099*Math.sin(u*Math.PI),rise,12];
    },[[m.orange,13],[m.carbon,15],[m.orange,44],[m.pearl,2],[m.carbon,52]],
      (u,t)=>flank(mix(-1.711,.181,u),t,s),true);
    patch(o,mark,48,14,(u,v)=>{
      const x=-.417+(u-.5)*.731*s;
      return flank(x,mix(5.271,3.311,v),s,.0031);
    });
    patch(o,alt,31,8,(u,v)=>{
      const x=-.31+(u-.5)*.357*s;
      return flank(x,mix(2.734,2.044,v),s,.0036);
    });
    duct(o,m,s);
  }
}
