import * as T from 'three';
import {eventBridges} from './event-bridges.js';
import {cast,lightRibbon,sun,raceLight} from '../../src/circuits/lighting.js';
import {starterPosition,activeLane} from '../../src/circuits/pit-lane.js';
import {clamp,unit} from '../../src/physics/spec.js';
import {straightFor} from '../../src/circuits/start-straight.js';
import {protection} from '../../src/circuits/barriers.js';
import {siteFrame} from '../../src/circuits/venue-sites.js';

// Build one shared light map when the track is loaded. No shadow camera,
// per-frame texture upload or duplicate draw of the landscape is required.
export function roadLight(track,line,lamps=[]){
  const night=raceLight(track.id)==='night';
  const hotel=track.id==='abudhabi'?siteFrame(track):null;
  const ribbon=lightRibbon(track.length);
  const {row,origin,rows,stretch,uv}=ribbon;
  const sheet=document.createElement('canvas');
  const width=sheet.width=3072,height=sheet.height=rows*144;
  const scale=width/stretch,across=height/rows/50;
  const light=new T.CanvasTexture(sheet);
  light.flipY=false;
  light.channel=1;
  light.anisotropy=2;
  const g=sheet.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,0,width,height);
  const trees=[],fronts=[];
  function front(q,r,y,v,h){
    const a=cast(q,y,h),b=cast(r,v,h);
    // The whole ribbon is baked once. Keep the footprint connected
    // along a façade and shade both the asphalt and the moving car.
    if(y>0?Math.min(a[1],b[1])<y:Math.max(a[1],b[1])>y)
      fronts.push([[q.d,y],[r.d,v],b,a]);
  }
  const tree=(q,y,z,w)=>{
    const [d,b]=cast(q,y,z*.76);
    if(Math.abs(b)<22+w)trees.push([d,b,w,z]);
  };

  function stamp(seed){
    const c=document.createElement('canvas');
    c.width=c.height=128;
    const t=c.getContext('2d');
    const random=()=>((seed=seed*16807%2147483647)/2147483647);
    const cloud=t.createRadialGradient(64,64,0,64,64,63);
    cloud.addColorStop(0,'#627187ee');cloud.addColorStop(.54,'#73829ab5');
    cloud.addColorStop(1,'#8392ad00');
    t.fillStyle=cloud;t.fillRect(0,0,128,128);
    for(let i=0;i<170;i++){
      const a=random()*Math.PI*2,r=Math.sqrt(random())*50;
      const x=64+r*Math.cos(a),y=64+r*Math.sin(a);
      t.fillStyle=i%2?'#738094ab':'#6a7691a2';
      t.beginPath();t.arc(x,y,random()*7+1.6,0,Math.PI*2);t.fill();
    }
    return c;
  }

  function skid(stations,distance,offset,thickness,ink) {
    g.strokeStyle=ink;g.lineWidth=thickness;
    g.beginPath();
    for(let t=0;t<=distance;t+=1.5)g.lineTo(stations+t,line.at(stations+t).offset+offset(t/distance));
    g.stroke();
  }
  function markings(d) {
    // The worn strips follow the actual entry, apex and exit, even with
    // the coloured guidance arrows hidden. They do not change tyre grip.
    for(const b of track.turns){
      const start=b.start-Math.min(120,34+2200/(b.radius+8));
      const length=b.end-start+32;
      if(start>d+stretch || start+length<d)continue;
      skid(start,length,()=>0,2.6,'#1c263011');
      for(const side of [-1,1]){
        skid(start,length,()=>side*.81,.59,'#10172218');
        for(let i=0;i<3;i++){
          const x=.9*Math.sin(b.start*1.7+i*1.32);
          skid(start+7+i*4,26+11*i,t=>side*.81+x*(1-t)+.12*t,.22,'#0d121f26');
        }
      }
    }
  }

  function grid(){
    const depth=sun[2]/sun[1],length=sun[0]/sun[1];
    const shade=(d,z,span,from,to,color)=>{
      g.fillStyle=color;g.fillRect(d-z*length,from+z*depth,span,to-from);
    };
    // Pit roof, mesh-fence posts and two tiers of starter gantry.
    const starter=starterPosition(track);
    const {side}=activeLane(track);
    const {from,to,upper,face}=straightFor(track);
    const edge=face-2.95,height=5.97+3.68*upper;
    const dark=(x,h,l,u,v,c)=>shade(x,h,l,side<0?-v:u,side<0?-u:v,c);
    dark(from,height,to-from,edge,face+15.3,'#677990');
    dark(from,height,to-from,edge-.25,edge,'#90a0b6');
    for(let x=from;x<to;x+=8)dark(x,height,.28,edge-.9,edge,'#889aae');
    shade(starter-1.15,8.57,3.76,-25,16,'#68778a');
    shade(starter-1.6,8.57,.18,-25,16,'#8598af');
    shade(starter-2,5,1.8,-2.6,2.6,'#79899e');
    if(track.id==='silverstone')shade(105.4,16.2,5.3,-40,40,'#758596');
    if(track.id==='monza'){
      shade(84,10,5.6,-30,16,'#707e90');
      shade(69,6,8.6,-17,-3,'#788798');
    }
    if(track.id==='shanghai')for(const x of [-41,318])shade(x-15.5,18,31,-42,26,'#6d7c90');
    for(let x=from;x<to;x+=4){
      const y=side*protection(track,x,side).width;
      g.lineWidth=.18;g.strokeStyle='#525f7099';
      g.beginPath();g.moveTo(x,y);g.lineTo(x-4*length,y+depth*4);g.stroke();
      shade(x,4,4,y-.08,y+.08,'#a6adbf');
    }
  }

  function finish(){
    const prints=[stamp(517),stamp(613),stamp(331)];
    // The fixtures under the flyovers and on the parapets replace
    // roadside masts. Include their pools of light in the same atlas.
    const pools=lamps.slice();
    for(const {d} of track.decks??[])pools.push({d,side:0});
    if(track.anderson){
      const [start,end]=track.anderson;
      for(let d=start;d<end;d+=22)pools.push({d,side:0});
    }
    for(let i=0;i<rows;i++){
      const a=origin(i),b=a+stretch;
      g.save();g.beginPath();g.rect(0,i*height/rows,width,height/rows);g.clip();
      g.setTransform(scale,0,0,-across,-a*scale,(i+.5)*height/rows);
      for(const delta of [0,track.length,-track.length]){
        g.save();g.translate(delta,0);
        if(!night&&a-delta<500 && b-delta>-445)grid();
        if(line)markings(a-delta);
        if(track.crossings){
          for(const [entry,exit] of track.crossings){
            const ramp=g.createLinearGradient(entry-5,0,exit+3,0);
            for(const [u,c] of [[0,'#d6dae1'],[.055,'#828996'],[.16,'#484d5d'],
              [.79,'#484d5d'],[.93,'#767d87'],[1,'#eaecee']])ramp.addColorStop(u,c);
            g.fillStyle=ramp;g.fillRect(entry-5,-17,exit-entry+8,34);
            for(const y of [-5.45,5.45]){
              const pool=g.createLinearGradient(0,y-4,0,y+4);
              pool.addColorStop(0,'#e3ebff00');pool.addColorStop(.5,'#e3ebff35');pool.addColorStop(1,'#e3ebff00');
              g.fillStyle=pool;g.fillRect(entry,y-4,exit-entry,8);
            }
          }
          g.fillStyle='#697893a8';
          for(const [d,w] of [[1522,2],[2875,3.5],[3207,2.3],[4302,8],[4447,2.2]])
            g.fillRect(track.fromSurvey(d)-w/2,-14,w,28);
        }
        if(fronts.length){
          // A single fill avoids dark seams where neighbouring shadows
          // overlap. Keep each contour in the same winding direction.
          g.beginPath();
          for(const [p,q,r,s] of fronts){
            if(q[0]+delta<a-42||p[0]+delta>b+42)continue;
            const [u,v]=p[1]>0?[q,s]:[s,q];
            g.moveTo(...p);g.lineTo(...u);g.lineTo(...r);g.lineTo(...v);g.closePath();
          }
          g.fillStyle='#63718bb0';g.fill();
        }
        if(track.tunnel){
          const [start,end]=track.tunnel;
          const portal=g.createLinearGradient(start,0,end,0);
          for(const [u,shade] of [[0,'#b4bec7'],[.07,'#727e8f'],[.18,'#986e55'],
            [.82,'#986e55'],[.95,'#828b98'],[1,'#c5cfdb']])portal.addColorStop(u,shade);
          g.fillStyle=portal;g.fillRect(start,-14,end-start,28);
          // Two continuous pools of warm light under the ceiling strips.
          for(const side of [-1,1]){
            const y=4.85*side,light=g.createLinearGradient(0,y-4,0,y+4);
            light.addColorStop(0,'#fff3d700');light.addColorStop(.5,'#fff3d738');
            light.addColorStop(1,'#fff3d700');
            g.fillStyle=light;g.fillRect(start,y-4,end-start,8);
          }
          // The quay runs under the shadow of the upper street, while
          // the left of the junction remains open to the midday sun.
          if(track.quay){
            const q=track.quay;
            const edges=[[end,-1],[end+70,-4],[q.start-20,-3],[q.start+6,-2.4],
              [q.first,-4.4],[q.inside,-12],[q.last,-8.5],[q.last+24,1.3],[q.end,1.3],
              [q.end+30,-2],[q.end+84,-6]];
            g.fillStyle='#69779199';g.beginPath();g.moveTo(end,-25);
            for(const [x,y] of edges)g.lineTo(x,y);
            g.lineTo(edges.at(-1)[0],-25);g.closePath();g.fill();
          }
          // A little daylight comes through the left colonnade.
          const spill=g.createLinearGradient(0,-5,0,10);
          spill.addColorStop(0,'#b7d7ef00');spill.addColorStop(1,'#cce6fb85');
          for(let d=start+2;d<end-10;d+=16){
            g.fillStyle=spill;g.fillRect(d,-5,11,15);
          }
        }
        if(hotel){
          const shade=g.createLinearGradient(hotel.d-26,0,hotel.d+26,0);
          for(const [u,tint] of [[0,'#32404a00'],[.22,'#485886bc'],[.81,'#5360acb5'],[1,'#422f6500']])
            shade.addColorStop(u,tint);
          g.fillStyle=shade;g.fillRect(hotel.d-26,-14,52,28);
        }
        for(const {d,angle,width,height} of track.decks??[]){
          const half=width/(2*Math.abs(Math.sin(angle))),skew=1/Math.tan(angle);
          // The angular offset survives texture wrapping on the straight.
          const [x,y]=cast(track.at(d),0,height+1);
          g.save();g.transform(1,0,skew,1,x,y);
          g.fillStyle='#627387';g.fillRect(-half,-27,half*2,54);
          g.fillStyle='#8796b28a';g.fillRect(-half-1.08,-27,1.08,54);
          g.fillRect(half,-27,1.08,54);
          g.restore();
        }
        for(const [d] of eventBridges(track)){
          if(d+delta<a-16||d+delta>b+16)continue;
          const q=track.at(d),[x,y]=cast(q,0,7.1);
          const span=1.52+Math.abs(x-d)*.29;
          g.fillStyle=night?'#8396b144':'#5f6b81bd';
          g.fillRect(x-span/2,y-28,span,56);
          g.fillStyle='#8895ab55';
          g.fillRect(x-span/2-.29,y-28,.29,56);
          g.fillRect(x+span/2,y-28,.29,56);
        }
        if(track.id==='monza'){
          const d=3240+track.surveyShift;
          g.save();g.transform(1,0,.23,1,d,0);
          g.fillStyle='#424d5c';g.fillRect(-6,-15,14,30);
          g.fillStyle='#717e92';g.fillRect(-7,-15,1,30);g.fillRect(8,-15,1.1,30);
          g.restore();
        }
        if(track.castle){
          const [u,v]=track.castle;
          g.fillStyle='#735d4d48';
          g.beginPath();g.moveTo(u-26,10);g.lineTo(v+12,10);g.lineTo(v-12,-.8);
          g.lineTo(u+23,-3.3);g.closePath();g.fill();
        }
        if(track.bridge){
          g.fillStyle='#757f8a';g.fillRect(track.bridge[0]-14,-16,28,32);
        }
        let k=0;
        if(!night)for(const [d,y,w,z] of trees){
          const rx=w*.94+z*.095,ry=w*.86;
          const which=k++%3;
          if(d+rx<a-delta || d-rx>b-delta)continue;
          g.drawImage(prints[which],d-rx,y-ry,2*rx,2*ry);
        }
        g.restore();
      }
      if(lamps.length){
        // Multiply the existing road texture just once, then screen the
        // overlapping pools back in. Wrap spill across the finish line.
        g.fillStyle=night?'#14234469':'#38235625';
        g.fillRect(a,-25,stretch,50);
        g.globalCompositeOperation='screen';
        for(const {d,side} of pools)for(const delta of [0,track.length,-track.length]){
          const x=d+delta;
          if(x<a-29||x>b+29)continue;
          const light=g.createRadialGradient(x,side*4,0,x,side*4,29);
          light.addColorStop(0,night?'#f0f8ffae':'#fff0c967');
          light.addColorStop(1,'#d0eaff00');
          g.fillStyle=light;g.fillRect(x-29,-25,58,50);
        }
      }
      g.restore();
    }
    light.needsUpdate=true;
    // Cache a small downsample for lighting the moving car. Filter over
    // the axle span so tiny canopy gaps cannot strobe on the bodywork.
    const lookup=document.createElement('canvas'),w=lookup.width=1024,h=lookup.height=rows*48;
    const ctx=lookup.getContext('2d');
    ctx.drawImage(sheet,0,0,w,h);
    const data=ctx.getImageData(0,0,w,h).data;
    const sample=(d,y)=>{
      const [u,v]=uv(d,y),x=u*w-.5,z=v*h-.5;
      const a=Math.floor(x),b=Math.floor(z);
      const at=(j,k)=>data[(k*w+j)*4];
      const column=j=>at(j,b)+(at(j,b+1)-at(j,b))*(z-b);
      return unit((column(a)+(column(a+1)-column(a))*(x-a)-92)/124);
    };
    return (d,y)=>clamp(.46*sample(d,y)+.27*(sample(d-1.55,y)+sample(d+1.55,y)),.05,1);
  }

  return {row,uv,tree,front,finish,options:{lightMap:light,lightMapIntensity:Math.PI}};
}
