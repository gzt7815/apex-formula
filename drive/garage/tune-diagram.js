import {compoundLabel} from '../../src/setup.js';

// Section illustrations only use saved UI units. Small rotations, damper
// travel and ride heights are enlarged so an individual click is visible.
export function sectionView(host){
  const screen=document.createElement('canvas');
  screen.width=1080;screen.height=510;
  host.replaceChildren(screen);
  const g=screen.getContext('2d');
  const ink='#dde3e5',edge='#a3acb4',muted='#667079',black='#0b0d0e',steel='#252c32';
  let active;
  const line=(x,y,a,b,c=edge,w=1)=>{
    g.lineWidth=w;g.strokeStyle=c;g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.stroke();
  };
  function fill(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h);}
  function poly(p,c=ink,f=steel,w=1){
    g.lineWidth=w;g.strokeStyle=c;g.fillStyle=f;g.beginPath();
    for(let i=0;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);
    g.closePath();g.fill();g.stroke();
  }
  function disc(x,y,r,c,f,w=1){
    g.lineWidth=w;g.strokeStyle=c;g.fillStyle=f;g.beginPath();
    g.arc(x,y,r,0,Math.PI*2);g.fill();g.stroke();
  }
  function text(value,x,y,c=ink,align='center',size=13){
    g.fillStyle=c;g.textAlign=align;g.font='600 '+size+'px system-ui';g.fillText(value,x,y);
  }
  const ticks=(a,b,y,n,value)=>{
    for(let i=0;i<n;i++){
      const step=(b-a)/n;
      fill(a+i*step,y,step-2,8,i/n<value?active:'#394046');
    }
  };
  function wheel(x,y,r,colour){
    disc(x,y,r,muted,black,1.3);
    disc(x,y,r*.89,colour,'#15181a',r*.048);disc(x,y,r*.69,edge,steel);
    disc(x,y,r*.57,muted,'#101316',r*.085);disc(x,y,r*.43,edge,'#444a50');
    for(let j=0;j<16;j++){
      const t=j*Math.PI/8,cs=Math.cos(t),sn=Math.sin(t);
      line(x+cs*r*.25,y+sn*r*.25,x+cs*r*.61,y+sn*r*.61,muted,r*.045);
      if(j%2===0)disc(x+cs*r*.365,y+sn*r*.365,r*.043,black,black,.2);
    }
    disc(x,y,r*.21,ink,black);disc(x,y,r*.118,edge,muted);
  }
  function aero(v){
    const f=136-v.rideFront*.33,r=136-v.rideRear*.33;
    line(14,137,346,137,muted,1.3);
    for(let i=24;i<342;i+=9)line(i,137,i-5,142,muted,.6);
    poly([41,105,70,88,97,85,128,52,139,52,160,80,216,87,246,91,329,114,323,117,230,108,197,117,88,118],edge);
    poly([91,104,124,88,195,91,210,97,200,104,148,111,104,111],ink,'#394149');
    poly([87,r-6,217,f-5,259,f-6,259,f,112,r,82,r-2,52,r-10,54,r-14],ink,'#111417');
    line(184,81,191,72,edge,1.6);line(191,72,207,72,edge,1.6);line(205,72,216,87,edge,1.6);
    poly([26,62,63,62,66,87,43,94,32,91],muted,black);
    line(44,91,56,111);line(49,91,60,112);
    for(let i=0;i<3;i++)line(29,66+6*i,61,66+i*6+(v.rearWing-85)*.21,active,2);
    for(let i=0;i<4;i++)line(305,114+i*4,338,115+i*4-(v.frontWing-85)*.17,active,1.7);
    wheel(75,112,24,muted);wheel(273,112,24,muted);
    for(const [x,val,y] of [[133,v.rideRear,r],[222,v.rideFront,f]]){
      line(x,y,x,155,active);line(x-4,y,x+4,y,active);line(x-4,137,x+4,137,active);
      text(val+' mm',x,166,ink);
    }
    text('R   '+v.rearWing+'%',18,29,ink,'left');text('F   '+v.frontWing+'%',342,29,ink,'right');
    for(const [x,y,k] of [[44,54,v.rearWing],[315,98,v.frontWing]]){
      const h=y-5-k*.13;line(x,h,x,y,active,1.6);poly([x-3,y-5,x,y,x+3,y-5],active,active);
    }
  }
  function brakes(v){
    for(const [x,amount,caption] of [[88,v.bias,'FRONT'],[272,100-v.bias,'REAR']]){
      text(caption,x,22,edge);disc(x,80,41,edge,steel);disc(x,80,29,muted,black);
      for(let j=0;j<28;j++){
        const a=Math.PI*j/14;
        disc(x+35*Math.cos(a),80+35*Math.sin(a),1.6,muted,black,.5);
      }
      disc(x,80,20,edge,steel);disc(x,80,11,muted,black);
      for(let j=0;j<6;j++)disc(x+15*Math.cos(j*Math.PI/3),80+15*Math.sin(j*Math.PI/3),1.7,edge,ink);
      g.beginPath();g.arc(x,80,45,-Math.PI/2,Math.PI*amount/50-Math.PI/2);g.strokeStyle=active;g.lineWidth=4;g.stroke();
      const k=x>180?-1:1;
      poly([x+39*k,54,x+50*k,65,x+50*k,95,x+39*k,106,x+24*k,98,x+24*k,62],ink,'#40484e');
      line(x+43*k,72,x+43*k,88,active,2);
      text(amount.toFixed(1)+'%',x,145,ink);
    }
    const ratio=16+328*v.bias/100;
    fill(16,155,328,4,muted);fill(16,155,ratio-16,4,active);
    fill(ratio-1,151,2,12,ink);
    for(const sign of [-1,1]){line(180,80,180+sign*34,80,muted,1.6);disc(180+sign*35,80,3,ink,black);}
    disc(180,80,6,ink,black);
  }
  function suspension(v,plan){
    const value=plan?v.toeFront:v.camberFront;
    const rotation=plan?value*1.45:value*.052;
    line(180,30,180,144,muted,.75);
    if(!plan)line(25,139,335,139);
    for(const sign of [-1,1]){
      const x=180+sign*115;
      line(x,23,x,146,muted);
      for(const [u,y,b] of [[22,55,70],[18,112,110],[15,93,75]]){
        line(180+u*sign,y,x,b,edge,3);line(180+u*sign,y,x,b,black,1);
        disc(x-19*sign,b,4,edge,black);
      }
      g.save();g.translate(x,89);g.rotate(sign*rotation);
      poly([-20,-39,-14,-48,14,-48,20,-39,20,39,14,48,-14,48,-20,39],ink,black);
      for(let i=-16;i<=16;i+=4)line(i,-39,i,39,i===0?active:steel,i===0?1.6:1);
      if(!plan)fill(-23,37,46,3,active);
      g.restore();
      if(plan){
        for(let i=0;i<7;i++){
          const a=180+sign*(33+i*6);
          line(a,70,a,104,active,1);
        }
      }else{
        const h=37+(v.spring-78)*.25;
        line(180+sign*28,h,180+sign*79,92,muted,4);
        for(let i=0;i<9;i++)line(180+sign*(28+i*5),h+4*i+7,180+sign*(38+i*5),h+4*i-2,active,1.8);
      }
    }
    poly([163,47,197,47,202,111,192,123,168,123,158,111],edge,steel);
    for(let i=0;i<5;i++)line(168,66+i*7,192,66+i*7,muted);
    text('F   '+(plan?'':'−')+value.toFixed(plan?2:1)+'°',22,20,ink,'left');
    text('R   '+(plan?v.toeRear.toFixed(2):'−'+v.camberRear.toFixed(1))+'°',338,20,ink,'right');
    const fraction=plan?(v.radiator-70)/60:(v.damping-75)/60;
    ticks(147,332,151,28,fraction);text((plan?'散热  '+v.radiator:'阻尼  '+v.damping)+'%',26,160,ink,'left');
  }
  function fuel(v){
    const c=['#ff5447','#fbd14f','#eee'][v.compound];
    wheel(85,76,58,c);text(compoundLabel(v.compound),85,157,c);
    poly([201,18,284,18,302,45,323,55,323,132,176,132,176,55,195,42],edge,steel);
    for(let i=0;i<15;i++){
      const y=119-i*6.3,x=184+Math.max(0,55-y)*.8;
      fill(x,y,2*(249-x),4,i*6<v.fuel?active:'#40474d');
      if(i%3===0)line(321,y,331,y,edge);
    }
    text(v.fuel+' kg',250,157);
  }
  return (group,v,color)=>{
    active=color;
    g.setTransform(3,0,0,3,0,0);g.clearRect(0,0,360,170);
    if(group.id==='aero')aero(v);
    else if(group.id==='brakes')brakes(v);
    else if(group.id==='stint')fuel(v);
    else suspension(v,group.id==='alignment');
    host.dataset.group=group.id;
    host.setAttribute('aria-label',group.name+'调校示意，角度及间距已放大');
  };
}
