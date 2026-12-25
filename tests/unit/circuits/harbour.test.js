import test from 'node:test';
import assert from 'node:assert/strict';
import {venue} from '../../../src/circuits/venues.js';
import {RaceSession} from '../../../src/race/race.js';
import {garage} from '../../../src/cars/garage.js';
import {angle} from '../../../src/circuits/circuit.js';
import {DT} from '../../../src/physics/spec.js';
import {contact,protection,wallContact,dividerGap} from '../../../src/circuits/barriers.js';
import {activeLane,openPit} from '../../../src/circuits/pit-lane.js';
import {monacoFronts} from '../../../src/circuits/monaco-fronts.js';

test('摩纳哥 · 车手经过巴黎酒店时，赌场在右，广场左侧的建筑向后退',()=>{
  const t=venue('monaco'),blocks=monacoFronts(t);
  const at=(d,side)=>blocks.find(b=>b.side===side&&t.fromSurvey(d)>=b.start&&t.fromSurvey(d)<b.end);
  assert.equal(at(831,-1).style,'casino');
  assert.equal(at(831,1).style,'palace');
  assert.ok(at(903,1).gap>at(831,1).gap+6);
  assert.equal(at(1259,-1).style,'hotel');
  assert.ok(!blocks.some(b=>b.side===1&&b.start<t.quay.end&&b.end>t.tunnel[1]));
});

test('摩纳哥 · 山坡、酒店和泳池的街宽随路段变化，路肩留在两侧护栏以内',()=>{
  const t=venue('monaco'),gap=(d,s)=>contact(t,t.at(d),s).width-t.halfWidth(d);
  const span=d=>contact(t,t.at(d),1).width+contact(t,t.at(d),-1).width;
  for(const x of [350,479,641,753,895,1040,1188,1259,1342,1394,2460,2571,2725,2834,2918,3012]){
    const d=t.fromSurvey(x);
    assert.ok(span(d)>11&&span(d)<14.6,'street width at '+x+' = '+span(d));
    for(const s of [-1,1])assert.ok(gap(d,s)>.59&&gap(d,s)<2,'verge '+x+' '+s);
  }
  assert.ok(span(t.fromSurvey(1259))<span(t.fromSurvey(1125))-1);
  assert.ok(gap(t.fromSurvey(203),1)>3,'Sainte Dévote escape opening');
  const panels=Math.ceil(t.length/2),step=t.length/panels;
  for(let i=0;i<panels;i++)for(const s of [-1,1]){
    const d=(i+.5)*step,k=t.kerbSpec(d,s);
    if(d>t.tunnel[0]&&d<t.quay.end+1)continue;
    if(k)for(const p of [i*step,(i+1)*step])
      assert.ok(gap(p,s)>=k.width+.055,'hidden kerb at '+p+' '+s);
  }
  const grid=span(0),{side,split,merge}=activeLane(t);
  t.pitLane=true;
  assert.ok(grid<15&&Math.abs(grid-span(0))<.01);
  for(let d=split+2;d<merge-2;d+=2){
    const lane=openPit(t,d,side);
    assert.equal(t.kerbSpec(d,side),null);
    assert.equal(t.kerbHeight(d,side*(t.halfWidth(d)+.2)),0);
    assert.equal(protection(t,d,side).width,lane.fast?lane.boundary:lane.outer);
  }
  for(const d of [t.length+split,merge]){
    assert.ok(openPit(t,d,side));
    const a=protection(t,d-.15,side),b=protection(t,d+.15,side);
    assert.ok(Math.abs(a.width-b.width)<.05,'discontinuous pit taper at '+d);
  }
});

test('摩纳哥 · 车身中心距离中线不足七米时，两边的护栏都能发生实际碰撞',()=>{
  const t=venue('monaco'),game=new RaceSession('beginner',t,garage[0],{solo:true});
  for(const side of [-1,1]){
    const d=t.fromSurvey(510),w=protection(t,d,side).width;
    const p=t.at(d,side*(w-.55));
    assert.ok(Math.abs(p.offset)<7);
    game.pose=p;
    Object.assign(game.state,{x:p.x,y:p.y,heading:p.heading,u:0,v:side*3,speed:3});
    const before=game.hits;
    game.collide();
    assert.equal(game.hits,before+1);
    assert.equal(game.impact.side,side);
    assert.ok(Math.abs(game.pose.offset)<Math.abs(p.offset)-.1);
  }
});

