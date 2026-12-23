import test from 'node:test';
import assert from 'node:assert/strict';
import {courseBlocks,visibleRange} from '../../../src/circuits/course-range.js';

const plane=(x,y,z,constant)=>({normal:{x,y,z},constant});
const between=(a,b)=>[plane(1,0,0,-a),plane(-1,0,0,b)];
function road(n,x=i=>i){
  const p=new Float32Array(12*n);
  for(let i=0;i<n;i++){
    const d=x(i);
    p.set([d,0,-1,d,0,1,d+1,.5,1,d+1,.5,-1],i*12);
  }
  return courseBlocks(p);
}

test('camera changes recalculate both ends, including partial and empty blocks',()=>{
  const blocks=road(137),range={};
  for(const [planes,start,quads] of [[between(34,93),32,64],[between(135,145),128,9],
    [between(-10,-2),0,0],[between(3,6),0,32],[between(-1,200),0,137]]){
    visibleRange(blocks,planes,range);
    assert.deepEqual(range,{start:start*6,count:quads*6});
  }
});

test('retain crossing triangles, clipped corners and a hidden bend between two visible stretches',()=>{
  const blocks=road(96,i=>i>=32&&i<64?400:i),range={};
  visibleRange(blocks,between(0,95),range);
  assert.deepEqual(range,{start:0,count:96*6});
  visibleRange(blocks,[plane(1,1,1,-97.5)],range);
  assert.deepEqual(range,{start:32*6,count:64*6});
  visibleRange(blocks,[plane(0,-1,0,-.01)],range);
  assert.equal(range.count,96*6);
  visibleRange(blocks,[plane(0,0,-1,-1.5)],range);
  assert.equal(range.count,0);
  visibleRange(road(1),between(.49,.51),range);
  assert.deepEqual(range,{start:0,count:6});
});

test('a moving six-plane camera never drops a quad with a visible point',()=>{
  const blocks=road(1027);
  for(let x=-20;x<=1040;x+=3){
    const planes=[...between(x-.4,x+8.25),plane(0,1,0,1),plane(0,-1,0,2),
      plane(0,0,1,.7),plane(0,0,-1,.7)];
    const range={};
    visibleRange(blocks,planes,range);
    assert.ok(range.start>=0&&range.start+range.count<=1027*6);
    for(let i=Math.max(0,x-1);i<=Math.min(1026,x+8);i++){
      assert.ok(6*i>=range.start&&6*(i+1)<=range.start+range.count);
    }
  }
});
