// Fixed circuit meshes are in world coordinates. Every four consecutive
// vertices form a quad with six indices. Keep one draw call per material:
// trim only *ends* outside the camera, never punch holes through a bend.
const block=32;

export function courseBlocks(position){
  const count=position.length/12;
  const boxes=new Float32Array(6*Math.ceil(count/block));
  for(let i=0,k=0;i<position.length;k+=6){
    const end=Math.min(position.length,i+12*block);
    let a=Infinity,b=Infinity,c=Infinity,d=-Infinity,e=-Infinity,f=-Infinity;
    for(;i<end;i+=3){
      const x=position[i],y=position[i+1],z=position[i+2];
      if(x<a)a=x;if(y<b)b=y;if(z<c)c=z;
      if(x>d)d=x;if(y>e)e=y;if(z>f)f=z;
    }
    boxes[k]=a;boxes[k+1]=b;boxes[k+2]=c;
    boxes[k+3]=d;boxes[k+4]=e;boxes[k+5]=f;
  }
  return {boxes,count};
}

// Reject only if even the most positive corner fails the same clipping
// plane. A small margin covers float rounding at far-away survey points.
function outside(boxes,i,planes){
  for(let k=0;k<planes.length;k++){
    const {normal:{x,y,z},constant}=planes[k];
    if(x*boxes[x<0?i:i+3]+y*boxes[y<0?i+1:i+4]+z*boxes[z<0?i+2:i+5]+constant<-.05)return true;
  }
  return false;
}

export function visibleRange({boxes,count},planes,range){
  let first=0,end=boxes.length/6;
  while(first<end&&outside(boxes,first*6,planes))first++;
  while(end>first&&outside(boxes,(end-1)*6,planes))end--;
  range.start=first===end?0:first*block*6;
  range.count=first===end?0:Math.min(count,end*block)*6-range.start;
}
