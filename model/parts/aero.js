import {S,mix,spline,patch,plate,rod,path,box,oval,group,label,apex,title} from './studio.js';

// Closed, cambered sections with a rounded leading edge and thin trailing edge.
function aerofoil(o,mat,fn,h) {
  patch(o,mat,64,28,(u,v)=>{
    const a=v*2*Math.PI, t=(1-Math.cos(a))/2;
    const p=fn(u,t); p[1]+=h*Math.sin(a)*(1-.57*t); return p;
  },true);
}

export function frontWing(car,m) {
  const o=group(car,'Four-element front wing');
  const sponsor=label((g,w,h)=>apex(g,w/2,h/2,w*.95,h*.83,'#f9f9f5'));
  const serial=label((g,w,h)=>title(g,'A / 27',w/2,h/2,w*.8,h*.72,'#14171c'));
  for(let i=0;i<4;i++) {
    const surface=(u,t)=>{
      const z=(u-.5)*1.952, k=Math.abs(z);
      const scoop=Math.exp(-(((k-.42)/.238)**2));
      const bend=k*k;
      const x0=[2.775,2.561,2.438,2.343][i];
      const chord=[.225,.14,.117,.1][i];
      const x=x0-t*chord-bend*(.116-.025*i)-.018*scoop;
      const y0=[.094,.127,.168,.209][i];
      const y=y0+(.043+i*.005)*(t*t*.56+t*.44)
        +(.026+.021*i)*scoop-.016*i*bend+.021*bend*bend;
      return [x,y,z];
    };
    aerofoil(o,[m.carbon,m.orange,m.black,m.carbon][i],surface,i===0 ? .019 : .009);
    if (i===3||i===0) {
      patch(o,i?m.orange:m.ember,64,2,(u,v)=>{
        const p=surface(u,i ? .91+.09*v : .004+.033*v);
        p[1]+=i ? .0038 : .0073;
        return p;
      });
      for(const s of S) {
        patch(o,sponsor,24,6,(u,v)=>{
          const z=(s*.602+(.5-u)*(i ? .317 : .384));
          const p=surface(z/1.952+.5,i ? .08+v*.83 : .195+v*.56);
          p[1]+=i ? .0093 : .016;
          return p;
        });
      }
    }
    if(i>0) for(const s of S) for(const k of [.23,.39,.71,.9,.967]) {
      const [x,y,z]=surface(.5+s*k/1.952,.17);
      rod(o,m.satin,[x+.033,y-.026,z],[x-.009,y+.005,z],.0038);
    }
  }
  for(const s of S) {
    const fin=[[2.214,.079],[2.55,.071],[2.638,.09],[2.66,.11],
      [2.654,.151],[2.592,.164],[2.46,.177],[2.392,.212],[2.321,.238],[2.226,.243],[2.208,.226]];
    plate(o,m.orange,fin,s*.979,.014,.006);
    plate(o,m.carbon,[[2.203,.072],[2.58,.066],[2.66,.089],[2.654,.107],[2.58,.09],[2.21,.092]],s*.98,.029,.003);
    patch(o,serial,2,2,(u,v)=>[2.392+s*(u-.5)*.252,.118+v*.051,s*.993]);
    path(o,m.ember,[[2.625,.152,s*.97],[2.475,.177,s*.97],[2.322,.243,s*.97],[2.233,.248,s*.97]],.006);
    rod(o,m.carbon,[2.514,.124,s*.07],[2.495,.216,s*.07],.023);
  }
}

