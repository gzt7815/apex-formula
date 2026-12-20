// Live WebGL uploads only. Keep each static road batch once. Do not
// instrument the game's simulation, cameras, geometry or input state.
export function watchRoad(){
  const gl=WebGL2RenderingContext.prototype;
  const bind=gl.bindBuffer,submit=gl.bufferData,pointer=gl.vertexAttribPointer;
  const bound=new WeakMap(),packed=new WeakMap(),seen=new WeakSet();
  window.roadBatches=[];
  const watching=ctx=>window.roadBatches&&ctx.canvas.parentElement?.id==='road';
  gl.bindBuffer=function(target,buffer){
    if(target===this.ARRAY_BUFFER)bound.set(this,buffer);
    return bind.call(this,target,buffer);
  };
  gl.bufferData=function(target,array,...options){
    if(watching(this)&&target===this.ARRAY_BUFFER&&!seen.has(array)){
      if(array instanceof Float32Array||array instanceof Uint16Array){
        seen.add(array);
        if(array instanceof Uint16Array)packed.set(bound.get(this),window.roadBatches.length);
        window.roadBatches.push(array);
      }
    }
    return submit.call(this,target,array,...options);
  };
  // Both compact attributes upload 16-bit words. Interpret only the
  // RGB stream as binary16, after WebGL has identified it as HALF_FLOAT.
  // The second UV set remains unsigned normalized data.
  gl.vertexAttribPointer=function(index,size,type,...rest){
    if(watching(this)&&type===this.HALF_FLOAT&&size===3){
      const buffer=bound.get(this),i=packed.get(buffer);
      if(i!=null){
        const a=window.roadBatches[i],rgb=new Float16Array(a.buffer,a.byteOffset,a.length);
        if(!rgb.every(Number.isFinite))throw Error('Invalid uploaded course colour');
        window.roadBatches[i]=rgb;
        packed.delete(buffer);
      }
    }
    return pointer.call(this,index,size,type,...rest);
  };
}

// Test the actual paint triangles at three positions across each kerb
// and through both triangles of its segment. A grass tile below a bridge
// is fine. A blade of turf above the coloured kerb is a regression.
export function inspectKerbs(probes){
  const arrays=window.roadBatches;
  delete window.roadBatches;
  const cells=new Map(),bin=v=>Math.floor(v/9),key=(i,j)=>i*32768+j;
  const cases=probes.map(([x,y,z,d,side])=>{
    const p={x,y,z,d,side,paint:-Infinity,ground:-Infinity};
    const k=key(bin(x),bin(z));
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push(p);
    return p;
  });
  let batches=0;
  function triangle(v,i,j,k,kind){
    const x=v[i],y=v[i+1],z=v[i+2];
    const l=bin(Math.min(x,v[j],v[k])),r=bin(Math.max(x,v[j],v[k]));
    const lo=bin(Math.min(z,v[j+2],v[k+2])),hi=bin(Math.max(z,v[j+2],v[k+2]));
    if(r-l>12||hi-lo>12)return;
    const a=v[j]-x,b=v[j+2]-z,c=v[k]-x,e=v[k+2]-z;
    const det=a*e-b*c;
    if(Math.abs(det)<.00001)return;
    for(let m=l;m<=r;m++)for(let n=lo;n<=hi;n++){
      const list=cells.get(key(m,n));
      if(!list)continue;
      for(const p of list){
        const dx=p.x-x,dz=p.z-z,u=(dx*e-dz*c)/det,w=(a*dz-b*dx)/det;
        if(u<0||w<0||u+w>1)continue;
        const h=y+u*(v[j+1]-y)+w*(v[k+1]-y);
        if(Math.abs(h-p.y)<(kind==='paint'?.13:2.5))p[kind]=Math.max(p[kind],h);
      }
    }
  }
  for(let n=0;n<arrays.length-2;n++){
    const v=arrays[n],c=arrays[n+1],uv=arrays[n+2];
    if(!(v instanceof Float32Array)||!(c instanceof Float16Array)||!(uv instanceof Float32Array))continue;
    if(v.length%12!==0||c.length!==v.length||uv.length*3!==v.length*2)continue;
    if(c[0]!==c[3]||c[1]!==c[4]||c[2]!==c[5])continue;
    batches++;
    for(let i=0;i<v.length;i+=12){
      // Red, yellow, green and blue kerbs all carry one full UV tile per
      // segment. Soil is tiled at a different rate. A green Monza or
      // Jeddah stripe must not be counted as a blade of grass.
      const k=i*2/3;
      const paint=uv[k]===0&&uv[k+2]===1&&uv[k+5]-uv[k+1]===1&&
        Math.abs(v[i+1]-v[i+4])<.65&&Math.hypot(v[i]-v[i+3],v[i+2]-v[i+5])<.8;
      const green=!paint&&c[i+1]>c[i]*1.17&&c[i+1]>c[i+2]*1.3;
      if(!green&&!paint)continue;
      const type=green?'ground':'paint';
      triangle(v,i,i+3,i+6,type);
      triangle(v,i,i+6,i+9,type);
    }
  }
  const missed=cases.filter(p=>!Number.isFinite(p.paint));
  const hits=cases.filter(p=>Number.isFinite(p.paint)&&p.ground>p.paint-.0005);
  return {batches,total:cases.length,missed:missed.length,unseen:missed.slice(0,4),
    covered:hits.length,examples:hits.slice(0,8)};
}

export function kerbProbes(track,openPit){
  const n=Math.ceil(track.length/2),step=track.length/n,probes=[];
  for(let i=0;i<n;i++)for(const side of [-1,1]){
    const spec=track.kerbSpec((i+.5)*step,side);
    if(!spec||openPit(track,(i+.5)*step,side))continue;
    for(const frac of [.26,.74]){
      const d=(i+frac)*step;
      for(const part of [.11,.49,.91]){
        const p=track.at(d,side*(track.halfWidth(d)+spec.width*part));
        probes.push([p.x,p.z,-p.y,d,side]);
      }
    }
  }
  return probes;
}
