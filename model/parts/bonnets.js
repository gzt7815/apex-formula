import {S,tau,mix,spline,power,group,patch,joined,plate,path,box,rod,oval,label,apex,title} from './studio.js';
import {badge} from './survival-cell.js';

// X travels from the gearbox to the roll hoop. Different shoulders change
// the shape of the cooling outlet as well as the plan-view silhouette.
const shapes={
  //      intake width, crest, tail height, spine breadth, shoulder, crown, lip taper
  apex:   [.082,.961,.625,.035,.298,.575,.54],
  rb19:   [.114,.963,.684,.047,.302,.627,.13],
  rb9:    [.088,.956,.486,.024,.258,.581,.63],
  mp427:  [.095,.946,.512,.029,.265,.574,.19],
  bgp001: [.093,.94,.449,.042,.256,.532,.24],
  f2004:  [.082,.919,.447,.056,.238,.521,.68]
};

function turboDeck(o,m,l){
  const [aft,fwd]=[l.rear-.044,-.235];
  const curve=spline([[aft,.322,.141,.167],[-1.501,.357,.256,.116],[-1.118,.453,.352,.098],
    [-.674,.537,.371,.131],[-.379,.554,.334,.181],[fwd,.55,.278,.217]]);
  const top=(x,a,e=0)=>{
    const [y,w,b]=curve(x);
    return [x,b+(y-b)*power(Math.cos(a),.57),w*power(Math.sin(a),.59)*(1+e)];
  };
  patch(o,m.orange,74,58,(u,v)=>top(mix(aft,fwd,u),(v-.5)*Math.PI));
  const hoop=plate(o,m.orange,[[-.824,.495],[-.758,.579],[-.571,.808],[-.494,.841],
    [-.446,.84],[-.403,.813],[-.331,.506]],0,.067,.019);
  hoop.name='Low roll hoop';
  const mark=label((g,w,h)=>apex(g,w*.5,h*.5,w*.83,h*.8,'#16191c'));
  for(const s of S){
    path(o,m.orange,[[-.327,.536,s*.171],[-.354,.588,s*.103],[-.431,.769,s*.044],[-.492,.805,0]],.037);
    patch(o,mark,18,6,(u,v)=>[-.513+s*(u-.5)*.196,.601+.072*v,.055*s]);
    patch(o,m.ember,27,24,(u,v)=>top(-1.255+.43*u+.236*v,s*mix(.006,1.28,v),.009));
    for(let j=0;j<3;j++)rod(o,m.steel,[-1.369,.271+j*.043,s*.223],[l.rear+.036,.23+j*.042,s*.152],.028,.033);
    rod(o,m.titanium,[l.rear+.187,.339,s*.176],[l.rear-.171,.282,s*.223],.043,.051,36);
    rod(o,m.hole,[l.rear-.17,.282,s*.223],[l.rear-.173,.281,s*.223],.044,.044,36);
    box(o,m.satin,[l.rear-.153,.349,s*.087],[.323,.086,.069]);
  }
  path(o,m.ember,[[-.511,.56,0],[-.526,.621,0],[-.575,.628,0],[-.591,.547,0]],.006);
}

