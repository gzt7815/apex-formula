import {S,tau,mix,spline,group,patch,plate,path,rod,box,oval,label,apex,title} from './studio.js';
import {foil} from './aero.js';
import {badge} from './survival-cell.js';
import {activeWing} from './ferrari26.js';

// Localise an assembly without moving its rest position. Both outer
// elements of the 2026 front wing rotate together under the nose.
function hinge(o,name,x,y){
  const pivot=group(o,name);
  pivot.position.set(x,y,0);
  const skin=group(pivot,'Moving surfaces');
  skin.position.copy(pivot.position).negate();
  return skin;
}
const logo=()=>label((g,w,h)=>apex(g,w/2,h/2,w*.9,h*.78,'#f6f6ef'));

// Front wing families follow the 2004, 2009 and late V8 planforms.
// X, height and incidence are specified at common span stations so that
// the uprights, slat mounts and wing faces meet on the same surface.
const periodPlanes={
  f2004:{
    gap:.121,stops:[0,.561,.812,1],sections:[
      [0,2.026,1.71,.075,.133],[.152,2.027,1.71,.081,.141],
      [.287,2.032,1.702,.101,.194],[.462,2.037,1.691,.112,.214],
      [.592,2.038,1.687,.121,.231],[.675,2.042,1.69,.118,.216]]},
  bgp001:{
    gap:.247,stops:[0,.513,.77,1],sections:[
      [0,2.357,2.035,.072,.123],[.236,2.352,2.03,.072,.123],
      [.28,2.34,1.95,.068,.218],[.477,2.319,1.923,.063,.242],
      [.635,2.299,1.871,.062,.237],[.738,2.287,1.855,.068,.213],
      [.885,2.28,1.862,.076,.177]]},
  mp427:{
    gap:.25,stops:[0,.429,.672,.858,1],sections:[
      [0,2.455,2.109,.072,.145],[.233,2.455,2.111,.072,.145],
      [.3,2.447,2.072,.078,.222],[.437,2.434,1.995,.085,.281],
      [.597,2.407,1.96,.081,.276],[.749,2.374,1.911,.073,.237],
      [.888,2.348,1.911,.091,.21]]},
  rb9:{
    gap:.25,stops:[0,.372,.568,.747,.881,1],sections:[
      [0,2.47,2.13,.077,.136],[.226,2.461,2.13,.077,.136],
      [.294,2.456,2.094,.084,.249],[.401,2.448,2.011,.104,.283],
      [.553,2.41,1.964,.098,.271],[.73,2.384,1.925,.069,.215],
      [.887,2.36,1.902,.083,.17]]}
};
export function frontPlanes(car,m,l){
  if(l.active)return activeWing(car,m,l);
  const {id,tip}=l;
  const {gap,stops,sections}=periodPlanes[id],profile=spline(sections);
  const outside=sections.at(-1)[0];
  const v10=id==='f2004',brawn=id==='bgp001',mp=id==='mp427';
  const white=brawn||v10;
  const air=group(car,'Front wing · '+id);
  const serial=label((g,w,h)=>title(g,m.number,w*.5,h*.5,w*.796,h*.767,mp||brawn?'#131821':'#fffdf4'));
  serial.name='Endplate serial';
  const text=label((g,w,h)=>apex(g,w*.5,h*.5,w*.938,h*.756,white?'#14181d':'#fafcfc'));
  function wing(z,t){
    const [a,b,y,q]=profile(Math.abs(z));
    return [mix(a,b,t),mix(y,q,t*(.39+.61*t)),z];
  }
  const plane=foil(air,white?m.pearl:m.carbon,(u,t)=>wing((2*u-1)*outside,t*stops[1]),.0137,124);
  // Neutral centre section. It extends rearwards to the pylons between
  // the two adjustable stacks, rather than ending in an open step.
  foil(air,white?m.pearl:m.dark,(u,t)=>{
    const z=(2*u-1)*gap;
    const [x,y]=wing(z,stops[1]);
    return [x+.011-.146*t,y+.011*t+.002,z];
  },.007,44);
  if(!white)patch(air,mp?m.ember:m.orange,108,3,(u,v)=>plane(u,.104+.084*v,1,.0011));
  for(const s of S){
    const point=(z,t)=>wing(s*z,t);
    const layers=[(u,t,d)=>plane(.5+s*mix(gap,outside,u)/(2*outside),t,1,d)];
    for(let j=1;j<stops.length-1;j++){
      const blade=foil(air,white?m.pearl:j===stops.length-2?m.orange:m.carbon,(u,t)=>{
        const z=mix(gap,outside,u),q=point(z,mix(stops[j]-.032,stops[j+1],t));
        q[0]+=.006*(1-t);
        q[1]+=.011+.004*j-.003*t;
        if(brawn&&j===2)q[0]-=.039*Math.min(1,Math.max(0,(u-.279)*65))*t;
        return q;
      },.008,71);
      layers.push((u,t,d)=>blade(u,t,1,d));
    }
    const full=layers.at(-1);
    if(!v10)patch(air,text,38,11,(u,v)=>full(.278+s*(.5-u)*.423,.1+.79*v,.0013));
    else patch(air,text,43,14,(u,v)=>layers[0](.45+s*(.5-u)*.52,.175+.611*v,.0016));
    for(let j=0;j<layers.length-1;j++){
      for(const u of (v10?[.092,.847]:[.038,.422,.827])){
        const a=layers[j](u,.907),b=layers[j+1](u,.231);
        rod(air,m.titanium,a,b,.0039,.0031,10);
        oval(air,m.black,b,[.008,.003,.004]);
      }
    }
    const y={rb9:.441,mp427:.436,bgp001:.321,f2004:.258}[id];
    const z=v10?.064:mp?.088:.103;
    const heel=point(z,.268);
    plate(air,white?m.pearl:m.carbon,[[tip-.063,y],[heel[0],heel[1]-.004],
      [heel[0]-.133,heel[1]+.006],[tip-.296,y+.033],[tip-.223,y+.036],[tip-.147,y-.006]],
      s*z,.014,.0038);
    const [x0,y0]=point(outside,0),[x1,y1]=point(outside,1);
    const top=v10?.243:brawn?.284:mp?.312:.318;
    const rim=white?m.pearl:m.carbon;
    if(v10){
      // The 2004 tip is a shallow vertical plate with a separate outer
      // foot, not a modern multi-element cascade.
      plate(air,m.orange,[[x0+.041,.064],[x0+.044,.134],[x0+.023,.186],
        [x0-.057,.216],[x1+.091,top],[x1-.036,top],[x1-.057,.184],
        [x1-.041,.086],[x1+.092,.067]],s*outside,.009,.003);
      plate(air,m.orange,[[x0+.047,.059],[x0+.013,.083],[x1-.028,.068],[x1-.061,.052]],s*(outside+.01),.026,.002);
      foil(air,m.orange,(u,v)=>[x0-.372*v,.086+.086*v*v+.006*u,s*(outside+.021*u)],.006,12);
      patch(air,serial,23,9,(u,v)=>[1.848+s*(u-.5)*.138,.113+.078*v,s*(outside+.009)]);
    }else{
      const panel=mp?m.orange:rim;
      // Split the endplate behind the cascade to release the tip vortex.
      plate(air,panel,[[x0+.028,y0-.039],[x0+.032,.177],[x0-.011,top-.042],
        [x0-.059,top],[x0-.094,top],[x0-.161,.201],[x0-.192,.062],
        [x0-.16,.044]],s*outside,.008,.002);
      plate(air,white?m.pearl:m.orange,[[x0-.177,.049],[x0-.164,.173],[x0-.122,top-.031],
        [x1+.089,top],[x1-.039,top],[x1-.035,.064],[x1+.031,.051]],
        s*(outside-.013),.007,.0018);
      patch(air,serial,24,9,(u,v)=>[x1+.103+s*(u-.5)*.173,top-.141+.094*v,s*(outside-.006)]);
      foil(air,rim,(u,v)=>[mix(x0+.028,x1-.042,v),.048+.006*Math.cos(u*tau)+.008*v,
        s*(outside-.079+.093*u)],.0065,18);
      // Triangular inner fence and a small stack of independent outwash
      // devices. The 2009 wing has two short, white tiers.
      const tips=brawn?[[.173,.163,.126],[.202,.248,.151]]:
        mp?[[.17,.159,.131],[.196,.214,.162],[.234,.269,.18]]:
          [[.116,.128,.148],[.174,.183,.148],[.201,.238,.134],[.298,.281,.129]];
      for(const [lane,rise,width] of tips){
        const z=outside-lane;
        const a=x0+(brawn?.011:mp?.038:.017);
        foil(air,brawn?m.pearl:mp&&rise>.24?m.ember:m.carbon,(u,t)=>
          [a-width*t-.022*u,rise+.049*t*t+.009*u,s*(z+lane*u)],.0064,20);
        plate(air,rim,[[a+.003,rise],[a-.044,rise+.021],[a-width,rise+.049],
          [a-width-.023,.178],[a-.051,.094]],s*z,.0056,.0017);
      }
      if(brawn){
        plate(air,m.pearl,[[2.21,.091],[2.007,.286],[1.96,.296],[1.938,.114]],s*.321,.006,.002);
        plate(air,m.ember,[[x0+.023,.063],[x0+.022,.171],[x0-.123,.139],[x0-.139,.066]],
          s*(outside-.005),.002,.0006);
        for(const v of [.13,.34,.54,.71])oval(air,m.steel,[2.056-.092*v,.182,s*.326],[.0022,.0022,.0017]);
      }
    }
  }
}

