import assert from 'node:assert/strict';
import test from 'node:test';
import {venue} from '../src/venues.js';
import {protection} from '../src/barriers.js';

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

test('银石 · 黑白路肩的凸条随弯内走向，旧发车直道的坡度持续',()=>{
  const track=venue('silverstone');
  for(const i of [2,3,6,15,16]){
    const {apex,side}=track.turns[i],spec=track.kerbSpec(apex,side);
    assert.ok(spec.second>.02&&spec.paint,'raised strip T'+(i+1));
    assert.ok(!track.kerbSpec(apex,-side)?.second);
  }
  assert.ok(track.at(415).z>4.5&&track.at(3450).z>10);
  assert.ok(track.at(2850).slope>0);
  const d=track.turns[6].apex;
  assert.equal(track.material(d,-track.halfWidth(d)-3.1),'asphalt');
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
