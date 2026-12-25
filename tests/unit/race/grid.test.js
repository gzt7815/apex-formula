import test from 'node:test';
import assert from 'node:assert/strict';
import { FormulaCar, CAR } from '../../../src/index.js';
import {baseline,prepareCar} from '../../../src/cars/setup.js';
import { garage,packages,levels } from '../../../src/cars/garage.js';
import { DrivingSession } from '../../../src/driving/session.js';
import { venue,venues } from '../../../src/circuits/venues.js';
import { angle } from '../../../src/circuits/circuit.js';
import { linkedTurn } from '../../../src/driving/steering.js';
import { racingLine,lineColor } from '../../../src/driving/racing-line.js';
import { protection,contact,barriers,rebound,wallDeflection } from '../../../src/circuits/barriers.js';

test('护栏受撞后立即返回选单，重跑前恢复每一个受影响的顶点',()=>{
  const track=venue('madrid'),d=120,p=track.at(d);
  const base=Float32Array.of(p.x-9*p.s,0,-p.y-9*p.c,p.x+9*p.s,0,-p.y+9*p.c);
  const pos={array:base.slice(),needsUpdate:false};
  const panels=[{side:1,start:0,end:3,d},{side:-1,start:3,end:6,d}];
  const update=wallDeflection([{from:0,to:225,panels,base,pos}],track);
  for(const side of [1,-1]){
    update({impact:{d,side,time:4,stroke:rebound(barriers.blocks,12,0).stroke},state:{time:4.055}});
    assert.notDeepEqual(pos.array,base);
    const other=side===1?3:0;
    assert.deepEqual(pos.array.slice(other,other+3),base.slice(other,other+3));
    pos.needsUpdate=false;
    update();
    assert.ok(pos.needsUpdate);
    assert.deepEqual(pos.array,base);
    pos.needsUpdate=false;
    update();
    assert.equal(pos.needsUpdate,false);
  }
});

for(const config of venues) test(config.name+' · 封闭线路、轮距投影、弯道和跨线速度建议',()=>{
  const track=venue(config.id), guide=racingLine(track);
  assert.ok(Math.abs(track.length-config.length)<1);
  assert.ok(track.at(0).x**2+track.at(0).y**2<.001);
  assert.ok(Math.abs(track.at(0).heading)<.005);
  let minRadius=Infinity,maxAngle=0;
  for(let d=0;d<track.length;d+=3.75){
    const p=track.at(d,5),q=track.project(p.x,p.y,d);
    assert.ok(Math.abs(q.offset-5)<.09);
    const marker=guide.at(d);
    assert.ok(Math.abs(marker.offset)<=track.halfWidth(marker.d)-1.249 && marker.target>4);
    minRadius=Math.min(minRadius,1/Math.abs(p.k));
    maxAngle=Math.max(maxAngle,Math.abs(angle(p.heading-track.at(d+.1).heading)));
  }
  console.log('Survey',config.id,minRadius,maxAngle,track.turns.map(t=>Math.round(t.radius)).join(','));
  assert.ok(minRadius>9 && maxAngle<.017);
  assert.ok(track.turns.every(t=>Number.isFinite(t.radius) && t.end>t.start && t.radius<2000));
  const p=guide.points.find(a=>a.target<40 && a.braking);
  assert.ok(p);
  assert.notEqual(lineColor(p,3,0),lineColor(p,82,0));
  const game=new DrivingSession('beginner',track);
  for(let i=0;i<480;i++) game.step({throttle:1,axis:0});
  assert.ok(game.distance>5 && !game.invalid);
});

