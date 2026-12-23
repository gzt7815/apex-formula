import {test} from 'node:test';
import assert from 'node:assert/strict';
import {controlFrame,showController,ButtonTrail,activeButtons,stickText} from '../../../src/controls/control-trace.js';
import {DrivingSession} from '../../../src/driving/session.js';
import {challengeFor} from '../../../src/academy/academy.js';
import {venue} from '../../../src/circuits/venues.js';

test('手柄 · 双摇杆、扳机、组合键以原始行程记录，不以介入后的踏板替代',()=>{
  const hardware={x:.27,y:-.22,rx:.39,ry:.57,buttons:18,lt:.59,rt:.37};
  const c=controlFrame({hardware,steer:-.035,throttle:0,brake:.91,downshift:true});
  assert.deepEqual(c,{...hardware,source:'pad'});
  assert.equal(activeButtons(c),'B + LB');
  assert.equal(stickText(c.x,c.y),'→27% ↑22%');
  const g=new DrivingSession('beginner',venue('monza'),undefined,challengeFor('brake'));
  g.step({hardware,throttle:.36,steer:-.035,brake:.58});
  hardware.x=0;hardware.buttons=0;
  g.step({hardware,throttle:0});
  assert.deepEqual(g.telemetry.samples[0].hand,c);
  assert.equal(g.lastCommand.x,0);
});

test('手柄 · 教练输入、实时输入、视觉短按余辉和显示偏好分离',()=>{
  const trail=new ButtonTrail();
  trail.remember(16,200);trail.remember(2,300);
  assert.equal(trail.visible(310),18);
  assert.equal(trail.visible(390),2);
  trail.reset();assert.equal(trail.visible(390),0);
  const c=controlFrame({axis:null,steer:.2,throttle:.8,upshift:true,hardware:{rt:.2}},true);
  assert.equal(c.rt,.8);assert.equal(c.x,-.2);assert.equal(activeButtons(c),'RB');
  assert.equal(c.source,'coach');
});

test('手柄 · 旧偏好、手动切换与已连接的设备都不能覆盖驾驶权',()=>{
  for(const lesson of ['free','follow','coach','demo'])for(const demonstrating of [false,true]){
    const g={lesson,demonstrating,started:true};
    const watching=demonstrating||lesson==='demo';
    for(const mode of ['off','review','on','auto']){
      assert.equal(showController(mode,g),watching&&['on','auto'].includes(mode));
      assert.equal(showController(mode,g,true),watching);
      assert.equal(showController(mode,g,false),false);
      assert.equal(showController(mode,{...g,started:false},true),false);
    }
  }
  const g=new DrivingSession();
  g.setLesson('demo');
  g.step({throttle:1});assert.equal(showController('auto',g),true);
  g.step({brake:.4});assert.equal(showController('auto',g,true),false);
  assert.equal(g.lastCommand.lt,.4);
});
