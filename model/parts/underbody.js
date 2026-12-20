import {S,mix,spline,group,patch,plate,path,rod,box,oval} from './studio.js';
import {foil} from './aero.js';

// Four stepped floors. Attach the top and foot to the same cross
// sections so the curved boards also read correctly in plan view.
function turningVanes(o,m,l,s){
  const ten=l.id==='f2004',brawn=l.id==='bgp001',mp=l.id==='mp427';
  const mat=ten?m.pearl:brawn||mp?m.orange:m.carbon;
  // Length, height and lateral offset of the curved bargeboard.
  const table=ten?[
    [0,1.041,.321,.222],[.184,1.018,.367,.254],[.439,.821,.363,.341],
    [.658,.619,.309,.415],[.884,.459,.16,.515],[1,.302,.112,.546]
  ]:brawn?[
    [0,.849,.304,.21],[.165,.836,.315,.232],[.347,.699,.321,.278],
    [.56,.554,.238,.317],[.869,.417,.205,.418],[1,.309,.181,.498]
  ]:mp?[
    [0,.701,.268,.212],[.17,.663,.28,.261],[.454,.529,.267,.353],
    [.75,.403,.211,.461],[1,.287,.152,.595]
  ]:[
    [0,.764,.327,.208],[.29,.647,.336,.271],[.634,.504,.252,.367],[1,.298,.185,.577]
  ];
  const sweep=spline(table);
  const board=(u,v,e=0)=>{
    const [x,y,z]=sweep(u);
    return [x-(ten?.033:.063)*v-.02*v*v,.066+(y-.066)*v,
      s*(z+e-.016*Math.sin(v*Math.PI)-.014*v+.022*u**4)];
  };
  patch(o,mat,64,21,(u,v)=>board(u,v));
  patch(o,ten?m.pearl:m.satin,64,21,(u,v)=>board(u,v,-.006));
  for(const v of [0,1])path(o,mat,Array.from({length:35},(_,i)=>board(i/34,v,-.002)),.004);
  for(const u of [0,1])patch(o,mat,11,2,(v,d)=>board(u,v,-.006*d));
  if(ten)patch(o,m.orange,49,6,(u,v)=>board(u,.119+.046*v,.0018));
  // A return shelf along the bottom folds back into the splitter.
  patch(o,ten?m.pearl:m.carbon,54,12,(u,v)=>{
    const [x,y,z]=board(u,0);
    return [x-.029*v,y+.003*v*v,z-s*(.148+.078*u)*v];
  });
  if(!ten){
    const x=l.front-.101;
    const fins=brawn?1:mp?2:3;
    for(let j=0;j<fins;j++){
      const p=x-j*.124,z=.123+.031*j;
      const f=(u,v)=>[p-.171*u-.077*v,.133+(brawn?.158:.197)*v+.026*u,
        s*(z+.053*u*u+.054*(1-v)**2-.025*v)];
      patch(o,m.carbon,18,14,f);
      path(o,m.satin,Array.from({length:14},(_,i)=>f(i/13,0)),.004);
      rod(o,m.satin,f(.77,.92),[p-.173,brawn?.297:.368,s*.117],.01);
    }
    const post=brawn?[
      [0,.49,.124,.479],[.38,.491,.203,.495],[.74,.429,.307,.479],[1,.422,.327,.375]
    ]:mp?[
      [0,.374,.072,.653],[.304,.339,.153,.698],[.691,.223,.384,.695],[1,.128,.597,.63]
    ]:[
      [0,.406,.076,.663],[.414,.351,.162,.691],[.796,.269,.48,.706],[1,.193,.621,.627]
    ];
    const rail=spline(post);
    const upright=(u,v,d=0)=>{
      const [x,y,z]=rail(u);
      return [x-.155*v-.033*Math.sin(Math.PI*v),y+.015*v,
        s*(z+.049*v+d+.018*Math.sin(v*Math.PI))];
    };
    patch(o,brawn||mp?m.orange:m.black,36,14,(u,v)=>upright(u,v));
    patch(o,mat,36,14,(u,v)=>upright(u,v,-.007));
    for(const v of [0,1])path(o,mat,Array.from({length:23},(_,i)=>upright(i/22,v,-.003)),.0054);
    if(!brawn){
      foil(o,mp?m.orange:m.carbon,(u,t)=>[.177-.145*t-.042*u,
        .582+.031*u+.023*t,s*(.475+.205*u)],.005,22);
      if(!mp)patch(o,m.carbon,27,9,(u,v)=>{
        const [x,y,z]=upright(.78*u,.836*v);
        return [x+.071,y+.016*v,z+s*.022];
      });
    }
  }
}

