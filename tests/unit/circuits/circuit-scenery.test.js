import assert from 'node:assert/strict';
import test from 'node:test';
import {angle} from '../../../src/circuits/circuit.js';
import {venue} from '../../../src/circuits/venues.js';
import {protection} from '../../../src/circuits/barriers.js';

test('斯帕 · 旧维修区贴右墙，陡坡穿过谷底，Pouhon 下坡延续至左弯',()=>{
  const track=venue('spa');
  for(const d of [636,722,820,892]){
    const w=protection(track,d,-1).width-track.halfWidth(d);
    assert.ok(w>=2.05&&w<3,'endurance lane '+d+' margin '+w);
  }
  assert.ok(track.at(1040).z< -24);
  assert.ok(track.at(1170).slope>.13);
  assert.ok(track.at(1380).z>2&&track.at(1380).z<6);
  for(const d of [3250,3440,3730,3880]){
    assert.ok(track.at(d).slope<-.05);
  }
  assert.ok(track.at(4020).z< -27);
  assert.ok(track.at(5120).z< -47);
  const bus=track.turns[17],y=track.halfWidth(bus.apex);
  assert.equal(track.material(bus.apex,-y-2.7),'asphalt');
});

test('银石 · 红白路肩的凸条随弯内走向，旧发车直道的坡度持续',()=>{
  const track=venue('silverstone');
  for(const i of [2,3,6,15,16]){
    const {apex,side}=track.turns[i],spec=track.kerbSpec(apex,side);
    assert.ok(spec.second>.02&&spec.paint,'raised strip T'+(i+1));
    assert.ok(!track.kerbSpec(apex,-side)?.second);
  }
  assert.ok(track.at(415).z>4.5&&track.at(3450).z>10);
  assert.ok(track.at(2850).slope>0);
  for(const d of [3120,3175,5690,5725])
    assert.equal(track.material(d,track.halfWidth(d)+3.38),'asphalt','outside exit at '+d);
  const d=track.turns[6].apex;
  assert.equal(track.material(d,-track.halfWidth(d)-3.1),'asphalt');
});

test('铃鹿 · 德格纳外侧彩带后直接接砂石',()=>{
  const track=venue('suzuka');
  for(const turn of track.turns.slice(7,9)){
    const d=turn.apex,edge=track.halfWidth(d),spec=track.kerbSpec(d,1);
    assert.ok(spec);
    assert.equal(track.material(d,edge+.15),'kerb');
    assert.equal(track.material(d,edge+spec.width+.45),'asphalt');
    assert.equal(track.material(d,edge+spec.width+.84),'gravel');
  }
});

test('红牛环 · T9/10 白线、路肩、2.5 m 砂石带及三色铺装依次相接',()=>{
  const track=venue('spielberg');
  for(const t of track.turns.slice(8)){
    for(const d of [t.apex+3,t.end-2]){
      const edge=track.halfWidth(d),width=track.kerbSpec(d,1).width;
      assert.ok(track.runoff(d,1).flag);
      assert.ok(!track.runoff(d,-1).flag);
      assert.equal(track.material(d,edge+.32),'kerb');
      assert.equal(track.material(d,edge+width+2.48),'gravel');
      assert.equal(track.material(d,edge+width+2.92),'asphalt');
    }
  }
});

test('巴库 · 城堡段控制线和实际两侧碰撞墙一同收窄，坡顶有短回落',()=>{
  const track=venue('baku');
  const [a,b]=track.castle;
  for(let d=a+25;d<a+43;d+=.5){
    const left=protection(track,d,1).width,right=protection(track,d,-1).width;
    assert.ok(Math.abs(left+right-7.6)<.035,'walls '+d+' '+(left+right));
    for(const side of [-1,1])assert.equal(track.kerbSpec(d,side),null);
  }
  assert.ok(track.at(b+24).z>track.at(a).z+6);
  assert.ok(track.at(b+24).z>track.at(b+78).z+1);
  for(let d=a-100;d<b+112;d+=.5)for(const side of [-1,1]){
    const spec=track.kerbSpec(d,side);
    const verge=protection(track,d,side).width-track.halfWidth(d);
    assert.ok(verge>=(spec?.width??0)-.01,'kerb in wall at '+d+' verge '+verge);
  }
});

test('蒙扎 · 双减速弯内橙色凸条，出弯外沿紧接砂石，旧环下穿后爬升',()=>{
  const t=venue('monza');
  for(const i of [0,1,3,4]){
    const {apex,side}=t.turns[i],edge=t.halfWidth(apex);
    assert.equal(t.kerbSpec(apex,side).paint,'#ec7020');
    assert.equal(t.material(apex,side*(edge+3.7)),'asphalt');
    if(i===1||i===4){
      const d=apex+12;
      assert.equal(t.material(d,-side*(t.halfWidth(d)+1.36)),'gravel');
    }
  }
  const z=s=>t.at(s+t.surveyShift).z;
  assert.ok(z(2950)>z(3290)+4.4&&z(3600)>z(3290)+2.6&&z(3290)>z(4900)+3);
});

test('亨格罗林 · 谷底在三号弯之后，六号弯右内侧为铺装',()=>{
  const t=venue('hungary'),d=t.turns[5].apex;
  assert.equal(t.material(d,-t.halfWidth(d)-3.3),'asphalt');
  assert.ok(t.at(t.fromSurvey(1185)).z< -34);
  assert.ok(t.at(t.turns[3].apex).z>t.at(t.fromSurvey(1185)).z+10);
});

