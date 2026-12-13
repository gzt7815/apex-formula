import * as T from 'three';
import {material,texture,tau,S,solid,group,rod,box,oval,path,patch,mix} from './studio.js';

function sidewall() {
  const map=texture(1024,1024,g=>{
    g.translate(512,512);
    const grad=g.createRadialGradient(0,0,327,0,0,512);
    grad.addColorStop(0,'#131414'); grad.addColorStop(.48,'#222325'); grad.addColorStop(1,'#151617');
    g.fillStyle=grad; g.fillRect(-512,-512,1024,1024);
    const ring=(r,c,w,a=0,b=tau)=>{
      g.strokeStyle=c; g.lineWidth=w; g.beginPath(); g.arc(0,0,r,a,b); g.stroke();
    };
    for(const r of [358,363,370,478,485]) ring(r,'#2a2c2d',2);
    ring(384,'#fc4323',7); ring(392,'#ce2b15',2);
    ring(465,'#f13819',4);
    for(let k=0;k<2;k++) {
      g.rotate(Math.PI);
      g.save(); g.rotate(-.458);
      g.textBaseline='middle'; g.textAlign='center';
      for (const c of 'VECTOR') {
        g.fillStyle='#ff4c32';g.font='italic 900 68px Arial';
        g.fillText(c,0,-426);g.rotate(.151);
      }
      for(let j=0;j<3;j++) {
        g.fillStyle='#ff4c32';g.fillRect(-5,-449,11,42);g.rotate(.046);
      }
      g.rotate(.84);
      g.font='bold 42px Arial';g.fillStyle='#ff4c32';
      for(const c of 'R 01') {g.fillText(c,0,-427);g.rotate(.068);}
      g.restore();
      for (let j=0;j<26;j++) {
        g.rotate(.008);
        g.fillStyle='#505257';g.fillRect(-1,366,1.1,11-(j%3)*2);
      }
      g.rotate(-.208);
      ring(424,'#ff4628',26,.687,1.19);
      ring(424,'#ff4628',7,1.95,2.39);
    }
    g.fillStyle='#f4ede0';g.fillRect(-34,356,68,15);
    for(let j=0;j<28;j++) {g.fillStyle='#151515';g.fillRect(-32+j*2.3,357,1.8-j%4*.42,13);}
  });
  return material(0xffffff,.72,.025,{map});
}

function rubber() {
  const m=texture(256,256,(g,w,h)=>{
    let n=1009;
    const rand=()=>((n=n*16807%2147483647)/2147483647);
    for(let i=0;i<h;i++) {
      const base=22+rand()*6;
      for(let j=0;j<w;j++) {
        const c=Math.floor(base+rand()*6);
        g.fillStyle='rgb('+c+','+c+','+(c+1)+')'; g.fillRect(j,i,1,1);
      }
    }
  });
  m.wrapS=m.wrapT=T.RepeatWrapping; m.repeat.set(8,1);
  return material(0xffffff,.66,.07,{map:m});
}

function ring(o,m,r,t,z) {
  return solid(o,new T.TorusGeometry(r,t,8,80),m,[0,0,z]);
}