test('Monaco tunnel to Tabac at full throttle with the driving instructor',()=>{
  const t=venue('monaco'),game=new RaceSession('beginner',t,garage[0],{solo:true});
  game.setLesson('follow');
  const [a,b,c]=t.turns.slice(9,12);
  assert.equal(t.turns.length,19);
  assert.deepEqual(t.sectors,[0,t.turns[4].apex-60,t.turns[12].apex-67]);
  assert.ok(t.tunnel[1]<a.start-185&&a.end===b.start&&b.end<c.start);
  assert.deepEqual([a.side,b.side],[1,-1]);
  for(const corner of [a,b]){
    assert.equal(corner.name,'Nouvelle Chicane');
    assert.ok(corner.radius>10&&corner.radius<20);
    assert.ok(t.kerbSpec(corner.apex,corner.side));
    assert.equal(t.kerbSpec(corner.apex,-corner.side),null);
  }
  for(const side of [-1,1])for(let d=a.start-80;d<=b.end+50;d++){
    const edge=contact(t,t.at(d),side);
    if(d>=t.quay.start&&d<=t.quay.end){
      assert.ok(edge.width>t.halfWidth(d)+.55,'wall too close at '+d+' on side '+side+' '+edge.width);
      continue;
    }
    assert.ok(Math.abs(edge.angle)<.85,'folded barrier at '+d+' on side '+side);
    assert.ok(edge.width>t.halfWidth(d)+1.15);
    const wall=protection(t,d,side);
    assert.ok((wall.width+(wall.type==='rail'?.18:1.32))*t.at(d).k*side<.95,'folded fence at '+d);
  }
  assert.equal(t.brakeBoard(b,50),null);
  for(const n of [200,150,100,50])assert.ok(t.brakeBoard(a,n),'missing approach board '+n);
  const base=t.at(a.start-40).heading,deg=x=>+(angle(x-base)*180/Math.PI).toFixed(2);
  let left=-Infinity,right=Infinity,entry=0,exit=0;
  const road=[];
  for(let d=Math.round(a.start)-40;d<=b.end+65;d+=4){
    const p=t.at(d),q=game.line.at(d);
    if(d<=b.apex)left=Math.max(left,deg(p.heading));
    else right=Math.min(right,deg(p.heading));
    if(d>a.start&&d<b.end)road.push([d,deg(p.heading),deg(q.direction),Math.round(q.target*3.6)]);
  }
  console.log('HARBOUR road',JSON.stringify(road));
  assert.ok(left>69&&left<81&&left-right>104&&right< -33);
  assert.ok(Math.abs(deg(t.at(b.end+35).heading))<10);
  const points=[];
  let low=Infinity,peak=0,brakeAt;
  for(let i=0;i<110/DT&&game.distance<c.start;i++){
    game.step({axis:0,throttle:1});
    const d=game.distance,s=game.state;
    if(d<t.tunnel[1]-90)continue;
    const speed=s.speed*3.6;
    peak=Math.max(peak,speed);
    if(!brakeAt&&s.brake>.12)brakeAt=Math.round(d);
    if(d<a.start-40||d>b.end+65)continue;
    low=Math.min(low,speed);
    entry=Math.max(entry,deg(s.heading));exit=Math.min(exit,deg(s.heading));
    if(!points.length||d>=points.at(-1)[0]+5)points.push([Math.round(d),Math.round(speed),deg(s.heading),+game.pose.offset.toFixed(1),s.gear]);
  }
  console.log('HARBOUR drive',JSON.stringify({left,right,entry,exit,low,peak,brakeAt,points}));
  assert.ok(peak>240&&low>55&&low<110);
  assert.ok(brakeAt>t.tunnel[1]&&brakeAt<a.apex-90);
  assert.ok(entry>39&&exit< -15,'instructor must steer through both apexes');
  assert.deepEqual(game.lapData.resets,[]);
  assert.equal(game.hits,0);
  assert.ok(game.distance>=c.start);
});

