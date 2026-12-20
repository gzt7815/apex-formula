import test from 'node:test';
import assert from 'node:assert/strict';
import {ringCount,spanCount,surfaceGrid} from '../src/mesh-grid.js';

test('car surfaces keep the two original triangles and both UV endpoints',()=>{
  const {index,position,uv,stride}=surfaceGrid(2,1,(x,y)=>[x,y,x+y]);
  assert.equal(stride,3);
  assert.ok(index instanceof Uint16Array);
  assert.deepEqual([...position],[0,0,0,.5,0,.5,1,0,1,0,1,1,.5,1,1.5,1,1,2]);
  assert.deepEqual([...uv],[0,0,.5,0,1,0,0,1,.5,1,1,1]);
  assert.deepEqual([...index],[0,1,3,1,4,3,1,2,4,2,5,4]);
});

test('surface indices widen before the WebGL primitive restart value',()=>{
  const point=(u,v)=>[u,0,v];
  const small=surfaceGrid(254,256,point).index;
  assert.ok(small instanceof Uint16Array);
  assert.equal(small.at(-2),65534);
  const large=surfaceGrid(255,255,point).index;
  assert.ok(large instanceof Uint32Array);
  assert.equal(large.at(-2),65535);
});

test('compact car uses fewer spans, retaining wheel shoulders and both sides of a closed foil',()=>{
  const normal={driving:true},fast={driving:true,compact:true};
  assert.equal(spanCount({},112),112);
  assert.equal(ringCount({},94,true),94);
  assert.equal(spanCount(normal,112),36);
  assert.equal(spanCount(fast,112),27);
  for(const opts of [normal,fast]){
    const wheel={...opts,tireProfile:true};
    assert.equal(spanCount(wheel,14),14);
    assert.equal(ringCount(wheel,96,true),opts.compact?48:64);
    for(const n of [7,8,15,32,40,78,94,112]){
      const count=ringCount(opts,n,true);
      assert.ok(!(count%2)&&count>=8);
      assert.ok(count<=ringCount(normal,n,true));
    }
  }
  assert.equal(spanCount(fast,3),3);
});
