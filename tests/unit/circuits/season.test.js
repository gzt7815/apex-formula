import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rounds,venue} from '../../../src/circuits/venues.js';
import {garage} from '../../../src/cars/garage.js';
import {RaceSession} from '../../../src/race/race.js';
import {activeLane} from '../../../src/circuits/pit-lane.js';
import {displayPose} from '../../../src/graphics/chase.js';
import {careerState,classify} from '../../../src/race/career.js';
import {qualify,validName,formatLap} from '../../../src/timing.js';

test('24 站赛季按完赛名次计分，退赛不计，同一站只取最佳名次',()=>{
  const fixture=position=>{
    const ids=['bot0','bot1','bot2'];ids.splice(position-1,0,'player');
    return {classified:true,phase:'finished',order:ids.map(id=>({id}))};
  };
  let state=careerState();
  assert.equal(state.next,'bahrain');
  assert.equal(classify(state,'bahrain',{...fixture(1),retired:true}),state);
  assert.equal(classify(state,'unknown',fixture(1)),state);
  state=classify(state,'bahrain',fixture(2));
  assert.equal(state.points,18);
  assert.equal(state.next,'jeddah');
  assert.equal(classify(state,'bahrain',fixture(3)),state);
  for(const round of rounds)state=classify(state,round.id,fixture(1));
  assert.equal(state.position,1);assert.equal(state.completed,24);
  assert.equal(state.wins,24);assert.equal(state.points,600);assert.equal(state.next,undefined);
  assert.deepEqual(careerState(JSON.parse(JSON.stringify(state.events))),state);
});

test('排位冲线显示个人纪录用胎，重启后迟到的回执不覆盖新圈提示',async()=>{
  const game={lap:1,track:{length:3600},started:true,distance:0,lapStart:0,state:{compound:'hard'}};
  const messages=[];
  let completed;
  const update=qualify(game,'测试车手',m=>messages.push(m),{
    start:async()=>1,
    finish:()=>new Promise(resolve=>{completed=resolve;})
  });
  async function run(){
    update();
    for(let i=1;i<=11;i++){
      game.distance=(game.lap-1)*3600+300*i+1;game.elapsed=game.lapStart+6*i;update();
    }
    game.distance=game.lap*3600;game.lap++;game.lapStart+=72;game.last={valid:true,time:72};update();
    await new Promise(resolve=>setImmediate(resolve));
  }
  await run();
  completed({improved:false,best:66300,compound:'soft'});
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(messages.at(-1),/个人最佳 1:06\.300 · 软胎/);
  await run();
  game.started=false;game.lap=1;update();
  messages.length=0;
  completed({improved:true,best:72000,compound:'hard'});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(messages,[]);
});

test('单人排位沿物理时钟采集 12 段，有效圈上传，复位和重开不污染成绩',async()=>{
  assert.equal(formatLap(61520),'1:01.520');
  for(const name of ['壹号车手','Driver 4','小明-7'])assert.ok(validName(name));
  for(const name of ['','...','<b>X','x'.repeat(17)])assert.ok(!validName(name));
  const g=new RaceSession('beginner',venue('monaco'),garage[0],{solo:true});
  const sent=[],messages=[];
  let ticket=0;
  const update=qualify(g,'测试车手',m=>messages.push(m),{
    start:async()=>++ticket,
    finish:async(token,name,times,compound)=>{sent.push({token,name,times,compound});return {improved:true,best:times.at(-1)};}
  });
  assert.ok(!g.race&&!g.paddock.cars.length);
  assert.equal(g.paddock.reference,undefined,'No opponent pace curve in a solo stint');
  assert.equal(g.paddock.player.stamps,undefined,'No classification buffers in a solo stint');
  for(let frame=0;frame<60*220&&!g.last;frame++){
    const turn=g.track.next(g.pose.d),axis=g.track.gap(g.pose.d,turn)<g.state.speed*.65?turn.side:0;
    for(let i=0;i<4;i++)g.step({axis,throttle:1});
    update();
  }
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(g.last?.valid,JSON.stringify({d:g.distance,lap:g.last,invalid:g.invalid}));
  assert.equal(sent.length,1);
  assert.equal(sent[0].token,1);
  assert.equal(sent[0].name,'测试车手');
  assert.equal(sent[0].compound,'medium');
  assert.equal(sent[0].times.length,12);
  assert.ok(sent[0].times.every((v,i,t)=>v>(t[i-1]??0)));
  assert.equal(sent[0].times.at(-1),Math.round(g.last.time*1000));
  assert.match(messages.at(-1),/已上榜.*中胎/);
  g.recover();assert.ok(g.invalid);
  g.restart();update();assert.equal(g.lap,1);
  g.step({throttle:1});update();
  assert.equal(ticket,3);assert.equal(sent.length,1);
});

test('全赛历都能主动驶入维修通道，不预约也能完成换胎与并线',()=>{
  assert.equal(new Set(rounds.map(t=>t.id)).size,24);
  for(const [index,v] of rounds.entries()){
    assert.equal(v.round,index+1);
    const track=venue(v.id),g=new RaceSession('beginner',track,garage[0],{solo:true});
    const {split,limit,side,exit}=activeLane(track);
    const d=track.length+split+.51*(limit-split);
    const q=track.at(d,side*(track.halfWidth(d)+.81));
    g.started=true;g.distance=d;g.pose=q;
    Object.assign(g.state,{x:q.x,y:q.y,heading:q.heading,speed:17,u:17});
    g.paddock.syncPlayer(g,0);
    const p=g.paddock.player;
    assert.equal(p.requested,0);
    const next=p.next;
    g.step({throttle:.5});
    assert.ok(g.guided,v.id);
    let tunnel=false,aligned=false,stationary=0;
    for(let tick=0;tick<240*135&&g.guided;tick++){
      g.step({throttle:.5});
      const stop=g.guided;
      if(stop&&!stop.departed&&Math.abs(stop.x-stop.box)<.95){
        assert.ok(g.state.steerAngle===0&&g.state.wheels.every(w=>w.steer===0),
          v.id+' steering not straight at the jack');
        if(stop.inBox)stationary++;
        else if(stop.speed>1)aligned=true;
      }
      if(v.id==='abudhabi'&&g.guided?.pose.depth>6&&Math.abs(g.pose.offset)<.5){
        const frame=displayPose(g,.003);
        assert.ok(track.at(g.pose.d).z-frame.pose.z>6);
        assert.equal(frame.pose.z,g.guided.pose.z);
        tunnel=true;
      }
    }
    assert.ok(aligned&&stationary>=645,v.id+' final roll and stationary service');
    assert.equal(tunnel,v.id==='abudhabi');
    const info=JSON.stringify({id:v.id,lap:g.lap,d:g.distance,pit:!!g.guided,stops:p.stops,hits:g.hits});
    assert.ok(!g.guided&&p.stops===1&&g.state.compound===next&&g.lap===2&&!g.hits,info);
    assert.ok(Math.abs(g.distance-track.length-exit)<2&&g.invalid&&!g.last?.valid,info);
    assert.ok(Math.abs(g.pose.offset)<track.halfWidth(g.distance),info);
    console.log('Drive-in',info);
  }
});