export function tailPlanes(car,m,l){
  const {modern,active,id,rear,rearEdge:x,tailSpan:w}=l;
  const o=group(car,'Rear wing · '+id);
  const high=!modern&&id!=='f2004';
  const cap=active?.938:modern?.943:high?.952:.795;
  const chord=active?.557:modern?.456:.336;
  const front=x+chord;
  const inner=active?w-.006:modern?w-.013:w-.009;
  const start=active?cap-.163:modern?cap-.211:cap-.224;
  const crown=(z,t)=>{
    const k=Math.abs(z/w);
    if(active)return start+.059*Math.sin(k*Math.PI*.5)**2+(.067-.022*k*k)*t**1.66;
    return start+(modern?.059*k*k:0)+(.072-.022*k*k)*t*t;
  };
  const base=foil(o,active?m.carbon:m.orange,(u,t)=>{
    const z=(u-.5)*2*inner;
    return [front-.604*chord*t,crown(z,t),z];
  },.019,96);
  const flexible=l.spec.wing;
  const joint=flexible?hinge(o,'DRS hinge',x+.044,cap-.014):o;
  const width=active?w-.009:modern?w-.106:w-.014;
  const startAt=x+chord*.457;
  const face=foil(joint,id==='bgp001'?m.ember:m.black,(u,t)=>{
    const z=(u-.5)*width*2,notch=modern?.012*Math.max(0,1-Math.abs(z)/.031):0;
    return [mix(startAt,x+notch,t),mix(crown(z,1)+.017,cap-notch,t*(.781+.219*t)),z];
  },.012,94);
  patch(joint,m.orange,74,3,(u,v)=>face(u,.937+.063*v,1,.0014));
  const mark=logo();
  mark.name='Rear identity';
  patch(joint,mark,72,18,(u,v)=>face(active?.271+.458*u:.103+.794*u,.103+.767*v,-1,.0021));
  const number=badge(m,'Endplate number');
  for(const s of S){
    if(active)patch(joint,m.ember,26,2,(u,v)=>face(.5+s*(.326+.165*u),.81+.023*v,1,.0021));
    if(modern){
      const bottom=active?.355:.411;
      const fence=(u,v,e=0)=>{
        if(active){
          const r=Math.min(1,Math.max(0,(v-.035)/.648));
          const f=r*r*(3-2*r),lip=.009*Math.sin(Math.PI*u);
          return [mix(x+.277*(1-f),front+.194*(1-f)-.045*v**12,u),
            mix(bottom+.011*u,cap-.001-.019*u**10,v),
            s*(w-.005-.216*(1-f)-lip*(1-f)+e)];
        }
        const d=.173;
        return [mix(x+.023+.303*(1-v),front-.024+.036*(1-v),u),
          mix(bottom+.041*u,cap-.018+.013*u,v),
          s*(w-.009-(1-v)*d-.017*Math.sin(v*Math.PI)+e)];
      };
      patch(o,m.carbon,36,48,(u,v)=>fence(u,v));
      if(active){
        path(o,m.satin,Array.from({length:31},(_,i)=>fence(i/30,1)),.0041);
        path(o,m.carbon,Array.from({length:21},(_,i)=>fence(i/20,0)),.0059);
        const lower=fence(.8,0);
        rod(o,m.carbon,[rear+.072,.369,s*.103],lower,.018,.015);
        rod(o,m.satin,[rear-.17,.345,s*.15],fence(.13,.017),.014,.017);
      }
      for(const u of [0,1])path(o,m.satin,Array.from({length:18},(_,i)=>fence(u,i/17)),.006);
      path(o,m.lamp,Array.from({length:15},(_,i)=>fence(0,.771+.217*i/14,.005)),.0071);
      if(!active){
        // Rounded shoulders fold out from the mainplane. The narrower DRS
        // flap rotates in the gap between the fixed tip sections.
        const corner=(u,v,h=0)=>{
          const a=Math.PI*.5*v;
          const [X,Y,Z]=base(.5+s*.42,u),q=fence(.545+.451*(1-u),.977);
          return [mix(X,q[0],v),mix(Y,q[1],1-Math.cos(a))+h*Math.cos(a),
            mix(Z,q[2],Math.sin(a))+s*h*Math.sin(a)];
        };
        patch(o,m.orange,39,21,(u,v)=>corner(u,v));
        patch(o,m.satin,39,21,(u,v)=>corner(u,v,-.008));
        path(o,m.dark,Array.from({length:24},(_,i)=>corner(0,i/23)),.005);
        const tip=foil(o,m.orange,(u,v)=>{
          const k=Math.sin(u*Math.PI*.5);
          const z=mix(width+.006,w-.01,k);
          return [mix(startAt+.011*u,x+.036*u,v),mix(crown(z,1)+.015+.059*u**3,cap-.008*u,v),s*z];
        },.012,25);
        patch(o,m.black,6,18,(u,v)=>tip(u*.08,v,1,.0012));
        for(let j=0;j<2;j++)
          foil(o,m.carbon,(u,t)=>[rear-.217-.239*t-.029*u,.306+.134*j+.079*t+.053*u,s*(.09+.389*u)],.01,35);
      }
      patch(o,number,28,18,(u,v)=>fence(.48+s*(u-.5)*.436,(active?.705:.502)+v*(active?.247:.286),.003));
    }else{
      const lower=.292;
      const edge=high?.14:.054;
      plate(o,m.orange,[[x-.006,cap+.013],[front+.014,cap+.013],[front+.034,cap-.147],
        [front-.023,cap-.317],[front-.042,lower],[x+.013,lower],[x+.015,cap-.351],
        [x+edge,cap-.281],[x-.006,cap-.234]],s*w,.011,.003);
      patch(o,number,22,18,(u,v)=>[x+chord*(.5+s*(u-.5)*.674),cap-.204+.186*v,s*(w+.010)]);
      for(let j=0;j<(high?5:2);j++)
        path(o,m.dark,[[front-.112,cap-.047-.025*j,s*(w+.009)],[front+.006,cap-.048-.025*j,s*(w+.009)]],.0031);
      foil(o,m.carbon,(u,t)=>[x+.345-.334*t,.315+.055*t+.038*u,s*(.051+(w-.059)*u)],.011,33);
    }
    if(active){
      const z=s*.097;
      plate(o,m.carbon,[[rear-.089,.338],[rear-.061,.437],[front-.021,start+.028],
        [front-.213,start+.022],[front-.114,.495],[rear-.222,.384],[rear-.23,.328]],z,.009,.002);
    }else if(!modern){
      const z=s*.07;
      plate(o,m.carbon,[[rear-.068,.335],[rear-.132,.43],[front-.017,start+.042],[startAt+.026,start+.031],
        [front-.078,start-.078],[rear-.224,.384],[rear-.231,.318]],z,.016,.004);
    }
  }
  if(id==='rb19'){
    // Fork below the swan neck keeps the turbo outlet unobstructed.
    for(const s of S)path(o,m.carbon,[[rear-.197,.335,0],[rear-.216,.406,s*.074],
      [rear-.235,.5,s*.09],[rear-.25,.589,s*.063],[rear-.261,.647,0]],.0175,1.03);
    plate(o,m.carbon,[[rear-.23,.609],[front+.064,.677],[front+.024,.794],[front-.048,.856],
      [front-.211,.846],[front-.117,.796],[front-.019,.765],[front+.019,.665],[rear-.286,.619]],0,.028,.004);
  }
  if(flexible){
    // Hydraulic actuator, fork and end pivots.
    oval(o,m.satin,[front-.126,cap-.036,0],[.151,.022,.017]);
    rod(o,m.carbon,[front-.041,start+.019,0],[front-.046,cap-.035,0],.015,.012);
    rod(o,m.steel,[front-.161,cap-.039,0],[startAt-.028,cap-.021,0],.0055);
    for(const s of S){
      rod(o,m.carbon,[startAt-.039,cap-.026,s*.014],[startAt-.02,cap-.111,s*.014],.0075);
      oval(o,m.titanium,[x+.044,cap-.014,s*(width+.002)],[.012,.012,.007]);
    }
  }
  // Rear crash structure, perimeter light and jacking pad.
  box(o,m.carbon,[rear-.283,.289,0],[.523,.139,.139]);
  box(o,m.satin,[rear-.551,.288,0],[.053,.156,.136]);
  if(active){
    path(o,m.lamp,Array.from({length:33},(_,i)=>[rear-.583,.289+.052*Math.cos(tau*i/32),.041*Math.sin(tau*i/32)]),.0112,1,10);
  }else{
    for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++)
      oval(o,m.lamp,[rear-.583,.292+.022*i,.024*j],[.007,.009,.009]);
  }
  box(o,m.titanium,[rear-.529,.208,0],[.126,.013,.143]);
}
