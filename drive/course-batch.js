import * as T from 'three';

const white='#f4f5ef';
// Track paint repeats thousands of times. Colours varied per tree or
// façade are already in linear space, and are copied into the mesh below.
const palette=new Map();
function paint(value){
  if(value?.isColor)return value;
  let color=palette.get(value);
  if(!color){
    color=new T.Color(value);
    if(palette.size<512)palette.set(value,color);
  }
  return color;
}
// Each stretch has its own positions, colours and UVs. Its two-triangle
// winding is identical for every road panel, building and stretch of fence.
// Share just the immutable index pattern. Wall positions stay independent.
const quadIndices=new Map();
function order(count){
  // 0xffff is the fixed restart index for 16-bit WebGL element buffers.
  const rounded=Math.max(16,2**Math.ceil(Math.log2(count)));
  const capacity=count<16384?Math.min(16383,rounded):rounded;
  let elements=quadIndices.get(capacity);
  if(!elements){
    const Type=capacity>=16384?Uint32Array:Uint16Array;
    elements=new Type(6*capacity);
    for(let i=0,v=0;i<elements.length;i+=6,v+=4){
      elements[i]=v;elements[i+1]=v+1;elements[i+2]=v+2;
      elements[i+3]=v;elements[i+4]=v+2;elements[i+5]=v+3;
    }
    quadIndices.set(capacity,elements);
  }
  return new T.BufferAttribute(elements.subarray(0,count*6),1);
}
function extend(old,length,Type=Float32Array){
  const next=new Type(length);
  if(old)next.set(old);
  return next;
}

// Fill typed arrays directly. No intermediate arrays of
// doubles or per-vertex argument spreads in the circuit construction loop.
export class Batch {
  count=0;capacity=0;
  constructor(light){this.light=light;}
  get positionLength(){return this.count*12;}
  grow(){
    const size=this.capacity?this.capacity*2:16;
    this.capacity=size;
    this.xyz=extend(this.xyz,12*size);
    this.rgb=extend(this.rgb,12*size,Uint16Array);
    this.uv=extend(this.uv,8*size);
    if(this.light)this.lightUV=extend(this.lightUV,8*size);
  }
  quad(a,b,c,d,col=white,u=1,v=1,x=0,y=0) {
    if(this.count===this.capacity)this.grow();
    const i=this.count++,p=i*12,t=i*8;
    const xyz=this.xyz,rgb=this.rgb,uv=this.uv;
    xyz[p]=a[0];xyz[p+1]=a[1];xyz[p+2]=a[2];
    xyz[p+3]=b[0];xyz[p+4]=b[1];xyz[p+5]=b[2];
    xyz[p+6]=c[0];xyz[p+7]=c[1];xyz[p+8]=c[2];
    xyz[p+9]=d[0];xyz[p+10]=d[1];xyz[p+11]=d[2];
    // Half floats retain dark linear paint and highlights above 1.0.
    // Convert once per panel. World positions and repeating UVs stay full precision.
    const shade=paint(col),half=T.DataUtils.toHalfFloat;
    const red=half(shade.r),green=half(shade.g),blue=half(shade.b);
    for(let j=p;j<p+12;j+=3){
      rgb[j]=red;rgb[j+1]=green;rgb[j+2]=blue;
    }
    uv[t]=x;uv[t+1]=y;uv[t+2]=u;uv[t+3]=y;
    uv[t+4]=u;uv[t+5]=v;uv[t+6]=x;uv[t+7]=v;
    if(this.light){
      const row=this.light.row(a.d),out=this.lightUV;
      this.light.uv(a.d,a.offset,row,out,t);
      this.light.uv(b.d??a.d,b.offset??a.offset,row,out,t+2);
      this.light.uv(c.d??a.d,c.offset??a.offset,row,out,t+4);
      this.light.uv(d.d??a.d,d.offset??a.offset,row,out,t+6);
    }
  }
  mesh(scene,material){
    if(!this.count)return;
    const g=new T.BufferGeometry();
    const attribute=(name,array,width)=>{
      const used=this.count*4*width;
      // Trim large spare tails once. A small buffer can be used as-is.
      const data=array.length-used>2048?array.slice(0,used):array.subarray(0,used);
      g.setAttribute(name,new T.BufferAttribute(data,width));
    };
    attribute('position',this.xyz,3);
    g.setAttribute('color',new T.Float16BufferAttribute(this.rgb.subarray(0,this.count*12),3));
    attribute('uv',this.uv,2);
    if(this.lightUV){
      // lightRibbon clamps both coordinates to [0,1]. UNORM16 is
      // accurate to < 0.024 texels even on the 3072-wide atlas.
      const light=new Uint16Array(this.count*8);
      for(let i=0;i<light.length;i++)light[i]=Math.round(this.lightUV[i]*65535);
      g.setAttribute('uv1',new T.BufferAttribute(light,2,true));
    }
    g.setIndex(order(this.count));
    scene.add(new T.Mesh(g,material));
    return g.getAttribute('position');
  }
}
