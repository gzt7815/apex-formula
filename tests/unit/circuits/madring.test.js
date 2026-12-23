import test from 'node:test';
import assert from 'node:assert/strict';
import {venue} from '../../../src/circuits/venues.js';
import {RaceSession} from '../../../src/race/race.js';
import {garage} from '../../../src/cars/garage.js';
import {DT} from '../../../src/physics/spec.js';
import {contact} from '../../../src/circuits/barriers.js';
import {angle} from '../../../src/circuits/circuit.js';

test('马德里 · 车载圈的五号弯双折、两处公路下穿、七号弯坡顶和会展区',()=>{
  const t=venue('madrid'),at=t.fromSurvey;
  const game=new RaceSession('beginner',t,garage[0],{solo:true});
  game.setLesson('follow');
  const [first,second]=t.crossings;
  assert.ok(first[0]>t.turns[4].apex&&first[1]<t.turns[6].apex);
  assert.ok(second[0]>t.turns[16].apex&&second[1]<t.turns[17].apex);
  for(const [a,b] of t.crossings){
    assert.ok(b-a>80&&b-a<155);
    for(let d=a;d<b;d+=2)for(const side of [-1,1]){
      const w=contact(t,t.at(d),side).width;
      assert.ok(w>t.halfWidth(d)+1.84&&w<10.3,'M-11 width at '+d+' '+w);
    }
  }
  const crest=t.at(t.turns[6].apex),rise=crest.z-t.at(first[1]).z;
  console.log('MADRING decks',t.crossings,'crest',crest.d,crest.z,'rise',rise);
  assert.ok(rise>9&&rise<12);
  assert.ok(t.at(at(1600)).slope>.065&&t.at(at(1600)).slope<.095);
  for(let d=at(4030);d<t.length;d+=7)assert.ok(Math.abs(t.at(d).z)<.6);
  const island=at(2130),inside=contact(t,t.at(island),1).width-t.halfWidth(island);
  const outside=contact(t,t.at(island),-1).width-t.halfWidth(island);
  assert.ok(inside>6&&inside<7&&outside>2.1&&outside<2.95,'T11 island '+inside+' / '+outside);
  for(let d=at(2050);d<at(2190);d++){
    const limit=contact(t,t.at(d),1).width;
    for(let y=t.halfWidth(d)+.05;y<limit;y+=.2)
      assert.ok(['kerb','asphalt'].includes(t.material(d,y)),'T11 paved island '+d+' / '+y);
  }
  for(let d=at(2250);d<at(2780);d+=2){
    assert.ok(Math.abs(t.halfWidth(d)-6)<.1);
    for(const side of [-1,1]){
      const margin=contact(t,t.at(d),side).width-t.halfWidth(d);
      const limit=t.halfWidth(d)+margin;
      assert.ok(margin>1.84&&margin<5.95,'verge at '+d+' '+margin);
      for(let x=t.halfWidth(d)+.05;x<limit;x+=.25)
        assert.ok(['asphalt','kerb'].includes(t.material(d,side*x)),'turf before the wall at '+d);
    }
  }
  const data=t.turns.map(()=>({low:Infinity,peak:0,d:0}));
  const base=t.at(at(1280)).heading,profile=[];
  for(let i=0;i<140/DT&&game.distance<t.length;i++){
    game.step({axis:0,throttle:1});
    const d=game.distance,v=game.state.speed*3.6;
    if(d>at(1260)&&d<at(1410)&&(!profile.length||d-profile.at(-1)[0]>6))
      profile.push([Math.round(d),Math.round(v),Math.round(angle(game.state.heading-base)*180/Math.PI)]);
    for(const [j,a] of t.turns.entries())if(d>a.start&&d<a.end){
      if(v<data[j].low){data[j].low=v;data[j].d=d;}
      data[j].peak=Math.max(v,data[j].peak);
    }
  }
  console.log('MADRING drive',JSON.stringify(data.map(({d,low,peak})=>[Math.round(d),Math.round(low),Math.round(peak)])));
  console.log('MADRING T5',JSON.stringify(profile));
  assert.ok(data[4].low<170&&data[4].low>80,'brake before T5 and T5A');
  const h=profile.map(r=>r[2]);
  assert.ok(Math.max(...h)-Math.min(...h)>29,'change direction through the chicane');
  assert.ok(data[11].peak>225,'build speed through La Monumental');
  assert.deepEqual(game.lapData.resets,[]);
  assert.equal(game.hits,0);
  assert.ok(game.distance>=t.length);
});
