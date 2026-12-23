import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cast,lightRibbon,sun,lightPoles,raceLight} from '../../../src/circuits/lighting.js';
import {venues,venue} from '../../../src/circuits/venues.js';
import {deckFrame} from '../../../src/circuits/overpass.js';
import {openPit} from '../../../src/circuits/pit-lane.js';
import {protection} from '../../../src/circuits/barriers.js';
import {calendar,hostCountry} from '../../../src/circuits/calendar.js';

test('分站照明与标识 · 灯柱在护墙外，不穿过维修区和分流线',()=>{
  assert.deepEqual(Object.keys(hostCountry),calendar);
  assert.equal(calendar.filter(id=>raceLight(id)==='night').length,5);
  assert.equal(raceLight('abudhabi'),'dusk');
  for(const id of calendar.filter(id=>raceLight(id)!=='day')){
    const track=venue(id);
    track.pitLane=true;
    const lights=lightPoles(track);
    assert.ok(lights.length>170);
    for(const {side,d,y,h,reach} of lights){
      assert.equal(openPit(track,d,side),null);
      if(track.anderson)assert.ok(d<=track.anderson[0]-7||d>=track.anderson[1]+7);
      for(const deck of track.decks??[]){
        const {x,y:centre,c,s}=deckFrame(track,deck);
        for(const offset of [y,y-reach-1.27]){
          const p=track.at(d,side*offset),dx=p.x-x,dy=p.y-centre;
          assert.ok(Math.abs(dx*c+dy*s)>deck.span*.5+.29||Math.abs(dy*c-dx*s)>deck.width*.5+.29,
            id+' lamp '+d+' intersects '+deck.d);
        }
      }
      assert.ok(y>protection(track,d,side).width+.45&&h>9&&reach>0);
    }
  }
});

test('赛道路面光照 · 起终点与分段接缝不会插值到错误的路段',()=>{
  for(const {length} of venues){
    const {uv,row,span,rows,stretch}=lightRibbon(length);
    for(let i=0;i<rows;i++){
      const d=span*i;
      for(const y of [-18,-4,0,5,24]){
        const a=row(d-1),b=row(d+1);
        const [x0,z0]=uv((d-1+length)%length,y,a);
        const [x1,z1]=uv((d+1)%length,y,a);
        const packed=new Uint16Array(4);
        assert.equal(uv((d-1+length)%length,y,a,packed,2),packed);
        assert.equal(packed[0]+packed[1],0);
        assert.ok(Math.abs(x0-packed[2]/65535)<=.50001/65535);
        assert.ok(Math.abs(z0-packed[3]/65535)<=.50001/65535);
        assert.equal(z0,z1);
        assert.ok(Math.abs((x1-x0)*stretch-2)<1e-7);
        const [x2,z2]=uv(d-1,y,b);
        assert.ok(Math.abs(x0-x2-span/stretch)<1e-7);
        assert.ok(x0<1 && x2>0 && z2>0 && z2<1 && Math.floor(z2*rows)===b);
      }
    }
  }
});

test('赛道路面光照 · 直接写入四角的纹理坐标，保持起终点和跨行接缝一致',()=>{
  const buffer=new Float32Array(12);
  for(const {length} of venues){
    const {row,uv,span,rows}=lightRibbon(length);
    for(let i=0;i<rows;i++){
      const d=span*i,strip=row(d-1);
      const points=[[d-1,6],[d-1,-6],[d+1,-6],[d+1,6]];
      buffer.fill(-1);
      for(const [j,[at,y]] of points.entries()){
        assert.equal(uv(at,y,strip,buffer,2+j*2),buffer);
      }
      const expected=points.flatMap(([at,y])=>uv(at,y,strip));
      assert.deepEqual(buffer,new Float32Array([-1,-1,...expected,-1,-1]));
    }
  }
});

test('赛道路面光照 · 转过同一弯道前后投影方向仍朝向同一个世界方位',()=>{
  for(const angle of [0,.23,Math.PI/2,-.48,-3.141]){
    const c=Math.cos(angle),s=Math.sin(angle);
    const [a,y]=cast({d:0,c,s},0,12);
    assert.ok(Math.abs(a*c-y*s+12*sun[0]/sun[1])<1e-9);
    assert.ok(Math.abs(a*s+y*c-12*sun[2]/sun[1])<1e-9);
  }
});