// A stepped diffuser, a flat plank with kick-up, and a full-length
// Venturi tunnel have different start heights and outlet profiles.
export function underbody(car,m,l){
  const {front,rear,id,modern,active}=l;
  const top=group(car,'Floor and diffuser · '+id);
  const bull=id==='rb19',double=id==='bgp001',high=id==='mp427'||id==='rb9';
  const end=rear-(modern?.54:.348);
  const mouth=active?.728:bull?.831:.486;
  const rail=active?.718:bull?.803:.686;
  const outline=[[front-.295,.14],[mouth,.324],[mouth-.089,rail*.842],
    [mouth-.277,rail],[-.736,rail],[rear+.458,rail],[rear+.342,rail-.154],[rear+.216,.397],
    [rear-.016,.396],[end,.335]];
  const w=spline(outline.slice().reverse());
  const rise=active?.192:bull?.289:double?.175:.135;
  const diffuser=rear+(bull?.97:active?.672:high?.319:.305);
  const entry=active?.137:bull?.204:.072;
  const floor=(x,f)=>{
    const v=Math.min(1,Math.max(0,(diffuser-x)/(diffuser-end)));
    const inlet=Math.min(1,Math.max(0,(x+.377)/(mouth+.377)));
    const shape=.041+(bull?.116:.047)*Math.pow(inlet,2.6)+rise*(.18*v+.82*v*v);
    const z=w(x)[0];
    const channel=bull?.036*Math.cos(2*f*Math.PI)*inlet:0;
    return [x,shape+channel+(bull?.026:.008)*Math.sin(f*Math.PI),mix(.113,z,f)];
  };
  plate(top,m.satin,[[front-.237,.139],[front-.256,-.139],[end,-.159],[end,.159]],.039,.026,.006,true);
  for(const s of S){
    for(const side of [0,1]){
      patch(top,side?m.carbon:m.dark,112,29,(u,v)=>{
        const [x,y,z]=floor(mix(end,front-.295,u),v);
        return [x,y+.018*side,z*s];
      });
    }
    for(const a of [0,1])patch(top,m.satin,96,3,(u,v)=>{
      const [x,y,z]=floor(mix(end,front-.295,u),a);
      return [x,y+.018*v,z*s];
    });
    // A secondary channel above the diffuser exits through the free
    // space either side of the BGP 001 rear impact structure.
    if(double){
      patch(top,m.carbon,32,16,(u,v)=>[mix(diffuser,end,u),.107+.196*u*u,s*(.086+v*.298)]);
      for(const z of [.086,.38])
        plate(top,m.carbon,[[diffuser,.106],[end,.306],[end,.186],[rear,.093]],s*z,.008,.0021);
      foil(top,m.carbon,(u,t)=>[end+.126-.127*t,.276+.028*t+.011*u,s*mix(.088,.384,u)],.011,28);
      for(const z of [.171,.277])plate(top,m.carbon,[[end+.296,.161],[end+.025,.289],
        [end,.294],[end,.193],[end+.242,.112]],s*z,.005,.001);
    }
    for(const z of [.156,.263,.346]){
      plate(top,m.carbon,[[diffuser-.013,.059],[end,.047+rise],[end-.047,.086],[end-.029,.046],
        [rear-.018,.043]],s*z,.007,.0023);
    }
    for(let j=0;j<(bull?4:active?2:0);j++){
      const z=rail*(.417+j*.167);
      const lip=mouth-.047*j;
      plate(top,m.carbon,[[lip,entry+.036],[lip-.042,entry+.071],[lip-.206,entry+.023],
        [lip-.494,.093],[lip-.512,.044],[lip-.066,.053]],s*z,.009,.0028);
    }
    path(top,m.carbon,Array.from({length:28},(_,i)=>{
      const x=mix(rear+.425,mouth-.29,i/27);
      return [x,.069+.017*Math.cos(i*.163),s*(w(x)[0]+.004)];
    }),.012,.588);
    if(active){
      // Separate outwash fences between each front tyre and the floor.
      const x=front-.846;
      plate(top,m.carbon,[[x+.134,.064],[x+.101,.342],[x+.029,.361],[x-.081,.319],
        [x-.211,.137],[x-.217,.063]],s*.862,.011,.003);
      for(let j=0;j<3;j++){
        const z=.665+.061*j;
        foil(top,m.carbon,(u,t)=>[x+.113-.211*t-.05*u,.063+.047*j+.036*t+.009*u,s*(z+.082*u)],.006,19);
      }
      plate(top,m.carbon,[[x+.142,s*.869],[x+.093,s*.631],[x-.535,s*.693],[x-.397,s*.758],
        [x-.084,s*.867]],.062,.012,.003,true);
      rod(top,m.titanium,[x+.035,.299,s*.852],[x-.147,.066,s*.678],.006);
      rod(top,m.carbon,[x+.083,.073,s*.854],[x+.064,.084,s*.268],.009);
    }else if(bull){
      // Upturned forward fence and raised outboard floor lip. Taper
      // the slot towards the rear rather than ending in separate tabs.
      const fence=(u,v,d=0)=>{
        const x=mix(.69,-.294,u)-.133*v;
        const a=.263*(1-u)**1.263;
        return [x,.058+a*v+.025*Math.sin(Math.PI*u),s*(.683+.11*u+.064*v+d)];
      };
      patch(top,m.carbon,48,14,fence);
      patch(top,m.satin,48,14,(u,v)=>fence(u,v,-.005));
      path(top,m.carbon,Array.from({length:28},(_,i)=>fence(i/27,1)),.0063);
      foil(top,m.carbon,(u,v)=>[.36-1.503*u-.132*v,
        .068+.023*v+.069*Math.exp(-((u-.17)**2)/.027),s*(rail-.053+.098*v-.11*u**8)],.005,78);
      for(const x of [.069,-.208,-.491,-.74,-.997])
        rod(top,m.titanium,[x,.057,s*.768],[x-.061,.088,s*.802],.0032);
    }else{
      turningVanes(top,m,l,s);
      if(high){
        for(let j=0;j<4;j++){
          const x=rear+.37+j*.051;
          box(top,m.hole,[x,.073,s*.543],[.018,.008,.182]).rotation.y=s*.146;
        }
      }
    }
    for(const x of [-1.22,-.9,.239]){
      oval(top,m.titanium,[x,.056,.178*s],[.008,.003,.008]);
    }
  }
}
