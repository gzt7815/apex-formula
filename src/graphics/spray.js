import { DT, G, unit } from '../physics/spec.js';

// Ballistic fragments and a lighter dust wake, born in world coordinates
// at individual contact patches. Rendering samples age, never advances it.
export class Spray {
  particles=Array.from({length:384},()=>({life:0}));
  carry=[0,0,0,0];
  cursor=0;
  seed=621;
  random() { return (this.seed=this.seed*16807%2147483647)/2147483647; }
  step(s,p) {
    const c=Math.cos(s.heading),sn=Math.sin(s.heading);
    for(let i=0;i<4;i++) {
      const w=s.wheels[i], gravel=w.material==='gravel';
      const water=w.water>.08&&(w.material==='asphalt'||w.material==='kerb');
      if(!w.grounded || (!water&&!gravel && w.material!=='grass')) {
        this.carry[i]=0;
        continue;
      }
      const speed=Math.max(s.speed,Math.abs(w.omega)*.36);
      if(speed<1.2) continue;
      const strength=unit(speed/32);
      this.carry[i]+=DT*Math.min(180,(water?8*w.water:gravel?5:3.6)*speed)*(w.spinning?1.4:1);
      while(this.carry[i]>=1) {
        this.carry[i]--;
        const a=this.particles[this.cursor++%this.particles.length];
        a.start=s.time;
        a.gravel=gravel;
        a.water=water;
        a.dust=gravel && this.random()<.32;
        const y=w.y+.28*(this.random()-.5);
        a.x=s.x+c*w.x-sn*y;
        a.y=s.y+sn*w.x+c*y;
        const heading=s.heading-p.heading;
        a.z=p.z+.055+w.roadHeight+p.slope*(w.x*Math.cos(heading)-y*Math.sin(heading))
          +(p.cross||0)*(w.x*Math.sin(heading)+y*Math.cos(heading));
        const retention=.23+.42*this.random();
        const forward=s.u*retention-1.8*this.random();
        const side=s.v*retention+(this.random()-.5)*6+.9*Math.sign(w.y);
        a.dx=forward*c-side*sn;
        a.dy=forward*sn+side*c;
        a.dz=(water?1.15+2.5*this.random():a.dust?1.8:2.2+3*this.random())*(.34+.66*strength);
        a.life=water?.46:a.dust?.62:Math.min(.64,2*a.dz/G);
        a.size=water?.16+.37*this.random()*w.water:a.dust?.26+.5*this.random():.028+.063*this.random();
        a.tint=this.random();
      }
    }
  }
  sample(time,visit) {
    for(const a of this.particles) {
      const t=time-a.start;
      if(!a.life || t<0 || t>=a.life) continue;
      const u=t/a.life;
      const z=a.z+a.dz*t-(a.water?1.65:a.dust?.85:G*.5)*t*t;
      visit(a,a.x+a.dx*t,a.y+a.dy*t,z,u);
    }
  }
}
