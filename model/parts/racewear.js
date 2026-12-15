import * as T from 'three';
import {texture,apex,group,material,patch,spline,oval,rod,path,mix,tau,S} from './studio.js';

const black='#151c27',white='#f4f6f8',edge='#a4aebc';
const paint=color=>'#'+new T.Color(color).getHexString();

// Stitches are printed along the UV panel edges so the fabric can bend at
// the wrist without little rods poking through the glove at full lock.
function stitch(g,pts,w=1.5,tint=edge) {
  g.beginPath();g.moveTo(...pts[0]);
  for(let i=1;i<pts.length;i++)g.lineTo(...pts[i]);
  g.setLineDash([4,3]);g.strokeStyle=tint;g.lineWidth=w;g.stroke();g.setLineDash([]);
}
function cloth(fill){
  const map=texture(512,512,(g,w,h)=>{
    fill(g,w,h);
    for(let y=0;y<h;y+=4){
      g.fillStyle='#00000010';g.fillRect(0,y,w,1);
      g.fillStyle='#ffffff0e';g.fillRect(0,y+1,w,1);
      for(let x=(y%8)*.5;x<w;x+=4)g.fillRect(x,y+3,1,1);
    }
  });
  map.anisotropy=4;
  return material(0xffffff,.89,0,{map});
}
function raceSuit(color){
  return cloth((g,w,h)=>{
    g.fillStyle=black;g.fillRect(0,0,w,h);
    g.fillStyle=paint(color);g.fillRect(0,141,w,h-141);
    g.fillStyle=white;g.fillRect(0,122,w,7);
    g.fillStyle='#363f50';g.fillRect(0,61,w,49);
    g.fillStyle='#111722';g.fillRect(0,69,w,35);
    g.fillStyle=paint(color);g.fillRect(0,17,w,8);
    for(const y of [12,54,115,149])stitch(g,[[0,y],[w,y]],1.8);
    for(const x of [64,320]){
      g.fillStyle=white;
      for(let j=0;j<3;j++){
        const px=x+42+17*j;
        g.beginPath();g.moveTo(px,95);g.lineTo(px+10,76);
        g.lineTo(px+19,76);g.lineTo(px+9,95);g.fill();
      }
      g.save();g.translate(x,150);
      g.fillStyle='#171e29';g.beginPath();g.moveTo(-36,0);
      g.lineTo(45,0);g.lineTo(16,263);g.lineTo(-24,320);g.fill();
      stitch(g,[[52,1],[24,268],[-21,327]],2,black);
      g.fillStyle=white;
      for(let i=0;i<3;i++)g.fillRect(-17,44+i*13,36,5);
      g.restore();
    }
    const shadow=g.createLinearGradient(0,0,0,h);
    shadow.addColorStop(0,'#00000048');shadow.addColorStop(.18,'#00000000');
    shadow.addColorStop(.57,'#00000000');shadow.addColorStop(1,'#020813cc');
    g.fillStyle=shadow;g.fillRect(0,0,w,h);
  });
}
function backhand(color){
  return cloth((g,w,h)=>{
    g.fillStyle=black;g.fillRect(0,0,w,h);
    const side=[[118,96],[199,46],[298,49],[379,101],[358,261],[306,387],[182,351],[133,260]];
    g.beginPath();g.moveTo(...side[0]);for(const pt of side.slice(1))g.lineTo(...pt);
    g.closePath();g.fillStyle=paint(color);g.fill();
    g.lineWidth=4;g.strokeStyle=white;g.stroke();
    stitch(g,[...side,side[0]],1.9,black);
    for(let j=0;j<4;j++){
      const x=160+j*54;
      const y=86+Math.abs(1.5-j)*14;
      const relief=g.createLinearGradient(x,y,x+36,y+47);
      relief.addColorStop(0,'#586471');relief.addColorStop(.17,'#2f3844');
      relief.addColorStop(1,'#0c1119');
      g.fillStyle=relief;
      g.beginPath();g.roundRect(x,86+Math.abs(1.5-j)*14,40,61,12);g.fill();
      for(let k=0;k<3;k++){
        g.fillStyle='#060a11';g.fillRect(x+5,y+15+k*12,30,5);
        g.fillStyle='#c5d2e274';g.fillRect(x+5,y+20+k*12,30,2);
      }
      stitch(g,[[x-5,y-7],[x-5,y+65],[x+39,y+67]],1.5,white);
    }
    g.fillStyle=black;
    g.beginPath();g.roundRect(212,188,88,72,15);g.fill();
    g.fillStyle=white;g.fill(new Path2D('M226 246L254 202H274L282 246H267L262 217L244 246Z'));
    g.fillStyle=paint(color);g.fillRect(251,236,10,5);
    for(let j=0;j<4;j++){
      g.beginPath();g.moveTo(174+3*j,260+j*8);
      g.lineTo(218,282+j*8);g.lineTo(293,282+j*8);g.lineTo(337-3*j,260+j*8);
      g.strokeStyle=j===3?white:'#121b28';g.lineWidth=4;g.stroke();
    }
    stitch(g,[[184,295],[256,320],[321,295]],2,white);
    g.fillStyle='#242c38';g.fillRect(0,420,w,57);
    stitch(g,[[0,429],[w,429]]);stitch(g,[[0,465],[w,465]]);
  });
}