test('奥斯汀 · 一号弯宽顶和反坡，连续弯内黄色凸条',()=>{
  const t=venue('austin'),at=d=>t.at(t.fromSurvey(d));
  assert.ok(at(215).slope>.10&&at(430).slope<-.08);
  assert.ok(t.halfWidth(t.fromSurvey(330))>9.3&&at(349).z-at(50).z>24);
  for(const i of [0,2,3,4,5,11,19]){
    const {apex,side}=t.turns[i];
    assert.equal(t.kerbSpec(apex,side).paint,'#f4ca26');
  }
});

test('墨西哥城 · 球场入口变窄，进出弯保留硬地',()=>{
  const t=venue('mexico');
  assert.ok(t.halfWidth(t.fromSurvey(1100))>t.halfWidth(t.fromSurvey(3770))+1.4);
  for(const s of [3670,3782,3840,3950,4050]){
    const d=t.fromSurvey(s);
    for(const side of [-1,1]){
      assert.equal(t.material(d,side*(t.halfWidth(d)+1.83)),'asphalt');
      assert.ok(protection(t,d,side).width>t.halfWidth(d)+1.86);
    }
  }
});

test('英特拉格斯 · 塞纳 S 下坡，Junção 起持续爬升',()=>{
  const t=venue('interlagos'),at=d=>t.at(t.fromSurvey(d));
  assert.ok(at(420).slope<-.11&&at(350).z-at(621).z>16);
  assert.ok(at(3660).z-at(3267).z>26);
  for(let d=3360;d<3580;d+=10)assert.ok(at(d).slope>.046);
});

test('波尔蒂芒 · 八号弯后俯冲、九号弯谷底及十号弯前的盲坡',()=>{
  const t=venue('portimao'),at=s=>t.at(t.fromSurvey(s));
  assert.ok(at(2206).z>at(2398).z+12&&at(2660).z>at(2398).z+12);
  assert.ok(at(2306).slope<-.08&&at(2560).slope>.07);
  const {apex,side}=t.turns[10];
  assert.equal(t.kerbSpec(apex,side).paint,'#eebd23');
});

test('伊斯坦布尔 · 八号弯保留四次左转和两处较平缓的衔接',()=>{
  const t=venue('istanbul'),at=d=>t.at(t.fromSurvey(d)).k;
  const impulses=[2305,2404,2504,2689].map(s=>Math.max(...[-18,-9,0,9,18].map(k=>at(k+s))));
  assert.ok(impulses.every(k=>k>.006),JSON.stringify(impulses));
  assert.ok(at(2358)<.005&&at(2450)<.005);
});

test('卢赛尔 · 分侧核对 12 处外侧砂带，14 号弯提前，其他出口保留铺装',()=>{
  const t=venue('lusail');
  for(const bend of t.turns){
    const d=bend.apex+2,side=-bend.side,edge=t.halfWidth(d);
    const narrow=[1,2,3,4,5,6,10,12,13,14,15,16].includes(bend.id);
    assert.equal(t.gravelStrip(d,side),narrow?2:0);
    assert.equal(t.material(d,side*(edge+1.85)),narrow?'gravel':'asphalt',bend.label);
    assert.equal(t.material(d,side*(edge+3.65)),'asphalt',bend.label);
    assert.equal(t.gravelStrip(d,-side),0,bend.label);
  }
  assert.equal(t.gravelStrip(t.turns[13].apex-27,1),2);
});

test('亚斯码头 · 过 2 号弯持续爬升、3 号弯后下坡、酒店区硬路肩',()=>{
  const t=venue('abudhabi'),at=s=>t.at(t.fromSurvey(s));
  assert.ok(at(735).z>10.5&&at(530).slope>.03&&at(900).slope<-.026);
  const {apex,side}=t.turns[6];
  assert.equal(t.kerbSpec(apex,side).paint,'#fb711b');
  for(let d=4300;d<4620;d+=8)for(const sign of [-1,1])
    assert.equal(t.material(d,sign*(t.halfWidth(d)+2.05)),'asphalt');
});

test('墨尔本 · T6 右侧加宽，T9 和 T10 仍是两个独立的高速弯',()=>{
  const track=venue('melbourne'),at=d=>track.at(track.fromSurvey(d));
  assert.ok(Math.abs(2*at(1860).edge-21)<.05);
  assert.ok(Math.abs(at(1778).edge-6.75)<.02&&Math.abs(at(1942).edge-6.75)<.02);
  const [left,right]=track.turns.slice(8,10);
  assert.ok(left.side>0&&right.side<0&&left.apex+70<right.apex);
  assert.ok(angle(at(3345).heading-at(3210).heading)>.58);
  assert.ok(angle(at(3355).heading-at(3490).heading)>.58);
  assert.ok(Math.abs(at(3362).k)<.004);
});

test('巴库 · T15 下坡左弯短促，出弯后才是最陡的下坡',()=>{
  const track=venue('baku'),at=d=>track.at(track.fromSurvey(d));
  const bend=track.turns[14];
  assert.ok(bend.radius<22&&bend.side===1,'T15 radius '+bend.radius);
  assert.ok(angle(at(3655).heading-at(3604).heading)>.87);
  assert.ok(at(3610).slope<-.015&&at(3694).slope<-.07);
});
