import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {carLayout} from '../src/cars/car-layout.js';
import {assembleCar} from './car.js';
import {fitDriver} from './parts/driver.js';

const names=['Front left','Front right','Rear left','Rear right'];
const wheelId=['front','front','rear','rear'];
const white=new T.Color(0xffffff);
const offset=p=>new T.Matrix4().makeTranslation(-p.x,-p.y,-p.z);
const vertex=new T.Vector3();

// Collapse sub-pixel features only after the whole car has been assembled.
// Fetch actual samples to keep the crown, swept wing tips and wheel rims
// rounded. Each moving part and each paint boundary has its own lattice.
function* simplify(geo,cell){
  const {position:p,normal:n,color:c}=geo.attributes;
  const lookup=new Map(),keep=[],indices=[],assign=new Uint32Array(p.count);
  const inv=1/cell,score=[];
  for(let i=0;i<p.count;i++){
    if(i&&!(i&8191))yield;
    const x=p.getX(i)*inv,y=p.getY(i)*inv,z=p.getZ(i)*inv;
    const a=Math.round(x),b=Math.round(y),d=Math.round(z);
    const key=(a*1024+b)*1024+d;
    const r=(x-a)**2+(y-b)**2+(z-d)**2;
    let j=lookup.get(key);
    if(j===undefined){
      lookup.set(key,j=keep.length);
      keep.push(i);score.push(r);
    }else if(r<score[j]){score[j]=r;keep[j]=i;}
    assign[i]=j;
  }
  const source=geo.index.array,seen=new Set(),N=keep.length;
  for(let i=0;i<source.length;i+=3){
    if(i&&!(i&8191))yield;
    const a=assign[source[i]],b=assign[source[i+1]],c=assign[source[i+2]];
    if(a===b||b===c||a===c)continue;
    const lo=Math.min(a,b,c),hi=Math.max(a,b,c);
    const key=(lo*N+(a+b+c-lo-hi))*N+hi;
    if(seen.has(key))continue;
    seen.add(key);indices.push(a,b,c);
  }
  if(!indices.length)return null;
  const out=new T.BufferGeometry();
  for(const [name,attr] of [['position',p],['normal',n],['color',c]]){
    const values=new Float32Array(keep.length*3);
    keep.forEach((i,j)=>vertex.fromBufferAttribute(attr,i).toArray(values,3*j));
    out.setAttribute(name,new T.BufferAttribute(values,3));
  }
  out.setIndex(indices);return out;
}

function finish(geo,tint){
  for(const key of Object.keys(geo.attributes))if(!['position','normal','uv'].includes(key))geo.deleteAttribute(key);
  const count=geo.attributes.position.count,colors=new Float32Array(count*3);
  for(let i=0;i<count;i++)tint.toArray(colors,i*3);
  geo.setAttribute('color',new T.BufferAttribute(colors,3));
  if(!geo.attributes.normal)geo.computeVertexNormals();
  if(!geo.attributes.uv)geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(count*2),2));
  if(!geo.index)geo.setIndex(Array.from({length:count},(_,i)=>i));
  return geo;
}

