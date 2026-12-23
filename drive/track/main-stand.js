import {mainBanks,straightFor} from '../../src/circuits/start-straight.js';
import {seated} from './landscape.js';

const steel='#9eabb4',white='#f1f0eb',dark='#303d47';
const pi=Math.PI;

// A tapered cantilever, an arched truss and a membrane have different
// undersides when viewed from a car. Cut each roof at the column spacing.
// The seating bowl, roof and flag masts all follow the same local grade.
export function mainStand(track,{grid,face,box,panel,tie,flags,fans,rng}){
  const {trim,seat}=straightFor(track);
  for(const bank of mainBanks(track)){
    const {a,b,front,rows,section:k,count,length,lower,aisle,raise,back,top}=bank;
    const darkSeats=k==='loge'||k==='lattice';
    const y=row=>front+row*.8+(row>=lower?aisle:0);
    const level=row=>1.22+row*.49+(row>=lower?raise:0);
    const recess=['double','suite','blade','wave'].includes(k);
    const nose=front+(recess?(back-front)*.30:k==='lattice'?1.3:-.92);
    const ridge=back+2.4,depth=ridge-nose;
    const h=top+(k==='lotus'?7.6:k==='arch'?6.2:k==='blade'?4.7:3.9);
    const skin=k==='wave'?'#d0e0e6':k==='mesh'?'#acb8bc':k==='loge'?'#eadecf':'#d5dbde';
    const fabric=k==='tent'||k==='sail'||k==='canopy';
    const cap=x=>{
      const t=(x-a)/(b-a);
      if(k==='wave')return h+1.42+1.57*Math.sin(t*pi*3.5-.94);
      if(k==='arch')return h+3.4*Math.sin(t*pi);
      if(k==='lotus')return h+1.7+3.32*Math.sin(t*pi);
      if(k==='shell')return h+1.79+1.49*Math.cos(2*pi*t*5);
      if(k==='blade')return h+1.18+1.62*Math.sin(t*pi);
      if(k==='double'||k==='cantilever')return h+1.77;
      return h+.67;
    };
    for(let i=0;i<count;i++){
      const x=a+i*length,r=x+length,mid=(x+r)*.5;
      // The flat treads and upright risers form an open stepped section
      // with one closing wall, instead of a stack of intersecting boxes.
      for(let j=0;j<rows;j++){
        const near=y(j)-.4,far=near+.8,z=level(j);
        const prior=j===0?-2:j===lower?z-.49:level(j-1);
        face([x,near,prior],[r,near,prior],[r,near,z],[x,near,z],j%3?seat:dark);
        face([x,near,z],[r,near,z],[r,far,z],[x,far,z],j%3===0?'#748087':seat);
        for(const end of [x,r])if(end===a||Math.abs(end-b)<.01)
          face([end,near,-2],[end,far,-2],[end,far,z],[end,near,z],steel);
        const pitch=length/Math.round(length/.72);
        const passage=(j===lower||j===lower-1)&&lower<rows;
        for(let u=x+pitch*1.34;u<r-.65;u+=pitch){
          if(rng()<(passage?.36:darkSeats?.115:.18))continue;
          // Leave stairways and access openings through the upper tier.
          if(lower<rows&&i%2&&j>=lower&&j<lower+4&&Math.abs(u-mid)<1.57)continue;
          seated(fans,(dx,dz)=>grid(u+dx,near+.38,z+dz),rng);
        }
        if(j%3===0||j===rows-1){
          const next=Math.min(j+3,rows-1);
          if(next!==j&&!(j<lower&&next>=lower))
            tie([x+.15,near,z+.68],[x+.15,y(next)-.4,level(next)+.68],.053,steel);
          box(x+.15,near,z,.068,.074,.72,steel);
        }
      }
      face([x,back+.4,-2],[r,back+.4,-2],[r,back+.4,top],[x,back+.4,top],dark);
      if(aisle){
        const base=level(lower-1),edge=y(lower-1)+.4;
        box(mid,edge+aisle/2,base-.12,length,aisle,raise+.12,dark);
        if(k==='suite')panel(mid,edge-.018,base+.12,-length,raise-.34,i%2*1024,0,1024,252);
        else if(i%4===1)panel(mid,edge-.018,base+.17,-length,1.22,260,745,1750,248);
        box(mid,edge-.09,base+raise-.14,length,.35,.18,trim);
        box(mid,edge+.05,base+raise+.7,length,.075,.065,white);
        for(const off of [.15,.5,.85])box(x+length*off,edge+.05,base+raise,.044,.065,.73,steel);
      }
      const mast=(u,v,z,reach=3.25)=>{
        box(u,v,z,.09,.09,reach,steel);
        flags?.add((dx,dz,dy)=>grid(u+dx,v+dy,z+reach+dz),2.14,u);
      };
      if(k==='open'){
        box(mid,back+.47,top+.08,length,.24,.8,seat);
        box(mid,back+.47,top+.9,length,.27,.09,white);
        if(i%3===0)mast(x+.32,back+.52,top+.9);
        continue;
      }
      const support=k==='lotus'?'#a33237':k==='lattice'?dark:steel;
      const post=ridge-.78;
      box(x+.17,post,-1,.39,.5,h+1.1,support);
      tie([x,post,top-1.28],[x,nose+depth*.26,h-.78],.32,support);
      tie([x,post,h-.11],[x,nose,h-.9],.19,steel);
      if(fabric){
        // Alternating ridges with a scooped fabric edge, guy ropes and
        // a compression mast. The span is wider at Yas than in Melbourne.
        const lift=k==='sail'?6.3:k==='tent'?6.9:2.4;
        const pole=[mid,nose+depth*(k==='sail'?.63:.52),h+lift];
        const rim=[[x,nose,h],[r,nose,h],[r,ridge,h-.82],[x,ridge,h-.82]];
        for(let j=0;j<4;j++){
          const m=rim[j],n=rim[(j+1)%4];
          const sag=[(m[0]+n[0])/2,(m[1]+n[1])/2,(m[2]+n[2])/2-.71];
          face(m,sag,pole,pole,j%2?'#bcc8ce':'#f0efe6');
          face(sag,n,pole,pole,j%2?'#d5dbdf':'#e6e6e4');
          tie(m,pole,.072,steel);
          if(j===0){tie(m,sag,.18,white);tie(sag,n,.18,white);}
        }
        box(mid,pole[1],h-1,.16,.18,lift+1.84,steel);
        tie([mid,ridge,h-1.24],pole,.18,steel);
      }else{
        const bell=k==='arch'?3.27:k==='lotus'?2.2:k==='shell'?2.34:0;
        const segments=bell?6:1;
        const point=(u,t)=>[u,nose+depth*t,cap(u)*(1-t)+(h-.32)*t+bell*Math.sin(t*pi)];
        for(let j=0;j<segments;j++){
          const t=j/segments,s=(j+1)/segments,p=point(x,t),q=point(x,s);
          face(p,point(r,t),point(r,s),q,j%2?white:skin);
          tie(p,q,.245,k==='shell'?white:support);
          if(bell){
            const low=[x,q[1],h-1.1];
            tie(q,low,.09,steel);
            tie(p,low,.076,support);
          }
        }
        const p=point(x,0),q=point(r,0);
        const fascia=k==='arch'?.83:k==='blade'?.59:.39;
        tie(p,q,fascia,k==='blade'||k==='arch'?trim:dark);
        tie([x,nose-.012,p[2]+.2],[r,nose-.012,q[2]+.2],.093,white);
        if(k==='lotus'){
          // The red flared capitals and white soffit are part of the
          // main stand. Only the two oval cross-track galleries span it.
          for(let j=0;j<12;j++){
            const rim=(p,z,l)=>[mid+l*Math.cos(pi*p/6),back-.6+l*Math.sin(pi*p/6),z];
            face(rim(j,h-6,.75),rim(j+1,h-6,.75),rim(j+1,h,5.67),rim(j,h,5.67),j<6?'#942938':'#c43634');
          }
          box(mid,back-.6,0,.91,.91,h-5.7,support);
        }
        if(k==='mesh'||k==='lattice'||k==='arch'||k==='cantilever'){
          tie([x,nose,h-1.16],[r,nose,h-1.16],.111,dark);
          for(let j=0;j<8;j++){
            const pt=j=>[x+j*length/8,nose,j%2?h-1.16:p[2]+(q[2]-p[2])*j/8];
            tie(pt(j),pt(j+1),.115,steel);
          }
        }
        if(k==='blade'||k==='cantilever'||k==='wave'){
          const peak=[x,post,h+4.74];
          tie([x,post,h-.45],peak,.215,white);
          for(const t of [.03,.48])tie(point(x,t),peak,.069,steel);
        }
        if(i%4===1)mast(x,nose+.18,p[2]+.12);
      }
    }
  }
}
