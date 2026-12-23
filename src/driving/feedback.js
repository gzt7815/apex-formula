import { angle } from '../circuits/circuit.js';
import { CAR, DT, REAR_PEAK_RATIO } from '../physics/spec.js';
import { barriers } from '../circuits/barriers.js';

// Detect persistent loss of grip. A transient over a kerb or a brief TC cut
// should not cancel a more important instruction.
function handling(s) {
  const [fl,fr,rl,rr]=s.wheels;
  if(s.speed<5) return '';
  if(s.wheels.some(w=>w.grounded && w.locked)) return '车轮抱死 · 减轻制动';
  if(s.downshiftAge<.8 && s.engineBrakeTorque>50 && Math.abs(s.steerAngle)>.022 &&
      [rl,rr].some(w=>w.grounded && w.slip<-.055 && w.demand>1))
    return '降挡后后轮制动滑移 · 缓松刹车，减少转向';
  // In a hairpin the centre of mass can travel inward relative to the
  // chassis while the rear contact patches roll almost straight. Check
  // the velocity at the rear axle before reporting that as a tail slide.
  const sideways=Math.abs(s.sideslip)>.15 && (s.sideslip*s.yawRate<=0 ||
    Math.abs(s.v+s.yawRate*rl.x)>Math.abs(s.u)*REAR_PEAK_RATIO);
  if(sideways || (Math.max(Math.abs(rl.angle),Math.abs(rr.angle))>.135 && Math.abs(s.yawRate)>.32))
    return '车尾侧滑 · 缓收油，向滑动一侧修正';
  if((rl.spinning || rr.spinning) && s.throttle>.32) return '后轮空转 · 减小油门';
  if(Math.abs(s.steerAngle)>.03 && Math.max(Math.abs(fl.angle),Math.abs(fr.angle))>.134 &&
     Math.max(fl.demand,fr.demand)>1.17) return '前轮推头 · 收油，减小转向角';
  if(s.aids.absActive && s.brake>.42 && Math.abs(s.steerAngle)>.035)
    return '重刹转弯 · ABS 介入，逐步松刹车';
  if(s.wheels.some(w=>w.dirt>.21)) return '轮胎沾有泥沙 · 抓地恢复前轻踩油门';
  return '';
}

export class DriverFeedback {
  current='';
  until=0;
  priority=0;
  pending='';
  duration=0;
  last='';
  alert(s,text,priority,hold=1.45) {
    if(!text || (this.priority>priority && this.until>s.time)) return;
    this.current=this.last=text;
    this.priority=priority;
    this.until=s.time+hold;
  }
  step(s,p,input,manual,nearWall=false,impact=null) {
    if(s.time>=this.until) this.current='';
    const fresh=impact && s.time-impact.time<1.55;
    if(nearWall && s.speed<1.8 && !fresh) return this.alert(s,'贴墙受困 · 按 R 或点右上角复位',9,.6);
    if(!s.fuel) return this.alert(s,'燃油耗尽 · 重新起跑',10);
    if(s.damage.engine>=1 || s.damage.gearbox>=1) return this.alert(s,'动力系统损坏 · 重新起跑',10);
    // Rear wheelspin can make an automatic downshift unsafe on gravel.
    // A veto by the gearbox must leave the surface warning visible.
    if(manual && s.shiftRejected) this.alert(s,input.upshift?'已在最高挡':s.gear===1?'已在最低挡':'降挡会超转 · 先制动减速',8,1.35);
    if(manual && s.shiftBusy) this.alert(s,'上次换挡尚未完成 · 请再拨一次',3,.75);
    if(fresh || s.impactPulse>.12) {
      const part=s.damage.frontWing>=s.damage.rearWing?'前翼受损，转向抓地下降':'尾翼受损，车尾稳定性下降';
      const object=barriers[impact?.type]?.name??'护墙';
      const damage=Math.max(s.damage.frontWing,s.damage.rearWing);
      this.alert(s,'撞击'+object+' · '+(damage>.012?part:'轻微擦碰，检查车况'),7,fresh?.77:2.3);
    }
    if(Math.abs(angle(s.heading-p.heading))>1.67) this.alert(s,'逆向行驶 · 按 R 回到赛道',6,.65);
    let grass=0,gravel=0;
    for(const w of s.wheels) {
      if(!w.grounded) continue;
      if(w.material==='grass') grass++;
      if(w.material==='gravel') gravel++;
    }
    if(gravel) this.alert(s,'进入砂石 · 阻力增大，稳住方向缓慢驶出',5,1.15);
    else if(grass) this.alert(s,'压到草地 · 抓地下降，松油避免急转',5,1.15);
    const cause=handling(s);
    if(cause!==this.pending) {this.pending=cause;this.duration=0;}
    this.duration+=DT;
    if(cause && this.duration>.095) this.alert(s,cause,4);
    if(manual && s.rpm>=(s.spec??CAR).cutRPM-300 && s.gear<(s.spec??CAR).gearKph.length && s.throttle>.5)
      this.alert(s,'接近断油转速 · 请升挡',2,.45);
  }
}
