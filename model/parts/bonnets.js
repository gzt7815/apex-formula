import {S,mix,spline,power,group,patch,joined,plate,path,rod,oval,label,gZone,title} from './studio.js';
import {intake,tCamera} from './cooling.js';
import {badge} from './survival-cell.js';
import {foil} from './aero.js';

// Cross sections of the four normally aspirated engine covers.
// Each table starts at the cooling outlet, ends at the throat, and
// controls the crest, fin thickness, shoulder width, shoulder height,
// waist height and width at the gearbox. The headrest is built separately.
const covers={
  rb9:[
    [-1.956,.569,.023,.113,.424,.271,.088],[-1.795,.608,.021,.151,.429,.248,.112],
    [-1.507,.695,.018,.19,.448,.206,.146],[-1.25,.769,.021,.214,.504,.173,.172],
    [-.96,.859,.024,.247,.541,.154,.234],[-.74,.928,.051,.311,.592,.193,.261],
    [-.581,.953,.078,.325,.639,.264,.252],[-.497,.958,.081,.327,.654,.326,.236]],
  mp427:[
    [-1.948,.48,.027,.119,.408,.256,.089],[-1.781,.53,.024,.169,.419,.239,.116],
    [-1.512,.645,.018,.199,.461,.168,.161],[-1.265,.748,.024,.245,.483,.159,.208],
    [-.998,.848,.027,.281,.55,.173,.246],[-.751,.936,.041,.313,.618,.189,.261],
    [-.604,.959,.083,.32,.653,.284,.243],[-.526,.961,.087,.32,.654,.322,.238]],
  bgp001:[
    [-1.716,.438,.031,.106,.376,.224,.082],[-1.556,.491,.026,.147,.403,.188,.111],
    [-1.31,.597,.039,.174,.437,.156,.147],[-1.048,.748,.042,.231,.496,.151,.201],
    [-.84,.857,.051,.255,.536,.181,.219],[-.71,.911,.073,.291,.585,.229,.226],
    [-.559,.946,.087,.305,.636,.279,.248],[-.442,.946,.089,.303,.648,.338,.227]],
  f2004:[
    [-1.69,.449,.043,.119,.388,.247,.093],[-1.482,.501,.052,.132,.407,.204,.111],
    [-1.32,.59,.061,.155,.427,.156,.138],[-1.031,.743,.069,.192,.493,.146,.167],
    [-.846,.816,.073,.226,.534,.156,.205],[-.698,.878,.079,.256,.576,.211,.224],
    [-.539,.953,.083,.277,.632,.276,.239],[-.458,.959,.086,.294,.641,.343,.244]]
};
// Cross-section of the keyhole outlet at the gearbox, from the small
// raised opening at the top around the large circular exhaust of hot air.
const keyhole=spline([[0,0,.569],[.49,.021,.56],[1,.029,.528],[1.61,.048,.506],
  [2.41,.097,.477],[3.341,.123,.43],[4,.125,.388],[4.92,.097,.332],
  [6,.058,.3],[7,.043,.27],[8,0,.269]]);
function exitDuct(o,m,end,point){
  const pathAt=(t,u)=>{
    const [x,y,z]=point(end,t);
    return [x+.179*u,mix(y,.394,.276*u),z*(1-.168*u)];
  };
  patch(o,m.dark,22,92,(u,v)=>pathAt(v*8,u));
  patch(o,m.hole,5,92,(u,v)=>{
    const [x,y,z]=pathAt(v*8,1);
    return [x+.005*u,mix(y,.394,u),z*(1-u)];
  });
  path(o,m.carbon,Array.from({length:43},(_,i)=>pathAt(8*i/42,0)),.0042);
}

