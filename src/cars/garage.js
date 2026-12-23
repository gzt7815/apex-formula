import {generations} from './generations.js';

// One model per chassis. Livery numbers and artwork belong to this garage.
export const silver={paint:0xb3c5db,trim:0x056bff,accent:'#62caff',titanium:true};
export const blueFinish={paint:0x073eae,trim:0x49ceff,accent:'#49beff',titanium:false};
// Preserve the second livery slot for drivers who picked it before the rename.
export const paintKey='apex.27.finish';
export function hasBlueFinish(storage){
  try{return ['orange','blue'].includes((storage??localStorage).getItem(paintKey));}
  catch{return false;}
}
function entry(id,number,finish,role,note,setup={}){
  return {id,model:id,name:generations[id].name,number,...finish,role,note,setup,bias:.565};
}
export const garage=[
  entry('apex','27',silver,'2026 · SF-26','直道模式联动前后翼。出弯扶正方向再释放电能，制动时两翼一起复位。'),
  entry('sf25','25',{paint:0xa41632,trim:0xffcca0,accent:'#ee8278'},'2025 · V6 混动','前后拉杆，八速变速箱。DRS 只打开尾翼，制动即关闭。'),
  entry('rb19','19',{paint:0x142349,trim:0xf3b542,accent:'#e6b45b'},'2023 · V6 混动','前拉杆、后推杆和深切侧箱。高速弯把方向打顺，出弯用电，直道开 DRS。'),
  entry('rb9','09',{paint:0x282252,trim:0xffc133,accent:'#b3a6f4'},'2013 · V8','高鼻阶梯、七速变速箱。KERS 每圈可短时加速，留给长直道前的出弯。'),
  entry('mp427','03',{paint:0xb4b9c1,trim:0xea142b,accent:'#ed997f'},'2012 · V8','平滑高鼻，13 英寸轮圈。高转换挡，把 KERS 与 DRS 分开用。'),
  entry('bgp001','22',{paint:0xefefec,trim:0xe6ff04,accent:'#d4e88b'},'2009 · V8','双层扩散器和高窄尾翼。没有 KERS 与 DRS，直道尾速更依赖出弯。'),
  entry('f2004','04',{paint:0xd3211f,trim:0xffebd6,accent:'#ff8577'},'2004 · V10','高转 V10、四沟槽轮胎。重刹后渐松踏板，回正方向再给足油门。'),
  // The short chassis carries 43.3% on the front axle. Share more roll
  // with the rear, free the differential and bring the wings closer to
  // that balance. All settings are available on the player's setup desk.
  entry('mp44','12',{paint:0xf8f7f3,trim:0xf02316,accent:'#e8c4ab'},'1988 · V6 双涡轮','低坐姿、六挡手排。弯中渐进转向，回正后再给足油门。按住加力键用高功率。',
    {frontWing:1.11,rearWing:1.02,rollFront:.46,diffCoast:.94,diffPower:.98})
];

// The former six variants are mechanical setup sheets for the 2026 car.
export const packages=[
  {id:'apex',name:'均衡',setup:{},bias:.565},
  {id:'strada',name:'低阻',setup:{frontWing:.84,rearWing:.76,diffCoast:.82,engineBrake:.9,spring:1.06},bias:.573},
  {id:'nimbus',name:'高下压力',setup:{frontWing:1.17,rearWing:1.28,diffCoast:1.2,rollFront:.46,damping:1.12},bias:.558},
  {id:'solis',name:'制动稳定',setup:{frontWing:.99,rearWing:1.08,engineBrake:.78,brakePressure:.97,diffCoast:1.14,rollFront:.498},bias:.582},
  {id:'ion',name:'灵敏',setup:{frontWing:1.13,rearWing:1.06,diffCoast:.76,engineBrake:1.08,rollFront:.458,spring:1.08,damping:1.04},bias:.559},
  {id:'vanta',name:'路肩适应',setup:{frontWing:1.06,rearWing:1.14,spring:.89,damping:.94,rideFront:.039,rideRear:.06,diffPower:.86,diffCoast:1.06},bias:.568}
];

export function lessonCar(car,lesson){
  const id=car.model;
  if(lesson?.id==='classic-drs'&&!['sf25','rb19','rb9','mp427'].includes(id))return garage.find(c=>c.id==='rb19');
  if(lesson?.id==='energy-deploy'&&['bgp001','f2004','mp44'].includes(id))return garage[0];
  if(lesson?.id==='straight-mode'&&id!=='apex')return garage[0];
  return car;
}
export const levels={
  beginner:['入门辅助','直道对准赛车线，入弯推摇杆或按方向键，出弯回中。强防甩尾、自动制动和开翼。'],
  training:['练习','自己转向，强防甩尾和牵引力控制，部分辅助制动。'],
  standard:['标准驾驶','自己刹车和转向，中等防甩尾和牵引力控制，保留 ABS。'],
  advanced:['进阶','关闭防抱死，中等牵引力控制，默认手动换挡。'],
  manual:['拟真','关闭辅助制动、防抱死和牵引力控制，默认手动换挡。']
};