for(const v of venues) test(v.name+' · 走线使用外侧入弯、内侧弯心和外侧出口，平滑跨越计时线',()=>{
  const track=venue(v.id),guide=racingLine(track);
  let peak=0,length=0,penalty=0,ref=0,mean=0;
  for(const p of guide.points){
    peak=Math.max(peak,Math.abs(p.offset));
    mean+=Math.abs(p.offset)/guide.points.length;
    length+=p.ds;
    penalty+=p.ds*p.curvature**2;
    ref+=guide.step*p.k**2;
    assert.ok(p.ds>.6 && p.ds<4.2 && Number.isFinite(p.target));
  }
  const t=track.turns[0], apex=t.apex??(t.start+t.end)/2;
  const entry=guide.at(t.start-35).offset*t.side, inside=guide.at(apex).offset*t.side;
  const exit=guide.at(t.end+30).offset*t.side;
  console.log('Line fit',v.id,JSON.stringify({peak,mean,entry,inside,exit,length,penalty,ref}));
  assert.ok(peak>3 && mean>1.4 && penalty<ref && entry<-1.5 && inside>1);
  if(v.id==='spielberg') assert.ok(exit<-1.5);
  assert.ok(Math.abs(angle(guide.points[0].direction-guide.points.at(-1).direction))<.025);
});

for(const config of venues) test(config.name+' · 入门辅助按弯向提示完成有效圈',()=>{
  const game=new DrivingSession('beginner',venue(config.id));
  let maxOffset=0;
  for(let frame=0;frame<60*300 && !game.last && !game.invalid;frame++){
    const turn=game.track.next(game.pose.d);
    const axis=game.track.gap(game.pose.d,turn)<game.state.speed*.65?turn.side:0;
    for(let i=0;i<4;i++) game.step({throttle:1,axis});
    maxOffset=Math.max(maxOffset,Math.abs(game.pose.offset));
  }
  const {pose:p,state:s}=game;
  console.log('GP lap',config.id,JSON.stringify({d:p.d,maxOffset,offset:p.offset,v:s.speed,
    error:angle(s.heading-p.heading),yaw:s.yawRate,rack:game.rack,k:p.k,target:s.aids.targetSpeed,
    next:game.track.next(p.d),feedback:game.feedback.current,lap:game.last}));
  assert.ok(game.last?.valid);
});

test('白线、起步区涂装、路肩外铺装与草砂分界，轮胎都越界才取消计时',()=>{
  const game=new DrivingSession(), track=game.track;
  for(const sign of [1,-1]){
    const d=track.turns[sign>0?6:7].apex,edge=track.halfWidth(d);
    assert.equal(track.material(3,(track.halfWidth(3)+.5)*sign),'asphalt');
    assert.equal(track.material(d,(edge+.6)*sign),'kerb');
    assert.equal(track.material(d,(edge+1.7)*sign),'asphalt');
    assert.equal(track.material(d,(edge+2.4)*sign),'grass');
    assert.equal(track.material(d,13.1*sign),'gravel');
  }
  game.state.y=track.halfWidth(0)+.76;
  game.step({throttle:1});
  assert.ok(!game.invalid);
  game.state.y=track.halfWidth(0)+1.23;
  game.step({throttle:1});
  assert.ok(game.invalid);
});

