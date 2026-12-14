import * as T from 'three';

export const tau = Math.PI * 2;
export const mix = (a,b,t) => a + (b-a)*t;
export const S = [-1,1];
export const power = (x,n) => Math.sign(x)*Math.abs(x)**n;

// Cubic interpolation through measured cross-sections. Clamp the tangents
// at local extrema so the narrow sections don't fold back onto themselves.
export function spline(rows) {
  const last = rows.length-1;
  const slope = (i,j) => (rows[i+1][j]-rows[i][j])/(rows[i+1][0]-rows[i][0]);
  const d = rows.map((r,i) => r.map((_,j) => {
    if (i===0) return slope(0,j);
    if (i===last) return slope(last-1,j);
    const a = slope(i-1,j), b = slope(i,j);
    return a*b<=0 ? 0 : 2*a*b/(a+b);
  }));
  return x => {
    if (x<=rows[0][0]) return rows[0].slice(1);
    if (x>=rows[last][0]) return rows[last].slice(1);
    let k = 0;
    while (rows[k+1][0] < x) k++;
    const a=rows[k], b=rows[k+1], dx=b[0]-a[0], t=(x-a[0])/dx;
    return a.slice(1).map((y,j) => y + t*t*(3-2*t)*(b[j+1]-y)
      + dx*t*(1-t)*((1-t)*d[k][j+1]-t*d[k+1][j+1]));
  };
}

export function texture(w,h,draw) {
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  const g=c.getContext('2d');
  draw(g,w,h);
  const map = new T.CanvasTexture(c);
  map.anisotropy=8;
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

export function title(g, str, x,y,w,h,col='#f6f7f8',italic=true) {
  g.save(); g.fillStyle=col;
  g.font='900 200px "Arial Black","Arial",sans-serif';
  g.textAlign='center'; g.textBaseline='alphabetic';
  const m=g.measureText(str);
  g.translate(x,y);
  g.scale(w/m.width,h/(m.actualBoundingBoxAscent||144));
  if (italic) g.transform(1,0,-0.22,1,0,0);
  g.fillText(str,italic?-16:0,(m.actualBoundingBoxAscent||144)/2);
  g.restore();
}

// A bespoke cut-through A / P / E / X wordmark.
export function apex(g,x,y,w,h,color) {
  const shapes=[
    [[0,100],[42,0],[80,0],[118,100],[82,100],[61,32],[48,65],[62,65],[70,85],[40,85],[33,100]],
    [[123,100],[123,0],[203,0],[222,17],[222,55],[205,72],[155,72],[155,100]],
    [[155,25],[155,47],[183,47],[190,41],[190,31],[184,25]],
    [[235,0],[324,0],[324,24],[267,24],[267,38],[317,38],[317,61],[267,61],[267,76],[324,76],[324,100],[235,100]],
    [[331,0],[371,0],[391,28],[413,0],[451,0],[413,50],[451,100],[410,100],[391,72],[369,100],[331,100],[369,50]]
  ];
  g.save(); g.translate(x-w*.5,y-h*.5);
  g.scale(w/470,h/100); g.transform(1,0,-.19,1,19,0);
  g.fillStyle=color; g.beginPath();
  for (const path of shapes) {
    g.moveTo(...path[0]);
    for (const p of path.slice(1)) g.lineTo(...p);
    g.closePath();
  }
  g.fill('evenodd'); g.restore();
}

export function material(color,roughness=.48,metalness=.12,props={}) {
  return new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide,...props});
}

export function palette() {
  const weave = texture(256,256,g=>{
    for(let y=0;y<32;y++) for(let x=0;x<32;x++) {
      const across = (x+y)%4<2;
      const X=x*8, Y=y*8;
      const grad=g.createLinearGradient(X,Y, X+(across?0:8), Y+(across?8:0));
      grad.addColorStop(0,'#181a1e');
      grad.addColorStop(.4,across?'#373a40':'#292c31');
      grad.addColorStop(.8,across?'#2c2e33':'#24272b');
      grad.addColorStop(1,'#17191d');
      g.fillStyle=grad; g.fillRect(X,Y,8,8);
    }
  });
  weave.wrapS=weave.wrapT=T.RepeatWrapping;
  weave.repeat.set(5,5);
  const paint = color=>new T.MeshPhysicalMaterial({
    color, roughness:.26, metalness:.22, clearcoat:.5, clearcoatRoughness:.22, side:T.DoubleSide
  });
  return {
    orange:paint(0xff6108), ember:paint(0xff3604), pearl:paint(0xf5f6ef),
    black:paint(0x101419), carbon:material(0xffffff,.4,.31,{map:weave}),
    satin:material(0x24272c,.38,.5), dark:material(0x101214,.68,.05),
    hole:material(0x040509,.95,0), steel:material(0xbec3cb,.29,.85),
    titanium:material(0x666871,.28,.76), gold:material(0xb58346,.32,.67),
    lamp:material(0xc40801,.25,.15,{emissive:0xff1e00,emissiveIntensity:1.3}),
  };
}

export function label(draw,w=1024,h=256) {
  return material(0xffffff,.39,.12,{
    map:texture(w,h,draw),transparent:true,depthWrite:false,polygonOffset:true,
    polygonOffsetFactor:-1,polygonOffsetUnits:-1,alphaTest:.04
  });
}

