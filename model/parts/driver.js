import * as T from 'three';
import {group,oval,rod,path,material} from './studio.js';

// The wrists follow the grips in cockpit coordinates. Two links meet at a
// dropped elbow on each side, clear of the steering column.
export function fitDriver(body,controls,color) {
  const driver=group(body,'Driver');
  const suit=material(0x192330,.72),cuff=material(color,.56);
  const visor=material(0x142336,.16,.53),pearl=material(0xfff5dc,.24);
  const head=group(driver,'Helmet and visor');
  head.position.set(-.049,.735,0);
  oval(head,pearl,[0,0,0],[.142,.158,.131]);
  oval(head,cuff,[.015,-.069,0],[.142,.082,.129]);
  oval(head,cuff,[-.015,.052,0],[.138,.12,.125]);
  oval(head,visor,[.043,.013,0],[.129,.055,.135]);
  oval(head,pearl,[.103,-.066,0],[.07,.042,.096]);
  oval(head,visor,[.166,-.062,0],[.01,.015,.05]);
  path(head,pearl,[[-.14,.025,0],[-.118,.125,0],[-.049,.17,0],[.026,.165,0],[.096,.122,0],[.13,.066,0]],.014);
  oval(driver,suit,[-.065,.447,0],[.138,.201,.171]);
  oval(driver,suit,[-.091,.575,0],[.122,.073,.191]);
  const up=new T.Vector3(0,1,0),axis=new T.Vector3();
  function limb(mat,r) {
    const mesh=new T.Mesh(new T.CapsuleGeometry(r,1,4,10),mat);
    driver.add(mesh);
    return (a,b)=>{
      mesh.position.lerpVectors(a,b,.5);
      axis.subVectors(b,a);
      mesh.scale.y=axis.length();
      mesh.quaternion.setFromUnitVectors(up,axis.normalize());
    };
  }
  const arms=[-1,1].map(side=>{
    const shoulder=new T.Vector3(-.08,.55,side*.138);
    const elbow=new T.Vector3(),hand=new T.Vector3();
    const upper=limb(suit,.048),lower=limb(cuff,.039);
    oval(controls,cuff,[-.008,0,side*.138],[.046,.063,.036]);
    oval(controls,pearl,[-.016,.016,side*.122],[.039,.022,.034]);
    oval(driver,suit,[.124,.274,side*.082],[.261,.09,.071]);
    rod(driver,cuff,[-.117,.59,side*.102],[.052,.356,side*.058],.018);
    return ()=>{
      hand.set(-.018,0,side*.14).applyEuler(controls.rotation).add(controls.position);
      elbow.lerpVectors(shoulder,hand,.46);
      elbow.z=side*.158;
      elbow.y-=Math.sqrt(Math.max(.002,.039-shoulder.distanceToSquared(hand)*.25));
      upper(shoulder,elbow);lower(elbow,hand);
    };
  });
  return {driver,head,pose(s){
    head.rotation.set(-.0022*s.ay,.19*s.steerAngle,-.0019*s.ax);
    for(const arm of arms) arm();
  }};
}