test('护墙分段和逐侧缓冲区连续，弯外吸能，直道擦碰保持切向速度',()=>{
  for(const v of venues){
    const track=venue(v.id), types=new Set();
    for(const side of [-1,1]){
      let last=protection(track,0,side).width;
      for(let d=0;d<track.length;d+=1.75){
        const wall=contact(track,track.at(d),side);
        // Monaco's side-specific street verges extend to the grid. The
        // tunnel and the chicane junction keep their own wider clearance.
        const q=track.quay,harbour=q&&d>=q.start-70&&d<=q.end+60;
        const portal=track.tunnel&&d>=track.tunnel[0]&&d<=(q?.start??track.tunnel[1]+92);
        if(q&&d>=track.tunnel[1]&&d<=q.start-38)
          assert.ok(Math.abs(wall.width-track.halfWidth(d)-1.6)<.02,'Tunnel exit clearance '+d);
        // Sharp barrier ends at this open junction are tested as finite
        // segments in harbour.test. Across it, a ray may abruptly hit
        // the street on the other side instead of the same piece of rail.
        if(q&&d>q.start-2&&d<q.end+2){
          assert.ok(wall.width>=track.halfWidth(d)+.55&&wall.width<85,JSON.stringify({d,side,wall}));
          last=wall.width;types.add(wall.type);continue;
        }
        // Check the painted verge on roads with individually mapped walls.
        const street=['madrid','melbourne','jeddah','montreal','miami','spa','monza','hungary',
          'singapore','mexico','interlagos','austin','vegas','abudhabi','lusail','portimao','istanbul'].includes(v.id);
        const pinch=t=>t.castle&&d>t.castle[0]-3&&d<t.castle[1]+3;
        const bridge=track.anderson&&d>track.anderson[0]-31&&d<track.anderson[1]+39;
        const minWidth=bridge?track.halfWidth(d)+.46:v.id==='baku'?track.halfWidth(d)+(pinch(track)?-.02:1.37):
          street?track.halfWidth(d)+1.84:portal?track.halfWidth(d)+1.59:
          harbour?Math.min(7.34,track.halfWidth(d)+1.17):q?track.halfWidth(d)+.59:11.99;
        assert.ok(wall.width>=minWidth && wall.width<=39.01 && Math.abs(wall.width-last)<.92,JSON.stringify({track:v.id,d,side,last,wall}));
        types.add(wall.type);last=wall.width;
      }
    }
    assert.equal(types.size,4);
    const b=track.turns[0],d=(b.start+b.end)/2;
    assert.ok(protection(track,d,-b.side).width>protection(track,d,b.side).width,v.id);
  }
  for(const spec of Object.values(barriers)){
    const graze=rebound(spec,1,65),hit=rebound(spec,12,-5);
    assert.ok(graze.tangent>64 && graze.tangent<=65);
    assert.ok(hit.tangent<=0 && hit.normal<=0 && Math.hypot(hit.normal,hit.tangent)<13);
  }
});

test('五条全街道赛白线外没有隐形草带，蒙特卡洛隧道护栏和路面连续',()=>{
  const streets=venues.filter(t=>t.street);
  assert.equal(streets.length,5);
  for(const {id} of streets){
    const track=venue(id);
    for(const side of [-1,1])for(let d=0;d<track.length;d+=4){
      const edge=track.halfWidth(d);
      for(const extra of [.08,.82,1.42,2.15]){
        const mat=track.material(d,side*(edge+extra));
        assert.ok(mat==='asphalt'||mat==='kerb',id+' '+d+' '+mat);
      }
    }
  }
  const track=venue('monaco'),[a,b]=track.tunnel;
  for(let d=a+2;d<b-2;d++)for(const side of [-1,1]){
    const rail=contact(track,track.at(d),side),edge=track.halfWidth(d);
    assert.equal(rail.type,'rail');
    assert.ok(Math.abs(rail.width-edge-1.6)<.01);
    assert.equal(track.material(d,side*(edge+.26)),'asphalt');
    assert.equal(track.kerbSpec(d,side),null);
  }
});

test('分站护墙和红牛环末两弯出口左侧 2.5 米砂石带',()=>{
  const sh=venue('shanghai'),it=venue('monza'),at=venue('spielberg');
  const turn=(track,label)=>track.turns.find(t=>t.label===label);
  assert.equal(protection(sh,turn(sh,'07').apex,1).type,'tyres');
  for(const [track,labels,type] of [[at,['04','07','08'],'tyres'],[it,['04','08','11'],'blocks']]){
    for(const label of labels){
      const b=turn(track,label);
      assert.equal(protection(track,b.apex,-b.side).type,type);
    }
  }
  for(const label of ['09','10']){
    const d=turn(at,label).end;
    const edge=at.halfWidth(d)+1.35;
    assert.equal(at.material(d,edge-.01),'kerb');
    assert.equal(at.material(d,edge+.01),'gravel');
    assert.equal(at.material(d,edge+2.49),'gravel');
    assert.equal(at.material(d,edge+2.51),'grass');
    assert.equal(at.material(d,-edge-.01),'asphalt');
  }
});