function wheel(root,m,front,side,tread,wall) {
  const o=group(root,(front?'Front':'Rear')+(side>0?' right':' left'));
  const w=front ? .154 : .204;
  o.position.set(front?1.68:-1.90,.36,(.996-w)*side);
  if (side<0) o.rotation.y=Math.PI;

  // The radiused shoulder and the bulged sidewall are separate UV islands.
  const half=[[0,.36],[w*.55,.3595],[w-.056,.358],[w-.039,.356],
    [w-.029,.353],[w-.021,.349],[w-.014,.343],[w-.009,.336]];
  const profile=[...half.slice(1).reverse().map(([z,r])=>[-z,r]),...half];
  patch(o,tread,96,profile.length-1,(u,v)=>{
    const [z,r]=profile[Math.round(v*(profile.length-1))];
    return [Math.cos(u*tau)*r,Math.sin(u*tau)*r,z];
  });

  for(const sign of S) {
    const p=[[.336,w-.009],[.329,w-.005],[.316,w-.001],[.304,w],
      [.289,w-.0004],[.27,w-.002],[.254,w-.005],[.245,w-.009],[.235,w-.014]];
    const mesh=patch(o,wall,96,p.length-1,(u,v)=>{
      const [r,z]=p[Math.round(v*(p.length-1))];
      return [r*Math.cos(u*tau),r*Math.sin(u*tau),z*sign];
    });
    const {position,uv}=mesh.geometry.attributes;
    for(let i=0;i<position.count;i++)
      uv.setXY(i,.5+position.getX(i)*sign/.72,.5+position.getY(i)/.72);
    ring(o,m.satin,.24,.008,sign*(w-.011));
  }
  rod(o,m.dark,[0,0,-w+.008],[0,0,w-.019],.239,.239,80);
  ring(o,m.titanium,.231,.003,w-.007);
  ring(o,m.ember,.219,.002,w-.008);
  patch(o,m.carbon,88,12,(u,v)=>{
    const r=.058+v*.166;
    return [r*Math.cos(u*tau),r*Math.sin(u*tau),w-.022+.014*Math.sin(v*1.93)];
  });
  ring(o,m.satin,.202,.0025,w-.008);
  ring(o,m.satin,.08,.005,w-.016);

  for(let i=0;i<20;i++) {
    const a=i*tau/20;
    const vane=box(o,m.dark,[.193*Math.cos(a),.193*Math.sin(a),w-.007],[.026,.009,.003]);
    vane.rotation.z=a+.38;
  }
  rod(o,m.satin,[0,0,w-.04],[0,0,w-.014],.066,.061,36);
  ring(o,m.titanium,.058,.003,w-.013);
  rod(o,m.titanium,[0,0,w-.02],[0,0,w-.007],.045,.041,12);
  rod(o,m.gold,[0,0,w-.01],[0,0,w-.002],.035,.031,12);
  rod(o,m.hole,[0,0,w-.003],[0,0,w],.023,.022,20);
  ring(o,m.steel,.021,.0015,w);

  const x=front?1.68:-1.9, z=(.996-2*w)*side;
  rod(root,m.carbon,[x,.36,z],[x,.36,z-side*.058],.215,.192,48);
  oval(root,m.carbon,[x+.101,.366,z-side*.07],[.139,.112,.066]);
  oval(root,m.hole,[x+.209,.371,z-side*.079],[.052,.081,.051]);

  if (front) {
    // Thin brake-duct fairing wraps over the inboard shoulder, with daylight
    // between the deflector and the tyre.
    const fair=(u,v,r=.39)=>{
      const a=mix(.31,2.04,u);
      return [x+Math.cos(a)*r,.36+Math.sin(a)*r,z+side*(v*.059-.019)];
    };
    patch(root,m.carbon,36,4,fair);
    patch(root,m.satin,36,4,(u,v)=>fair(u,0,.39-v*.053));
    path(root,m.orange,Array.from({length:13},(_,i)=>fair(i/12,1)),.0038);
    rod(root,m.satin,[x+.12,.486,z-side*.038],fair(.48,0),.013);
  }
}

export function runningGear(car,m) {
  const tread=rubber(),wall=sidewall();
  const hub=group(car,'Wheels & uprights'), under=group(car,'Wishbones and half-shafts');
  for (const s of S) for (const front of [true,false]) {
    wheel(hub,m,front,s,tread,wall);
    const x=front?1.68:-1.9;
    const z=front ? .645 : .552;
    const attach=(dx,h,d)=>[x+dx,h,s*d];
    const arms=front ? [
      [.13,.452,.142, .025,.476,.033],[-.48,.488,.16, -.035,.476,.039],
      [.113,.263,.14, .043,.24,.034],[-.49,.24,.181, -.042,.24,.042],
      [-.31,.497,.161, .015,.241,.022],[-.336,.398,.172,-.101,.359,.019]
    ] : [
      [.43,.436,.166, .021,.476,.036],[-.16,.41,.113, -.035,.478,.03],
      [.43,.216,.155, .044,.23,.035],[-.139,.207,.135, -.036,.22,.036],
      [.27,.469,.13, .012,.234,.023],[-.226,.352,.1,-.136,.382,.023]
    ];
    for (const [a,b,c,d,e,f] of arms) {
      const start=attach(a,b,c),end=attach(d,e,z);
      path(under,m.carbon,[start,end],f,.51);
      oval(under,m.satin,start,[f*1.4,f*.81,f]);
      oval(under,m.titanium,end,[.022,.017,.021]);
    }
    if (!front) {
      rod(under,m.satin,attach(0,.36,.1),attach(0,.36,z),.028);
      for(let i=0;i<4;i++) rod(under,m.dark,attach(0,.36,.40+i*.013),
        attach(0,.36,.409+i*.013),.036,.04);
    }
  }
}

