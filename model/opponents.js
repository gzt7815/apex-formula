import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAR, clamp } from '../src/spec.js';
import { pitMotion } from '../src/pit-motion.js';
import { compoundInk } from './parts/wheels.js';
import { rivalMarkings } from './rival-markings.js';

// Road coordinates match the player's wheel pivots. Build each shape once.
// Near and distant cars share outlines but only close cars carry running gear,
// individual suspension links, cockpit detail and the interrupted tyre rings.
const dark=0x191d26, carbon=0x252932, edge=0x696e79, white=0xf5f4e9;
const front=CAR.wheelbase*(1-CAR.frontFraction),rear=front-CAR.wheelbase;
const pi=Math.PI, sides=[-1,1], up=new T.Vector3(0,1,0);
const hubs=[front,rear].flatMap((x,i)=>sides.map(side=>[x,side*(i?CAR.rearTrack:CAR.frontTrack)*.5]));
const panel=(x,y,z,w,h,d,r=0)=>new T.BoxGeometry(w,h,d).rotateZ(r).translate(x,y,z);
function link(a,b,r=.016,n=6) {
  const p=new T.Vector3(...a),q=new T.Vector3(...b),v=q.clone().sub(p);
  const centre=p.add(q).multiplyScalar(.5);
  return new T.CylinderGeometry(r,r,v.length(),n,1,true)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(up,v.normalize())).translate(...centre.toArray());
}
const dome=(x,y,z,a,b,c,n=12)=>new T.SphereGeometry(1,n,n/2).scale(a,b,c).translate(x,y,z);

