import {RepeatWrapping} from 'three';
import {texture} from '../../model/parts/studio.js';
import {protection} from '../../src/circuits/barriers.js';
import {monacoFronts} from '../../src/circuits/monaco-fronts.js';
import {occupied} from '../../src/circuits/trackside.js';
import {seated} from './landscape.js';

const cream='#f8ebd3',slate='#465567',wine='#a82e35';

// Four bays of an arcade and four of a modern apartment. Balcony edges,
// canopies, cornices and spectators in front have real parallax.
function windows(){
  const map=texture(512,256,g=>{
    for(const y of [0,128])for(let i=0;i<4;i++){
      const x=i*128;
      const fill=(a,b,w,h,col)=>{g.fillStyle=col;g.fillRect(x+a,y+b,w,h);};
      fill(0,0,128,128,'#fffcf5');fill(0,0,128,12,'#c9c1b5');
      const glass=g.createLinearGradient(0,y,0,y+128);
      glass.addColorStop(0,'#192539');glass.addColorStop(.6,i%2?'#698894':'#416071');
      glass.addColorStop(1,'#243746');
      if(y===0){
        fill(4,5,120,110,glass);fill(5,5,119,15,'#142334');
        fill(10,24,9+i*7,91,'#c6c7bd');fill(96-i*3,24,20+i*3,91,'#9bacae');
        fill(50,20,3,95,'#d9dfe1');fill(91,20,3,95,'#d9dfe1');
        fill(0,111,128,9,'#a1b1b6');
      }else{
        for(const j of [14,114]){
          fill(j-5,18,9,99,'#e6d8c7');fill(j-11,31,22,7,'#b5a899');
          fill(j-9,26,18,6,'#fffdf8');
        }
        g.fillStyle=glass;g.beginPath();g.arc(x+64,y+55,33,Math.PI,2*Math.PI);
        g.lineTo(x+97,y+115);g.lineTo(x+31,y+115);g.fill();
        fill(62,22,4,93,'#efe4c9');fill(31,54,66,4,'#f8eddd');
        fill(28,111,72,6,'#b0a593');fill(0,117,128,6,'#e8d8ca');
      }
    }
  });
  map.wrapS=RepeatWrapping;
  return map;
}