export function engineCover(car,m,l){
  const {id,rear,low,drop,active,modern}=l,bull=id==='rb19';
  const o=group(car,'Engine cowling · '+id);
  if(low){turboDeck(o,m,l);return;}
  const [b,h,end,z,span,crown,taper]=shapes[id];
  const tail=rear+(active?.132:bull?.046:.103),at=-.389;
  const stations=spline([
    [tail,end,.127,.132,end-.114,.312],
    [tail+.153,end+.037,.087,.181,end-.096,.232],
    [tail+.396,mix(end,h,.243),z,.211,mix(end-.053,crown,.4),.181],
    [-1.008,mix(end,h,bull?.76:.657),z+.011,span,crown,.167],
    [-.719,h-.048,b*.772,span+.039,.643-drop,.258],
    [-.516,h-.006,b*.987,.315,.691-drop,.356],
    [at,h-.008,b,.303,.696-drop,.408],
    [-.355,.722-drop,.142,.297,.677-drop,.424],
    [-.216,.701-drop,.173,.263,.65-drop,.471]
  ]);
  const point=(x,t,s,e=0)=>{
    const [height,neck,width,y,bottom]=stations(x);
    const axis=spline([[0,0,height],[1,neck*.426,height-.006],[2,neck,mix(y,height,.777)],
      [3,neck+(width-neck)*.373,mix(y,height,.172)],[4,width,y],[5,width+.026,y-.095],
      [6,width*.84,bottom],[7,.088,bottom-.067],[8,0,bottom-.071]]);
    const [w,p]=axis(t);
    return [x,p+e*Math.cos(Math.PI*t/8),s*(w+e*Math.sin(Math.PI*t/8))];
  };
  const fin=badge(m,'Fin number');
  const inscription=label((g,w,h)=>title(g,id==='f2004'?'V 1 0':modern?'A P E X':'V 8',w*.5,h*.5,w*.87,h*.69,'#f5f3ee',false));
  for(const s of S){
    for(const [x1,x2,n] of [[tail,-.531,85],[-.531,at,22],[at,-.355,11],[-.355,-.216,15]]){
      joined(o,n,u=>{
        const x=mix(x1,x2,u);
        const lower=4.276+.14*Math.cos(x*3.6);
        return [0,lower,lower+.101,5.7,8];
      },[[m.orange,43],[m.ember,3],[m.black,18],[m.carbon,22]],(u,v)=>point(mix(x1,x2,u),v,s));
    }
    const station=tail+.415;
    patch(o,fin,30,16,(u,v)=>point(station+s*(u-.5)*.268,mix(3.832,1.225,v),s,.0046));
    patch(o,inscription,36,8,(u,v)=>point(-.824+s*(u-.5)*(modern?.38:.216),mix(3.592,2.135,v),s,.0043));
    patch(o,m.hole,4,53,(u,v)=>{
      const [x,y,z]=point(tail,v*8,s);
      return [x+.011*u,mix(y,end-.135,u),z*(1-u)];
    });
    path(o,m.carbon,Array.from({length:33},(_,i)=>point(tail,i/4,s)),.006);
    path(o,m.satin,Array.from({length:22},(_,i)=>point(-.565,i*.222,s,.001)),.0012);
    if(active){
      path(o,m.ember,[[-.509,.917,s*.048],[-.771,.839,s*.079],[-1.021,.752,s*.097],
        [-1.285,.652,s*.135]],.004);
    }else if(bull||id==='rb9'||id==='mp427'){
      const x=tail+.156;
      plate(o,m.orange,[[x,end+.031],[-1.174,h-.167],[-.969,h-.086],
        [-.688,h-.019],[-.864,h-.143],[x,end-.072]],s*.007,.012,.003);
    }
    if(!modern&&id!=='rb9'&&id!=='mp427'){
      const k=rear+.592;
      rod(o,m.titanium,[k,.348,s*.171],[k-.204,.466,s*.213],.036,.047,36);
      rod(o,m.hole,[k-.204,.466,s*.213],[k-.207,.468,s*.214],.04,.04,36);
    }
  }
  const centre=h-(bull?.107:.108);
  const lip=(a,x,k)=>{
    const c=power(Math.cos(a),.89),q=power(Math.sin(a),.859);
    return [x-.012*c,centre+.106*c*k,k*b*q*(1-taper*c)];
  };
  patch(o,m.orange,14,72,(u,v)=>{
    const a=tau*v,side=a<Math.PI?1:-1;
    const p=lip(a,at+.015,1),q=point(-.539,Math.min(a,tau-a)/Math.PI*3.497,side);
    return p.map((x,i)=>mix(x,q[i],u));
  },true);
  patch(o,m.black,7,72,(u,v)=>lip(v*tau,at+.015+.005*Math.sin(u*Math.PI),1-.119*u),true);
  patch(o,m.carbon,12,72,(u,v)=>lip(v*tau,at+.015-.124*u,.881-.177*u),true);
  patch(o,m.hole,3,72,(u,v)=>lip(v*tau,at-.109,.704*u),true);
  if(bull||id==='mp427'){
    rod(o,m.black,[at+.011,centre-.101,0],[at-.004,centre+.101,0],.007);
    for(const s of S)rod(o,m.carbon,[at,centre-.009,0],[at,centre-.073,s*b*.853],.004);
  }
  // Camera pod and aerials sit on the physical roll structure.
  const x=-.565;
  plate(o,m.carbon,[[x-.049,h-.021],[x+.02,h-.021],[x+.039,h+.042],[x-.021,h+.057]],0,.028,.004);
  box(o,m.satin,[x,h+.049,0],[.079,.031,.287]);
  oval(o,m.black,[x+.021,h+.05,0],[.043,.016,.141]);
  for(const s of S){
    box(o,m.ember,[x,h+.049,s*.137],[.084,.032,.017]);
    oval(o,m.hole,[x+.058,h+.05,s*.076],[.011,.009,.014]);
    oval(o,m.steel,[x+.068,h+.053,s*.076],[.002,.003,.004]);
  }
  if(modern){
    // One tail pipe through the heat shield. The surrounding scallops
    // are open to the underside of the engine cover.
    const k=rear-.358,y=active?.486:.497;
    rod(o,m.titanium,[rear+.261,y-.081,0],[k,y,0],.076,.064,48);
    rod(o,m.dark,[k,y,0],[k-.041,y+.005,0],.062,.063,48);
    rod(o,m.hole,[k-.041,y+.005,0],[k-.043,y+.005,0],.057,.057,48);
    for(let i=0;i<6;i++){
      const x=-.748-.034*i;
      oval(o,m.satin,[x,stations(x)[0]+.001,0],[.009,.002,.015]);
    }
  }
}
