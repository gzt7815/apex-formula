import {S,tau,mix,spline,group,patch,plate,path,rod,box,oval,label,apex,title} from './studio.js';
import {foil} from './aero.js';
import {badge} from './survival-cell.js';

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

export function frontPlanes(car,m,l){
  const {id,span,tip,modern,active,low}=l;
  const air=group(car,'Front wing · '+id),v10=id==='f2004';
  const lightPlate=low||id==='bgp001'||id==='mp427';
  const serial=label((g,w,h)=>title(g,m.number,w*.5,h*.5,w*.54,h*.78,lightPlate?'#21252a':'#e7e6df'));
  serial.name='Endplate serial';
  const text=logo();
  // Span, lengthwise setback, local chord, leading and trailing heights.
  const sf26=[[0,-.061,.351,.082,.187],[.122,-.044,.38,.088,.197],
    [.254,-.007,.406,.101,.238],[.41,.048,.431,.122,.288],
    [.574,.089,.451,.141,.282],[.694,.117,.452,.153,.234],[.73,.124,.442,.151,.21]];
  const rb19=[[0,-.061,.383,.069,.17],[.129,-.037,.401,.082,.183],
    [.252,-.001,.449,.112,.24],[.45,.052,.478,.136,.281],
    [.621,.089,.453,.139,.26],[.743,.136,.438,.118,.215],
    [.874,.176,.414,.101,.19],[1,.202,.408,.097,.167]];
  const base=active?sf26:id==='rb19'?rb19:null;
  const outside=active?.731:span-.016;
  const rake=low?.063:v10?.098:.085;
  const tipY=low?.104:v10?.113:.143;
  const section=spline(base??[[0,-.063,.341,rake,tipY],
    [.178,-.047,.351,rake,tipY+.021],[outside*.5,-.012,.388,rake+.036,tipY+.118],
    [outside*.722,.042,.434,rake+.025,tipY+.123],[outside*.904,.069,.448,rake+.026,tipY+.094],
    [outside,.081,.429,rake+.018,tipY+.075]]);
  const levels=active?[0,.53,.783,1]:low?[0,.62,1]:v10?[0,.464,.771,1]:
    id==='rb9'?[0,.382,.579,.752,.887,1]:[0,.436,.675,.849,1];
  const flap=active?hinge(air,'Front flap',tip-.291,.178):air;
  function point(z,t){
    const [sweep,chord,h,k]=section(Math.abs(z));
    return [tip-sweep-chord*t,mix(h,k,.34*t+.66*t*t),z];
  }
  const gap=active?.142:modern?.121:low?.122:.17;
  const plane=foil(air,low?m.orange:m.carbon,(u,t)=>point((u-.5)*outside*2,t*levels[1]),.0145,112);
  patch(air,m.ember,86,3,(u,v)=>plane(u,.955+v*.045,1,.0011));
  for(const s of S){
    for(let j=1;j<levels.length-1;j++){
      const surface=foil(flap,low?m.ember:m.carbon,(u,t)=>{
        const q=point(s*mix(gap,outside,u),mix(levels[j]-.026,levels[j+1],t));
        q[1]+=.015+.005*j-.003*t;
        return q;
      },.0088,64);
      if(j===levels.length-2){
        patch(flap,m.orange,52,3,(u,v)=>surface(u,.858+.142*v,1,.0013));
        patch(flap,text,29,7,(u,v)=>surface(.427+s*(.5-u)*.418,.196+.59*v,1,.0017));
      }
    }
    if(active)patch(air,m.ember,35,2,(u,v)=>plane(.5+s*(.18+.284*u),.081+.028*v,1,.00075));
    if(modern){
      // Pilons straddle the nose and leave the central air passage open.
      plate(air,m.carbon,[[tip-.023,.179],[tip-.079,.086],[tip-.221,.097],[tip-.301,.231],
        [tip-.261,.234],[tip-.191,.141],[tip-.093,.144]],s*.087,.012,.0033);
    }else if(!low){
      const y={rb9:.441,mp427:.438,bgp001:.315,f2004:.243}[id];
      const z=v10?.073:.096;
      plate(air,m.carbon,[[tip-.026,y],[tip-.083,rake],[tip-.25,rake+.021],
        [tip-.335,y+.027],[tip-.276,y+.029],[tip-.166,y-.004]],s*z,.019,.004);
    }
    // Endplate edge and vertical fence. In 2026 the endplate terminates
    // inboard of the tyre and the extra span is a rolled footplate.
    const [x0,y0]=point(s*outside,0),[x1,y1]=point(s*outside,1);
    const top=active?.32:modern?.287:low?.212:v10?.247:.285;
    plate(air,modern?m.carbon:m.orange,
      [[x0+.006,y0-.02],[x0+.016,top-.113],[x0-.068,top-.023],[x0-.14,top],
       [x1-.047,top-.002],[x1-.064,y1-.018],[x1-.039,y0-.045],[x0-.038,y0-.045]],
      s*outside,.011,.0035);
    patch(air,serial,24,8,(u,v)=>[mix(x1-.007,x0-.095,.5+s*(u-.5)),mix(top-.101,top-.03,v),s*(outside+.0095)]);
    if(active){
      patch(air,m.carbon,46,24,(u,v)=>{
        const a=.048*Math.sin(Math.PI*v*1.64-.317)+.051;
        return [mix(x0-.007,x1-.041,u)-.012*v,mix(.069,.084,u)+a*.807,s*(outside+v*(span-outside))];
      });
      path(air,m.titanium,Array.from({length:12},(_,i)=>{
        const t=i/11;return [mix(x0,x1,t),.149+.018*t,s*(span-.046)];
      }),.0037);
      const [x,y]=point(.612,.546);
      plate(air,m.satin,[[x+.017,y-.01],[x+.022,y+.079],[x-.01,y+.101],[x-.038,y+.069],[x-.019,y]],s*.612,.009);
      rod(air,m.titanium,[x,y+.082,s*.612],[x-.14,y+.106,s*.615],.0052);
      oval(air,m.steel,[x-.134,y+.105,s*.612],[.012,.011,.013]);
    }else{
      foil(air,m.carbon,(u,t)=>[mix(x0,x1-.063,t),y0-.045+.007*Math.cos(u*tau),s*(outside-.053+.069*u)],.006,16);
      if(!modern&&!low){
        for(const [lane,rise] of [[.109,.092],[.218,.163]]){
          const z=outside-lane;
          foil(air,lane<.2?m.orange:m.carbon,(u,t)=>[x0+.027-.204*t-.011*u,
            y0+rise+.05*t*t,s*(z+lane*u)],.008,20);
          plate(air,m.carbon,[[x0+.01,y0],[x0-.075,y0+rise+.051],[x0-.152,y0+rise+.052],[x0-.116,y0]],s*z,.008);
        }
      }
    }
    for(const f of [.301,.72,.921]){
      const z=outside*f,base=point(s*z,.385),end=point(s*z,.944);
      end[1]+=.023;
      plate(air,m.satin,[[base[0],base[1]],[base[0]-.011,base[1]+.032],
        [end[0],end[1]+.012],[end[0]-.018,end[1]],[base[0]-.027,base[1]]],s*z,.004,.001);
    }
  }
}

