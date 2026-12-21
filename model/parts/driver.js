import * as T from 'three';
import {group,oval,rod,material} from './studio.js';
import {helmet,racingKit,wristSocket} from './racewear.js';

// Two rigid links and an outward elbow pole keep the forearm on the wrist
// even when the wheel is over 90 degrees from centre.
export function fitDriver(body,controls,color,number='27',compact=false) {
  const driver=group(body,'Driver');
  const inset=controls.userData.gripInset??0;
  driver.position.y=controls.parent.position.y;
  const suit=material(0x192330,.86,0),belt=material(color,.76,.05);
  const head=helmet(driver,color,number,compact);
  const sleeve=racingKit(controls,driver,color,compact);
  oval(driver,suit,[-.065,.447,0],[.138,.201,.171]);
  oval(driver,suit,[-.091,.565,0],[.122,.073,.186]);
  const up=new T.Vector3(0,1,0),axis=new T.Vector3();
  const arms=[-1,1].map(side=>{
    const shoulder=new T.Vector3(-.128,.55,side*(.149-inset)),socket=wristSocket(side,inset);
    const elbow=new T.Vector3(),wrist=new T.Vector3(),pole=new T.Vector3();
    const upper=new T.Mesh(new T.CapsuleGeometry(.049,1,4,12),suit);
    driver.add(upper);
    const lower=sleeve(side);
    const joint=oval(driver,suit,[0,0,0],[.043,.046,.042]);
    oval(driver,suit,[.124,.274,side*.082],[.261,.09,.071]);
    rod(driver,belt,[-.117,.59,side*.102],[.052,.356,side*.058],.018);
    return ()=>{
      wrist.copy(socket).applyEuler(controls.rotation).add(controls.position);
      axis.subVectors(wrist,shoulder);
      const length=axis.length();
      axis.normalize();
      // The outside elbow opens under lock. Keep the inner forearm clear
      // of the back of the rim as the opposite hand crosses the top.
      const lock=Math.min(1,Math.abs(controls.rotation.x));
      // Inside the narrow 1988 tub the elbows fold down beside the ribs.
      pole.set(-.33,-1,side*(inset?-.054+.09*lock:.28+.15*lock));
      pole.addScaledVector(axis,-pole.dot(axis)).normalize();
      const upperLength=.218,lowerLength=.254;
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
