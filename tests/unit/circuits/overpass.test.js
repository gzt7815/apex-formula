import test from 'node:test';
import assert from 'node:assert/strict';
import {venue} from '../../../src/circuits/venues.js';
import {andersonFrame,deckFrame,deckPiers} from '../../../src/circuits/overpass.js';
import {protection} from '../../../src/circuits/barriers.js';

for(const id of ['miami','montreal','singapore','vegas'])test('跨线桥与护墙净距 · '+id,()=>{
  const track=venue(id);
  track.pitLane=true;
  assert.equal(track.decks.length,({miami:3,montreal:5,singapore:12,vegas:9})[id]);
  for(const deck of track.decks){
    const {x,y,z,c,s}=deckFrame(track,deck),piers=deckPiers(track,deck);
    let clearance=Infinity;
    for(const u of piers){
      for(let v=-deck.width/2;v<=deck.width/2;v+=.25){
        const q=track.project(x+u*c-v*s,y+u*s+v*c);
        clearance=Math.min(clearance,Math.abs(q.offset)-protection(track,q.d,Math.sign(q.offset)).width);
      }
    }
    console.log('OVERPASS',id,deck.d,piers,clearance);
    assert.ok(piers.length&&clearance>1.26);
    for(let d=deck.d-16;d<=deck.d+16;d+=.5)
      for(const side of [-1,1])assert.ok(z+deck.height-track.at(d,side*track.halfWidth(d)).z>4.5);
  }
  if(id==='miami'){
    const [a,b,c]=track.decks;
    assert.ok(a.d>track.turns[13].apex&&b.d<track.turns[15].apex&&c.d>track.turns[15].apex);
    assert.ok(track.at(a.d).z>track.at(c.d).z+1.9);
    assert.ok(track.at(track.turns[13].apex-25).slope>.028);
  }else if(id==='singapore'){
    const [a,b]=track.anderson;
    assert.ok(b-a>66&&b-a<74);
    const {centre:p,left,right}=andersonFrame(track);
    for(const y of [left-.81,right+.81])for(let x=-35;x<=35;x+=.25){
      const q=track.project(p.x+p.c*x-p.s*y,p.y+p.s*x+p.c*y);
      assert.ok(Math.abs(q.offset)>protection(track,q.d,Math.sign(y)).width+.05,
        'Anderson stonework at '+q.d+' offset '+q.offset);
    }
    assert.ok(a>track.turns[11].apex&&b<track.turns[12].apex);
    for(let d=a+3;d<b-3;d+=.5){
      for(const side of [-1,1]){
        const clear=protection(track,d,side).width;
        assert.ok(clear>4.7&&clear<4.9,'bridge at '+d+' wall '+clear);
        assert.equal(track.kerbSpec(d,side),null);
      }
    }
  }else if(id==='vegas'){
    assert.ok(track.decks[1].d<track.turns[11].apex&&track.decks[2].d>track.turns[11].apex);
    assert.ok(track.decks[5].d<track.turns[13].apex&&track.decks[6].d>track.turns[14].apex);
    assert.ok(track.turns[13].radius<18&&track.turns[14].radius<48);
  }else{
    const exit=track.fromSurvey(4181),wall=protection(track,exit,-1);
    assert.ok(wall.width-track.halfWidth(exit)<2.1);
    assert.equal(track.material(exit,-track.halfWidth(exit)-1.7),'asphalt');
    assert.ok(track.decks[2].d<track.turns[7].apex);
  }
});