test('缓冲区按路段和左右侧区分沥青、草地和砂石',()=>{
  const it=venue('monza'),cn=venue('shanghai'),at=venue('spielberg');
  assert.equal(it.material(370,15),'grass');
  assert.equal(it.material(it.turns[0].apex,12),'asphalt');
  assert.equal(it.material(it.turns[0].apex,-12),'grass');
  assert.equal(cn.material(cn.turns[0].apex,16),'asphalt');
  assert.equal(cn.material(cn.turns[0].apex,-16),'grass');
  assert.equal(at.material(at.turns[3].apex,16),'gravel');
  assert.equal(at.material(700,16),'grass');
});

test('分站宽度、高差、倾角与驾驶重力方向，三维路肩按轮胎所在侧采样',()=>{
  for(const [id,range,lo,hi] of [['shanghai',7.4,13,20],['monza',12.8,10,12],['spielberg',65,12,13]]){
    const track=venue(id),g=new DrivingSession('standard',track);
    let low=Infinity,high=-Infinity,narrow=Infinity,wide=0,bank=0,up=0,down=0;
    for(let d=0;d<track.length;d+=1.5){
      const p=track.at(d);
      low=Math.min(low,p.z);high=Math.max(high,p.z);narrow=Math.min(narrow,p.edge*2);wide=Math.max(wide,p.edge*2);
      up=Math.max(up,p.slope);down=Math.min(down,p.slope);
      if(Math.abs(p.cross)>bank) {bank=Math.abs(p.cross);g.pose=p;}
      assert.equal(track.material(d,p.edge-.01),'asphalt');
      const k=track.kerbSpec(d,1);
      if(k) assert.ok(track.kerbHeight(d,p.edge+k.width*.5)>0);
    }
    console.log('Terrain',id,JSON.stringify({range:high-low,narrow,wide,bank,up,down}));
    assert.ok(Math.abs(high-low-range)<.025 && bank>.02);
    assert.ok(narrow>=lo-.001 && wide<=hi+.001 && wide>narrow+.4);
    const p=g.pose;
    g.state.heading=p.heading;
    assert.ok(Math.abs(track.at(p.d,2).z-track.at(p.d,-2).z-p.cross*4)<1e-5);
    assert.ok(Math.abs(Math.tan(g.sample().bank)+p.cross)<1e-5);
  }
});

test('相同法向速度撞击四种护墙，回弹、压缩量、损伤和反馈对应实际材质',()=>{
  const session=new DrivingSession('standard');
  const track=session.track;
  const impact=type=>{
    session.restart();
    const s=session.state;
    const step=track.length/Math.ceil(track.length/2);
    let d=step/2;
    while(d<track.length && [d-4,d,d+4].some(x=>contact(track,track.at(x),1).type!==type)) d+=step;
    assert.ok(d<track.length);
    // Put the front wing 8 cm into the actual face, with the car moving
    // perpendicular to it. Keep the world pose and track projection in sync.
    const mid=track.at(d),hit=contact(track,mid,1);
    const [a,b]=[d-step/2,d+step/2].map(x=>track.at(x,protection(track,x,1).width));
    const heading=mid.heading+hit.angle+Math.PI/2;
    const x=(a.x+b.x)/2-2.90*Math.cos(heading),y=(a.y+b.y)/2-2.90*Math.sin(heading);
    session.pose=track.project(x,y,d);
    Object.assign(s,{x,y,heading,u:8,v:0,speed:8});
    session.collide();
    assert.equal(session.hits,1);
    assert.equal(session.impact.type,type);
    assert.ok(session.invalid && s.damage.frontWing>0 && s.u<=0);
    session.feedback.step(s,session.pose,{},false,true,session.impact);
    assert.ok(session.feedback.current.includes(hit.spec.name));
    s.time+=1.65;
    session.feedback.step(s,session.pose,{},false,true,session.impact);
    assert.match(session.feedback.current,/贴墙受困/);
    const result={speed:s.speed,damage:s.damage.frontWing,stroke:session.impact.stroke};
    session.recover();
    assert.equal(session.impact,null);
    return result;
  };
  const hits=Object.keys(barriers).map(impact);
  console.log('Barrier comparison',JSON.stringify(hits));
  for(let i=1;i<hits.length;i++){
    assert.ok(hits[i].speed<hits[i-1].speed && hits[i].damage<hits[i-1].damage && hits[i].stroke>hits[i-1].stroke);
  }
});