export function engineCover(car,m,l){
  const {id,drop}=l;
  const renault=id==='rb9',mp=id==='mp427',brawn=id==='bgp001',ten=id==='f2004';
  const o=group(car,'Engine cowling · '+id);
  const rows=covers[id],st=spline(rows);
  const end=rows[0][0],[start,h]=rows.at(-1);
  const point=(x,t,s,e=0)=>{
    const [height,neck,width,y,bottom,waist]=st(x);
    let [w,p]=spline([
      [0,0,height],[.751,neck*.645,height-.007],[1.42,neck,mix(height,y,.263)],
      [2.02,neck+.018,mix(height,y,.583)],[2.753,mix(neck,width,.41),mix(height,y,.832)],
      [3.43,width*.842,y+.017],[4,width,y-.013],[4.752,width+.009,y-.062],
      [5.417,mix(width,waist,.408),mix(y,bottom,.577)],[6.32,waist,bottom],
      [7.1,waist*.704,bottom-.047],[8,0,bottom-.053]
    ])(t);
    if(renault&&x<end+.235){
      const q=keyhole(t),r=Math.max(0,1-(x-end)/.235)**2;
      w=mix(w,q[0],r);p=mix(p,q[1],r);
    }
    const theta=t<2.61?1.407:(t-2.381)*.629;
    return [x,p+e*Math.cos(theta),s*(w+e*Math.sin(theta))];
  };
  const fin=badge(m,'Fin number');
  const ink=ten||mp||brawn?'#14181d':'#f8f6f1';
  const titlePanel=label((g,w,h)=>gZone(g,w*.5,h*.5,w*.926,h*.684,ink));
  const gear=label((g,w,h)=>title(g,ten?'V10':'V8',w*.5,h*.5,w*.82,h*.771,ink,false));
  const lip=(a,k)=>{
    const c=power(Math.cos(a),mp?.816:brawn?.899:.911);
    const q=power(Math.sin(a),mp?.859:brawn?.742:.88);
    const b=mp?.082:brawn?.086:renault?.088:.075;
    const y=mp?.089:brawn?.084:renault?.106:.093;
    const shape=mp?.343:brawn?.495:renault?.06:.509;
    return [start+.114-(mp?.003:.017)*c,h-y+y*c*k,b*q*(1-shape*c)*k];
  };
  for(const s of S){
    const p=(x,t,d)=>point(x,t,s,d);
    const panels=ten?[[end,-1.451,26],[-1.451,-1.019,42],[-1.019,-.62,41],[-.62,start,23]]:
      [[end,end+.296,33],[end+.296,-1.019,57],[-1.019,-.683,37],[-.683,start,22]];
    for(const [a,b,n] of panels){
      const x=u=>mix(a,b,u);
      if(brawn){
        joined(o,n,u=>{
          const t=(x(u)-end)/(start-end);
          const stripe=4.66-.59*Math.sin(Math.PI*t);
          const reveal=.064+.729*Math.sin(Math.PI*Math.min(1,t*1.94))**2;
          return [0,stripe,stripe+reveal*.46,stripe+reveal,5.95,8];
        },[[m.orange,55],[m.ember,5],[m.black,6],[m.orange,13],[m.carbon,20]],(u,v)=>p(x(u),v));
      }else if(ten){
        const stripe=a>=-1.451&&b<=-.62;
        joined(o,n,u=>{
          const k=(x(u)+1.451)/.831;
          return [0,2.149+.743*k,5.96,8];
        },[[stripe?m.pearl:m.orange,41],[m.orange,41],[m.carbon,17]],(u,v)=>p(x(u),v));
      }else{
        joined(o,n,()=>[0,3.884,4.785,5.873,8],
          [[m.orange,52],[m.orange,17],[ten?m.orange:m.black,12],[m.carbon,22]],(u,v)=>p(x(u),v));
      }
    }
    exitDuct(o,m,end,p);
    // The lower part wraps around the seat. Leave the whole swept
    // induction volume above it clear all the way back to the throat.
    patch(o,m.orange,27,39,(u,v)=>{
      const [x,y,z]=p(start,2.853+3.141*v);
      return [mix(x,-.204,u),mix(y,.684-drop-.045*v,u**1.584),
        mix(z,s*(.22+.108*v),u**1.421)];
    });
    patch(o,m.orange,18,24,(u,v)=>{
      const [x,y,z]=p(start,2.519+1.065*v);
      return [mix(x,-.225,u),mix(y,.67-drop-.008*v,u),mix(z,s*.274*v,u)];
    });
    if(!mp){
      patch(o,m.orange,17,25,(u,v)=>{
        const [x,y,z]=lip(Math.PI*(.445+.555*v),1);
        return [x+.063*u,mix(y,.682-drop,u),s*mix(z,.199*(1-v),u)];
      });
    }
    // Keep the text above the exhaust exit and away from the tyre.
    const pos=ten?-1.212:brawn?-1.142:-1.33;
    if(!ten)patch(o,fin,32,23,(u,v)=>p(pos+s*(u-.5)*(ten?.176:.208),mix(2.387,1.096,v),.0046));
    patch(o,titlePanel,39,19,(u,v)=>p((ten?-.911:-.826)+s*(u-.5)*(ten?.419:.411),mix(ten?2.134:2.288,1.136,v),.0043));
    if(!brawn&&!ten)patch(o,gear,22,14,(u,v)=>p(-.806+s*(u-.5)*.151,mix(3.223,2.587,v),.0048));
    path(o,m.satin,Array.from({length:22},(_,i)=>p(start-.078,i*.212,.001)),.00093);
    if(renault||mp){
      // A thin spine blends into the painted bodywork at both ends.
      const a=mp?-1.704:-1.732,b=mp?-.7:-.669;
      const spine=(u,v)=>{
        const x=mix(a,b,u),y=st(x)[0],rise=(mp?.041:.054)*Math.sin(Math.PI*u)**.748;
        return [x,y+mix(-.021,rise,v),s*(.0031+.004*(1-v))];
      };
      patch(o,m.orange,61,7,spine);
      path(o,m.orange,Array.from({length:27},(_,i)=>spine(i/26,1)),.0032);
    }
    if(ten||brawn){
      // Paired upward-facing exhausts. The titanium inner wall and the
      // black core sit inside a separate heat shield on the engine flank.
      const x=ten?-1.247:-1.186,z=ten?.221:.244;
      const exit=[x-.103,ten?.487:.467,s*(z+.011)];
      const down=[x+.113,ten?.314:.328,s*(z-.007)];
      rod(o,m.titanium,down,exit,.044,.043,36);
      const lip=[exit[0]-.006,exit[1]+.004,exit[2]];
      rod(o,m.hole,exit,lip,.037,.037,38);
      const cowl=(u,v)=>{
        const a=v*2*Math.PI;
        return [mix(x+.283,x-.056,u),mix(ten?.416:.443,exit[1]-.028,u)+(.083-.032*u)*Math.cos(a),
          s*(mix(z-.038,z+.01,u)+(.091-.02*u)*Math.sin(a))];
      };
      patch(o,ten?m.titanium:m.orange,36,38,cowl,true);
      patch(o,m.carbon,8,38,(u,v)=>{
        const [xx,y,k]=cowl(1,v);
        return [xx,mix(y,exit[1]-.028,u),mix(k,exit[2],u)];
      },true);
    }
  }
  intake(o,m,lip,a=>point(start,Math.min(a,2*Math.PI-a)*2.853/Math.PI,a<Math.PI?1:-1),
    {depth:.143,paint:renault?m.ember:brawn?m.black:m.orange});
  if(mp){
    // Two slender legs leave the separate opening beneath the MP4-27
    // induction box. There is no continuous panel across this recess.
    for(const s of S){
      plate(o,m.orange,[[start+.108,.839],[start+.089,.703],[start+.04,.69],
        [start+.035,.738],[start+.06,.819]],s*.069,.016,.004);
      rod(o,m.satin,[start+.023,.705,s*.043],[start+.023,.822,s*.057],.004);
    }
    oval(o,m.hole,[start-.006,.752,0],[.011,.071,.079]);
  }else if(brawn){
    for(const s of S)path(o,m.ember,Array.from({length:19},(_,i)=>{
      const [x,y,z]=lip(i*Math.PI/18,1.006);
      return [x+.002,y,s*z];
    }),.0058);
  }else if(renault){
    foil(o,m.black,(u,v)=>[start+.015-.089*v,.794+.012*v,.253*(u-.5)],.005,38);
  }
  if(ten){
    // Low transverse airfoil behind the intake, with a white fillet.
    foil(o,m.pearl,(u,v)=>[-.629-.117*v+.051*(u-.5)**2,.886+.019*v+.015*Math.sin(u*Math.PI),
      (u-.5)*.361],.0075,38);
  }
  tCamera(o,m,start+.015,h-.007,ten?.127:.143,brawn?m.ember:m.orange);
}