// Precision close-range meshes are kept separate from the bodywork LOD.
// The first texture axis wraps the cross-section, the second follows its length.
function section(o,mat,length,around,fn,side=1){
  const skin=patch(o,mat,length,around,fn,true);
  const uv=skin.geometry.attributes.uv;
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    uv.setXY(i,.5+(v-.5)*side,u);
  }
  return skin;
}

function fingers(o,side,top,pad,ink,thumbPanel){
  const hand=(x,y,z)=>[x,y,z*side];
  const profile=spline([
    [-.058,-.032,.142,.003,.006],[-.052,-.036,.142,.017,.022],
    [-.032,-.041,.143,.025,.031],[.001,-.039,.144,.025,.033],
    [.024,-.033,.145,.025,.031],[.042,-.027,.144,.021,.025],
    [.054,-.021,.142,.012,.016],[.057,-.018,.14,.001,.004]
  ]);
  section(o,top,22,24,(u,v)=>{
    const y=mix(-.058,.057,u),a=(v-.5)*tau;
    const [x,z,rx,rz]=profile(y);
    return hand(x-rx*Math.cos(a),y,z+rz*Math.sin(a));
  },side);
  // Articulated knuckle protection wraps the grip. A narrow raised welt
  // separates the colour panels from the reinforced palm at close range.
  for(const z of [-1,1]){
    const welt=Array.from({length:14},(_,i)=>{
      const y=mix(-.036,.041,i/13),[x,c,rx,rz]=profile(y);
      return hand(x-rx*.68,y,c+rz*z*.747);
    });
    path(o,ink,welt,.0012,1,7);
  }
  for(let i=0;i<4;i++){
    const y=.038-i*.024,r=.0121-i*.00032;
    const bent=[[-.036,y,.158],[-.019,y+.001,.168],[.007,y,.164],
      [.022,y-.002,.149],[.019,y-.005,.132],[.006,y-.008,.123]];
    path(o,i===3?ink:pad,bent.map(p=>hand(...p)),r,.96);
    oval(o,ink,hand(...bent.at(-1)),[.013,.010,.011]);
    const seamLine=bent.slice(1,4).map(([x,y,z])=>hand(x,y+r*.76,z+.004));
    path(o,ink,seamLine,.0013);
  }
  // The thumb approaches the inboard switch from below, clear of the LCD.
  const thumb=[[-.047,-.011,.139],[-.054,.005,.13],[-.052,.022,.12],
    [-.043,.025,.112],[-.025,.018,.107]];
  const part=path(o,thumbPanel,thumb.map(p=>hand(...p)),.014,.95,18);
  const geo=part.geometry;
  const spine=geo.parameters.path;
  const p=geo.attributes.position,uv=geo.attributes.uv;
  const a=new T.Vector3(),q=new T.Vector3();
  for(let i=0;i<p.count;i++){
    const t=uv.getX(i);
    spine.getPointAt(t,q);
    a.fromBufferAttribute(p,i).lerp(q,.12*t+.86*Math.pow(t,16));
    p.setXYZ(i,a.x,a.y,a.z);
  }
  geo.computeVertexNormals();
}

export function racingKit(controls,driver,color){
  const top=backhand(color),sleeves=raceSuit(color);
  const pad=material(color,.83,0),ink=material(0x171d27,.94,0);
  const thumbPanel=material(0xffffff,.86,0,{map:texture(256,128,(g,w,h)=>{
    g.fillStyle=paint(color);g.fillRect(0,0,w,h);
    g.fillStyle=black;g.fillRect(173,0,w,h);
    g.fillStyle=edge;g.fillRect(166,0,3,h);
    stitch(g,[[180,0],[180,h]],1);
  })});
  const gloves=group(controls,'Contoured gloves');
  gloves.userData.driving=false;
  for(const side of S)fingers(gloves,side,top,pad,ink,thumbPanel);
  const lower=group(driver,'Sleeved forearms');
  lower.userData.driving=false;
  const fit=spline([[0,.035],[.09,.045],[.24,.048],[.45,.044],[.69,.038],
    [.717,.039],[.74,.036],[.756,.038],[.877,.036],[.919,.0365],[.955,.033],[1,.027]]);
  return ()=>{
    const sleeve=section(lower,sleeves,36,24,(u,v)=>{
      const a=(v-.5)*tau;
      const folds=.0019*Math.sin(u*64+2*Math.sin(a*2)+.9*Math.cos(a))*(1-u)**2;
      const r=fit(u)[0]+folds;
      return [-Math.cos(a)*r,u,Math.sin(a)*r*.91];
    });
    const up=new T.Vector3(0,1,0),axis=new T.Vector3();
    return (elbow,wrist)=>{
      sleeve.position.copy(elbow);
      axis.subVectors(wrist,elbow);
      sleeve.scale.y=axis.length();
      sleeve.quaternion.setFromUnitVectors(up,axis.normalize());
    };
  };
}

