import {tau,mix,S,power,spline,group,plate,patch,path,box,rod,oval,label,title} from './studio.js';

// Bulged shoulders transition into a narrow dorsal blade. Below the spine a
// second lobe feeds into the radiator shoulder on either side.
const engine=spline([
  // x, belly, crest, base width, crown width
  [-2.283,.282,.521,.095,.041],[-2.106,.216,.56,.14,.049],[-1.868,.162,.593,.159,.056],
  [-1.594,.134,.644,.196,.064],[-1.277,.123,.716,.243,.08],[-1.068,.141,.76,.294,.086],
  [-.79,.223,.841,.349,.106],[-.612,.305,.91,.366,.133],[-.483,.392,.937,.343,.147],
  [-.371,.484,.946,.29,.148],[-.325,.533,.918,.228,.103],
]);

function shell(x,a,e=0) {
  const [bottom,top,w,cap]=engine(x);
  const t=power(Math.cos(a),.823);
  const widen=1/(1+Math.exp((t-.244)*13));
  const z=power(Math.sin(a),.83)*(mix(cap,w,widen)+e);
  return [x,(top+bottom)/2+(.5*(top-bottom)+e)*t,z];
}

export function powerUnit(car,m) {
  const o=group(car,'Airbox, engine cover & telemetry');
  patch(o,m.orange,92,86,(u,v)=>shell(mix(-2.283,-.325,u),tau*v),true);
  const id=label((g,w,h)=>title(g,'27',w/2,h/2,w*.83,h*.82,'#fff'),512,384);
  const text=label((g,w,h)=>title(g,'S T R A T A',w/2,h/2,w*.968,h*.80,'#13161a'));

  // Slightly triangular ram intake above the driver's head.
  function duct(a,k,x) {
    const c=power(Math.cos(a),.75), sn=power(Math.sin(a),.744);
    return [x-.026*c,.812+.134*k*c,k*.166*sn*(1-.34*c)];
  }
  patch(o,m.orange,10,72,(u,v)=>{
    const p=duct(tau*v,1,-.314), q=shell(-.484,tau*v);
    return p.map((n,j)=>mix(n,q[j],u));
  },true);
  patch(o,m.orange,8,72,(u,v)=>duct(tau*v,1-u*.119,-.314+.019*Math.sin(u*2.43)),true);
  patch(o,m.satin,8,72,(u,v)=>duct(tau*v,.889-.18*u,-.302-.036*u),true);
  patch(o,m.hole,8,72,(u,v)=>duct(tau*v,.72*u,-.337),true);
  rod(o,m.carbon,[-.305,.714,0],[-.345,.924,0],.011);
  rod(o,m.carbon,[-.319,.799,-.143],[-.319,.799,.143],.006);
  // T-camera, optical faces, short cover spine.
  plate(o,m.satin,[[-.528,.92],[-.423,.92],[-.394,1.004],[-.481,1.006]],0,.046);
  box(o,m.black,[-.438,1.012,0],[.115,.046,.289]);
  box(o,m.orange,[-.439,1.035,0],[.109,.007,.289]);
  for(const s of S) {
    box(o,m.satin,[-.38,1.01,s*.118],[.006,.04,.048]);
    oval(o,m.hole,[-.374,1.01,s*.119],[.008,.015,.016]);
    oval(o,m.steel,[-.37,1.015,s*.12],[.004,.004,.005]);
  }
  const blade=[[-.602,.893],[-.663,.911],[-.884,.898],[-1.697,.795],[-1.97,.731],
    [-1.899,.608],[-1.852,.546],[-1.502,.577],[-1.088,.698],[-.744,.817]];
  plate(o,m.black,blade,0,.02,.005);
  path(o,m.ember,blade.slice(1,5).map(([x,y])=>[x,y+.004,0]),.0065);
  for (const s of S) {
    patch(o,id,2,2,(u,v)=>[-1.624+(u-.5)*s*.222,.666+v*.13,s*.017]);
    patch(o,m.carbon,81,24,(u,v)=>{
      const x=mix(-2.276,-.473,u);
      const line=1.28+.62*Math.tanh((x+1.48)*6);
      return shell(x,s*mix(line,Math.PI,v),.002);
    });
    patch(o,m.black,67,4,(u,v)=>{
      const x=mix(-2.138,-.55,u);
      return shell(x,s*((.394+.66*(1-u))+(v-.5)*.268*Math.sin(u*Math.PI)),.0024);
    });
    patch(o,m.pearl,64,4,(u,v)=>{
      const x=mix(-2.088,-.57,u);
      return shell(x,s*((.39+.66*(1-u))+(v-.48)*.072*Math.sin(u*Math.PI)),.0044);
    });
    patch(o,text,42,9,(u,v)=>{
      const x=-.813+s*(u-.5)*.482;
      return shell(x,s*mix(1.186,.779,v),.0044);
    });
    // Removable engine panels with a compact bank of extraction louvres.
    for(let i=0;i<9;i++) {
      const x=-.753-i*.051;
      path(o,m.satin,[1.228,1.356,1.471,1.553].map(a=>shell(x-(a-1.2)*.121,s*a,.004)),.013,.38);
    }
    path(o,m.satin,Array.from({length:19},(_,i)=>shell(-1.32,s*(i/18*1.61),.002)),.0016);
  }
  oval(o,m.satin,[-2.283,.4,0],[.02,.126,.094]);
}

