// Upper galleries are placed behind the operating apron. All panels and
// joints follow the longitudinal grade, including the seam at lap zero.
import {straightFor,timingPosts} from '../../src/circuits/start-straight.js';
import {raceLight} from '../../src/circuits/lighting.js';

const white='#f4f4ef',steel='#b6bfc8',ink='#202c36',soffit='#56616b';

// Fronts on boulevard Albert 1er. Keep the street-level gap for stand T1
// and the return into Sainte Dévote. Positions use the control-line frame.
function boulevard(box,panel){
  for(const [a,b,y,depth,levels,stone] of [
    [-142,-87,15.1,31,14,'#d6c1aa'],[-48,-18,25,18,16,'#ece1cd'],
    [-18,24,15,13,4,'#d0b294'],[90,120,15,17,16,'#e3d9c6'],
    [133,162,14.7,16,18,'#d6c8b7'],[142,185,50,20,16,'#d8ccbc']
  ]){
    const length=b-a,x=(a+b)/2,top=4.7+levels*3.02;
    box(x,y+depth/2,-2,length,depth,top+2,stone);
    box(x,y-.15,.11,length,.4,4.16,'#4c5357');
    box(x,y-.73,4.08,length,1.6,.42,stone);
    for(let d=a+.45;d<b;d+=4.55)box(d,y-.6,-1,.61,1.1,5.3,stone);
    for(let j=0;j<levels;j++){
      const z=4.52+j*3.02;
      panel(x,y-.12,z,-length+.86,2.86,0,0,2048,252);
      box(x,y-.79,z,length,1.76,.22,stone);
      box(x,y-1.59,z+.18,length,.1,.58,j%3?'#929b9c':'#abb6bb');
      box(x,y-1.61,z+.85,length,.12,.1,white);
      if(j>2&&j%5===2){
        const w=length*.15;
        box(a+w*(j%4+1),y-.91,z+2.52,w,1.96,.15,j%2?'#b3735c':'#8b9d92');
      }
    }
    for(let i=0;i<=3;i++)box(a+.25+(length-.5)*i/3,y-.44,4.26,.5,.92,top-4.25,stone);
    box(x,y+depth*.58,top,length*.67,depth*.72,2.45,'#ada398');
    box(x,y+depth*.55,top+2.43,length*.73,depth*.85,.22,white);
  }
}

