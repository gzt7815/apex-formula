import {S,tau,mix,power,spline,group,joined,patch,plate,box,path,rod,oval,label,title,apex} from './studio.js';
import {cellSection,cellOpening} from './body.js';

// Longitudinal stations in the front structure, starting at the scuttle.
// X, keel, crown, half breadth, roundness. The step of the RB9, the
// continuous McLaren ramp and the Ferrari wedge need different sections.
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
    [1.423,.308,.537,.163,.54],[1.59,.307,.506,.15,.486],[1.864,.258,.423,.131,.501],
    [2.251,.171,.314,.117,.533],[2.423,.141,.274,.106,.517],[2.607,.112,.222,.092,.528],
    [2.661,.109,.202,.077,.611],[2.695,.117,.177,.051,.741],[2.706,.133,.148,.014,.918]],
  rb9:[
    [.723,.114,.663,.245,.39],[1.043,.228,.675,.226,.38],[1.23,.32,.671,.205,.38],
    [1.288,.35,.669,.196,.39],[1.332,.361,.628,.184,.47],[1.39,.37,.609,.177,.48],
    [1.552,.372,.604,.163,.53],[1.84,.373,.595,.148,.53],[2.169,.402,.575,.139,.51],
    [2.342,.427,.526,.138,.79],[2.398,.441,.488,.123,.81],[2.412,.458,.471,.035,.94]],
  mp427:[
    [.74,.116,.647,.227,.37],[1.053,.251,.632,.22,.39],[1.312,.329,.611,.197,.47],
    [1.538,.359,.598,.18,.49],[1.824,.383,.571,.163,.53],[2.118,.391,.537,.147,.58],
    [2.301,.404,.494,.141,.56],[2.393,.418,.472,.124,.59],[2.415,.434,.466,.066,.83],
    [2.421,.449,.461,.014,.92]],
  bgp001:[
    [.765,.105,.615,.212,.39],[.998,.177,.607,.202,.42],[1.296,.297,.576,.169,.51],
    [1.578,.298,.514,.143,.54],[1.913,.261,.439,.125,.53],[2.182,.251,.408,.113,.6],
    [2.283,.268,.397,.108,.67],[2.318,.301,.37,.075,.78],[2.328,.326,.348,.014,.94]],
  f2004:[
    [.711,.086,.593,.21,.4],[.972,.159,.584,.184,.44],[1.238,.216,.555,.148,.53],
    [1.531,.223,.478,.118,.54],[1.851,.185,.367,.097,.56],[2.016,.169,.33,.082,.57],
    [2.117,.183,.307,.078,.63],[2.149,.216,.277,.049,.74],[2.158,.233,.252,.014,.97]]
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
  const {front,rear,id,modern,drop,tip}=l;
  const o=group(car,'Survival cell · '+id);
  const aft=rear-.217;
  const back=spline([[aft,.166,.381,.091,.67],[rear,.146,.418,.139,.72],
    [rear+.52,.09,.418,.175,.69],[-.68,.068,.55-drop,.284,.61],[-.432,.058,.692-drop,.336,.59]]);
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
    const flat=1-.18*Math.max(0,-t)**2*Math.max(0,Math.min(1,(tip-.39-x)/.92));
    const notch=id==='rb9'?.037*Math.sin(Math.min(Math.max(0,(x-1.12)/.37),1)*Math.PI)*
      Math.max(0,t)**3*(1-Math.abs(Math.sin(a))**.56):0;
    return [x,(bot+top)*.5+((top-bot)*.5+h)*t-notch,(w+h)*flat*power(Math.sin(a),e)];
  }
  const roof=(x,z,h=.002)=>{
    const [,,w,r]=profile(x);
    return skin(x,Math.asin(power(Math.max(-.98,Math.min(.98,z/w)),1/r)),h);
  };
  patch(o,m.carbon,68,68,(u,v)=>skin(mix(aft,-.432,u),tau*v),true);
  oval(o,m.hole,[aft,.275,0],[.008,.106,.089]);
  const strip=l.active?.012:.028;
  const bull=id==='rb19'||id==='rb9',pointed=id==='bgp001';
  const colourAt=tip-(bull?.337:pointed?.107:.118);
  const ranges=[[-.432,-.278,16],[-.278,.358,80],[.358,.519,20],[.519,front-.218,66],
    [front-.218,front+.08,44],[front+.08,colourAt,74],[colourAt,tip,38]];
  for(const [a,b,n] of ranges){
    if(pointed&&a>=.358){
      // The two dark keylines converge in plan, making a rounded U
      // around the white nose. Wrap fluorescent paint below both.
      joined(o,n,u=>{
        const x=mix(a,b,u),p=Math.min(1,Math.max(0,(x-.358)/(tip-.358)));
        const fade=Math.min(1,Math.max(0,(x-.358)/.204));
        const round=Math.min(1,Math.max(0,(x-(tip-.184))/.184));
        const z=(.831+.169*p)*Math.sqrt(1-round**2);
        const inner=Math.max(.001,z-.299*round);
        const line=inner+Math.min(.161,.143*fade)*(1-round**5);
        const band=line+(.253+.551*p)*fade+1.26*round;
        return [0,inner,line,band,2.315,tau-2.315,tau-band,tau-line,tau-inner,tau];
      },[[m.orange,23],[m.black,5],[m.ember,9],[m.orange,16],[m.carbon,25],
        [m.orange,16],[m.ember,9],[m.black,5],[m.orange,23]],(u,t)=>skin(mix(a,b,u),t),true);
      continue;
    }
    if(id==='mp427'&&a>=.519){
      // The red lip wraps up and around the tip to meet the underside.
      joined(o,n,u=>{
        const x=mix(a,b,u),p=(x-.519)/(tip-.519);
        const around=Math.max(0,Math.min(1,(x-tip+.182)/.154));
        const limit=(1.423+.287*p)*(1-around**3);
        const width=.091+.174*p+.979*around;
        return [0,limit,limit+width,tau-limit-width,tau-limit,tau];
      },[[m.orange,24],[m.ember,11],[m.carbon,38],[m.ember,11],[m.orange,24]],
        (u,t)=>skin(mix(a,b,u),t),true);
      continue;
    }
    if(id==='f2004'&&a>=.519){
      patch(o,m.orange,n,85,(u,v)=>skin(mix(a,b,u),tau*v),true);
      continue;
    }
    if(a===colourAt&&bull){
      // Solid nose paint right through the tip, without an overlapping
      // cap or a decal bridging the curved end of the crash structure.
      patch(o,m.ember,n,86,(u,v)=>skin(mix(a,b,u),tau*v),true);
      continue;
    }
    joined(o,n,u=>{
      const x=mix(a,b,u),lip=cellOpening(x);
      const p=Math.max(0,Math.min(1,(x-.477)/(tip-.477)));
      const split=l.active?1.33+.734*p:1.15+(modern?.94:.69)*p;
      return [lip,split-strip,split,tau-split,tau-split+strip,tau-lip];
    },[[m.orange,24],[m.ember,2],[m.carbon,46],[m.ember,2],[m.orange,24]],
    (u,t)=>skin(mix(a,b,u),t),a!==-.278);
  }
  const cap=bull||pointed||id==='mp427'?m.ember:m.orange;
  // Close each terminal ring with its own section rather than a
  // generic black sphere on the painted crash structure.
  patch(o,cap,5,62,(u,v)=>{
    const [x,y,z]=skin(tip,v*tau),[bottom,top]=profile(tip);
    return [x+.0016*(1-u*u),mix((bottom+top)/2,y,u),z*u];
  },true);
  if(id==='mp427')oval(o,m.dark,[tip+.001,.456,0],[.003,.006,.019]);
  if(pointed){
    oval(o,m.hole,[tip-.003,.335,0],[.004,.009,.024]);
    for(const s of S)oval(o,m.carbon,[tip-.313,.241,s*.071],[.039,.023,.023]);
    for(const s of S)plate(o,m.orange,[[1.713,s*.11],[1.556,s*.118],[1.566,s*.214],[1.666,s*.201]],.416,.012,.003,true);
  }
  const mark=label((g,w,h)=>apex(g,w*.5,h*.5,w*.94,h*.83,id!=='mp427'&&m.orange.color.getHSL({}).l<.51?'#f2f4f6':'#1c2126'));
  const brand=label((g,w,h)=>title(g,'R A C I N G',w*.5,h*.5,w*.84,h*.63,'#f5f1e7',false));
  const station=l.active?1.189:id==='rb9'?1.679:id==='rb19'?1.186:front-.103;
  patch(o,badge(m,'Nose number'),34,28,(u,v)=>roof(station+.113-.226*v,(.5-u)*.227,.0032));
  const textAt=l.active?1.962:id==='rb9'?1.977:tip-.448;
  patch(o,mark,32,14,(u,v)=>roof(textAt-.082*v,(.5-u)*.165,.0027));
  if(id==='rb19'){
    oval(o,m.dark,roof(tip-.066,0,.002),[.011,.0028,.009]);
    for(const s of S){
      const stripe=(u,v)=>skin(.635+u*.545,s*(1.247+.133*u+.031*v),.0027);
      patch(o,m.ember,32,4,stripe);
    }
  }
  for(const s of S){
    const loc=modern?.819:.795;
    if(pointed)continue;
    if(id==='rb9'){
      patch(o,m.red,54,7,(u,v)=>skin(.526+1.565*u,s*(1.42+.165*v+.134*u),.0023));
      patch(o,m.steel,54,5,(u,v)=>skin(.526+1.565*u,s*(1.586+.062*v+.134*u),.0025));
    }else patch(o,brand,24,7,(u,v)=>skin(loc+s*(u-.5)*.276,s*mix(1.44,1.209,v),.0033));
    for(const x of (l.active?[.581,front+.129,tip-.216]:[.581,front-.244,front+.276,tip-.14])){
      path(o,m.satin,Array.from({length:19},(_,i)=>skin(x,s*i*.129,.0007)),l.active?.00058:.00106);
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
  }else{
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
