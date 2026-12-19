// Original variants on a shared chassis. Each package changes the actual
// spring, aero and driveline maps as well as the exterior.
export const silver={paint:0x988e81,trim:0xab784e,accent:'#ccb99f',titanium:true};
export const garage=[
  {id:'apex',name:'APEX 27',number:'27',paint:0xff6108,trim:0xff3604,accent:'#ff7029',role:'均衡型',note:'转向和制动平衡，适合熟悉赛道。',setup:{},bias:.565,wing:1,pod:1},
  {id:'strada',name:'STRADA 08',number:'08',paint:0xd2223a,trim:0xffc449,accent:'#ff5261',role:'低阻型',note:'小尾翼和较长的滑行距离，入弯要留出制动空间。',setup:{frontWing:.84,rearWing:.76,diffCoast:.82,engineBrake:.9,spring:1.06},bias:.573,wing:.78,pod:.945},
  {id:'nimbus',name:'NIMBUS 61',number:'61',paint:0x10bbac,trim:0x194cb4,accent:'#36dec7',role:'高下压力型',note:'高翼角和偏稳的后轴，适合连续中高速弯。',setup:{frontWing:1.17,rearWing:1.28,diffCoast:1.2,rollFront:.46,damping:1.12},bias:.558,wing:1.18,pod:1.018},
  {id:'solis',name:'SOLIS 14',number:'14',paint:0xffd01b,trim:0x29337c,accent:'#ffcd45',role:'制动稳定型',note:'偏前的制动力配比与较轻的发动机制动，适合练习入弯松刹。',setup:{frontWing:.99,rearWing:1.08,engineBrake:.78,brakePressure:.97,diffCoast:1.14,rollFront:.498},bias:.582,wing:1.08,pod:.98,nose:.96},
  {id:'ion',name:'ION 72',number:'72',paint:0x5951f4,trim:0x88eeff,accent:'#9992ff',role:'灵敏型',note:'前翼负载更高，松油时差速器锁止较弱。小角度转向响应快，入弯要柔和。',setup:{frontWing:1.13,rearWing:1.06,diffCoast:.76,engineBrake:1.08,rollFront:.458,spring:1.08,damping:1.04},bias:.559,wing:1.04,pod:.965,nose:1.07},
  {id:'vanta',name:'VANTA 35',number:'35',paint:0xe1ebf3,trim:0x4fc066,accent:'#c6eddf',role:'路肩适应型',note:'弹簧更软，车底留有额外间隙。适合起伏和路肩较多的赛段。',setup:{frontWing:1.06,rearWing:1.14,spring:.89,damping:.94,rideFront:.039,rideRear:.06,diffPower:.86,diffCoast:1.06},bias:.568,wing:1.12,pod:1.04,nose:1.02}
];
export const levels={
  beginner:['入门辅助','直道对准赛车线，入弯推摇杆或按方向键，出弯回中。强防甩尾、自动制动和开翼。'],
  training:['练习','自己转向，强防甩尾和牵引力控制，部分辅助制动。'],
  standard:['标准驾驶','自己刹车和转向，中等防甩尾和牵引力控制，保留 ABS。'],
  advanced:['进阶','关闭防抱死，中等牵引力控制，默认手动换挡。'],
  manual:['拟真','关闭辅助制动、防抱死和牵引力控制，默认手动换挡。']
};
