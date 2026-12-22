import * as T from 'three';
import {texture,gZone,group,material,patch,spline,oval,rod,path,mix,tau,S} from './studio.js';

const black='#151c27',white='#f4f6f8',edge='#a4aebc';
const paint=color=>'#'+new T.Color(color).getHexString();

// Stitches are printed along the UV panel edges so the fabric can bend at
// the wrist without little rods poking through the glove at full lock.
function stitch(g,pts,w=1.5,tint=edge) {
  g.beginPath();g.moveTo(...pts[0]);
  for(let i=1;i<pts.length;i++)g.lineTo(...pts[i]);
  g.setLineDash([4,3]);g.strokeStyle=tint;g.lineWidth=w;g.stroke();g.setLineDash([]);
}
// The staggered weave repeats every four columns and eight rows.
// Paint one cell instead of issuing 49,152 individual thread draws.
let weave;
function fabric(){
  const c=document.createElement('canvas');
  c.width=4;c.height=8;
  const g=c.getContext('2d');
  for(const y of [0,4]){
    g.fillStyle='#00000010';g.fillRect(0,y,4,1);
    g.fillStyle='#ffffff0e';g.fillRect(0,y+1,4,1);
    g.fillRect(y/2,y+3,1,1);
  }
  return c;
}
function cloth(fill){
  const map=texture(512,512,(g,w,h)=>{
    fill(g,w,h);
    g.fillStyle=g.createPattern(weave??=fabric(),'repeat');
    g.fillRect(0,0,w,h);
  });
  map.anisotropy=4;
  return material(0xffffff,.89,0,{map});
}
// Stretch fabric, a tightly ribbed gauntlet and a short contrast insert
// along the outside of the arm. Keep wrist and palm the same base colour.
function raceSuit(color){
  return cloth((g,w,h)=>{
    g.fillStyle='#252b35';g.fillRect(0,0,w,h);
    g.fillStyle=paint(color);g.fillRect(0,217,w,h-217);
    for(const start of [0,256]){
      g.fillStyle='#1f2631';
      g.beginPath();g.moveTo(start,209);g.lineTo(start+192,209);
      g.lineTo(start+113,306);g.lineTo(start+85,512);g.lineTo(start,512);g.fill();
      stitch(g,[[start+196,215],[start+119,311],[start+91,h]],2,'#10141a');
      g.fillStyle=white;g.fillRect(start+22,260,79,4);
    }
    g.fillStyle='#10151e';g.fillRect(0,0,w,229);
    for(let y=32;y<208;y+=4){
      g.fillStyle='#8092a625';g.fillRect(0,y,w,1.2);
    }
    for(const y of [65,127,214]){
      g.fillStyle='#38424e';g.fillRect(0,y-3,w,6);
      stitch(g,[[0,y],[w,y]],1.3);
    }
    g.fillStyle=paint(color);g.fillRect(0,196,w,10);
    g.fillStyle=white;g.fillRect(0,183,w,3);
    gZone(g,256,159,91,20,white);
    const shadow=g.createLinearGradient(0,0,0,h);
    shadow.addColorStop(0,'#0a10182a');shadow.addColorStop(.30,'#00000000');
    shadow.addColorStop(.72,'#080e1655');shadow.addColorStop(1,'#02060cd0');
    g.fillStyle=shadow;g.fillRect(0,0,w,h);
  });
}
function backhand(color){
  return cloth((g,w,h)=>{
    g.fillStyle='#171e28';g.fillRect(0,0,w,h);
    const patch=new Path2D('M133 374 Q129 295 163 171 L191 98 Q253 55 321 99 L370 206 Q391 291 370 383 Q258 423 133 374Z');
    g.fillStyle='#343d48';g.fill(patch);
    g.strokeStyle='#111820';g.lineWidth=7;g.stroke(patch);
    g.setLineDash([5,4]);g.strokeStyle='#9ca5ad';g.lineWidth=1.8;g.stroke(patch);g.setLineDash([]);
    for(const s of [-1,1]){
      g.save();g.translate(256,0);g.scale(s,1);
      g.fillStyle=paint(color);
      g.fill(new Path2D('M106 332L87 299 63 119 106 169 121 273Z'));
      g.fillStyle='#cdd8dc';
      g.fill(new Path2D('M96 155L80 144 81 184 115 217Z'));
      for(let k=0;k<3;k++){
        g.fillStyle='#151c26';g.fillRect(70,236+k*12,43,6);
      }
      g.restore();
    }
    gZone(g,256,300,102,30,'#f0f1ef');
    g.fillStyle=paint(color);g.fillRect(222,327,68,4);
    stitch(g,[[153,359],[245,373],[348,357]],2,'#919ba4');
    // The raised ribs are transverse to the index metacarpal. Keep the
    // centre of the grip free of straight lines running into the thumb.
    for(let j=0;j<3;j++){
      const y=116+23*j;
      g.beginPath();g.moveTo(188,y+10);g.quadraticCurveTo(247,y-10,324,y+10);
      g.lineWidth=10;g.strokeStyle='#27313d';g.stroke();
      g.lineWidth=2;g.strokeStyle='#47515d';g.stroke();
    }
    stitch(g,[[186,175],[248,187],[318,177]],2,'#6c7680');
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

// The wrist, heel of the hand and index knuckle live in wheel coordinates.
// A glove closes around a vertical grip with four fingers behind it and the
// opposable thumb resting across its inner edge, below the top switch.
export const wristSocket=(side,inset=0)=>new T.Vector3(-.078,-.046,side*(.154-inset));
function fingers(o,side,top,pad,ink,thumbPanel,seam){
  const hand=(x,y,z)=>[x,y,z*side];
  const profile=spline([
    // position, longitudinal centre, height, lateral centre, palm thickness, breadth
    [0,-.092,-.065,.154,.006,.009],
    [.12,-.078,-.046,.154,.026,.034],
    [.26,-.064,-.033,.154,.025,.032],
    [.5,-.044,-.011,.154,.027,.035],
    [.74,-.032,.017,.152,.025,.036],
    [.88,-.023,.035,.15,.019,.03],
    [.96,-.018,.044,.149,.012,.02],
    [1,-.014,.048,.148,.002,.004]
  ]);
  const contour=(u,a,lift=0)=>{
    const [x,y,z,rx,rz]=profile(u),c=Math.cos(a),s=Math.sin(a);
    const ridge=.0009*Math.sin(10*Math.PI*u+1.6*s)*Math.pow(Math.sin(Math.PI*u),2);
    const knuckles=Math.exp(-(((u-.78-.025*s)/.15)**2));
    const web=Math.exp(-(((u-.587)/.20)**2)) * Math.max(0,-s);
    const tilt=.56-.36*u;
    const r=(rx+ridge+lift+.0015*knuckles*Math.cos(14*u*Math.PI+s)+.002*web)*c;
    return hand(x-Math.cos(tilt)*r,y+Math.sin(tilt)*r,z+(rz+lift+.003*web)*s);
  };
  section(o,top,34,34,(u,v)=>contour(u,(v-.5)*tau),side);
  for(const s of S){
    const edge=Array.from({length:19},(_,i)=>contour(.13+.80*i/18,s*(1.06+.15*Math.sin(i*.2)),.0002));
    path(o,ink,edge,.0011,1,6);
  }
  for(let i=0;i<4;i++){
    const y=.039-i*.022,r=[.0117,.0119,.0112,.0098][i];
    const reach=[.026,.029,.027,.021][i];
    const joint=[[-.036,y-.015,.165],[-.026,y-.004,.172],[-.008,y,.174],
      [.011,y,.167],[reach,y-.002,.151],[reach-.005,y-.004,.133],[.009,y-.005,.123]];
    const finger=path(o,pad,joint.map(p=>hand(...p)),r,.96,12);
    const geo=finger.geometry,p=geo.attributes.position,uv=geo.attributes.uv;
    const q=new T.Vector3(),point=new T.Vector3();
    let last=-1;
    for(let j=0;j<p.count;j++){
      const t=uv.getX(j);
      if(last!==t){geo.parameters.path.getPointAt(t,q);last=t;}
      point.fromBufferAttribute(p,j).lerp(q,.1*t+.87*t**22);
      p.setXYZ(j,point.x,point.y,point.z);
    }
    geo.computeVertexNormals();
    path(o,seam,joint.slice(0,5).map(([x,y,z])=>hand(x,y+r*.82,z+.006)),.0008,1,6);
  }
  // A web of stretchy cloth at the base of the thumb joins the palm.
  // Broad at the metacarpal, narrow at the last joint, rounded at the tip.
  const thumb=spline([
    [0,-.038,-.009,.147,.005,.008],[.12,-.042,-.004,.141,.013,.015],
    [.32,-.046,.009,.133,.015,.016],[.49,-.047,.019,.124,.014,.014],
    [.67,-.042,.027,.116,.012,.012],[.83,-.031,.030,.108,.011,.011],
    [.93,-.024,.029,.106,.008,.010],[1,-.019,.027,.106,.0005,.0007]
  ]);
  const skin=(u,a)=>{
    const [x,y,z,rx,rz]=thumb(u);
    const b=thumb(Math.min(1,u+.01)),c=thumb(Math.max(0,u-.01));
    const rise=Math.atan2(b[0]-c[0],b[1]-c[1]);
    const crease=.0011*Math.exp(-(((u-.64)/.034)**2));
    const r=(rx-crease)*Math.cos(a);
    return hand(x-r*Math.cos(rise),y+r*Math.sin(rise),z+(rz-crease)*Math.sin(a));
  };
  section(o,thumbPanel,28,20,(u,v)=>skin(u,(v-.5)*tau),side);
  path(o,ink,Array.from({length:19},(_,i)=>skin(.23+i*.041,.84)),.00067,1,6);
}

// A flexible forearm bridges the elbow solver and the back of the glove.
// Only its existing vertex buffers are updated. The cuff follows the local
// wrist rotation, the proximal end stays attached to the moving elbow.
function forearm(lower,sleeves,side,controls,compact){
  // The deformation below indexes the exact ring dimensions. Keep the
  // surface generator at 1:1 and reduce the grid here on the smooth tier.
  const count=compact?22:38,around=compact?14:22;
  const fit=spline([[0,.046,.044],[.13,.053,.047],[.3,.049,.045],[.48,.044,.041],
    [.545,.042,.039],[.568,.043,.04],[.592,.038,.038],[.72,.035,.035],
    [.756,.034,.034],[.77,.036,.036],[.86,.032,.034],[.93,.03,.033],[1,.025,.031]]);
  const sleeve=section(lower,sleeves,count,around,(u,v)=>[-Math.cos((v-.5)*tau)*.04,u,Math.sin((v-.5)*tau)*.04]);
  sleeve.name=side<0?'Left racing sleeve':'Right racing sleeve';
  sleeve.frustumCulled=false;
  const geo=sleeve.geometry,position=geo.attributes.position;
  position.setUsage(T.DynamicDrawUsage);
  geo.attributes.normal.setUsage(T.DynamicDrawUsage);
  const rings=Array.from({length:count+1},(_,i)=>{
    const t=i/count,[rx,rz]=fit(t);
    const crease=Math.exp(-Math.pow((t-.49)/.21,2));
    const offsets=Array.from({length:around+1},(_,j)=>{
      const a=(j/around-.5)*tau;
      const fold=(.0028*crease+.00075)*Math.sin(61*t+2*Math.sin(a+.4)+.65*Math.sin(3*a))+
        .0017*crease*Math.sin(37*t-2*Math.cos(a));
      return [(rx+fold)*Math.cos(a),(rz+fold)*Math.sin(a)];
    });
    return {t,offsets};
  });
  const shaft=new T.Vector3(),rear=new T.Vector3(),axis=new T.Vector3(),normal=new T.Vector3();
  const tip=new T.Vector3(),roll=new T.Vector3(),curve=new T.Vector3(),end=new T.Vector3();
  const origin=new T.Vector3(),p=new T.Vector3();
  const previous=new T.Vector3(Infinity,0,0);
  return (elbow,wrist)=>{
    if(previous.distanceToSquared(wrist)<1e-12)return;
    previous.copy(wrist);
    // An overlap below the palm hides the seam throughout the steering arc.
    tip.set(.52,.854,0).applyEuler(controls.rotation);
    roll.set(-.854,.52,0).applyEuler(controls.rotation);
    end.copy(wrist).addScaledVector(tip,.012);
    shaft.subVectors(end,elbow);
    const distance=shaft.length();
    shaft.normalize();
    // Keep the elbow at the driver's own side of the wheel near full lock.
    // Blend the two tangent frames without an axial flip.
    const weight=Math.max(.12,Math.min(.88,.52+.36*shaft.dot(tip)));
    tip.lerp(shaft,1-weight).normalize();
    curve.copy(tip).sub(shaft).multiplyScalar(distance*.72);
    for(let i=0;i<=count;i++){
      const {t,offsets}=rings[i];
      origin.lerpVectors(elbow,end,t).addScaledVector(curve,t*t*(t-1));
      axis.copy(shaft).multiplyScalar(distance).addScaledVector(curve,t*(3*t-2)).normalize();
      rear.set(-.87,.48,side*.09).lerp(roll,.28+.57*t*t);
      rear.addScaledVector(axis,-axis.dot(rear));
      if(rear.lengthSq()<.00001)rear.set(-1,0,0);
      rear.normalize();
      normal.crossVectors(rear,axis).normalize().negate();
      for(let j=0;j<=around;j++){
        const [x,z]=offsets[j];
        p.copy(origin).addScaledVector(rear,x).addScaledVector(normal,z);
        position.setXYZ(j*(count+1)+i,p.x,p.y,p.z);
      }
    }
    position.needsUpdate=true;
    geo.computeVertexNormals();
  };
}

export function racingKit(controls,driver,color,compact=false){
  const top=backhand(color),sleeves=raceSuit(color);
  const pad=material(0x343e4b,.85,0),ink=material(0x10151b,.94,0),seam=material(0x9ca5ad,.85,0);
  const thumbPanel=cloth((g,w,h)=>{
    g.fillStyle='#333d48';g.fillRect(0,0,w,h);
    g.fillStyle='#1b222b';g.fillRect(0,0,w,104);
    g.fillStyle=paint(color);g.fillRect(0,103,w,17);
    g.fillStyle='#ced6dd';g.fillRect(0,125,w,6);
    stitch(g,[[158,190],[244,178],[348,189]],3,'#161e27');
    for(const x of [161,349])stitch(g,[[x,85],[x,482]],2);
  });
  const gloves=group(controls,'Contoured gloves');
  gloves.userData.driving=compact;
  for(const side of S){
    const grip=group(gloves,side<0?'Left grip':'Right grip');
    grip.position.z=-side*(controls.userData.gripInset??0);
    fingers(grip,side,top,pad,ink,thumbPanel,seam);
  }
  const lower=group(driver,'Sleeved forearms');
  lower.userData.driving=false;
  return side=>forearm(lower,sleeves,side,controls,compact);
}

export function helmetWrap(color,number){
  return texture(1024,512,(g,w,h)=>{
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
    gZone(g,512,227,202,52,white);
    g.textAlign='center';g.font='italic 900 87px Arial';
    g.fillStyle=white;g.fillText(number,512,349);
    for(const x of [240,784]){
      g.fillStyle=black;g.fillRect(x-74,279,148,43);
      gZone(g,x,301,127,32,white);
    }
  });
}

export function helmet(driver,color,number,compact=false){
  const head=group(driver,'Helmet and visor');
  head.userData.driving=compact;
  head.position.set(-.049,.735,0);
  const shell=material(0xffffff,.26,.21,{map:helmetWrap(color,number)});
  shell.name='Helmet wrap';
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
    gZone(g,w/2,13,82,18,white);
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
