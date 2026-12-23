import * as T from 'three';
import {activeLane,pitPose} from '../../src/circuits/pit-lane.js';
import {relief} from '../../src/circuits/relief.js';
import {surroundings} from '../../src/circuits/surroundings.js';
import {FrameQueue} from '../../src/graphics/frame-times.js';
import {outlinePoints} from './map-outline.js';

const colours=['#53c8ff','#aea5ff','#57edd0'];
const clamp=T.MathUtils.clamp;
const lerp=T.MathUtils.lerp;

// All bearings, pit stations and heights use the active driving course.
// The relief scale is compressed for hills, exaggerated for flatter tracks
// and shown independently of the true rise in the profile underneath.
function survey(track){
  const rows=[];
  const n=Math.ceil(track.length/5);
  let low=Infinity,high=-Infinity,west=Infinity,east=-Infinity,north=-Infinity,south=Infinity;
  let at=0;
  for(let i=0;i<=n;i++){
    const p=track.at(i*track.length/n);
    const {x,y,z}=p;
    west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,y);north=Math.max(north,y);
    low=Math.min(low,z);high=Math.max(high,z);
    rows.push({...p,d:i*track.length/n,t:at});
    // An accelerated route preview, never used for competitive timing.
    let k=0;
    for(const ds of [0,14,30])k=Math.max(k,Math.abs(track.at(p.d+ds).k));
    at+=track.length/n/clamp(Math.sqrt(27/Math.max(k,.0001)),15,85);
  }
  const cx=(west+east)*.5,cy=(south+north)*.5,cz=(low+high)*.5;
  const span=Math.hypot(east-west,north-south);
  const lift=clamp(span*.057/Math.max(1,high-low),1,3.15);
  const basis=p=>new T.Vector3(p.x-cx,p.y-cy,(p.z-cz)*lift);
  const path=rows.map(basis);
  const pit=[],lane=activeLane(track);
  for(let s=lane.split;s<=lane.merge;s+=5)pit.push(basis(pitPose(track,s)));
  const sector=d=>d<track.sectors[1]?0:d<track.sectors[2]?1:2;
  // Compose the full lap along the long side of the frame. A street
  // course often has a narrow spur, which a covariance fit can crop.
  let origin=0,best=0;
  for(let i=0;i<90;i++){
    const yaw=Math.PI*i/90,c=Math.cos(yaw),s=Math.sin(yaw);
    let w=-Infinity,e=-Infinity,n=-Infinity,b=-Infinity;
    for(let j=0;j<path.length;j+=4){
      const p=path[j],x=p.x*c+p.y*s,y=(p.y*c-p.x*s)*.62+p.z*.785;
      w=Math.max(w,-x);e=Math.max(e,x);b=Math.max(b,-y);n=Math.max(n,y);
    }
    const score=Math.min((w+e)/(b+n),2.2)*.28+(w+e)/span;
    if(score>best){origin=yaw;best=score;}
  }
  const tolerance=span/9200;
  const strokes=track.sectors.map((d,i)=>{
    const first=Math.round(n*d/track.length);
    const end=i<2?Math.round(n*track.sectors[i+1]/track.length):n;
    return outlinePoints(path.slice(first,end+1),tolerance);
  });
  return {track,cx,cy,cz,span,lift,rows,path,strokes,pit:outlinePoints(pit,tolerance),low,high,origin,sector};
}

