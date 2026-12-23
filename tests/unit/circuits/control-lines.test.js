import test from 'node:test';
import assert from 'node:assert/strict';
import {venue,rounds} from '../../../src/circuits/venues.js';
import {gridSlot,starterPosition,activeLane} from '../../../src/circuits/pit-lane.js';
import {protection} from '../../../src/circuits/barriers.js';
import {DrivingSession} from '../../../src/driving/session.js';
import {lessonZones} from '../../../src/driving/instructor.js';
import {RaceSession} from '../../../src/race/race.js';
import {garage} from '../../../src/cars/garage.js';
import {FormulaCar} from '../../../src/physics/vehicle.js';

const gates={
  melbourne:[1753,3166],suzuka:[2184,4710],shanghai:[1430,2999],miami:[1866,3596],
  montreal:[1092,2488],silverstone:[1823,4287],spielberg:[1215,1215+1697],spa:[2254,5074],
  hungary:[1736,3278],monza:[1909,3732],madrid:[1839,3888],baku:[2033,4058],
  singapore:[1639,3421],mexico:[1914,3408],interlagos:[1236,3179],
  vegas:[1693,3428],lusail:[2073,3667],abudhabi:[1203,3552]
};
const beforeBraking={austin:230,hungary:476,monza:476,madrid:200,baku:111,abudhabi:194};
for(const {id} of rounds)test('控制线 · '+id+' 发车、首弯、分段和复盘',()=>{
  const t=venue(id),pole=gridSlot(t,0),first=t.turns[0];
  const g=new DrivingSession('beginner',t);
  const [a,b]=t.sectors.slice(1);
  console.log('CONTROL',id,JSON.stringify({pole:pole.distance,toT1:first.apex-pole.distance,
    gantry:starterPosition(t),T1:first.start,s1:a,s2:b,turns:t.turns.map(x=>Math.round(x.apex))}));
  assert.ok(first.start>starterPosition(t)&&first.apex-pole.distance>(beforeBraking[id]??0));
  assert.ok(t.turns.at(-1).end<t.length);
  assert.ok(0<a&&a<b&&b<t.length);
  if(gates[id])assert.deepEqual([a,b],gates[id]);
  assert.deepEqual(g.lapData.gates,[a,b,t.length]);
  assert.deepEqual([a-.01,a,b-.01,b].map(d=>t.sector(d)),[1,2,2,3]);
  if(id==='bahrain'||id==='jeddah'){
    // Timing gates from the 2025 event maps, compared with the passage
    // of the pole car. Allow for the different line through the turns.
    const [p,q]=id==='bahrain'?[1794,4003]:[2113,4176];
    assert.ok(Math.abs(a-p)<36&&Math.abs(b-q)<39,JSON.stringify({a,b,p,q}));
    const bend=t.turns[id==='bahrain'?9:21];
    assert.ok(bend.side===1&&Math.abs(bend.apex-(id==='bahrain'?2702:4269))<32);
    if(id==='bahrain')assert.ok(t.at(bend.apex-52).slope<-.02&&t.turns.at(-1).side===-1);
    else assert.deepEqual(t.turns.slice(21,24).map(u=>u.side),[1,-1,-1]);
  }
  if(id==='monaco'){
    assert.ok(pole.offset<0);assert.deepEqual(t.turns.slice(-2).map(x=>x.name),['La Rascasse','Antony Noghès']);
  }
  if(id==='montreal')assert.ok(pole.offset>0);
  // The diagram's turn numbers and cumulative sector distances are
  // independent checks on control-line registration (smoothed GPS route).
  const landmarks={
    melbourne:[[6,120],[9,140]],suzuka:[[8,110],[15,270]],shanghai:[[6,150],[11,145]],
    miami:[[8,-110],[16,-70]],montreal:[[6,150],[10,190]],silverstone:[[6,110,80],[14,-50]],
    spielberg:[[3,170],[7,60]],spa:[[5,150],[15,50,80]],hungary:[[4,85],[11,-100]],
    monza:[[4,230],[8,210]],madrid:[[7,85],[16,40]],baku:[[5,45],[16,55]],
    singapore:[[7,150],[14,140]],austin:[[7,65],[13,65,1]],mexico:[[4,135],[12,240]],
    interlagos:[[4,170],[12,85]],vegas:[[5,-90],[12,-170]],lusail:[[6,80],[12,80]],
    abudhabi:[[5,205],[9,100]]
  };
  landmarks[id]?.forEach(([turn,before,tolerance=45],i)=>{
    const bend=t.turns.find(c=>parseInt(c.label,10)===turn);
    const distance=bend.apex-t.sectors[i+1];
    assert.ok(distance*before>0&&Math.abs(distance-before)<tolerance,id+' gate relative to T'+turn+' by '+distance);
  });
  if(id==='austin'){
    assert.equal(a,1658);
    assert.ok(t.turns[11].end<b&&b<t.turns[12].start);
    assert.equal(activeLane(t).start,296);
    const race=new RaceSession('beginner',t,garage[0],{distance:3,size:8,grid:'front'});
    const brake=lessonZones(race)[0];
    console.log('AUSTIN P1 approach',JSON.stringify({grid:race.distance,brake:brake.start,
      beforeBrake:brake.start-race.distance,apex:first.apex}));
    assert.ok(brake.start>race.distance+120&&brake.start<first.apex);
    assert.ok(brake.start>lessonZones(g)[0].start+45);
    assert.ok(t.gap(pole.distance)>200&&Math.abs(t.at(pole.distance).k)<.001);
  }
});