export function helmet(driver,color,number){
  const head=group(driver,'Helmet and visor');
  head.userData.driving=false;
  head.position.set(-.049,.735,0);
  const shell=material(0xffffff,.26,.21,{map:texture(1024,512,(g,w,h)=>{
    g.fillStyle=black;g.fillRect(0,0,w,h);
    g.fillStyle=paint(color);g.fillRect(0,0,w,471);
    const sweep=(y,height,col,delta)=>{
      g.beginPath();
      const at=x=>y+delta*Math.cos(2*tau*x/w+.5)+12*Math.sin(3*tau*x/w);
      for(let x=0;x<=w;x+=4)g.lineTo(x,at(x));
      for(let x=w;x>=0;x-=4)g.lineTo(x,at(x)+height);
      g.fillStyle=col;g.closePath();g.fill();
    };
    sweep(158,109,black,41);sweep(138,11,white,41);
    sweep(375,12,white,16);sweep(395,19,black,16);
    g.fillStyle=black;g.beginPath();g.roundRect(397,191,230,72,16);g.fill();
    apex(g,512,227,202,52,white);
    g.textAlign='center';g.font='italic 900 87px Arial';
    g.fillStyle=white;g.fillText(number,512,349);
    for(const x of [240,784]){
      g.fillStyle=black;g.fillRect(x-74,279,148,43);
      apex(g,x,301,127,32,white);
    }
  })});
  const profile=spline([
    [-.138,.023,.101,.101],[-.117,.025,.136,.118],[-.078,.025,.146,.13],
    [-.031,.015,.142,.134],[.023,.004,.14,.132],[.079,-.003,.129,.121],
    [.124,-.007,.096,.093],[.149,-.011,.056,.056],[.158,-.012,.021,.021],[.16,-.012,.0005,.0005]
  ]);
  const surface=(y,a,d=0)=>{
    const [x,long,wide]=profile(y);
    return [x+(long+d)*Math.cos(a),y,(wide+d)*Math.sin(a)];
  };
  section(head,shell,28,44,(u,v)=>surface(mix(-.138,.16,u),tau*(1-v)));
  const surround=material(0x101721,.49,.16),hinge=material(0x8492a5,.24,.66);
  const visor=material(0xffffff,.14,.63,{map:texture(512,128,(g,w,h)=>{
    const ramp=g.createLinearGradient(0,0,0,h);
    for(const [x,c] of [[0,'#102b52'],[.35,'#59819b'],[.44,'#b3dae1'],[.49,'#142b39'],[1,'#0e111b']])
      ramp.addColorStop(x,c);
    g.fillStyle=ramp;g.fillRect(0,0,w,h);
    g.fillStyle='#0a111b';g.fillRect(0,0,w,25);
    apex(g,w/2,13,82,18,white);
  })});
  const glass=(u,v,d)=>{
    const a=(u-.5)*3.29;
    return surface(.015+(.043-.023*Math.pow(Math.abs(a/1.645),4))*(v*2-1),a,d);
  };
  patch(head,visor,40,8,(u,v)=>glass(u,v,.006));
  for(const v of [0,1])path(head,surround,Array.from({length:15},(_,i)=>glass(i/14,v,.005)),.0035);
  for(const s of S){
    rod(head,surround,[-.006,.016,.128*s],[-.006,.016,.143*s],.022,.019);
    rod(head,hinge,[-.006,.016,.143*s],[-.006,.016,.146*s],.008,.007);
    oval(head,surround,[.085,.106,.037*s],[.023,.007,.012]).rotation.z=-.68;
    path(head,surround,[[.154,-.08,.052*s],[.166,-.075,.026*s],[.171,-.07,0]],.005);
  }
  patch(head,surround,8,26,(u,v)=>{
    const a=(v-.5)*1.94;
    const [x,y,z]=surface(.064-.023*u,Math.PI+a,.002);
    return [x-.023*u*(1-3.9*(v-.5)**2),y+.022*u,z];
  });
  oval(head,surround,[.017,-.133,0],[.114,.025,.103]);
  return head;
}
