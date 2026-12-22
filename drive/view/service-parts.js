import * as T from 'three';
import {sidewall,spareWheel} from '../../model/parts/wheels.js';
import {palette,gZone} from '../../model/parts/studio.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const tau=Math.PI*2,sgnPow=(x,n)=>Math.sign(x)*Math.abs(x)**n;

// Tailored cross sections about the local vertical axis. The leading edge is
// +X. Duplicate the back seam for UVs, but weld its shading normals.
function shell(rows,count=24,exponent=.82,extent=Math.PI){
  const mesh=new T.BufferGeometry(),p=[],index=[],uv=[],stride=count+1;
  for(let j=0;j<rows.length;j++){
    const [y,rx,rz,x=0]=rows[j];
    for(let i=0;i<=count;i++){
      const a=(2*i/count-1)*extent;
      p.push(x+rx*sgnPow(Math.cos(a),exponent),y,rz*sgnPow(Math.sin(a),exponent));
      uv.push(i/count,(y-rows[0][0])/(rows.at(-1)[0]-rows[0][0]));
      const a0=j*stride+i;
      if(i<count&&j<rows.length-1)index.push(a0,a0+stride,a0+1,a0+1,a0+stride,a0+stride+1);
    }
  }
  mesh.setAttribute('position',new T.Float32BufferAttribute(p,3));
  mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  mesh.setIndex(index);mesh.computeVertexNormals();
  const n=mesh.attributes.normal;
  if(extent===Math.PI)for(let j=0;j<rows.length;j++){
    const a=j*stride,b=a+count;
    const average=new T.Vector3().fromBufferAttribute(n,a).add(new T.Vector3().fromBufferAttribute(n,b)).normalize();
    for(const i of [a,b])n.setXYZ(i,average.x,average.y,average.z);
  }
  return mesh;
}
function finish(w,h,paint,shininess=8,specular=0x151920){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  paint(canvas.getContext('2d'),w,h);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshPhongMaterial({map,shininess,specular});
}
function suit(g,w,h){
  // Looking at the back from -X, screen right points down +Z.
  // U runs from the rear seam towards -Z, so compensate before lettering.
  g.translate(w,0);g.scale(-1,1);
  g.fillStyle='#0a2042';g.fillRect(0,0,w,h);
  function label(str,x,y,size){
    g.font='italic 900 '+size+'px Arial, sans-serif';g.textAlign='center';g.fillStyle='#eff2f1';
    g.fillText(str,x,y);
  }
  for(const x of [0,512,1024]){
    g.fillStyle='#06132a';g.fillRect(x-99,0,198,h);
    g.strokeStyle='#1b75ef';g.lineWidth=2.5;
    for(const s of [-1,1]){
      g.beginPath();g.moveTo(x+s*188,12);g.lineTo(x+s*123,144);
      g.lineTo(x+s*123,313);g.lineTo(x+s*178,430);g.stroke();
      g.fillStyle='#343b44';g.fillRect(x+s*142-9,154,18,163);
      g.fillStyle='#57c9ff';g.fillRect(x+s*146-3,167,6,119);
      for(let i=0;i<14;i++){
        g.fillStyle='#15191e';g.fillRect(x+s*143-19,188+i*9,38,2);
      }
    }
  }
  for(const x of [0,1024]){
    gZone(g,x,191,169,42,'#eff6ff');label('T R A C K',x,242,16);
    g.fillStyle='#636a6e';g.fillRect(x-91,256,182,2);
    label('P I T   C R E W',x,286,16);
    for(let i=-2;i<3;i++){g.fillStyle='#48525b';g.fillRect(x-18,338+i*7,36,3);}
  }
  g.fillStyle='#888f94';g.fillRect(510,52,4,370);
  g.fillStyle='#090e14';g.fillRect(516,52,8,370);
  gZone(g,453,194,86,23,'#eff6ff');
  label('RACING',578,201,18);
  g.fillStyle='#e8e9e9';g.fillRect(544,213,68,6);
  for(let y=248;y<=405;y+=22){
    g.fillStyle='#0a111966';g.fillRect(0,y,w,4);
    g.fillStyle='#69747a38';g.fillRect(0,y+4,w,2);
  }
  for(let y=0;y<h;y+=5)for(let x=0;x<w;x+=7){
    g.fillStyle=(y+x)%3?'#00000020':'#ffffff18';g.fillRect(x+(y%2)*3,y,3,1);
  }
}
// Heat-reflective polycarbonate with a dark lower seal and a reflected pit roof.
function shield(g,w,h){
  const tint=g.createLinearGradient(0,0,0,h);
  for(const [t,c] of [[0,'#03070d'],[.12,'#101620'],[.31,'#26394a'],[.46,'#7495a7'],
    [.49,'#324856'],[.53,'#111d2a'],[.83,'#060c10'],[1,'#17232c']])tint.addColorStop(t,c);
  g.fillStyle=tint;g.fillRect(0,0,w,h);
  for(let i=0;i<12;i++){
    g.fillStyle=i%2?'#a6c2cf38':'#0a101930';
    g.fillRect(i*w/12,18,7,h-34);
  }
  g.fillStyle='#b8d7e9aa';g.fillRect(54,26,88,3);g.fillRect(290,26,146,3);
  g.fillStyle='#040708';g.fillRect(0,0,w,10);g.fillRect(0,h-13,w,13);
}