test('摩纳哥隧道出口右侧刹车带贴墙，路口前收尾，左边和隧道内不铺设',()=>{
  const t=venue('monaco'),q=t.quay,turn=t.turns[9];
  for(let d=t.tunnel[1]+2;d<q.start;d+=.5){
    for(const side of [-1,1]){
      const gap=protection(t,d,side).width-t.halfWidth(d);
      assert.ok(gap>1.45&&gap<2.46,'approach width at '+d+' is '+gap);
    }
  }
  const at50=t.brakeBoard(turn,50).d;
  assert.ok(t.kerbSpec(at50,-1)?.braking);
  assert.ok(!t.kerbSpec(t.tunnel[1]-15,-1));
  assert.ok(!t.kerbSpec(q.entry,-1));
  for(let d=q.entry-100;d<q.entry-7;d++){
    const edge=t.halfWidth(d),kerb=t.kerbSpec(d,-1);
    assert.ok(kerb?.braking&&kerb.width>1.3);
    assert.ok(!t.kerbSpec(d,1));
    assert.equal(t.material(d,-edge-.73),'kerb');
    assert.ok(t.kerbHeight(d,-edge-.73)>.009);
    if(d<q.start)assert.ok(Math.abs(edge+kerb.width-protection(t,d,-1).width)<.18);
  }
});

test('Piscine entry, exit and the short kink before La Rascasse retain separate turns',()=>{
  const t=venue('monaco'),game=new RaceSession('beginner',t,garage[0],{solo:true});
  game.setLesson('follow');
  const turns=t.turns.slice(12);
  assert.deepEqual(turns.map(t=>t.side),[1,-1,-1,1,1,-1,-1]);
  const minima=turns.map(()=>Infinity);
  for(let i=0;i<110/DT&&game.distance<turns.at(-1).end;i++){
    game.step({axis:0,throttle:1});
    if(game.distance<turns[0].start)continue;
    const j=turns.findIndex(t=>game.distance>=t.start&&game.distance<t.end);
    if(j>=0)minima[j]=Math.min(minima[j],game.state.speed*3.6);
  }
  console.log('QUAY speed',JSON.stringify(minima.map(Math.round)));
  assert.ok(minima.every(Number.isFinite)&&game.distance>=turns.at(-1).end);
  assert.ok(Math.min(minima[2],minima[3])<Math.min(minima[0],minima[1])-20);
  assert.equal(game.hits,0);
});

test('摩纳哥港湾路口沿岸平行段和直行逃生路共面，两侧护栏与实车转向分开',()=>{
  const t=venue('monaco'),q=t.quay;
  const approach=Math.atan2(q.s,q.c);
  const cast=(x,y,heading=approach)=>{
    const car={...q.world(x,y),heading},p=t.project(car.x,car.y);
    return wallContact(t,p,car);
  };
  const landmarks=[];
  for(const d of [q.entry,q.first,q.inside,q.second,q.last]){
    const p=t.at(d);
    landmarks.push([...q.local(p).map(x=>+x.toFixed(2)),+(angle(p.heading-approach)*180/Math.PI).toFixed(2)]);
  }
  console.log('NOUVELLE anchors',JSON.stringify(landmarks));
  assert.ok(landmarks[2][1]>16&&landmarks[3][1]>16&&landmarks[4][1]<13);
  assert.ok(t.at(t.tunnel[1]).z-t.at(q.first).z>8);
  let d=q.start,widest=0;
  for(let x=43;x<=125;x+=.4){
    const p=q.world(x,0),road=t.project(p.x,p.y,d);
    assert.equal(cast(x,0),null,'a wall across the escape road at '+x);
    assert.ok(Math.abs(road.z-p.z)<.02,'uneven escape surface '+x);
    widest=Math.max(widest,Math.abs(road.offset));
    d=road.d;
  }
  assert.ok(widest>14,'shortcut must leave the timing lines');
  assert.ok(cast(128.1,-4.4)?.face.type==='blocks','energy absorber at the end of the escape');
  // Drive back through the open taper, keeping one full car clear.
  for(let u=0;u<1;u+=.025)assert.equal(cast(105+34*u,8*u,approach+.23),null);
  for(let x=q.start+.1;x<q.end-2;x+=1){
    const p=t.at(x);
    for(const side of [-1,1]){
      assert.ok(dividerGap(t,x,x+1,side));
      const car=t.at(x,side*(p.edge-1.33));
      const collision=wallContact(t,{...p,offset:car.offset},car);
      assert.ok(!collision||collision.gap>0,'barrier inside the white line at '+x);
    }
  }
  // No fence or quay wall may run through the back of another bend.
  let gap=Infinity;
  for(const {a,b} of q.rails){
    assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<2.1);
    const p=t.project(a.x,a.y);
    gap=Math.min(gap,Math.abs(p.offset)-p.edge);
  }
  console.log('NOUVELLE minimum verge',gap,'escape lateral distance',widest);
  assert.ok(gap>.55);
});
