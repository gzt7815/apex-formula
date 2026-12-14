import * as T from 'three';
import {group,oval,rod,material} from './studio.js';
import {helmet,racingKit} from './racewear.js';

// Two rigid links and an outward elbow pole keep the forearm on the wrist
// even when the wheel is over 90 degrees from centre.
export function fitDriver(body,controls,color,number='27') {
  const driver=group(body,'Driver');
  const suit=material(0x192330,.86,0),belt=material(color,.76,.05);
  const head=helmet(driver,color,number);
  const sleeve=racingKit(controls,driver,color);
  oval(driver,suit,[-.065,.447,0],[.138,.201,.171]);
  oval(driver,suit,[-.091,.565,0],[.122,.073,.186]);
  const up=new T.Vector3(0,1,0),axis=new T.Vector3();
  const arms=[-1,1].map(side=>{
    const shoulder=new T.Vector3(-.095,.531,side*.138);
    const elbow=new T.Vector3(),wrist=new T.Vector3(),pole=new T.Vector3();
    const upper=new T.Mesh(new T.CapsuleGeometry(.049,1,4,12),suit);
    driver.add(upper);
    const lower=sleeve();
    const joint=oval(driver,suit,[0,0,0],[.043,.046,.042]);
    oval(driver,suit,[.124,.274,side*.082],[.261,.09,.071]);
    rod(driver,belt,[-.117,.59,side*.102],[.052,.356,side*.058],.018);
    return ()=>{
      wrist.set(-.044,-.021,side*.145).applyEuler(controls.rotation).add(controls.position);
      axis.subVectors(wrist,shoulder);
      const length=axis.length();
      axis.normalize();
      pole.set(.06,-1,side*.22);
      pole.addScaledVector(axis,-pole.dot(axis)).normalize();
      const upperLength=.216,lowerLength=.212;
      const along=(upperLength**2-lowerLength**2+length**2)/(2*length);
      elbow.copy(shoulder).addScaledVector(axis,along)
        .addScaledVector(pole,Math.sqrt(Math.max(0,upperLength**2-along**2)));
      joint.position.copy(elbow);
      upper.position.lerpVectors(shoulder,elbow,.5);
      axis.subVectors(elbow,shoulder);
      upper.scale.y=axis.length();
      upper.quaternion.setFromUnitVectors(up,axis.normalize());
      lower(elbow,wrist);
    };
  });
  return {driver,head,pose(s){
    head.rotation.set(-.0022*s.ay,.19*s.steerAngle,-.0019*s.ax);
    for(const arm of arms)arm();
  }};
}