export function rearWing(car,m) {
  const o=group(car,'Swan-neck rear wing & DRS');
  const brand=label((g,w,h)=>apex(g,w/2,h/2,w*.95,h*.84,'#fbfbf8'));
  const number=label((g,w,h)=>title(g,'27',w/2,h/2,w*.8,h*.85),384,256);
  const main=(u,t)=>{
    const k=2*u-1;
    return [-2.293-.303*t-.03*k*k,.694+.093*t*t+.076*k*k+.018*k**8,.505*k];
  };
  const flap=(u,t)=>{
    const k=2*u-1;
    return [-2.551-.194*t-.02*k*k,.793+.162*t+.021*k*k*(1-t)+.037*k**8*(1-t),.496*k];
  };
  aerofoil(o,m.orange,main,.023);
  aerofoil(o,m.black,flap,.016);
  patch(o,m.orange,46,2,(u,v)=>{
    const p=flap(u,.927+.073*v);p[1]+=.005;return p;
  });
  patch(o,brand,34,8,(u,v)=>{
    const p=flap(.5+(.5-u)*.855,.142+v*.698); p[1]+=.017;return p;
  });
  patch(o,brand,34,8,(u,v)=>{
    const p=flap(.5+(u-.5)*.845,.161+v*.704); p[1]-=.018;return p;
  });
  for(const s of S) {
    const card=[[-2.768,.954],[-2.488,.954],[-2.279,.777],[-2.277,.712],
      [-2.332,.56],[-2.348,.353],[-2.579,.32],[-2.593,.585],[-2.741,.687]];
    plate(o,m.carbon,card,.512*s,.012,.008);
    plate(o,m.orange,[[-2.76,.95],[-2.485,.95],[-2.297,.792],[-2.419,.771],
      [-2.676,.7],[-2.747,.708]],.524*s,.011,.005);
    plate(o,m.black,[[-2.747,.947],[-2.678,.948],[-2.48,.76],[-2.568,.74]],s*.532,.004,.002);
    patch(o,number,2,2,(u,v)=>[-2.509+s*(u-.5)*.164,.814+.095*v,s*.542]);
    path(o,m.orange,[[-2.738,.688,s*.524],[-2.594,.584,s*.524],[-2.578,.33,s*.524]],.008);
    for(let j=0;j<9;j++) box(o,m.lamp,[-2.592,.389+j*.017,s*.51],[.008,.012,.013]);
    plate(o,m.satin,[[-2.236,.433],[-2.306,.44],[-2.344,.671],[-2.507,.743],
      [-2.483,.773],[-2.233,.714],[-2.199,.665]],.105*s,.022,.005);
    rod(o,m.titanium,[-2.561,.811,s*.48],[-2.613,.858,s*.51],.008);
  }
  // Centre actuator, flap pivots, and the lower pair of beam wings.
  path(o,m.satin,[[-2.302,.703,0],[-2.34,.833,0],[-2.445,.876,0],[-2.543,.879,0]],.022);
  oval(o,m.carbon,[-2.45,.875,0],[.137,.023,.028]);
  rod(o,m.steel,[-2.527,.872,0],[-2.641,.874,0],.008);
  for(let i=0;i<2;i++) aerofoil(o,m.carbon,(u,t)=>{
    const k=u*2-1;
    return [-2.285-.17*t-.082*i,.328+i*.075+.055*t+.025*k*k,k*.516];
  },.012);
}