// A single driving spec car supplies the full production mesh for every
// entrant. The front and rear tyres have different profiles, not just widths.
export function* gridGeometry(art,cells,vehicle={},compact=false){
  const layout=carLayout(vehicle);
  const car=yield* assembleCar({driving:true,compact,vehicle:{model:layout.id,name:'Grid',number:'00',
    paint:0xffffff,trim:0xffffff,compound:'medium'}});
  yield;
  const controls=car.getObjectByName('Display and controls');
  const pilot=fitDriver(car,controls,0xf0f3f4,'00',compact);
  pilot.pose({ax:0,ay:0,steerAngle:0});
  car.position.x=layout.shift;
  car.updateMatrixWorld(true);
  const parts=new Map(),pivots=new Map(),centers={};
  function pivot(group,key,point){
    centers[key]=point;
    pivots.set(group,{key,from:offset(point)});
  }
  for(const name of ['DRS hinge','Front flap','Helmet and visor','Display and controls']){
    const node=car.getObjectByName(name);
    if(node)pivot(node,name,node.getWorldPosition(new T.Vector3()));
  }
  const hubs=names.map((name,i)=>{
    const wheel=car.getObjectByName(name),hub=wheel.getWorldPosition(new T.Vector3());
    pivot(car.getObjectByName(name+' upright'),'hub'+i,hub);
    if(i%2===0)wheel.removeFromParent(); // symmetrical, mirrored around the rolling axle
    else pivot(wheel,wheelId[i],hub);
    return hub;
  });
  let triangles=0,carbon;
  function* visit(obj,key='body',from=null){
    const part=pivots.get(obj);
    if(part){key=part.key;from=part.from;}
    if(!obj.isMesh){
      for(const child of obj.children)yield* visit(child,key,from);
      yield;
      return;
    }
    const m=obj.material;
    const role=m.name;
    const tint=role==='lamp'?white:m.color;
    const geo=finish(obj.geometry,tint);
    geo.applyMatrix4(obj.matrixWorld);
    if(from)geo.applyMatrix4(from);
    const kind=role==='carbon'||role==='lamp'||role==='orange'||role==='ember'?role:
      obj.name==='Contact band'?'tread':art?.map(geo,m)??(m.transparent?'stencil':'hardware');
    if(kind==='carbon')carbon=m.map;
    const type=kind+(m.transparent?'-decal':'');
    const id=key+'/'+type;
    if(!parts.has(id))parts.set(id,{key,type,geometries:[],map:m.map});
    parts.get(id).geometries.push(geo);
    triangles+=geo.index.count/3*(key==='front'||key==='rear'?2:1);
    if(geo.attributes.position.count>4096)yield;
  }
  yield* visit(car);
  const exact=[];
  for(const {key,type,geometries,map} of parts.values()){
    const geo=mergeGeometries(geometries);
    if(!geo)throw Error('Incompatible grid part '+key+'/'+type);
    for(const g of geometries)g.dispose();
    exact.push({key,type,geo,map:type==='tread'?map:null});
    yield;
  }
  parts.clear();
  car.clear();
  // At distance the whole suspension stays visible with the chassis. Tiny
  // labels and individual fasteners disappear, then the shadow fades out.
  // Translate and merge a group once. Both reduced meshes sample the same
  // original vertices, so the distant one never accumulates rounding error.
  const buckets=new Map(),levels=cells.map(()=>[]);
  for(const {key,type,geo} of exact){
    if(type.endsWith('-decal')||type==='stencil')continue;
    const rubber=key==='front'||key==='rear';
    const group=key==='DRS hinge'||key==='Front flap'||rubber?key:'body';
    const kind=type==='orange'||type==='ember'?'orange':type==='lamp'?'lamp':'hardware';
    const id=group+'/'+kind;
    if(!buckets.has(id))buckets.set(id,{key:group,type:kind,list:[]});
    const paint={carbon:.021,common:.059,walls:.024,entries:rubber?.087:.26,tread:.023}[type];
    const g=key!==group||paint!=null?geo.clone():geo;
    if(key!==group){
      const c=centers[key];g.translate(c.x,c.y,c.z);
    }
    if(paint!=null)g.attributes.color.array.fill(paint);
    buckets.get(id).list.push(g);
    yield;
  }
  for(const {key,type,list} of buckets.values()){
    const all=mergeGeometries(list);
    list.length=0;
    yield;
    for(const [i,cell] of cells.entries()){
      const geo=yield* simplify(all,type==='lamp'?.015:cell);
      if(geo)levels[i].push({key,type,geo});
    }
    all.dispose();
  }
  return {layout,hubs,centers,triangles,carbon,exact,levels,compact};
}

// Bake the instructor from the selected production car. Each vertex
// retains the original surface normal, coating class and wheel pivot.
// The same neutral data also supplies the network-free fallback.
export function referenceShell(vehicle){
  const work=stageReference(vehicle);
  let step;
  do{step=work.next();}while(!step.done);
  return step.value;
}

export function* stageReference(vehicle){
  const shapes=[];
  const {levels,hubs,centers,exact}=yield* gridGeometry(null,[.038],vehicle);
  for(const {key,geo,type} of levels[0]){
    const add=(g,v,wheel=-1)=>{
      if(v)g.translate(v.x,v.y,v.z);
      const n=g.attributes.position.count;
      const role=type==='lamp'?3:type==='orange'?2:wheel>=0?1:0;
      const code=new Uint8Array(n);
      for(let i=0;i<n;i++){
        const bright=g.attributes.color.getX(i);
        code[i]=(wheel+1)*8+(role===1&&bright>.10?4:role);
      }
      g.setAttribute('part',new T.BufferAttribute(code,1));
      g.deleteAttribute('color');
      shapes.push(g);
    };
    if(key==='front'||key==='rear'){
      const i=key==='front'?0:2;
      add(geo.clone().rotateY(Math.PI),hubs[i],i);
      add(geo,hubs[i+1],i+1);
    }else add(geo,centers[key]);
  }
  const shell=mergeGeometries(shapes);
  for(const g of shapes)g.dispose();
  for(const {geo} of exact)geo.dispose();
  return {shell,hubs};
}