test('巴库 · 沿两条相向直道向中间发射横向射线，铺装、护栏和看台留有净距',()=>{
  const t=venue('baku'),s=t.surveyShift;
  let closest=Infinity,minimum=Infinity;
  for(const [a,b,c,e] of [[2050,2360,4490,5020],[4615,4900,1940,2470]]){
    let hits=0;
    for(let d=s+a;d<s+b;d+=1){
      const p=t.at(d),rail=protection(t,d,1).width;
      let prior;
      for(let j=s+c;j<s+e;j++){
        const q=t.at(j),x=q.x-p.x,y=q.y-p.y;
        const along=x*p.c+y*p.s,across=y*p.c-x*p.s;
        if(prior>=0&&along<0&&across>0&&q.c*p.c+q.s*p.s<-.8){
          const opposite=protection(t,j,1).width;
          closest=Math.min(closest,across);
          const free=across-rail-opposite;
          minimum=Math.min(minimum,free);hits++;
          assert.ok(rail>p.edge+1&&opposite>q.edge+1&&free>1,'median at '+d+' vs '+j+' clearance '+free);
          if(a===2050&&d>=s+2076&&d<=s+2316)assert.ok(across-opposite>15.25,'stand '+d);
          break;
        }
        prior=along;
      }
    }
    assert.ok(hits>230,'cross sections '+hits);
  }
  console.log('MUGHAM minimum centre and rail gaps (m)',closest,minimum);
  const su=venue('suzuka');
  assert.ok(su.at(60).slope<-.018&&su.at(su.turns[1].apex).z<-18);
  assert.ok(su.at(su.turns[12].apex).z>19);
  assert.ok(Math.abs(su.at(su.bridge[1]).z-su.at(su.bridge[0]).z)>8);
});

test('横坡单位、混合城市路段、萨基尔高点、伊斯坦布尔下坡与卢赛尔砂带',()=>{
  for(const [id,turn,expected] of [['madrid',12,.24],['jeddah',13,-Math.tan(Math.PI/15)],['abudhabi',9,-.05]]){
    const t=venue(id),bend=t.turns[turn-1];
    let peak=0;
    for(let d=bend.start;d<bend.end;d++)if(Math.abs(t.at(d).cross)>Math.abs(peak))peak=t.at(d).cross;
    assert.ok(Math.abs(peak-expected)<.001,id+' '+peak);
    if(id==='madrid'){
      assert.equal(bend.name,'La Monumental');
      assert.ok(t.streetAt(t.turns[2].end+100)&&!t.streetAt(bend.apex));
      assert.ok(t.sectors[1]<t.turns[6].apex&&t.sectors[2]<t.turns[15].apex);
    }
  }
  const bh=venue('bahrain'),tr=venue('istanbul'),qa=venue('lusail');
  assert.ok(bh.at(bh.turns[3].apex).z>16.5&&bh.at(bh.turns[9].apex).cross>0);
  // T8 crests at the first apex and undulates slightly mid-corner.
  // The strong downhill run is after the fourth apex, towards T9.
  const at=s=>tr.at(tr.fromSurvey(s));
  assert.ok(at(2305).z>at(2446).z+1&&at(2610).z>at(2446).z+.5);
  for(let s=2770;s<=3150;s+=15)assert.ok(at(s).slope<-.022);
  assert.ok(at(3250).z< -20);
  const bend=qa.turns[5],d=bend.apex+2,side=-bend.side;
  assert.equal(qa.material(d,side*(qa.halfWidth(d)+1.8)),'gravel');
});

test('墨西哥城 · 同速同温下验证压力、气动力、制动盘与水温',()=>{
  const track=venue('mexico'),road=new DrivingSession('standard',track).sample();
  assert.ok(road.pressureKPa>76&&road.pressureKPa<78);
  function coast(pressureKPa){
    const car=new FormulaCar({speed:65});
    car.state.engineTemp=108;
    for(const w of car.state.wheels)w.brakeTemp=600;
    return car.step({},{pressureKPa,airTemp:24});
  }
  const a=coast(101.325),b=coast(road.pressureKPa);
  for(const key of ['dragX','downforce'])assert.ok(b[key]/a[key]>.74&&b[key]/a[key]<.78);
  assert.ok(b.cooling<a.cooling&&b.engineTemp>a.engineTemp&&b.wheels[0].brakeTemp>a.wheels[0].brakeTemp);
});

test('全赛历 · 空间索引与逐点查找给出相同的左右净空',()=>{
  let samples=0;
  for(const {id} of rounds){
    const {line,step,clearance}=venue(id),n=line.length;
    const left=new Float32Array(n).fill(45),right=left.slice();
    for(const [i,a] of line.entries()){
      const c=Math.cos(a.heading),s=Math.sin(a.heading);
      for(let j=0;j<n;j+=4){
        const dx=line[j].x-a.x,dy=line[j].y-a.y,sq=dx*dx+dy*dy;
        if(sq<256||sq>8100)continue;
        const normal=dy*c-dx*s,edge=normal>0?left:right;
        edge[i]=Math.min(edge[i],Math.max(12,sq/(2*Math.abs(normal))-1.5));
      }
    }
    for(const side of ['left','right']){
      const width=side==='left'?left:right;
      for(let k=0;k<n*2;k++){
        const i=k%n;
        width[i]=Math.min(width[i],width[(i+n-1)%n]+step*.31);
        width[n-1-i]=Math.min(width[n-1-i],width[(n-i)%n]+step*.31);
      }
      assert.deepEqual(clearance[side],width,id+' '+side);
      samples+=n;
    }
  }
  console.log('CLEARANCE reference samples',samples);
});