export function group(parent,name) {
  const o=new T.Group(); o.name=name;
  if(parent.userData.driving) o.userData.driving=true;
  parent.add(o); return o;
}
export function solid(o,geo,mat,p=[0,0,0]) {
  const m=new T.Mesh(geo,mat);
  m.position.set(...p); m.castShadow=!mat.transparent; m.receiveShadow=true;
  o.add(m); return m;
}

const longitudinal=(o,n)=>o.userData.driving&&!o.userData.tireProfile&&n>5?Math.max(4,Math.round(n*.32)):n;

// Lay different finishes side by side on the very same cross-sections.
// Share the seam normals without stacking nearly coplanar painted shells.
export function joined(o,n,intervals,bands,point,closed=false) {
  const surfaces=bands.map(([surface,density],j)=>patch(o,surface,n,density,(u,v)=>{
    const edges=intervals(u);
    return point(u,mix(edges[j],edges[j+1],v));
  }));
  const normal=new T.Vector3(),neighbour=new T.Vector3();
  // patch() uses the same longitudinal resolution for the entire strip.
  const stride=longitudinal(o,n)+1;
  for(let i=1;i<surfaces.length+(closed?1:0);i++){
    const a=surfaces[i-1].geometry.attributes.normal;
    const b=surfaces[i%surfaces.length].geometry.attributes.normal;
    for(let k=0;k<stride;k++){
      const index=a.count-stride+k;
      normal.fromBufferAttribute(a,index).add(neighbour.fromBufferAttribute(b,k)).normalize();
      a.setXYZ(index,normal.x,normal.y,normal.z);b.setXYZ(k,normal.x,normal.y,normal.z);
    }
  }
  return surfaces;
}

// Parameterized panels; keep independent UVs on both sides of periodic seams.
export function patch(o,mat,nu,nv,fn,wrap=false) {
  // Sample the same parametric surfaces less densely for the moving car.
  // Keep an even count on closed sections for foil leading/trailing edges.
  if(o.userData.driving && o.userData.tireProfile) {
    nv=64; // Keep every shoulder point and a round silhouette at chase distance.
  } else if(o.userData.driving) {
    nu=longitudinal(o,nu);
    if(nv>6) nv=2*Math.max(wrap?4:2,Math.round(nv*.16));
  }
  const pts=[],uv=[],idx=[],stride=nu+1;
  for (let j=0;j<=nv;j++) for (let i=0;i<=nu;i++) {
    const u=i/nu,v=j/nv,k=j*stride+i;
    pts.push(...fn(u,v)); uv.push(u,v);
    if (i<nu&&j<nv) idx.push(k,k+1,k+stride,k+1,k+stride+1,k+stride);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx); geo.computeVertexNormals();
  if (wrap) {
    const n=geo.getAttribute('normal'), t=new T.Vector3(), a=new T.Vector3();
    for(let i=0;i<=nu;i++) {
      t.fromBufferAttribute(n,i).add(a.fromBufferAttribute(n,i+nv*stride)).normalize();
      for(const k of [i,i+nv*stride]) n.setXYZ(k,t.x,t.y,t.z);
    }
  }
  return solid(o,geo,mat);
}

export const box=(o,m,p,d)=>solid(o,new T.BoxGeometry(...d),m,p);
export function oval(o,m,p,d) {
  const q=solid(o,o.userData.driving?new T.SphereGeometry(1,8,5):new T.SphereGeometry(1,24,16),m,p);
  q.scale.set(...d); return q;
}
export function path(o,m,pts,r,flat=1,detail=0) {
  const curve=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));
  const driving=o.userData.driving;
  const radial=detail||(driving?5:10);
  const mesh=solid(o,new T.TubeGeometry(curve,Math.max(4,pts.length*(driving?2:6)),r,radial,false),m);
  if(flat!==1) {
    const a=mesh.geometry.getAttribute('position');
    for(let k=0;k<a.count;k++) {
      const p=curve.getPointAt(Math.floor(k/(radial+1))/mesh.geometry.parameters.tubularSegments);
      a.setY(k,p.y+(a.getY(k)-p.y)*flat);
    }
    mesh.geometry.computeVertexNormals();
  }
  return mesh;
}
export function rod(o,m,a,b,r,rb=r,n=16) {
  const v=new T.Vector3(...b).sub(new T.Vector3(...a));
  const q=solid(o,new T.CylinderGeometry(rb,r,v.length(),o.userData.driving?Math.max(6,Math.ceil(n*.4)):n),m);
  q.position.set(...a).addScaledVector(v,.5);
  q.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
  return q;
}

// Extrude an aero fence in the XY plane or a floor in the XZ plane.
export function plate(o,m,points,z,h,bevel=.003,horizontal=false) {
  const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
  const geo=new T.ExtrudeGeometry(shape,{
    depth:h,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:o.userData.driving?1:3
  });
  if(horizontal) {geo.rotateX(Math.PI/2);geo.translate(0,z+h*.5,0);}
  else geo.translate(0,0,z-h*.5);
  return solid(o,geo,m);
}