// A sequence of transverse sections. Fore/aft profiles are rounded rectangles
// on a varying centreline so that air can pass below the shoulders of the pods.
function shell(rings,steps,exponent=.62) {
  const vertices=[],indices=[];
  const power=x=>Math.sign(x)*Math.pow(Math.abs(x),exponent);
  for(const [x,bottom,top,width,z=0] of rings) {
    for(let i=0;i<steps;i++) {
      const a=2*pi*i/steps;
      vertices.push(x,(top+bottom+(top-bottom)*power(Math.sin(a)))*.5,z+width*power(Math.cos(a)));
    }
  }
  for(let j=1;j<rings.length;j++)for(let i=0;i<steps;i++) {
    const a=(j-1)*steps+i,b=(j-1)*steps+(i+1)%steps;
    indices.push(a,a+steps,b,b,a+steps,b+steps);
  }
  const last=(rings.length-1)*steps;
  for(let i=1;i<steps-1;i++)indices.push(0,i,i+1,last,last+i+1,last+i);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function batch() {
  const parts=[];
  return {
    add(ink,...items) {
      const c=new T.Color(ink);
      for(const g of items) {
        const count=g.attributes.position.count;
        const colors=new Float32Array(count*3);
        for(let i=0;i<count;i++)c.toArray(colors,3*i);
        g.setAttribute('color',new T.BufferAttribute(colors,3));
        g.deleteAttribute('uv');
        parts.push(g);
      }
    },
    build() {
      const merged=mergeGeometries(parts);
      for(const g of parts)g.dispose();
      return merged;
    }
  };
}

function body(near) {
  const paint=batch(),hardware=batch(),lights=batch();
  const n=near?16:8;
  paint.add(white,shell([
    [-2.16,.21,.48,.12],[-1.65,.18,.5,.15],[-1.07,.14,.62,.23],
    [-.51,.11,.66,.34],[.02,.1,.6,.33],[.7,.14,.62,.31],[1.17,.25,.59,.235],
    [1.82,.3,.53,.18],[2.39,.21,.38,.136],[2.82,.12,.27,.104],[2.9,.14,.22,.06]
  ],n),shell([
    [-1.95,.31,.47,.06],[-1.24,.31,.68,.135],[-.66,.35,.9,.24],
    [-.46,.48,1.02,.25],[-.32,.57,1.035,.21],[-.26,.61,.965,.125]
  ],n,.82));
  hardware.add(dark,panel(.03,.091,0,3.51,.054,1.64),panel(-1.87,.167,0,.96,.07,1.21,-.13),
    dome(.05,.609,0,.404,.07,.256,n),dome(-.258,.925,0,.052,.122,.129,n));
  hardware.add(white,dome(.03,.70,0,.153,.16,.134,n));
  hardware.add(0x21334a,dome(.071,.735,0,.13,.073,.14,n));
  paint.add(white,dome(.025,.794,0,.129,.085,.12,n),panel(-.382,1.068,0,.1,.047,.26));
  // Multi-element wings with swept tips and curved endplates.
  const blades=near?4:2;
  for(const s of sides) {
    paint.add(white,shell([
      [-1.29,.155,.31,.15,.301*s],[-.83,.145,.404,.278,.414*s],
      [-.39,.175,.524,.347,.454*s],[.03,.231,.545,.352,.455*s],
      [.43,.331,.549,.309,.476*s],[.554,.38,.551,.242,.468*s]
    ],n));
    hardware.add(dark,dome(.553,.435,.468*s,.035,.083,.238,n),
      panel(.05,.113,.82*s,2.56,.072,.041),panel(-2.134,.566,.185*s,.091,.64,.036,-.126));
    hardware.add(white,panel(-.061,.512,.746*s,.625,.032,.025,.07));
    for(let i=0;i<blades;i++) {
      const x=2.903-i*.134*4/blades,h=.11+i*.044*4/blades;
      const strip=panel(x,h,.511*s,.158*4/blades,.034,.936,-.209).translate(-x,0,-.511*s)
        .rotateY(-s*.115).translate(x,0,.511*s);
      (i===blades-1?paint:hardware).add(i===blades-1?white:carbon,strip);
    }
    paint.add(white,panel(2.617,.182,.978*s,.54,.24,.028,-.083),
      shell([[-2.39,.64,.953,.017,.627*s],[-2.307,.545,.942,.02,.626*s],
        [-2.003,.45,.895,.02,.626*s],[-1.949,.458,.777,.017,.619*s]],near?10:6));
    hardware.add(dark,panel(-2.217,.598,.626*s,.347,.173,.037,.27));
    lights.add(white,panel(-2.401,.821,.627*s,.014,.186,.019));
    if(!near)continue;
    hardware.add(dark,link([.377,.585,0],[.096,.831,0],.025),
      link([.096,.831,0],[-.021,.843,.247*s],.023),
      link([-.021,.843,.247*s],[-.279,.734,.287*s],.024),
      link([.42,.55,.245*s],[.533,.639,.532*s],.013));
    paint.add(white,dome(.541,.653,.56*s,.064,.046,.113));
    hardware.add(0x8796a9,panel(.48,.653,.559*s,.009,.058,.157));
    for(const x of [front,rear]) {
      const z=(x===front?.779:.739)*s;
      for(const u of sides) {
        hardware.add(dark,link([x+u*.391,.265,.132*s],[x,.232,z],.024),
          link([x+u*.345,.48,.142*s],[x,.41,z],.021));
      }
      hardware.add(edge,link([x-.122,.19,.168*s],[x+.025,.479,z],.014));
    }
    for(let i=0;i<6;i++)hardware.add(carbon,panel(.193-.069*i,.543,.462*s,.038,.009,.289,.107));
    for(let i=0;i<3;i++)hardware.add(dark,panel(-2.146,.172,(.184*i+.138)*s,.402,.152,.018,-.19));
    hardware.add(white,panel(-2.225,.913,.64*s,.262,.021,.019,-.12));
  }
  hardware.add(carbon,panel(-2.19,.684,0,.45,.065,1.23,-.18),panel(-2.181,.369,0,.215,.052,1.213,-.3),
    panel(-2.2,.247,0,.297,.21,.19));
  paint.add(white,panel(-2.298,.835,0,.242,.085,1.229,-.52));
  hardware.add(white,panel(-2.39,.9,0,.061,.032,1.227,-.52));
  lights.add(white,panel(-2.353,.273,0,.018,.115,.128));
  if(near) {
    hardware.add(0x767779,link([-2.38,.52,0],[-1.741,.44,0],.058,14));
    hardware.add(0x0d0b10,new T.CircleGeometry(.052,14).rotateY(-pi/2).translate(-2.383,.52,0));
    hardware.add(dark,panel(-.375,1.039,0,.038,.053,.034),
      link([1.112,.588,0],[1.143,.82,0],.006),link([.805,.61,0],[.842,.715,0],.005));
    // A small centre fin follows the falling engine cover.
    paint.add(white,shell([[-1.69,.499,.585,.011],[-1.496,.497,.747,.012],[-.47,.851,1.012,.012]],6));
  }
  return {paint:paint.build(),hardware:hardware.build(),lights:lights.build()};
}

function wheels(near) {
  const wheel=batch(),ring=batch();
  const n=near?28:12;
  const profile=near?[[.018,-.165],[.235,-.17],[.279,-.178],[.316,-.176],[.35,-.16],
    [.361,-.129],[.361,.129],[.35,.16],[.316,.176],[.279,.178],[.235,.17],[.018,.165]]
    :[[0,-.168],[.351,-.168],[.351,.168],[0,.168]];
  wheel.add(0x252529,new T.LatheGeometry(profile.map(q=>new T.Vector2(...q)),n).rotateX(pi/2));
  if(near)for(const s of sides) {
    wheel.add(0x14161c,new T.CircleGeometry(.243,n).rotateY(s<0?pi:0).translate(0,0,.177*s));
    wheel.add(edge,new T.RingGeometry(.23,.241,n).rotateY(s<0?pi:0).translate(0,0,.18*s),
      new T.CylinderGeometry(.057,.057,.026,12).rotateX(pi/2).translate(0,0,.18*s));
    for(let i=0;i<7;i++)wheel.add(0x353943,panel(.137,0,.179*s,.16,.015,.007).rotateZ(i*2*pi/7));
    for(const a of [.26,pi+.26])ring.add(white,
      new T.RingGeometry(.294,.315,11,1,a,2.29).rotateY(s<0?pi:0).translate(0,0,.18*s),
      new T.RingGeometry(.294,.315,2,1,a+2.35,.19).rotateY(s<0?pi:0).translate(0,0,.18*s));
  }
  return {wheel:wheel.build(),ring:near?ring.build():null};
}

function shadowMaterial() {
  const canvas=document.createElement('canvas');
  canvas.width=128;canvas.height=64;
  const ctx=canvas.getContext('2d');
  ctx.scale(128/6.36,64/2.8);
  ctx.translate(2.96,1.4);
  for(const [x,z,w,d] of [[.12,0,4.55,1.57],[2.629,0,.46,1.91],
    ...hubs.map(([x,z])=>[x,z,.78,.47])]) {
    for(let i=0;i<8;i++) {
      ctx.fillStyle='rgba(0,0,0,.15)';
      ctx.fillRect(x-w*.5-i*.026,z-d*.5-i*.023,w+i*.052,d+i*.046);
    }
  }
  return new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,
    polygonOffset:true,polygonOffsetFactor:-1,depthWrite:false,opacity:.88});
}