test('同初速、同刹车，两次连续降挡的转速与后轴反拖对照',()=>{
  function run(shift,brake){
    const car=new FormulaCar({speed:200/3.6,assists:'manual'});
    car.state.gear=6;
    let torque=0;
    for(let i=0;i<240;i++) {
      const s=car.step({brake,downshift:shift && (i===10 || i===60)});
      torque+=s.engineBrakeTorque/240;
    }
    const {gear,speed,rpm}=car.state;
    return {gear,kmh:speed*3.6,rpm,torque};
  }
  const coast=run(false,0),down=run(true,0),pedal=run(true,.35);
  console.log('Downshift comparison',JSON.stringify({coast,down,pedal}));
  assert.equal(down.gear,4);
  assert.ok(down.torque>coast.torque && down.kmh<coast.kmh && down.rpm>coast.rpm);
  assert.ok(pedal.kmh<down.kmh-15);
  assert.equal(CAR.gearKph.length,8);
});

test('五级辅助与独立开关，六种 GZone 27 快捷调校的气动及制动设定生效',()=>{
  for(const mode of Object.keys(levels)) {
    const game=new DrivingSession(mode);
    const value=!game.car.assists.abs;
    game.setAid('abs',value);
    game.restart();
    assert.equal(game.car.assists.abs,value);
  }
  const drag=packages.map(sheet=>{
    const v=prepareCar(garage[0],baseline(sheet));
    const game=new DrivingSession('standard',venue('monza'),v);
    game.car.reset(55);
    return game.car.step().dragX;
  });
  assert.ok(drag[1]<drag[0] && drag[0]<drag[2]);
});

test('连续弯只显示当前进弯的距离牌，蒙扎 T3 的 200 米牌不穿插在 T1 前',()=>{
  for(const v of venues) {
    const track=venue(v.id);
    for(const t of track.turns) for(const n of [200,150,100,50]){
      const p=track.brakeBoard(t,n);
      if(p) assert.ok(Math.abs(track.gap(p.d)-n)<.01);
    }
    if(v.id==='monza') {
      assert.equal(track.brakeBoard(track.turns[2],200),null);
      assert.ok(track.brakeBoard(track.turns[0],50));
    }
  }
});

test('200 km/h 降挡转向对照，区分降挡、持续制动和逐步松刹车',()=>{
  function run(shift,release,abs=false){
    const car=new FormulaCar({speed:200/3.6,assists:'manual'});
    car.setAssists({abs});
    car.state.gear=6;
    let peakSlip=0,peakYaw=0,peakBeta=0,lockedTicks=0;
    for(let i=0;i<240;i++){
      const f=Math.min(1,Math.max(0,(i-72)/72));
      const s=car.step({brake:.35*(release?1-f:1),steer:f*.36,downshift:shift && (i===10||i===60)});
      if(i<72) continue;
      const rear=s.wheels.slice(2);
      peakSlip=Math.max(peakSlip,...rear.map(w=>-w.slip));
      peakBeta=Math.max(peakBeta,Math.abs(s.sideslip)*180/Math.PI);
      peakYaw=Math.max(peakYaw,Math.abs(s.yawRate));
      if(rear.some(w=>w.locked)) lockedTicks++;
    }
    const {gear,speed}=car.state;
    assert.equal(gear,shift?4:6);
    assert.ok(Number.isFinite(peakSlip+peakYaw+peakBeta+speed) && peakYaw>0);
    return {gear,kmh:speed*3.6,peakSlip,peakBeta,peakYaw,lockedTicks};
  }
  const result={hold:run(false,false),down:run(true,false),trail:run(true,true),abs:run(true,false,true)};
  console.log('Turn-in comparison',JSON.stringify(result));
  assert.ok(result.trail.kmh>result.down.kmh);
  assert.ok(result.abs.lockedTicks<=result.down.lockedTicks);
});

