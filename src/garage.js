// Original variants on a shared chassis. Each package changes the actual
// spring, aero and driveline maps as well as the exterior.
export const garage=[
  {id:'apex',name:'APEX 27',number:'27',paint:0xff6108,trim:0xff3604,accent:'#ff7029',role:'均衡型',note:'转向和制动平衡，适合熟悉赛道。',setup:{},bias:.565,wing:1,pod:1},
  {id:'strada',name:'STRADA 08',number:'08',paint:0xd2223a,trim:0xffc449,accent:'#ff5261',role:'低阻型',note:'小尾翼和较长的滑行距离，入弯要留出制动空间。',setup:{frontWing:.84,rearWing:.76,diffCoast:.82,engineBrake:.9,spring:1.06},bias:.573,wing:.78,pod:.945},
  {id:'nimbus',name:'NIMBUS 61',number:'61',paint:0x10bbac,trim:0x194cb4,accent:'#36dec7',role:'高下压力型',note:'高翼角和偏稳的后轴，适合连续中高速弯。',setup:{frontWing:1.17,rearWing:1.28,diffCoast:1.2,rollFront:.46,damping:1.12},bias:.558,wing:1.18,pod:1.018}
];
export const levels={
  beginner:['入门辅助','直道对准赛车线，按住对应方向过弯。强防甩尾、自动制动和开翼。'],
  training:['练习','自己转向，强防甩尾和牵引力控制，部分辅助制动。'],
  standard:['标准驾驶','自己刹车和转向，中等防甩尾和牵引力控制，保留 ABS。'],
  advanced:['进阶','关闭防抱死，中等牵引力控制，默认手动换挡。'],
  manual:['拟真','关闭辅助制动、防抱死和牵引力控制，默认手动换挡。']
};