export function monacoStreets({scene,track,light,Batch,loc,solid,stone,mat,crowd,rng}){
  const trim=new Batch(),glass=new Batch(),base=new Batch(),fans=new Batch();
  const station=track.fromSurvey,tau=2*Math.PI;
  const width=(q,s)=>protection(track,q.d,s).width;
  // Check individual façade sections against the entire circuit. The
  // road beneath the hill can be only a few metres away in plan view.
  const clear=p=>{
    const q=track.project(p[0],-p[2]);
    return Math.abs(q.offset)>width(q,Math.sign(q.offset))+.8;
  };
  for(const {start,end,side:s,gap,levels,style,seed} of monacoFronts(track)){
    const count=Math.ceil((end-start)/9);
    const old=style==='casino'||style==='palace',hotel=style==='hotel',bar=style==='cafe';
    const step=old?4.68:3.36,plinth=style==='hill'?6.6:bar?1.6:2.95;
    const colours=old?['#fbe1bf','#fae9c9']:hotel?['#e3e3d9','#e6e5df']:
      ['#efddc5','#f4e2da','#fbf5df','#f2bc9b','#e8c1a3'];
    const wallAt=d=>{
      const p=track.at(d),w=width(p,s)+gap;
      return {p,w};
    };
    let left=wallAt(start);
    for(let i=0;i<count;i++){
      const {p:q,w}=left;
      left=wallAt(start+(end-start)*(i+1)/count);
      const {p:r,w:v}=left;
      if(occupied(track.id,(q.d+r.d)/2,s))continue;
      const group=Math.floor(i/3),tone=colours[(group+seed)%colours.length];
      const n=levels+(old||hotel||bar?0:group%3-1);
      const height=n*step+plinth;
      // The road is sloped, but each bank of balconies stays horizontal.
      const floor=Math.round(track.at(start+(end-start)*Math.min(1,(group*3+1.5)/count)).z*2)/2;
      const at=(t,y,z)=>{
        const x=loc(q,s*(w+y)),b=loc(r,s*(v+y));
        return [x[0]+t*(b[0]-x[0]),floor+z,x[2]+t*(b[2]-x[2])];
      };
      const A=at(0,0,0),B=at(1,0,0),span=Math.hypot(A[0]-B[0],A[2]-B[2]);
      if(span<1.8||![0,.5,1].every(t=>clear(at(t,-1.48,0))&&clear(at(t,3.4,0))))continue;
      const panel=(batch,y,z,Y,Z,col,...uv)=>batch.quad(at(0,y,z),at(1,y,z),at(1,Y,Z),at(0,Y,Z),col,...uv);
      const top=height+.42;
      panel(base,0,-8,0,plinth,'#c6bbad',span/6,(plinth+8)/6);
      panel(trim,-.22,plinth-.36,-.22,plinth,cream);
      for(const t of [0,1])trim.quad(at(t,0,-7),at(t,3.4,-7),at(t,3.4,top),at(t,0,top),
        t?'#b8a797':'#c9bdae');
      panel(trim,3.4,-7,3.4,top,'#bea999');
      panel(trim,-.48,top,3.4,top,bar?'#a15442':'#9b9da0');
      panel(trim,-.48,height,-.48,top,cream);
      panel(trim,-.48,height,0,height,'#988f87');
      const repeat=Math.max(1,Math.round(span/(old?4:3.12)))/4;
      for(let j=0;j<n;j++){
        const z=plinth+j*step,upper=z+step;
        panel(glass,0,z,0,upper,tone,repeat,old?.496:.996,0,old?.004:.504);
        const out=old?.52:hotel?1.34:1.04;
        panel(trim,0,z,-out,z,'#777c82');
        panel(trim,-out,z,-out,z+.22,cream);
        panel(trim,-out,z+.22,-out,z+.72,hotel?'#527280':old?'#e8d4b0':'#a5b3b5');
        panel(trim,-out,z+.72,-out,z+.8,old?slate:cream);
        if((old&&j===0)||bar||(!hotel&&j===2&&group%2===0)){
          panel(trim,-.04,upper-.56,-1.45,upper-1.09,bar?wine:old?'#764246':'#f3dec5');
          panel(trim,-1.45,upper-1.09,-1.45,upper-1.32,old||bar?'#bc3d41':'#d08b72');
        }
        if(j<3&&(old||bar||hotel||i%4===1)){
          for(let x=.6;x<span-.4;x+=.82)if(rng()>.31)
            seated(fans,(dx,h)=>at((x+dx)/span,-out+.18,z+.29+h),rng);
        }
      }
      light.front(q,r,s*w,s*v,height);
      if(style==='casino'&&(i===Math.floor(count*.32)||i===Math.floor(count*.68))){
        // Paired patinated domes above the pale arched frontage.
        const centre=at(.5,1.92,top);
        const ring=(k,r,z)=>[centre[0]+r*Math.cos(k*tau/12),centre[1]+z,centre[2]+r*Math.sin(k*tau/12)];
        for(let k=0;k<12;k++)for(const [r,z,R,Z,col] of [
          [2.6,0,2.6,3,cream],[2.93,3,2.7,3.5,slate],[2.7,3.5,2.26,5.8,'#528478'],
          [2.26,5.8,.42,7.5,'#669282'],[.46,7.5,.08,9.4,'#b5995a']])
          trim.quad(ring(k,r,z),ring(k+1,r,z),ring(k+1,R,Z),ring(k,R,Z),k%3===0?'#8c978c':col);
      }
    }
  }

  function palm(d,s,gap,h){
    const p=track.at(station(d)),y=s*(width(p,s)+gap);
    if(occupied(track.id,p.d,s)||!clear(loc(p,y)))return;
    const polar=(a,r,z,w=0)=>loc(p,y+Math.sin(a)*r+Math.cos(a)*w,z,Math.cos(a)*r-Math.sin(a)*w);
    for(let j=0;j<6;j++){
      const a=j*tau/6,b=a+tau/6;
      trim.quad(polar(a,.28,-2.5),polar(b,.28,-2.5),polar(b,.17,h),polar(a,.17,h),j<3?'#876944':'#594735');
    }
    for(let j=0;j<19;j++){
      const a=j*2.4,r=2.35+rng()*1.37,k=.75+rng()*1.9;
      const col=['#305945','#507837','#79923f','#70884b'][j%4];
      const point=(t,w)=>polar(a,t*r,h+Math.sin(t*2.65)*k-t*t*1.8,w);
      for(const [t,u] of [[0,.34],[.34,.73],[.73,1]]){
        const l=.46*Math.sin(t*Math.PI),b=.46*Math.sin(u*Math.PI);
        trim.quad(point(t,-l),point(t,l),point(u,b),point(u,-b),col);
      }
    }
    light.tree(p,y,h,3.1);
  }
  // The planted island stays on the inside of the left hairpin. Follow
  // the actual curved panels instead of drawing a disc over both roads.
  const turn=track.turns[5];
  for(let d=turn.start-7;d<turn.end+7;d+=1.5){
    const q=track.at(d),r=track.at(d+1.5),w=width(q,1)+1.6,v=width(r,1)+1.6;
    const band=(y,z,Y,Z,col)=>trim.quad(loc(q,w+y,z),loc(r,v+y,z),loc(r,v+Y,Z),loc(q,w+Y,Z),col);
    band(0,-3,0,1.63,'#bcb29e');band(-.12,1.63,.32,1.84,cream);
    band(.32,1.84,1.08,2.44,'#386239');band(1.08,2.44,2.17,2.27,'#507f3c');
    band(2.17,2.27,2.67,1.92,'#28482a');
    band(.51,2.04,.86,2.32,Math.floor(d/3)%2?'#e8c5b5':wine);
  }
  for(const [d,s,y,h] of [[350,-1,2.2,10],[454,-1,2.1,9],[547,-1,2,11],[620,-1,2.4,10],
    [810,1,2.5,11],[853,1,2.1,8],[892,1,2.6,11],[924,1,2.8,9],[952,1,2.75,12],
    [972,-1,1.9,10],[1160,-1,2.7,12],[1239,1,3.1,8],[1257,1,3,11],[1277,1,3,8.6],
    [1369,1,2.55,10],[1449,1,3,9],[2397,1,2.5,10],[2886,1,2.7,9],[2986,1,2.5,8]])
    palm(d,s,y,h);
  base.mesh(scene,stone);glass.mesh(scene,mat(windows()));
  trim.mesh(scene,solid);fans.mesh(scene,crowd);
}