export function floor(car,m) {
  const o=group(car,'Venturi floor, fences & diffuser');
  const edge=[[1.22,.14],[1.045,.223],[.873,.477],[.737,.784],[.55,.853],
    [-.07,.888],[-.211,.862],[-.396,.886],[-1.125,.89],[-1.368,.867],
    [-1.46,.554],[-2.384,.492],[-2.469,.39]];
  const mirror=t=>[...t,...t.slice().reverse().map(([x,z])=>[x,-z])];
  const floorSkin=m.carbon.clone();
  floorSkin.envMapIntensity=.27;
  floorSkin.roughness=.57;
  floorSkin.color.set(0xa6acb0);
  plate(o,floorSkin,mirror(edge),.069,.047,.008,true);
  plate(o,m.dark,mirror([[1.216,.14],[.752,.155],[-2.47,.157]]),.036,.012,.003,true);
  // Keel closes the underside of the survival cell. The two raised tunnel
  // roofs meet the plenum below the sidepods and diverge at the diffuser.
  const spine=spline([
    [-2.337,.107,.284],[-1.931,.142,.254],[-1.2,.198,.231],[-.42,.298,.216],
    [.12,.292,.236],[.704,.221,.279],[1.014,.159,.243],[1.23,.123,.218]
  ]);
  const venturi=spline([
    // station, half-breadth, crown, edge
    [-2.359,.426,.252,.212],[-1.991,.437,.204,.147],[-1.548,.488,.172,.127],
    [-1.252,.688,.207,.118],[-.931,.723,.221,.111],[-.562,.744,.262,.119],
    [-.207,.764,.283,.154],[.202,.775,.261,.205],[.503,.781,.213,.224],
    [.686,.747,.202,.196]
  ]);
  const tunnel=(x,v,s)=>{
    const [reach,peak,y]=venturi(x);
    const rise=.018*Math.sin(v*Math.PI*1.4);
    return [x,mix(peak,y,v*v)+rise,s*mix(.094,reach,v)];
  };
  for(const s of S) {
    patch(o,m.dark,95,8,(u,v)=>{
      const x=mix(-2.337,1.23,u), [r,h]=spine(x);
      return [x,mix(.058,h,v),s*r*(.87+.13*v)];
    });
    patch(o,m.dark,42,3,(u,v)=>{
      const x=mix(-2.337,1.23,u), [r,h]=spine(x);
      return [x,h,s*r*v];
    });
    patch(o,floorSkin,85,18,(u,v)=>tunnel(mix(-2.359,.686,u),v,s));
    patch(o,m.carbon,85,5,(u,v)=>{
      const x=mix(-2.359,.686,u),[,y,z]=tunnel(x,1,s);
      return [x,mix(.084,y,v),z-s*(1-v)*.027];
    });
    patch(o,m.hole,17,4,(u,v)=>{
      const [,y,z]=tunnel(.686,u,s);
      return [.686,y*v+.091*(1-v),z];
    });
    path(o,m.satin,Array.from({length:25},(_,i)=>tunnel(mix(.686,-1.281,i/24),1,s)),.009);
    path(o,m.carbon,Array.from({length:10},(_,i)=>tunnel(.683,i/9,s)),.0115);
    // Shadowed inner channel underneath the sidepod.
    patch(o,floorSkin,38,9,(u,v)=>{
      const x=mix(-1.311,.243,u), [r,h]=spine(x);
      return [x,h+.143*v,s*(r+.053*Math.sin(v*Math.PI*.88))];
    });
  }
  for(const s of S) {
    const strip=[[.656,.806],[.528,.878],[.071,.895],[-.189,.882],
      [-.368,.906],[-1.221,.904],[-1.34,.871],[-1.085,.854],[-.067,.84],[.418,.843]];
    plate(o,m.carbon,strip.map(([x,z])=>[x,z*s]),.103,.017,.003,true);
    path(o,m.orange,strip.slice(0,7).map(([x,z])=>[x,.115,z*s]),.0045);
    for(let i=0;i<4;i++) {
      const z=.375+i*.146;
      patch(o,m.carbon,12,8,(u,v)=>[
        .899-.062*i-u*.528-.082*v*v,
        .08+v*(.132+i*.012)*Math.sin(Math.PI*(.14+u*.86)),
        s*(z+.078*(1-u)*u+.041*u)
      ]);
    }
    patch(o,m.carbon,25,7,(u,v)=>[
      .76-.532*u-.054*v,.084+.17*v*(1-.87*u)+.024*Math.sin(u*Math.PI),
      s*(.813+.044*u+.019*v)
    ]);
    path(o,m.orange,[[.707,.254,s*.832],[.539,.223,s*.846],[.346,.156,s*.862],[.184,.103,s*.876]],.007);
    for(let j=0;j<3;j++) path(o,m.satin,[
      [-.42-j*.087,.106,s*.862],[-.541-j*.087,.127,s*.895]],.011,.48);
  }
  patch(o,m.carbon,24,24,(u,v)=>[-1.537-.939*u,.081+.178*u*u,(v-.5)*.976]);
  for (const z of [-.476,-.318,-.166,0,.166,.318,.476])
    plate(o,m.satin,[[-1.584,.084],[-2.45,.058],[-2.49,.246],[-2.254,.211],[-1.929,.131]],z,.012);
  box(o,m.dark,[-2.453,.267,0],[.084,.202,.098]);
  for(let i=0;i<4;i++) for(let j=0;j<7;j++)
    box(o,m.lamp,[-2.498,.211+.018*j,-.027+.018*i],[.005,.013,.013]);
  rod(o,m.titanium,[-2.196,.508,0],[-2.49,.548,0],.076,.066,48);
  rod(o,m.hole,[-2.493,.548,0],[-2.499,.548,0],.061,.061,48);
}

