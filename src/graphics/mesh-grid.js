// Adjacent paint bands must use the same seam stride. A tyre profile
// instead keeps every sampled shoulder point and closes around the axle.
export function spanCount({driving,tireProfile,compact},n){
  return driving&&!tireProfile&&n>5?Math.max(4,Math.round(n*(compact ? .24 : .32))):n;
}

export function ringCount({driving,tireProfile,compact},n,wrap){
  if(!driving)return n;
  if(tireProfile)return compact?48:64;
  if(n<=6)return n;
  return 2*Math.max(wrap?4:2,Math.round(n*(compact ? .12 : .16)));
}

// Fill the final WebGL buffers once. The two sides of a periodic surface
// share normals later, but need their own 0 and 1 texture coordinates.
export function surfaceGrid(nu,nv,point){
  const stride=nu+1,count=stride*(nv+1);
  const position=new Float32Array(count*3),uv=new Float32Array(count*2);
  const Index=count>65535?Uint32Array:Uint16Array;
  const index=new Index(nu*nv*6);
  let at=0;
  for(let j=0;j<=nv;j++){
    const v=j/nv;
    for(let i=0;i<=nu;i++){
      const u=i/nu,k=j*stride+i;
      const [x,y,z]=point(u,v);
      position[3*k]=x;position[3*k+1]=y;position[3*k+2]=z;
      uv[2*k]=u;uv[2*k+1]=v;
      if(i===nu||j===nv)continue;
      index[at++]=k;index[at++]=k+1;index[at++]=k+stride;
      index[at++]=k+1;index[at++]=k+stride+1;index[at++]=k+stride;
    }
  }
  return {position,uv,index,stride};
}

// Partition an opaque chassis batch once, before its first GL upload.
// The eye sits at x >= -.19 m. Keep another .36 m for pitch, banking
// and the near plane. A triangle spanning the boundary stays in front.
export function cockpitPrefix(position,index){
  let front=0,tail=0;
  const back=new index.constructor(index.length);
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    if(position[a*3]<-.55&&position[b*3]<-.55&&position[c*3]<-.55){
      back[tail++]=a;back[tail++]=b;back[tail++]=c;
    }else{
      index[front++]=a;index[front++]=b;index[front++]=c;
    }
  }
  index.set(back.subarray(0,tail),front);
  return front;
}
