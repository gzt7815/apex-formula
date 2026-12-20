import {S,mix,tau,spline,group,plate,patch,joined,path,rod,oval,box,label,apex,title} from './studio.js';
import {loop} from './body.js';

// Interpolated transverse sections. Width, crown and lower rail describe
// the outer contour. The fourth ordinate controls the undercut independently
// of the ramp. This keeps the radiator high above the RB19 floor.
const pods={
  apex:{inlet:.384,tail:-1.621,reach:.073,ditch:.047,
    curves:[[0,.213,.323,.208,.177],[.18,.399,.391,.19,.244],[.37,.564,.481,.208,.312],
    [.59,.679,.583,.245,.415],[.75,.715,.635,.293,.471],[.91,.664,.636,.358,.492],[1,.616,.622,.392,.477]]},
  rb19:{inlet:.208,tail:-1.759,reach:-.143,ditch:.036,
    curves:[[0,.202,.309,.171,.154],[.18,.391,.356,.149,.241],[.36,.544,.425,.188,.317],
    [.58,.728,.559,.236,.417],[.76,.774,.624,.315,.459],[.89,.735,.633,.406,.447],[1,.651,.621,.486,.411]]},
  rb9:{inlet:.228,tail:-1.622,reach:-.034,ditch:.01,
    curves:[[0,.194,.334,.17,.152],[.23,.313,.393,.169,.226],[.39,.542,.52,.198,.34],
    [.6,.656,.61,.193,.443],[.81,.689,.64,.228,.474],[1,.634,.622,.324,.435]]},
  mp427:{inlet:.204,tail:-1.59,reach:.031,ditch:.023,
    curves:[[0,.228,.321,.145,.172],[.29,.416,.411,.149,.269],[.47,.567,.555,.188,.369],
    [.64,.666,.605,.208,.468],[.85,.701,.616,.251,.462],[1,.656,.598,.33,.43]]},
  bgp001:{inlet:.174,tail:-1.47,reach:-.016,ditch:.003,
    curves:[[0,.203,.324,.114,.166],[.22,.319,.378,.127,.212],[.49,.55,.532,.133,.367],
    [.67,.661,.587,.166,.455],[.89,.688,.604,.204,.486],[1,.611,.595,.284,.406]]},
  f2004:{inlet:.218,tail:-1.446,reach:.037,ditch:.002,
    curves:[[0,.216,.32,.134,.164],[.22,.352,.423,.145,.267],[.39,.488,.499,.149,.356],
    [.66,.661,.559,.168,.476],[.87,.682,.572,.195,.508],[1,.643,.551,.215,.497]]},
  mp44:{inlet:.098,tail:-1.383,reach:.034,ditch:0,
    curves:[[0,.381,.35,.082,.318],[.18,.497,.41,.079,.45],[.37,.641,.427,.08,.554],
    [.52,.686,.434,.08,.59],[.94,.694,.441,.08,.614],[1,.677,.428,.082,.619]]}
};
export function radiators(car,m,l){
  const {id,active,low,modern}=l,bull=id==='rb19',v10=id==='f2004';
  const o=group(car,'Radiator ducts and return lips');
  const {inlet,tail,reach,ditch,curves}=pods[id],profile=spline(curves);
  const word=label((g,w,h)=>apex(g,w/2,h/2,w*.951,h*.81,m.orange.color.getHSL({}).l<.51?'#f6f7f8':'#141a20'));
  const code=label((g,w,h)=>title(g,'F O R M U L A',w*.5,h*.5,w*.93,h*.72,'#feffff',false));
  for(const s of S){
    const flank=(u,t,delta=0)=>{
      const [w,top,bottom,k]=profile(u),h=top-bottom;
      const inner=Math.min(w*.565,.142+.113*u);
      const near=Math.min(.408,k*.9);
      const channel=ditch*Math.sin(Math.PI*u);
      const [z,y]=loop([
        inner,top-.005, mix(inner,w,.296),top-channel, mix(inner,w,.76),top,
        w-.032,top-h*.024, w,top-h*.194, w-(low?.002:.009),top-h*.53,
        w-(low?.006:.029),bottom+h*.108, mix(w,k,.693),bottom,
        k,bottom+h*.036,near,bottom+h*.168,inner,bottom+h*.022,
        inner*.954,bottom+h*.608
      ],t);
      const x=mix(tail,inlet,u)+(reach*(y-bottom)/h-(modern?.11:.035)*(z-inner)/(w-inner))*u**7;
      return [x,y+delta*Math.cos((t-1.56)*tau/12),s*(z+delta*Math.sin((t-1.56)*tau/12))];
    };
    // Painted shoulder, pinstripe and a separate carbon return all meet
    // at the same vertices. Keep the broad white sides on the 1988 car.
    joined(o,98,u=>{
      const split=low?6.304:6.146+.517*Math.cos(u*Math.PI);
      return [0,split-.128,split,9.427,12];
    },[[m.orange,49],[m.ember,2],[low?m.orange:m.carbon,22],[m.orange,18]],flank,true);
    const [w,y,b]=profile(1),mid=(w+.271)*.5,height=(y+b)*.5;
    const rim=(v,depth,k)=>{
      const [x,h,z]=flank(1,v*12);
      return [x-depth,mix(height,h,k),mix(mid*s,z,k)];
    };
    const point=(u,v)=>rim(v,.012*u-.012*Math.sin(Math.PI*u),1-.119*u);
    patch(o,low?m.carbon:m.orange,9,92,point,true);
    patch(o,m.carbon,12,92,(u,v)=>rim(v,.012+.114*u,.881-.143*u),true);
    patch(o,m.hole,4,92,(u,v)=>rim(v,.126,u*.738),true);
    if(!o.userData.driving){
      for(let n=0;n<23;n++){
        const u=(n+1)/24;
        const z=(.316+u*(w-.36))*s;
        const d=inlet-.067-.094*u+reach*.5;
        rod(o,m.dark,[d,b+.046,z],[d,y-.034,z],.0026);
      }
    }
    if(bull){
      path(o,m.orange,Array.from({length:23},(_,i)=>flank(1,6+i*.166,.002)),.008,.66);
      // The lower lip projects ahead of the aperture. The depth of the
      // opening and the cable stay are visible between the wishbones.
      rod(o,m.carbon,[inlet-.032,y-.005,s*.421],[inlet-.116,b+.006,s*.438],.004);
    }
    const mark=low?.69:modern?.669:.726;
    patch(o,word,44,12,(u,v)=>flank(mark+s*(u-.5)*(low?.405:.317),
      mix(low?5.84:5.67,low?4.21:4.03,v),.0031));
    if(!low){
      patch(o,code,29,6,(u,v)=>flank(.503+s*(u-.5)*.118,mix(4.95,4.23,v),.0034));
      // Recesses between the sidepod and body vent rearwards.
      const n=modern?10:id==='mp427'?4:v10?7:5;
      for(let j=0;j<n;j++){
        const from=(modern?.587:.541)-j*.017;
        patch(o,m.dark,4,10,(u,v)=>flank(from-.0105*u-.018*v,.97+v*.907,.0029));
        path(o,m.satin,Array.from({length:5},(_,i)=>flank(from-i*.0045,.97+i*.227,.003)),.0019,.65);
      }
    }
    if(active){
      // The horizontal strut begins on the cockpit wall and ends above
      // the leading corner of the sidepod, under the mirror.
      path(o,m.orange,[[.422,.657,s*.21],[.422,.658,s*.415],[.387,.66,s*.573]],.023,.27);
      path(o,m.carbon,[[.369,.607,s*.551],[.386,.637,s*.574],[.397,.668,s*.59]],.009);
      patch(o,m.satin,28,8,(u,v)=>[.421-.254*u,.632-.012*u-.067*v*u,s*(.596+.054*u+.016*v)],false);
    }
    if(v10){
      const vent=(u,v)=>{
        const a=v*tau;
        return [-.534-.128*u+(.113-.031*u)*Math.cos(a),.491+.23*u+.01*Math.sin(a),
          s*(.486+.06*u+(.047-.013*u)*Math.sin(a))];
      };
      patch(o,m.orange,16,48,vent,true);
      patch(o,m.hole,4,48,(u,v)=>{
        const [x,y,z]=vent(.997,v);return [mix(-.662,x,u),y-.004,mix(s*.546,z,u)];
      },true);
      plate(o,m.orange,[[-1.17,.246],[-.995,.494],[-.853,.534],[-.911,.372],[-1.124,.243]],s*.628,.012,.004);
      for(const dy of [0,.038])
        patch(o,m.carbon,20,18,(u,v)=>[-.795-.245*u,.485+dy+.056*u+.018*v,s*(.455+.216*v)]);
      plate(o,m.orange,[[-.263,.559],[-.425,.685],[-.52,.691],[-.392,.557]],s*.608,.014,.004);
      box(o,m.carbon,[-.417,.68,s*.671],[.137,.014,.151]).rotation.z=-.193;
    }
    if(id==='rb9'||id==='mp427'){
      // Exhaust trough and attachment ahead of the rear tyre.
      patch(o,m.carbon,29,24,(u,v)=>flank(.213+u*.216,2.68+v*1.43,.005));
      const a=flank(.419,3.161,.007),b=flank(.304,3.42,.011);
      rod(o,m.titanium,a,b,.034,.029,28);
      oval(o,m.hole,b,[.011,.024,.025]);
    }
    if(low){
      for(let j=0;j<4;j++){
        const x=-.774-.055*j;
        box(o,m.hole,[x,.432,s*.497],[.026,.008,.204]).rotation.y=-s*.085;
      }
      path(o,m.ember,[[-1.119,.405,s*.472],[-.733,.431,s*.637],[-.229,.433,s*.671],[.049,.421,s*.65]],.008,.63);
    }
  }
}
