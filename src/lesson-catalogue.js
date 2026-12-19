// One catalogue for the garage, lesson hand-off and post-session review.
export const lessons={free:'自由驾驶',demo:'教练示范',follow:'循线辅助',coach:'自主练习'};
export const lessonNotes={
  free:'按所选等级驾驶。教程可选择示范、循线或自主练习。',
  demo:'轻点油门开始示范。观察制动和降挡，转向或刹车接管。',
  follow:'自动循线，自己踩油门。制动按辅助等级介入，转向可接管。',
  coach:'看路面刹车标记，跟随提示练习。辅助按所选等级生效。'
};

export const controlChallenges = [
  {id:'classic-drs',group:'controls',venue:'monza',tag:'经典可调尾翼',name:'01 / DRS 开翼与关翼',
    skill:'等进入许可区，手动开翼。在直道提示点制动，确认尾翼合上。单车规则，不模拟 2026 主动空气动力。',
    ready:'油门起步。DRS 灯亮后点 {drs}，到标记点再制动。',result:'在许可区手动开翼，并以制动关闭实际尾翼'},
  {id:'energy-deploy',group:'controls',venue:'monza',tag:'电能释放与回收',name:'02 / 电能释放与回收',
    skill:'加速时按住 BOOST，制动前松手，观察功率和电量的变化。',
    ready:'油门起步，按住 {boost} 释放电能。先感受加速，再练刹车回收。',result:'持续释放电能，再用制动完成电能回收'}
];

const make=(id,name,venue,turns,tag,skill,ready,result)=>({id,group:'iconic',name,venue,turns,tag,skill,ready,result});
export const iconicChallenges=[
  make('stowe','01 / Stowe','silverstone',['15'],'机库直道末端 · T15',
    '直线减速，稍晚贴右侧弯心，再逐步回正加速。','沿机库直道接近。先摆直车身完成主要减速，再转向。','完成 Stowe 的制动、右弯心和出弯补油'),
  make('senna-s','02 / 塞纳 S 弯','interlagos',['01','02'],'下坡换向 · T1–2',
    '下坡前先减速，从左换右，给紧接的第三弯留空间。','在发车直道稳住车身，提前为下坡左弯减速。','完成塞纳 S 的下坡制动、两次转向和受控补油'),
  make('eau-rouge','03 / Eau Rouge–Raidillon','spa',['02','03','04'],'坡底到上缘 · T2–4',
    '先稳住速度，连贯地左、右、左上坡。','下坡先看坡底切入点，稳住速度再转向。','连贯通过 Eau Rouge 到 Raidillon 的三段弯'),
  make('shanghai-spiral','04 / 上海螺旋弯','shanghai',['01–02'],'由宽收紧 · T1–2',
    '长右弯越走越紧；留出减速余量，别误了接下来的左弯。','从外侧接近长右弯，第一段不用急着贴死内侧。','完成上海螺旋弯的减速收紧和出弯换边准备')
];

export const groups = [
  {id:'solo',title:'单车飞驰圈',subtitle:'先练动作，再跑完整一圈'},
  {id:'iconic',title:'经典弯角',subtitle:'截取真实赛道的一段，专门练入弯、换向和出弯'},
  {id:'controls',title:'赛车控制',subtitle:'手动开合尾翼，比较电能释放和回收'},
  {id:'race',title:'多车竞赛',subtitle:'和练习车一起跑，学会留空间'}
];

export const challenges = [
  {id:'upshift',group:'solo',name:'01 / 加速升挡',venue:'monza',skill:'看转速灯，油门保持稳定，升两次挡。',ready:'保持直线。转速灯亮起时，轻点一次升挡。',result:'踩油门时合时地升两次挡',manual:true},
  {id:'fast',group:'solo',name:'02 / 高速弯',venue:'silverstone',skill:'少量入舵、稳住方向、出弯回正。',ready:'对准弯心轻推方向；转向越多不一定转得越快。',result:'通过弯心，出弯回正并恢复油门'},
  {id:'brake',group:'solo',name:'03 / 重刹与降挡',venue:'monza',skill:'看距离牌，先制动，车速降下来再拨挡。',ready:'在直线上先建立制动，再分两次降挡；不要一下拨到底。',result:'制动时完成两次有效降挡，然后出弯',manual:true},
  {id:'esses',group:'solo',name:'04 / 连续 S 弯',venue:'silverstone',skill:'第一个弯为第二个弯留位置，换向先回中。',ready:'先给第一弯留出路宽，不急着补满油门。',result:'顺次完成反向两弯，出弯再加速'},
  {id:'lap',group:'solo',name:'05 / 完整飞驰圈',venue:null,skill:'把刹车点、入弯和出弯连起来，完成一个有效圈。',ready:'以滚动发车开始。先跑干净，再看圈速。',result:'完成一个没有越界或接触的计时圈'},
  ...iconicChallenges,
  ...controlChallenges,
  {id:'follow',group:'race',name:'01 / 稳定跟车',venue:'monza',skill:'匀速跟住，别贴着车尾才减速。',ready:'跟住同一车道的前车。用收油调整间距，别贴太近。',result:'以 14–30 米的间距稳定跟车 3 秒'},
  {id:'draft',group:'race',name:'02 / 吸尾流',venue:'monza',skill:'在直线上对正前车，感受进入与离开尾流的变化。',ready:'进入前车正后方，保持安全距离，不要提前切出。',result:'在安全间距内持续利用尾流 2 秒'},
  {id:'pass',group:'race',name:'03 / 抽头超车',venue:'monza',skill:'先借尾流接近，确认旁边有空间，再走另一侧。',ready:'先跟进尾流，再平顺移出。车身完全超过前车才算完成。',result:'保持间距、并排通过，再拉开至少 8 米'},
  {id:'race',group:'race',name:'04 / 一圈竞速',venue:'spielberg',skill:'对三辆练习车跑一圈，把跟车和择机超越连起来。',ready:'你从四车车阵最后一位出发。不碰车地跑完一圈，并至少超过一辆。',result:'完成有效圈并超越至少一辆练习车'}
];

export const challengeFor = id => challenges.find(c=>c.id===id) ?? null;
export function nextChallenge(id) {
  if(id==='lap')return challengeFor('race');
  const current=challengeFor(id);
  if(!current)return null;
  const peers=challenges.filter(c=>c.group===current.group);
  return peers[peers.indexOf(current)+1]??null;
}

export function techniqueTargets(c) {
  switch(c.id) {
    case 'upshift':return '升挡转速 · 换挡时给油 · 直线稳定';
    case 'brake':return '刹车点 · 降挡间隔 · 入弯松刹';
    case 'pass':return '借尾流 · 并排间距 · 整车超越';
    case 'draft':case 'follow':return '跟车距离 · 横向对齐 · 相对速度';
    case 'classic-drs':return '开翼时机 · 有效开翼 · 制动位置';
    case 'energy-deploy':return '电能输出 · 制动位置 · 电能回收';
    case 'lap':case 'race':return '弯心位置 · 轮胎滑动 · 出弯速度';
    case 'esses':case 'senna-s':case 'eau-rouge':return '换向 · 连续弯心 · 车身稳定';
    default:return '弯心位置 · 最低速度 · 出弯加速';
  }
}