// Bake the surveyed water, woods and building footprints into one map.
// A regular grid is draped over the site's sampled height field; contours
// and directional slope shading are computed in the same world units.
function ground(data){
  const {track,cx,cy,cz,span,lift}=data;
  const topo=relief(track),plan=surroundings(track);
  const map=document.createElement('canvas');
  const pixels=map.width=map.height=1536;
  const side=span*1.56,ctx=map.getContext('2d');
  ctx.fillStyle='#273745';ctx.fillRect(0,0,pixels,pixels);
  const size=pixels/side;
  ctx.translate(pixels/2,pixels/2);ctx.scale(size,-size);ctx.translate(-cx,-cy);
  function trace(shape){
    ctx.moveTo(shape.pts[0].x,shape.pts[0].y);
    for(const p of shape.pts)ctx.lineTo(p.x,p.y);
    ctx.closePath();
  }
  const group=(list,fill,rim)=>{
    for(const shape of list){
      ctx.beginPath();
      trace(shape);
      for(const hole of shape.holes??[])trace(hole);
      if(fill){ctx.fillStyle=fill;ctx.fill('evenodd');}
      if(rim){ctx.lineWidth=1.7/size;ctx.strokeStyle=rim;ctx.stroke();}
    }
  };
  if(plan){
    group(plan.woods,'#1c413e','#34564c');
    group(plan.water,'#0a2948','#427ea0');
    group(plan.decks,'#40515d','#798f9e');
    group(plan.built,'#52616d','#667682');
  }
  const lattice=span>2500?100:50;
  ctx.lineWidth=1.1/size;ctx.strokeStyle='#d0e7ff27';ctx.beginPath();
  for(let k=-Math.ceil(side/lattice);k<=Math.ceil(side/lattice);k++){
    ctx.moveTo(lattice*k,cy-side);ctx.lineTo(lattice*k,cy+side);
    ctx.moveTo(cx-side,lattice*k);ctx.lineTo(cx+side,lattice*k);
  }
  ctx.stroke();
  const mesh=new T.PlaneGeometry(side,side,132,132);
  const a=mesh.attributes.position;
  const z=(x,y)=>topo?clamp(topo.at(x,y)-cz,-span*.10,span*.14):0;
  for(let i=0;i<a.count;i++)a.setZ(i,z(a.getX(i)+cx,a.getY(i)+cy)*lift*.71);
  mesh.computeVertexNormals();
  const t=new T.CanvasTexture(map);
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=2;
  // On wide, shallow panels the rotating mesh can end inside the viewport.
  // In map space the whole lap fits within a radius of .5 / 1.56, so fade
  // only the unused perimeter before it reaches the edge of the mesh.
  const mat=new T.MeshBasicMaterial({map:t,transparent:true});
  mat.onBeforeCompile=shader=>{
    const varyings='varying vec3 siteNormal; varying vec3 siteCoord;\n';
    shader.vertexShader=varyings+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nsiteNormal=normal; siteCoord=vec3(uv-vec2(.5),position.z);');
    shader.fragmentShader=varyings+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        float slope=dot(normalize(siteNormal),vec3(-.84,.53,.11));
        float iso=siteCoord.z/${Math.max(4,span*.0052).toFixed(3)};
        float thickness=max(.01,fwidth(iso));
        float contour=(1.-smoothstep(.08,.67,abs(fract(iso+.5)-.5)/thickness))*smoothstep(.011,.066,thickness);
        outgoingLight*=clamp(.94+slope*1.75,.39,2.38)+.48*contour;
        diffuseColor.a*=1.-smoothstep(.34,.495,length(siteCoord.xy));
        #include <opaque_fragment>
      `);
  };
  const root=new T.Mesh(mesh,mat);
  // Footprint elevations are estimates. Avoid inventing towers on sites
  // where no plausible height was recorded.
  const vertices=[],ink=[];
  const add=(p,h,c)=>{vertices.push(p.x-cx,p.y-cy,h);ink.push(c.r,c.g,c.b);};
  const up=new T.Color(0x7c8c98),aSide=new T.Color(0x41525e),bSide=new T.Color(0x1d2a38);
  for(const shape of plan?.built??[]){
    const pts=shape.pts;
    if(pts.length<3||pts.length>110||shape.area<110)continue;
    const x=(shape.west+shape.east)*.5,y=(shape.north+shape.south)*.5;
    // Distant structures remain as footprints in the fading map texture.
    if(Math.hypot(x-cx,y-cy)>side*.34)continue;
    const height=clamp(shape.value||7,4,64)*Math.sqrt(lift);
    const base=z(x,y)*lift*.71;
    const roof=base+height;
    const triangles=T.ShapeUtils.triangulateShape(pts.map(p=>new T.Vector2(p.x,p.y)),[]);
    for(const tri of triangles)for(const i of tri)add(pts[i],roof,up);
    let a=pts.at(-1);
    for(const b of pts){
      const c=(b.x-a.x)*.4+b.y-a.y>0?aSide:bSide;
      add(a,roof,c);add(a,base-16,c);add(b,base-16,c);
      add(a,roof,c);add(b,base-16,c);add(b,roof,c);
      a=b;
    }
  }
  if(vertices.length){
    const walls=new T.BufferGeometry();
    walls.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    walls.setAttribute('color',new T.Float32BufferAttribute(ink,3));
    root.add(new T.Mesh(walls,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})));
  }
  return root;
}

function cameraFrame(data,camera,time,width,height,profileHeight){
  const {path,origin,span}=data;
  const a=origin+.18*Math.sin(time*.16),c=Math.cos(a),s=Math.sin(a);
  const tilt=.638+.069*Math.cos(time*.225);
  const rise=Math.sin(tilt),run=Math.cos(tilt);
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const p of path){
    const x=p.x*c+p.y*s,y=(p.y*c-p.x*s)*rise+p.z*run;
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  // Frame the map in the space above the altitude graph. Shift both the
  // camera and the line projection together, including on an animated lap.
  const usable=height-profileHeight;
  const scale=Math.max((maxX-minX)/width*1.12,(maxY-minY)/usable*(profileHeight?1.18:1.25));
  const tx=(minX+maxX)*.5,ty=(minY+maxY-profileHeight*scale)*.5;
  camera.up.set(0,0,1);
  camera.position.set(s*run,-c*run,rise).multiplyScalar(2*span);
  camera.lookAt(0,0,0);
  const w=scale*width*.5,h=scale*height*.5;
  Object.assign(camera,{left:tx-w,right:tx+w,bottom:ty-h,top:ty+h,far:4*span});
  camera.updateProjectionMatrix();
  // Use the exact same orthographic basis for thin, antialiased annotations.
  const project=p=>[width*.5+(p.x*c+p.y*s-tx)/scale,
    height*.5-((p.y*c-p.x*s)*rise+p.z*run-ty)/scale];
  return project;
}

function drawProfile(g,rows,low,high,sector,x,y,w,h,progress){
  g.save();g.translate(x,y);
  const peak=Math.max(2,high-low),length=rows.at(-1).d;
  const map=p=>[w*p.d/length,-(p.z-low)/peak*h];
  for(let i=0;i<3;i++){
    const points=rows.filter(p=>sector(p.d)===i);
    if(!points.length)continue;
    g.beginPath();
    for(const p of points)g.lineTo(...map(p));
    g.strokeStyle=colours[i];g.lineWidth=1.3;g.stroke();
    g.lineTo(map(points.at(-1))[0],0);g.lineTo(map(points[0])[0],0);g.closePath();
    g.fillStyle=colours[i]+'24';g.fill();
  }
  const u=w*progress;
  g.fillStyle='#d4dce3';g.fillRect(u-.5,-h-2,1,h+4);
  g.restore();
}

function ink(top,project,data,phase,w,h,small,margin){
  const {rows,path,pit,sector,high,low,track}=data;
  const g=top.getContext('2d');
  g.setTransform(top.width/w,0,0,top.height/h,0,0);
  g.clearRect(0,0,w,h);
  const width=clamp(Math.min(w*.0055,h*.014),1.65,4.3);
  const sectors=data.strokes.map(line=>line.map(project));
  const points=sectors.flat();
  const fill=(points,dz=0)=>{
    const route=new Path2D();
    for(const [x,y] of points)route.lineTo(x,y+dz);
    return route;
  };
  const stroke=(route,line,colour)=>{
    g.strokeStyle=colour;g.lineWidth=line;g.stroke(route);
  };
  const whole=fill(points);
  g.lineJoin=g.lineCap='round';
  const start=points[0];
  // A shallow raised edge casts a falloff onto the plan. Keep the pit
  // route and timing marks legible at tiny scales without widening streets.
  const edge=fill(points,width*.82);
  stroke(edge,width*4.1,'#05090d60');
  stroke(edge,width*3.3,'#090e13');
  stroke(whole,width*3.25,'#6c7378');
  stroke(whole,width*2.55,'#101419');
  stroke(fill(pit.map(project)),Math.max(width*.5,1.3),'#c6dbdf');
  for(let i=0;i<3;i++)stroke(fill(sectors[i]),width*1.06,colours[i]);
  // Checkered control-line flag and a narrow live marker. The direction
  // is sampled continuously, also through the lap seam.
  g.save();g.translate(...start);
  const side=start[0]<w/2?-1:1;
  const r=small?2:3;
  if(start[1]<r*6)g.scale(1,-1);
  g.fillStyle='#090e11';g.fillRect(-1.4,-r*6.1,2.8,r*6.1);
  g.fillStyle='#d9e4e8';g.fillRect(-.58,-r*5.8,1.16,r*5.8);
  for(let x=0;x<5;x++)for(let y=0;y<3;y++){
    g.fillStyle=(x+y)%2?'#111517':'#fff';
    g.fillRect(side*r*x,-r*(6-y),side*r,r);
  }
  g.restore();
  const t=phase%rows.at(-1).t;
  let hi=1;
  while(hi<rows.length-1&&rows[hi].t<t)hi++;
  const frac=(t-rows[hi-1].t)/(rows[hi].t-rows[hi-1].t);
  const dist=lerp(rows[hi-1].d,rows[hi].d,frac);
  const seg=sector(dist);
  // Interpolate the moving marker on the original 5 m timing samples.
  const a=project(path[hi-1]),b=project(path[hi]);
  const x=lerp(a[0],b[0],frac),y=lerp(a[1],b[1],frac);
  const radius=small?3.1:5;
  for(const [size,colour] of [[2.55,'#ffffff25'],[1.3,'#0c0e12'],[1,'#fff']]){
    g.fillStyle=colour;g.beginPath();g.arc(x,y,radius*size,0,Math.PI*2);g.fill();
  }
  if(!small){
    // Local contrast for the text and trace, without a rectangular scrim
    // across the feathered terrain or the outer corners of the circuit.
    g.save();g.shadowColor='#010818';g.shadowBlur=3*top.width/w;
    const big=w>620;
    g.font='600 '+(big?12:11)+'px system-ui';g.fillStyle='#e1e5e8';g.textBaseline='middle';
    g.fillText('赛道高差',14,19);
    g.font='600 '+(big?24:21)+'px Raj, monospace';
    g.fillStyle='#fff';g.fillText((high-low).toFixed(1)+' m',13,42);
    if(margin){
      const turn=track.next(dist),where=track.inBend(dist)?'T'+turn.label:'直道';
      g.textBaseline='middle';
      g.font='600 17px Raj, monospace';g.fillStyle=colours[seg];
      g.fillText('S'+(seg+1),14,h-19);g.fillStyle='#d4dce3';g.font='560 12px system-ui';
      g.fillText(where,43,h-19);
      drawProfile(g,rows,low,high,sector,100,h-8,w-194,margin-15,dist/track.length);
      g.textAlign='right';g.font='500 12px system-ui';g.fillStyle='#bac4ca';
      g.fillText('线路导览',w-15,h-19);
      g.textAlign='left';
    }
    g.restore();
  }
  top.dataset.distance=dist.toFixed(1);
  top.dataset.segment=String(seg+1);
}

// One small WebGL surface serves the two event screens. It never spins in
// the background during a lap, driver setup or the pit crew rehearsal.
export function circuitTable(){
  const base=document.createElement('canvas'),top=document.createElement('canvas');
  base.className='survey-ground';top.className='survey-path';
  base.setAttribute('aria-hidden','true');top.setAttribute('aria-hidden','true');
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10000);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let renderer,queue,surface,host,data,raf=0,last=0,elapsed=0,visible=true;
  const next=()=>{if(host&&visible&&!document.hidden&&!raf)raf=requestAnimationFrame(frame);};
  const resize=new ResizeObserver(()=>{last=0;next();});
  const visibility=new IntersectionObserver(entries=>{
    for(const e of entries)if(e.target===host){
      visible=e.isIntersecting;
      last=0;next();
    }
  });
  const refresh=()=>{last=0;next();};
  reduce.addEventListener('change',refresh);
  document.addEventListener('visibilitychange',refresh);
  function frame(now){
    raf=0;
    if(!host||!visible||document.hidden||renderer.getContext().isContextLost())return;
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    if(last&&now-last<39||!queue.ready()){next();return;}
    if(last)elapsed+=Math.min(.13,(now-last)*.001);
    last=now;
    const time=reduce.matches?0:elapsed;
    const ratio=Math.min(devicePixelRatio*1.3,2,2048/w);
    const x=Math.round(w*ratio),y=Math.round(h*ratio);
    if(top.width!==x||top.height!==y){
      top.width=x;top.height=y;
      renderer.setSize(x,y,false);
    }
    const small=w<480||h<166;
    const margin=small||host.id==='rank-map'?0:37;
    const project=cameraFrame(data,camera,time,w,h,margin);
    renderer.render(scene,camera);
    queue.submit();
    ink(top,project,data,time*7.5,w,h,small,margin);
    if(host.dataset.survey!=='ready')host.dataset.survey='ready';
    if(!reduce.matches)next();
  }
  function release(){
    if(!surface)return;
    scene.remove(surface);
    surface.traverse(mesh=>{
      mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose();
    });
    surface=null;
  }
  function detach(){
    cancelAnimationFrame(raf);raf=last=0;
    resize.disconnect();visibility.disconnect();
    base.remove();top.remove();
    if(host)delete host.dataset.survey;
    host=null;
  }
  base.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    if(host)delete host.dataset.survey;
  });
  base.addEventListener('webglcontextrestored',()=>{queue.clear();refresh();});
  return {
    activate(element,track){
      detach();
      if(!element)return;
      if(!renderer){
        const context=base.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'low-power'});
        if(!context)return; // The original accessible SVG stays mounted.
        renderer=new T.WebGLRenderer({canvas:base,context,alpha:true});
        queue=new FrameQueue(context);
      }
      if(track.id!==data?.track.id){
        release();
        data=survey(track);
        elapsed=0;
        surface=ground(data);
        scene.add(surface);
      }
      visible=true;
      host=element;
      host.dataset.track=track.id;
      host.append(base,top);
      resize.observe(host);visibility.observe(host);
      next();
    },
    dispose(){
      detach();release();queue?.clear();renderer?.dispose();renderer?.forceContextLoss();
      reduce.removeEventListener('change',refresh);
      document.removeEventListener('visibilitychange',refresh);
    }
  };
}
