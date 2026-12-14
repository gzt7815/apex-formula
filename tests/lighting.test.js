import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cast,lightRibbon,sun} from '../src/lighting.js';
import {venues} from '../src/venues.js';

test('赛道路面光照 · 起终点与分段接缝不会插值到错误的路段',()=>{
  for(const {length} of venues){
    const {uv,row,span,rows,stretch}=lightRibbon(length);
    for(let i=0;i<rows;i++){
      const d=span*i;
      for(const y of [-18,-4,0,5,24]){
        const a=row(d-1),b=row(d+1);
        const [x0,z0]=uv((d-1+length)%length,y,a);
        const [x1,z1]=uv((d+1)%length,y,a);
        assert.equal(z0,z1);
        assert.ok(Math.abs((x1-x0)*stretch-2)<1e-7);
        const [x2,z2]=uv(d-1,y,b);
        assert.ok(Math.abs(x0-x2-span/stretch)<1e-7);
        assert.ok(x0<1 && x2>0 && z2>0 && z2<1 && Math.floor(z2*rows)===b);
      }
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