export function uniform(batch){
  const torso=batch('Crew • quilted overalls',shell([
    [-.273,.106,.153],[-.23,.142,.178],[-.182,.151,.184],[-.143,.139,.177],
    [-.128,.144,.175],[-.116,.138,.175],[-.041,.136,.18],[.048,.148,.193],
    [.144,.158,.212],[.211,.144,.228],[.25,.114,.2],[.286,.071,.103],[.292,.011,.013]
  ]),32,6,finish(1024,512,suit));
  const yoke=batch('Crew • shoulder reinforcement',shell([
    [.106,.16,.209],[.15,.163,.22],[.214,.15,.237],[.256,.119,.205],[.292,.072,.104]
  ]),32);
  const belt=batch('Crew • webbing',shell([
    [-.223,.146,.186],[-.214,.153,.19],[-.167,.151,.187],[-.159,.15,.18]
  ],20,.78),32);
  const helmet=batch('Crew • carbon helmets',shell([
    [-.142,.077,.091,.024],[-.125,.136,.126,.027],[-.095,.161,.139,.021],
    [-.071,.163,.142,.013],[-.035,.152,.148,.002],[.03,.151,.145,-.004],
    [.088,.138,.132,-.01],[.128,.095,.099,-.013],[.142,.058,.056,-.013],[.151,.006,.005,-.013]
  ],28,.92),32,50);
  const visor=batch('Crew • wraparound visors',shell([
    [-.065,.165,.14,.016],[-.052,.16,.147,.016],[-.014,.158,.153,.009],
    [.03,.153,.151,.003],[.045,.148,.149,.003]
  ],24,.92,1.58),32,60,finish(512,128,shield,72,0x45626f));
  const chin=batch('Crew • chin guards',shell([
    [-.142,.085,.094,.025],[-.124,.139,.132,.027],[-.095,.164,.144,.021],
    [-.078,.166,.144,.013],[-.065,.163,.145,.014]
  ],24,.92),32,20);
  const boot=batch('Crew • fireproof boots',shell([
    [-.104,.151,.066,.047],[-.089,.156,.071,.047],[-.054,.154,.069,.045],
    [-.031,.121,.067,.024],[.016,.079,.063,-.008],[.095,.065,.059,-.008]
  ],14,.63),64);
  // Surface folds break up the arm silhouette at elbow and gauntlet.
  const sleeve=batch('Crew • articulated sleeves',shell([
    [-.5,.4,.41],[-.45,.449,.447],[-.35,.46,.48],[-.18,.52,.5],[-.04,.491,.49],
    [.11,.478,.491],[.24,.46,.47],[.29,.5,.49],[.33,.443,.44],[.4,.472,.45],[.49,.423,.417]
  ],12,.92),256);
  return {torso,yoke,belt,helmet,visor,chin,boot,sleeve};
}

// Keep each spare identical to the corresponding front or rear wheel on
// the car. Only the sidewall changes when a second compound is selected.
export function serviceWheels(batch,layout){
  const m=palette(),walls=new Map(),parts=new Map();
  m.orange.color.setHex(layout.id==='sf25'?0xa41632:0x22292e);
  const phong=src=>new T.MeshPhongMaterial({color:src.color,map:src.map,
    side:T.DoubleSide,shininess:src.metalness>.25?56:14,specular:src.metalness>.25?0x555c61:0x17171b});
  function build(axis){
    const wheel=spareWheel(layout,axis,m),sets=new Map();
    wheel.updateMatrixWorld(true);
    wheel.traverse(o=>{
      if(!o.isMesh)return;
      if(!o.geometry.index)o.geometry.setIndex(Array.from({length:o.geometry.attributes.position.count},(_,i)=>i));
      if(!sets.has(o.material))sets.set(o.material,[]);
      sets.get(o.material).push(o.geometry.applyMatrix4(o.matrixWorld));
    });
    const groups=[],side=new Map();
    for(const [material,buffers] of sets){
      const g=mergeGeometries(buffers);
      for(const b of buffers)b.dispose();
      if(material.name==='Tyre sidewall'){
        material.map.dispose();material.dispose();
        groups.push(compound=>{
          if(!side.has(compound)){
            if(!walls.has(compound))walls.set(compound,phong(sidewall(compound,512,layout.spec.rim,layout.id)));
            side.set(compound,batch('Service • '+compound+' shoulder',g,12,22,walls.get(compound)));
          }
          return side.get(compound);
        });
      }else{
        const item=batch('Service • '+(material.name||'wheel set'),g,12,22,phong(material));
        groups.push(()=>item);
      }
    }
    return groups;
  }
  return (axis,tyre,draw)=>{
    if(!parts.has(axis))parts.set(axis,build(axis));
    for(const item of parts.get(axis))draw(item(tyre));
  };
}