test('红牛环一号弯入门键盘提前约半秒松方向，出弯仍在白线内',()=>{
  const track=venue('spielberg'),game=new DrivingSession('beginner',track),t=track.turns[0];
  let released=false,used=false,peak=0;
  for(let i=0;i<20*240 && game.pose.d<500;i++){
    const d=game.pose.d;
    if(t.end-d<16) released=true;
    const turn=!released && t.start-d<.75*game.state.speed;
    game.step({axis:turn?t.side:0,throttle:1});
    if(released && game.exitHold && game.state.time<game.holdUntil)used=true;
    peak=Math.max(peak,Math.abs(game.pose.offset));
  }
  console.log('Spielberg early release',game.pose.d,peak,game.invalid);
  assert.ok(used && game.pose.d>=500 && !game.invalid && peak<6);
  game.restart();
  assert.equal(game.exitHold,null);
});

test('蒙扎连续减速弯 · 读屏后延迟换向，跟上第二弯并保持有效圈',()=>{
  const track=venue('monza');
  for(const lag of [0,.21,.43,.61,.88,1.14]){
    const game=new DrivingSession('beginner',track);
    const previous=[];
    let changed=null;
    while(game.pose.d<1010&&game.elapsed<33&&!game.invalid){
      const {d}=game.pose,turn=track.next(d),speed=game.state.speed;
      const linked=linkedTurn(track,turn,d,speed);
      if(linked&&changed==null)changed=turn.end-d;
      const hint=linked??turn;
      previous.push(track.gap(d,hint)<speed*1.38?hint.side:0);
      const axis=previous.length>lag*60?previous.shift():0;
      for(let j=0;j<4;j++)game.step({throttle:1,axis});
    }
    assert.ok(changed>9&&game.pose.d>=1010&&!game.invalid&&!game.hits,
      JSON.stringify({lag,changed,d:game.pose.d,hits:game.hits}));
  }
});

test('蒙扎换向 · 离开 D 到按下 A 之间丢帧，先松后按仍能通过连续弯',()=>{
  const track=venue('monza');
  for(const [reaction,coast] of [[.28,.04],[.52,.22],[.64,.36],[.76,.32]]){
    const game=new DrivingSession('beginner',track);
    let right=Infinity,left=Infinity;
    while(game.pose.d<1010&&game.elapsed<33&&!game.invalid){
      const {d}=game.pose,speed=game.state.speed,turn=track.next(d);
      if(track.gap(d,turn)<speed*1.38)right=Math.min(right,game.elapsed);
      if(linkedTurn(track,turn,d,speed)||turn.id===2)left=Math.min(left,game.elapsed);
      const axis=game.elapsed>=left+reaction+coast?1:game.elapsed>=left+reaction?0:game.elapsed>=right+reaction?-1:0;
      game.step({axis,throttle:1});
    }
    assert.ok(Number.isFinite(left)&&game.pose.d>=1010&&!game.invalid&&!game.hits,
      JSON.stringify({reaction,coast,d:game.pose.d,speed:game.state.speed,hits:game.hits}));
  }
});

test('提前显示提示后，正常、延迟和持续按键都能回正通过一号弯',()=>{
  for(const delay of [0,.7,1.25]) {
    const game=new DrivingSession('beginner',venue('spielberg'));
    const turn=game.track.turns[0],goal=turn.end+160;
    let start=Infinity, end=Infinity;
    for(let i=0;i<24*240 && game.pose.d<goal;i++){
      if(!Number.isFinite(start) && turn.start-game.pose.d<game.state.speed*1.38) start=game.elapsed+delay;
      if(!Number.isFinite(end) && game.pose.d>=turn.end) end=game.elapsed+delay;
      game.step({axis:game.elapsed>=start && game.elapsed<end?turn.side:0,throttle:1});
    }
    assert.ok(game.pose.d>=goal && !game.invalid,'T1 delay '+delay);
  }
});