export function pitHall(track,{box,face,tie,panel,canopy,advert}){
  const {from,to,upper,roof:k,face:offset,trim}=straightFor(track);
  if(k==='quay')boulevard(box,panel);
  const lit=raceLight(track.id)!=='day';
  const low=Math.min(-60,from),high=Math.max(140,to),front=-offset;
  for(let x=low+4,i=0;x<high;x+=8,i++){
    const main=x>=from&&x<to;
    const index=(x-4-from)/8;
    const cross=k==='stepped'||k==='bay'||k==='suzuka';
    const line=k==='plaza'||k==='red-sea'||k==='marina'||k==='bay';
    const dark=k==='austin'||k==='plaza'||k==='ardennes';
    const shade=dark?'#48515b':k==='timber'?'#977453':'#b3bdc3';
    const y=front;
    const glass=y+1.26;
    const apron=offset-18.88;
    // Floor, columns, a recessed roller shutter, the beam carrying the bay
    // number, letterbox lights and a sill. Keep roof projection above 4 m.
    box(x,y-.15,-1,8,.23,5.54,soffit);
    box(x,y-7.82,-1,8,15.22,5.52,shade);
    box(x,y+apron/2,-.083,8,apron,.08,'#686e70');
    panel(x,y+.033,.06,7.98,4.05,(i*7%4)*512,256,512,316);
    box(x-3.91,y+.1,-.1,.18,.52,4.38,shade);
    box(x,y+.26,3.88,8,.29,.6,k==='timber'?ink:trim);
    box(x,y+.38,3.86,6.2,.19,.061,lit?'#fff8df':'#d8dcd9');
    const number=i;
    panel(x-2.85,y+.414,3.91,1.02,.56,(number%30)*68,584+Math.floor(number/30)*68,68,68);
    box(x,y-6.3,4.48,8,18.25,.36,white);
    if(!main){
      // Service-only bays outside the measured hospitality building.
      box(x,y+.07,4.86,8,.12,1.13,ink);
      box(x,y+.14,5.92,8,.23,.1,steel);
      if(i%2)advert(x,y+.18,4.93,7.95,.88);
      continue;
    }
    const levels=k==='rettifilo'&&x<222?1:k==='park'&&index%5===4?0:upper;
    for(let level=0;level<levels;level++){
      const z=4.84+level*3.68;
      const inset=k==='stepped'?level*.82:k==='timber'?level*.22:
        k==='red-sea'?1.16*Math.sin((x-from)*Math.PI/123+level*.62):
        k==='plaza'&&level===2?1.75:0;
      const wall=glass-inset;
      const edge=wall+(k==='quay'?.96:k==='suzuka'?2.34:1.65);
      const depth=wall-y+15.06;
      box(x,wall-depth/2-.08,z-.03,8,depth,3.68,soffit);
      panel(x,wall,z,8,3.45,(i+level)%4*512,0,512,252);
      const width=edge-y+15.28;
      box(x,edge-width/2,z+3.44,8,width,.24,dark?steel:white);
      box(x,edge,z+3.46,8,.17,.26,line?trim:shade);
      box(x-3.89,wall+.09,z,.22,.24,3.47,steel);
      if(k==='bosporus'){
        // Paired arches above the glazed hospitality galleries.
        for(const c of [x-2,x+2]){
          const rim=a=>[c+1.78*Math.cos(a),wall+.21,z+1.93+1.28*Math.sin(a)];
          for(let i=0;i<6;i++)tie(rim(i*Math.PI/6),rim((i+1)*Math.PI/6),.17,'#eaddbc');
          for(const u of [-1,1])box(c+1.78*u,wall+.21,z,.19,.29,1.96,'#eaddbc');
        }
      }
      if(k==='lusail'){
        box(x,edge+.12,z+3.16,8,.1,.26,level?'#9252dc':'#4380de');
        box(x,edge+.15,z+3.44,8,.17,.09,'#e6cdfe');
      }
      if(cross)for(const d of [-2,0,2])box(x+d,wall+.16,z,.17,.54,3.5,white);
      if(line&&lit)box(x,edge+.1,z+3.47,8,.073,.073,'#f6f1da');
      if(level===0||k==='quay'||k==='marina'){
        box(x,edge-.11,z+1.16,8,.14,.08,white);
        box(x,edge-.11,z+.4,8,.08,.07,steel);
        for(const dx of [-3.92,-1.96,0,1.96])box(x+dx,edge-.1,z,.049,.08,1.14,steel);
        if(index%5===1)advert(x,edge+.13,z-.31,7.95,.92);
      }
    }
    const deck=4.84+3.68*levels;
    const rim=glass+(k==='stepped'?-1.4:1.67);
    box(x,rim-.15,deck,8,.25,.95,dark?ink:'#465667');
    if(index%4===1||index%4===2)panel(x,rim+.011,deck+.03,7.96,.86,260,745,1750,248);
    else panel(x,rim+.011,deck+.03,8,.86,i%4*512,73,512,64);
    box(x,rim-.24,deck+.92,8,.57,.143,white);
    const z=deck+1.13;
    if(k==='tent'||k==='sail'){
      if(index%2===1)canopy(x-4,y-6,z+.52,8,k==='tent'?6.25:4.93);
      if(index%4===1){
        box(x-4,y-.22,deck,.15,.15,2.1,steel);
        tie([x-4,y-.22,z+.72],[x-4,y-6,z+5.44],.089,steel);
      }
    }else if(k==='timber'){
      const p=[x-4,rim-.4,z+.24],r=[x+4,rim-.4,z+.24],q=[x,rim+.5,z+2.45];
      // Exposed timber triangles over the long Montreal hospitality deck.
      face(p,q,[x,y-15,z+2.18],[x-4,y-15,z+.5],'#ccd4d4');
      face(q,r,[x+4,y-15,z+.5],[x,y-15,z+2.18],'#e3e9ed');
      for(const [a,b] of [[p,q],[q,r],[p,r],[p,[x,y-10,z+2.4]],[q,[x-4,y-14,z+.24]]])tie(a,b,.32,'#bb915c');
      box(x-3.85,rim-.65,4.7,.25,.25,z-4.18,'#bd8656');
    }else if(k==='plaza'){
      // The roof viewing deck is open. Only the lounge islands are shaded.
      box(x,rim-.24,z,8,.06,.08,steel);
      if(index%6===5)continue;
      box(x,y-4,z+2.75,8,10,.27,ink);
      box(x,y+1.06,z+2.68,8,.12,.14,'#b4483f');
      box(x-3.91,y+.45,z-.24,.17,.2,3.06,steel);
    }else if(k==='quay'||k==='park'||k==='boulevard'||k==='marina'){
      const sunshade=k==='park'?'#3e634e':k==='quay'?'#e9dfc8':white;
      if(k==='park'&&levels===0)continue;
      const height=k==='quay'?2.26:2.61;
      for(const off of [-3.85,3.85])box(x+off,rim-.45,z-.1,.11,.12,height+.17,steel);
      for(const sign of [-1,1]){
        const a=x+sign*4,w=z+height;
        face([a,rim,w],[x,rim,w+1.42],[x,y-9,w+1.3],[a,y-9,w],sign===1?sunshade:'#b7c0c7');
        tie([a,rim,w],[x,rim,w+1.42],.14,white);
      }
    }else if(['red-sea','lusail','algarve','bosporus','alpine'].includes(k)){
      const shell=(u,t)=>{
        const w=(u-from)/(to-from);
        const rise=k==='alpine'?2.16*Math.sin(w*Math.PI)+5.1*t:
          k==='bosporus'?1.5*Math.sin(2*w*Math.PI)+2.16*Math.sin(t*Math.PI):
          k==='algarve'?1.44*Math.sin(w*Math.PI*3)+1.75*t:
          (k==='lusail'?1.29:1.66)*Math.cos(w*Math.PI*(k==='lusail'?8:5))+1.46*Math.sin(Math.PI*t);
        return [u,rim+.83-t*18.84,z+2.46+rise];
      };
      for(let j=0;j<4;j++){
        const p=shell(x-4,j/4),q=shell(x-4,(j+1)/4);
        face(p,shell(x+4,j/4),shell(x+4,(j+1)/4),q,j%2?white:'#cbd6d8');
        tie(p,q,.21,steel);
      }
      tie(shell(x-4,0),shell(x+4,0),.47,k==='red-sea'?trim:white);
      tie([x-4,rim-1,deck],shell(x-4,.03),.16,steel);
      if(k==='lusail')for(let j=0;j<4;j++){
        const a=x-4+2*j;
        tie([a,rim-.1,z],shell(a+1,.02),.2,white);
      }
    }else if((k==='rettifilo'&&x<222)||k==='mexico'||k==='austin'||k==='ardennes'){
      const eave=rim+1.87,h=z+2.86;
      box(x,y-2.6,h,8,16.1,.28,white);
      box(x,eave,h-.34,8,.13,.46,k==='austin'?trim:ink);
      box(x-3.87,rim-.58,z-.22,.16,.19,3.08,steel);
      tie([x-3.87,rim-.58,z+1.06],[x-3.87,eave,h],.17,steel);
      if(k==='ardennes')box(x,y-9,z,8,5.8,2.75,'#314552');
    }else if(k!=='wing'){
      const h=k==='gallery'?1.76:k==='ifema'?2.38:1.25;
      box(x,y-4.71,z+h,8,17.42,.36,k==='bay'?trim:white);
      box(x-3.91,rim-.35,z-.22,.145,.19,h+.26,steel);
      if(k==='ifema')tie([x-3.82,rim-.35,z],[x+3.82,rim-.35,z+h],.18,trim);
    }
  }
  // Open consoles with laminate roofs, glazed timing screens, divider-side
  // monitor hoods and small team colour plates, all behind the divider.
  const finishes=['#5da39e','#c44a41','#3e627e','#b6a485','#525d6a','#cead59'];
  for(const {x,y:span,index} of timingPosts(track)){
    const y=-span,tint=finishes[index%finishes.length];
    box(x,y,0,4.33,1.16,1.07,ink);
    box(x,y,1.04,4.6,1.28,.09,steel);
    box(x,y,2.41,4.7,1.54,.15,ink);
    box(x,y+.74,2.31,4.71,.11,.13,tint);
    box(x,y+.784,2.43,4.68,.06,.041,white);
    for(const dx of [-2.13,2.13]){
      for(const side of [-.48,.48])box(x+dx,y+side,1.08,.065,.065,1.35,steel);
      tie([x+dx,y-.51,1.28],[x+dx,y+.49,2.36],.049,steel);
    }
    for(let j=-1;j<=1;j++){
      const u=x+j*1.32;
      box(u,y+.36,1.35,1.16,.1,.72,ink);
      box(u,y+.43,1.39,1.04,.052,.61,'#263e4b');
      for(let n=0;n<4;n++)box(u-.054*(n%3),y+.467,1.48+n*.118,.68+.09*n,.018,.034,n===3?'#9faeaf':tint);
      box(u,y-.31,1.05,.67,.42,.47,'#3c4a51');
    }
  }
}
