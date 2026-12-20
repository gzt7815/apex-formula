import {S,tau,mix,power,spline,group,joined,patch,box,path,rod,oval,label,title,apex} from './studio.js';
import {cellSection,cellOpening} from './body.js';

// Longitudinal stations in the front structure, starting at the scuttle.
// X, keel, crown, half breadth, roundness. The step of the RB9, the
// continuous McLaren ramp and the low turbo wedge need different sections.
const cuts={
  // 2026 plan landmarks are relative to the front axle. The crest
  // flattens behind the pitot, then the sides taper into a short chin.
  apex:[
    [.658,.083,.659,.225,.337],[.835,.141,.653,.212,.327],
    [1.094,.219,.623,.186,.343],[1.255,.274,.577,.157,.353],
    [1.41,.302,.544,.144,.344],[1.548,.301,.503,.129,.321],
    [1.776,.264,.441,.123,.325],[2.005,.219,.371,.116,.333],
    [2.245,.183,.303,.111,.349],[2.367,.16,.268,.106,.368],
    [2.465,.147,.238,.09,.389],[2.552,.149,.219,.074,.41],
    [2.581,.156,.207,.064,.432],[2.591,.163,.194,.053,.556],
    [2.594,.172,.182,.031,.762]],
  rb19:[
    [.71,.079,.649,.237,.4],[.94,.136,.634,.226,.44],[1.198,.24,.594,.19,.48],
    [1.423,.308,.537,.163,.54],[1.59,.302,.498,.15,.54],[1.864,.259,.406,.13,.58],
    [2.251,.159,.306,.113,.63],[2.423,.113,.259,.112,.62],[2.607,.087,.218,.109,.58],
    [2.661,.088,.202,.101,.62],[2.695,.105,.177,.075,.73],[2.706,.129,.146,.011,.93]],
  rb9:[
    [.723,.114,.663,.245,.39],[1.043,.228,.675,.226,.38],[1.23,.32,.671,.205,.38],
    [1.288,.35,.669,.196,.39],[1.332,.361,.628,.184,.47],[1.39,.37,.609,.177,.48],
    [1.552,.372,.604,.163,.53],[1.84,.359,.595,.148,.53],[2.169,.372,.575,.139,.51],
    [2.342,.39,.54,.135,.53],[2.398,.411,.504,.1,.75],[2.412,.45,.478,.028,.92]],
  mp427:[
    [.74,.116,.647,.227,.37],[1.053,.251,.632,.22,.39],[1.312,.329,.611,.197,.47],
    [1.538,.359,.598,.18,.49],[1.824,.383,.584,.163,.53],[2.118,.382,.556,.147,.58],
    [2.301,.382,.532,.141,.56],[2.393,.402,.509,.124,.59],[2.415,.428,.481,.066,.83],
    [2.421,.449,.461,.014,.92]],
  bgp001:[
    [.765,.105,.615,.212,.39],[.998,.177,.607,.202,.42],[1.296,.297,.576,.169,.51],
    [1.578,.298,.514,.143,.54],[1.913,.261,.439,.125,.53],[2.182,.251,.408,.113,.6],
    [2.283,.268,.397,.108,.67],[2.318,.301,.37,.075,.78],[2.328,.326,.348,.014,.94]],
  f2004:[
    [.711,.086,.593,.21,.4],[.972,.159,.584,.184,.44],[1.238,.216,.555,.148,.53],
    [1.531,.223,.478,.118,.54],[1.851,.185,.367,.097,.56],[2.016,.169,.33,.082,.57],
    [2.117,.183,.307,.078,.63],[2.149,.216,.277,.049,.74],[2.158,.233,.252,.014,.97]],
  mp44:[
    [.671,.068,.498,.237,.33],[.913,.078,.441,.189,.36],[1.12,.077,.364,.159,.39],
    [1.381,.079,.286,.138,.37],[1.683,.086,.203,.124,.34],[1.867,.09,.166,.115,.39],
    [1.94,.098,.152,.105,.48],[1.962,.108,.142,.066,.58],[1.967,.119,.13,.029,.9]]
};
export function badge(m,kind){
  const ink=m.orange.color.getHSL({}).l<.52?'#fafaf7':'#14191d';
  const decal=label((g,w,h)=>{
    title(g,m.number,w*.526,h*.529,w*.802,h*.814,ink==='#14191d'?'#f6f3ef':'#12171e');
    title(g,m.number,w*.493,h*.48,w*.802,h*.814,ink);
  },512,512);
  decal.name=kind;return decal;
}
export function survivalCell(car,m,l){
  const {front,rear,id,modern,drop,tip,low}=l;
  const o=group(car,'Survival cell · '+id);
  const aft=rear-.217;
  const back=spline([[aft,.166,.381,.091,.67],[rear,.146,.418,.139,.72],
    [rear+.52,.09,low?.338:.418,.175,.69],[-.68,.068,.55-drop,.284,.61],[-.432,.058,.692-drop,.336,.59]]);
  const bow=spline([[.518,.062,.668-drop,.249,.42],...cuts[id]]);
  function profile(x){
    if(x<=-.432)return back(x);
    if(x>=.518)return bow(x);
    const [bot,top,width,r]=cellSection(x);
    return [bot,top-drop,width,r];
  }
  function skin(x,a,h=0){
    const [bot,top,w,e]=profile(x);
    const t=power(Math.cos(a),e);
    const flat=low?1:1-.18*Math.max(0,-t)**2*Math.max(0,Math.min(1,(tip-.39-x)/.92));
    const notch=id==='rb9'?.037*Math.sin(Math.min(Math.max(0,(x-1.12)/.37),1)*Math.PI)*
      Math.max(0,t)**3*(1-Math.abs(Math.sin(a))**.56):0;
    return [x,(bot+top)*.5+((top-bot)*.5+h)*t-notch,(w+h)*flat*power(Math.sin(a),e)];
  }
  const roof=(x,z,h=.002)=>{
    const [,,w,r]=profile(x);
    return skin(x,Math.asin(power(Math.max(-.98,Math.min(.98,z/w)),1/r)),h);
  };
  patch(o,low?m.orange:m.carbon,68,68,(u,v)=>skin(mix(aft,-.432,u),tau*v),true);
  oval(o,m.hole,[aft,.275,0],[.008,.106,.089]);
  const strip=l.active?.012:low?.065:.028;
  const ranges=[[-.432,-.278,16],[-.278,.358,80],[.358,.519,20],[.519,front-.218,66],
    [front-.218,front+.08,44],[front+.08,tip-.118,74],[tip-.118,tip,38]];
  for(const [a,b,n] of ranges){
    joined(o,n,u=>{
      const x=mix(a,b,u),lip=cellOpening(x);
      const p=Math.max(0,Math.min(1,(x-.477)/(tip-.477)));
      const split=l.active?1.33+.734*p:low?2.49:1.15+(modern?.94:.69)*p;
      return [lip,split-strip,split,tau-split,tau-split+strip,tau-lip];
    },[[m.orange,24],[m.ember,2],[low?m.orange:m.carbon,46],[m.ember,2],[m.orange,24]],
    (u,t)=>skin(mix(a,b,u),t),a!==-.278);
  }
  oval(o,m.carbon,[tip,profile(tip)[1]-.005,0],[.0015,.007,.021]);
  const mark=label((g,w,h)=>apex(g,w*.5,h*.5,w*.94,h*.83,m.orange.color.getHSL({}).l<.51?'#f2f4f6':'#1c2126'));
  const brand=label((g,w,h)=>title(g,'R A C I N G',w*.5,h*.5,w*.84,h*.63,'#f5f1e7',false));
  const station=l.active?1.189:low?.834:id==='rb9'?1.679:front-.103;
  patch(o,badge(m,'Nose number'),34,28,(u,v)=>roof(station+.113-.226*v,(.5-u)*.227,.0032));
  const textAt=l.active?1.962:low?1.396:id==='rb9'?1.977:tip-.448;
  patch(o,mark,32,14,(u,v)=>roof(textAt-.082*v,(.5-u)*(low?.19:.165),.0027));
  // Use the same station and camber for the coloured tip, surface panel
  // fasteners and camera hardware, so nothing floats above the chassis.
  if(id==='rb19'||id==='rb9'||low||id==='bgp001'){
    const x0=low?.401:id==='bgp001'?tip-.234:tip-.338;
    const x1=low?.71:tip;
    patch(o,m.ember,34,38,(u,v)=>{
      const angle=(v-.5)*(low?3.49:3.69);
      return skin(mix(x0+(low?-.058:.097)*Math.abs(Math.sin(angle)),x1,u),angle,.0016);
    });
  }
  for(const s of S){
    const loc=modern?.819:.795;
    if(!low)patch(o,brand,24,7,(u,v)=>skin(loc+s*(u-.5)*.276,s*mix(1.54,1.296,v),.0033));
    for(const x of [.581,front-.244,front+.276,tip-.14]){
      path(o,m.satin,Array.from({length:19},(_,i)=>skin(x,s*i*.129,.0007)),.00106);
      oval(o,m.titanium,skin(x-.016,s*.374,.0016),[.0037,.0021,.0039]);
    }
    if(l.active){
      const k=front+.214,level=profile(k)[1]-.082;
      box(o,m.carbon,[k,level,s*.191],[.085,.032,.15]);
      oval(o,m.carbon,[k+.03,level,s*.191],[.039,.016,.077]);
      oval(o,m.hole,[k+.062,level,s*.216],[.008,.011,.016]);
      oval(o,m.steel,[k+.068,level,s*.217],[.003,.006,.008]);
    }else if(modern){
      const k=front-.199,y=profile(k)[1]-.084;
      box(o,m.carbon,[k,y,s*.203],[.057,.024,.11]);
      oval(o,m.satin,[k,y,s*.286],[.061,.024,.059]);
      oval(o,m.hole,[k+.056,y,s*.284],[.009,.016,.02]);
      oval(o,m.steel,[k+.062,y+.003,s*.284],[.005,.006,.006]);
    }
  }
  if(l.active){
    const x=front+.17,y=profile(x)[1];
    for(const s of S)path(o,m.satin,[[x,y-.004,s*.024],[x-.005,y+.098,s*.018],[x-.009,y+.116,0]],.0018);
    rod(o,m.titanium,[x-.01,y+.114,0],[x-.008,y+.213,0],.0019,.0011);
    rod(o,m.satin,[x-.013,y+.116,0],[x+.081,y+.116,0],.0022);
    const p=roof(.697,0);
    oval(o,m.satin,p,[.026,.008,.015]);
    rod(o,m.satin,p,[.68,p[1]+.114,0],.0022,.001);
    patch(o,m.ember,12,8,(u,v)=>roof(2.536-.06*v,(u-.5)*.044,.0026));
  }else if(!low){
    const x=front+.174,h=profile(x)[1];
    path(o,m.titanium,[[x,h-.009,0],[x-.005,h+.132,0],[x+.009,h+.145,0],[x+.042,h+.145,0]],.0031);
    rod(o,m.steel,[x-.021,h+.145,0],[x+.082,h+.145,0],.0023);
    rod(o,m.steel,[x-.007,h+.099,0],[x+.037,h+.099,0],.0017);
    for(const k of [.686,.878]){
      const y=profile(k)[1];
      oval(o,m.black,[k,y,0],[.019,.004,.011]);
      rod(o,m.satin,[k,y,0],[k-.019,y+.111,0],.0033,.0012);
    }
  }
}