export function tailPlanes(car,m,l){
  const {modern,active,low,id,rear,rearEdge:x,tailSpan:w}=l;
  const o=group(car,'Rear wing · '+id);
  const high=!modern&&!low&&id!=='f2004';
  const cap=active?.899:modern?.943:high?.952:low?.923:.795;
  const chord=active?.533:modern?.456:low?.375:.336;
  const front=x+chord;
  const inner=modern?w-.013:w-.009;
  const start=modern?cap-.211:cap-.224;
  const crown=(z,t)=>{
    const k=Math.abs(z/w);
    return start+(modern?.059*k*k:0)+(.072-.022*k*k)*t*t;
  };
  const base=foil(o,active?m.carbon:m.orange,(u,t)=>{
    const z=(u-.5)*2*inner;
    return [front-.604*chord*t,crown(z,t),z];
  },.019,96);
  const flexible=l.spec.wing;
  const joint=flexible?hinge(o,'DRS hinge',x+.044,cap-.014):o;
  const width=active?w-.011:modern?w-.132:w-.014;
  const startAt=x+chord*.457;
  const face=foil(joint,low||id==='bgp001'?m.ember:m.black,(u,t)=>{
    const z=(u-.5)*width*2,notch=modern?.012*Math.max(0,1-Math.abs(z)/.031):0;
    return [mix(startAt,x+notch,t),mix(crown(z,1)+.017,cap-notch,t*(.781+.219*t)),z];
  },.012,94);
  patch(joint,m.orange,74,3,(u,v)=>face(u,.937+.063*v,1,.0014));
  const mark=logo();
  mark.name='Rear identity';
  patch(joint,mark,72,18,(u,v)=>face(.103+.794*u,.103+.767*v,-1,.0021));
  const number=badge(m,'Endplate number');
  for(const s of S){
    if(active)patch(joint,m.ember,21,2,(u,v)=>face(.5+s*(.326+.165*u),.81+.023*v,1,.0021));
    if(modern){
      const bottom=active?.355:.411;
      const fence=(u,v,e=0)=>{
        const d=active?.254:.173;
        return [mix(x+.023+.303*(1-v),front-.024+.036*(1-v),u),
          mix(bottom+.041*u,cap-.018+.013*u,v),
          s*(w-.009-(1-v)*d-.017*Math.sin(v*Math.PI)+e)];
      };
      patch(o,m.carbon,30,32,(u,v)=>fence(u,v));
      for(const u of [0,1])path(o,m.satin,Array.from({length:18},(_,i)=>fence(u,i/17)),.006);
      path(o,m.lamp,Array.from({length:10},(_,i)=>fence(0,.811+.177*i/9,.005)),.0066);
      if(!active){
        // Rounded shoulders fold out from the mainplane. The narrower DRS
        // flap rotates in the gap between the fixed tip sections.
        patch(o,m.orange,36,22,(u,v)=>{
          const a=Math.PI*.5*v;
          const [X,Y,Z]=base(.5+s*.377,u);
          return [X-.064*v,Y+.09*(1-Math.cos(a)),Z+s*.145*Math.sin(a)];
        });
        for(let j=0;j<2;j++)
          foil(o,m.carbon,(u,t)=>[rear-.217-.239*t-.029*u,.306+.134*j+.079*t+.053*u,s*(.09+.389*u)],.01,35);
      }
      patch(o,number,19,14,(u,v)=>fence(.48+s*(u-.5)*.436,.502+v*.286,.005));
    }else{
      const lower=low?.259:.292;
      const edge=high?.14:.054;
      plate(o,low?m.ember:m.orange,[[x-.006,cap+.013],[front+.014,cap+.013],[front+.034,cap-.147],
        [front-.023,cap-.317],[front-.042,lower],[x+.013,lower],[x+.015,cap-.351],
        [x+edge,cap-.281],[x-.006,cap-.234]],s*w,.011,.003);
      patch(o,number,22,18,(u,v)=>[x+chord*(.5+s*(u-.5)*.674),cap-.204+.186*v,s*(w+.010)]);
      for(let j=0;j<(high?5:2);j++)
        path(o,m.dark,[[front-.112,cap-.047-.025*j,s*(w+.009)],[front+.006,cap-.048-.025*j,s*(w+.009)]],.0031);
      foil(o,low?m.ember:m.carbon,(u,t)=>[x+.345-.334*t,.315+.055*t+.038*u,s*(.051+(w-.059)*u)],.011,33);
    }
    if(active||!modern){
      const z=s*(active?.099:low?.123:.07);
      plate(o,m.carbon,[[rear-.068,.335],[rear-.132,.43],[front-.017,start+.042],[startAt+.026,start+.031],
        [front-.078,start-.078],[rear-.224,.384],[rear-.231,.318]],z,.016,.004);
    }
  }
  if(id==='rb19')
    plate(o,m.carbon,[[rear-.092,.383],[front+.03,.691],[front-.083,.84],[front-.201,.838],
      [front-.126,.774],[front-.06,.654],[rear-.169,.379]],0,.038,.005);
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