function level(scene,near,capacity) {
  const groups=[];
  function instances(g,m,count=capacity) {
    const mesh=new T.InstancedMesh(g,m,count);
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.name=(near?'Close':'Distant')+' opponent';
    mesh.count=0;
    scene.add(mesh);
    groups.push(mesh);
    return mesh;
  }
  const b=body(near),w=wheels(near);
  const finish=shine=>new T.MeshPhongMaterial({vertexColors:true,shininess:shine,
    specular:new T.Color().setScalar(shine>35?.32:.046)});
  const painted=instances(b.paint,finish(86)),chassis=instances(b.hardware,finish(21));
  const lamps=instances(b.lights,new T.MeshBasicMaterial({vertexColors:true}));
  const tyres=instances(w.wheel,finish(9),capacity*4);
  const stripes=near?instances(w.ring,finish(14),capacity*4):null;
  const shadow=near?instances(new T.PlaneGeometry(6.36,2.8).rotateX(-pi/2).translate(.22,.019,0),shadowMaterial()):null;
  const local=new T.Object3D(),color=new T.Color();
  return {
    clear(){for(const g of groups)g.count=0;},
    add(car,matrix,tools){
      const i=painted.count;
      painted.setColorAt(i,color.set(car.color));
      lamps.setColorAt(i,color.setHex(car.braking?0xff2e11:0x842619));
      if(shadow)shadow.setMatrixAt(shadow.count++,matrix);
      for(const g of [painted,chassis,lamps])g.setMatrixAt(g.count++,matrix);
      const steer=car.steer??Math.atan((car.k||0)*CAR.wheelbase);
      const spin=car.rotation??car.distance/CAR.radius;
      const ink=color.set(compoundInk[car.compound]||compoundInk.medium);
      for(let j=0;j<4;j++) {
        const [x,z]=hubs[j];
        const wheel=tools?.wheels[j];
        if(wheel?.vacant)continue;
        local.position.set(x,.354,z+Math.sign(z)*(wheel?.slide??0));
        local.rotation.set(0,j<2?clamp(steer,-.54,.54):0,near?-spin:0,'YXZ');
        local.scale.z=j<2?1:1.25;
        local.updateMatrix();
        local.matrix.premultiply(matrix);
        tyres.setMatrixAt(tyres.count++,local.matrix);
        if(stripes){
          stripes.setMatrixAt(stripes.count,local.matrix);
          stripes.setColorAt(stripes.count++,ink);
        }
      }
    },
    send(){
      for(const g of groups) {
        g.visible=g.count>0;
        if(!g.visible)continue;
        g.instanceMatrix.needsUpdate=true;
        if(g.instanceColor)g.instanceColor.needsUpdate=true;
      }
    }
  };
}

// Reuse our lightweight car geometry only. The reference has no race entry,
// shadow, sponsor plate, collision body, lights, pit box or engine channel.
export function mountGhost(scene){
  const g=body(false),rim=wheels(false).wheel,parts=[g.paint,g.hardware,g.lights];
  for(const [x,z] of hubs)parts.push(rim.clone().translate(x,CAR.radius,z));
  rim.dispose();
  const all=mergeGeometries(parts);
  for(const p of parts)p.dispose();
  const fill=new T.MeshBasicMaterial({color:0x37dced,transparent:true,depthWrite:false});
  const stroke=new T.LineBasicMaterial({color:0xc5fcff,transparent:true,depthWrite:false});
  const car=new T.Mesh(all,fill);
  car.add(new T.LineSegments(new T.EdgesGeometry(all,38),stroke));
  car.visible=false;
  scene.add(car);
  return q=>{
    car.visible=!!q?.fade;
    if(!car.visible)return;
    fill.opacity=.24*q.fade;
    stroke.opacity=.61*q.fade;
    const a=q.heading-q.roadHeading,c=Math.cos(a),s=Math.sin(a);
    car.position.set(q.x,q.z+.006,-q.y);
    car.rotation.set(Math.atan(q.cross*c-q.slope*s),q.heading,
      Math.atan(q.slope*c+q.cross*s),'YZX');
  };
}

export function mountRivals(scene,capacity,container) {
  const close=level(scene,true,capacity),far=level(scene,false,capacity);
  const pose=new T.Object3D();
  let visible=-1,signs;
  return (cars,player)=>{
    if(cars?.length)signs??=rivalMarkings(scene,cars);
    signs?.clear();close.clear();far.clear();
    let nearby=0;
    for(const car of cars??[]) {
      const d2=(car.x-player.x)**2+(car.y-player.y)**2;
      if(d2>470**2 || car.hidden)continue;
      const a=car.heading-car.roadHeading,c=Math.cos(a),s=Math.sin(a);
      const tools=pitMotion(car.pit);
      pose.position.set(car.x,car.z+.006+(tools?.lift??0),-car.y);
      pose.rotation.set(Math.atan(car.cross*c-car.slope*s),car.heading,
        Math.atan(car.slope*c+car.cross*s),'YZX');
      pose.updateMatrix();
      if(d2<63**2){
        close.add(car,pose.matrix,tools);
        signs.add(car,pose.matrix);
        nearby++;
      }
      else far.add(car,pose.matrix);
    }
    close.send();far.send();signs?.send();
    if(nearby!==visible)container.dataset.nearby=String(visible=nearby);
  };
}
