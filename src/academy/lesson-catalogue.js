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
    ready:'油门起步，按住 {boost} 释放电能。先感受加速，再练刹车回收。',result:'持续释放电能，再用制动完成电能回收'},
  {id:'straight-mode',group:'controls',venue:'monza',tag:'SF-26 · 主动空气动力',name:'03 / 直道模式',
    skill:'驾驶 GZone 27 进入许可区，同时放平前后翼。直道模式无须跟车，制动时恢复弯道下压力。',
    ready:'油门起步，等「直道」亮起再点 {drs}。到标记点制动。',result:'开启直道模式，并通过制动让前后翼一起复位'}
];

const make=(id,name,venue,turns,tag,skill,ready,result)=>({id,group:'iconic',name,venue,turns,tag,skill,ready,result});
// The short coaching lines follow the car through each consecutive apex.
// A single long bend can have several independent steering windows.
const clinic=(n,id,name,venue,first,count,kind,skill,ready,cues,exit)=>({
  ...make(id,String(n).padStart(2,'0')+' / '+name,venue,
    Array.from({length:count},(_,i)=>String(first+i).padStart(2,'0')),
    'T'+first+(count>1?'–'+(first+count-1):'')+' · '+kind,skill,ready,'完成'+name+'的全部动作'),
  cues,exit,kind
});
export const iconicChallenges=[
  make('stowe','01 / Stowe','silverstone',['15'],'机库直道末端 · T15',
    '直线减速，稍晚贴右侧弯心，再逐步回正加速。','沿机库直道接近。先摆直车身完成主要减速，再转向。','完成 Stowe 的制动、右弯心和出弯补油'),
  make('senna-s','02 / 塞纳 S 弯','interlagos',['01','02'],'下坡换向 · T1–2',
    '下坡前先减速，从左换右，给紧接的第三弯留空间。','在发车直道稳住车身，提前为下坡左弯减速。','完成塞纳 S 的下坡制动、两次转向和受控补油'),
  make('eau-rouge','03 / Eau Rouge–Raidillon','spa',['02','03','04'],'坡底到上缘 · T2–4',
    '先稳住速度，连贯地左、右、左上坡。','下坡先看坡底切入点，稳住速度再转向。','连贯通过 Eau Rouge 到 Raidillon 的三段弯'),
  make('shanghai-spiral','04 / 上海螺旋弯','shanghai',['01–02'],'由宽收紧 · T1–2',
    '长右弯越走越紧；留出减速余量，别误了接下来的左弯。','从外侧接近长右弯，第一段不用急着贴死内侧。','完成上海螺旋弯的减速收紧和出弯换边准备'),
  clinic(5,'sakhir-ten','萨基尔下坡发卡','bahrain',9,2,'拖刹',
    '九号弯左转时车头已经带角度。逐步松刹，留出前轮抓地力完成第二次左转。','先减速。接近九号弯时开始把方向带向左侧。',
    ['带一点左舵下坡，松掉重刹。','等慢弯入口出现，再向左收紧方向。'],'车头指向后直道再加油。'),
  clinic(6,'corniche','红海倾斜回头弯','jeddah',13,1,'长弯',
    '由外向内进入倾斜路面，中段保持一个平滑的左转弧线。','靠右接近，先看远端的出口。',
    ['平顺地带入左舵，让车进入倾斜段。','跟着弧线走，不要突然收紧方向。'],'逐渐回正，利用出口宽度加速。'),
  clinic(7,'lakeside','阿尔伯特湖畔','melbourne',9,2,'换向',
    '先把车送到左弯心，卸掉左舵再向右。出弯克制地补油。','沿湖边接近，入弯前调整好车速。',
    ['向左切入，给下一次向右留足路宽。','通过中位，轻推右舵，避开外侧草地。'],'方向打开后再沿湖加速。'),
  clinic(8,'suzuka-s','铃鹿 S 弯','suzuka',3,4,'换向',
    '四次转向连在一起，先安排最后一个出口。每次换向都留一点余量。','把视线放到第二个弯心，避免过早切左。',
    ['左转，把第一个弯走浅一点。','转右，别让车跑到路面左端。','向左收回车头，预留右弯的入口。','平顺换右，提前看向邓禄普弯。'],'松掉右舵，为接下来的上坡左弯做准备。'),
  clinic(9,'underpass','迈阿密高架桥','miami',14,3,'换向',
    '先减好车速，越过坡顶再从左向右，最后一次向左决定后直道速度。','看桥下的收窄路段，压低入弯速度。',
    ['低速转左，别把车开上高路肩。','及时卸掉左舵，向右过窄口。','带回左舵，视线对准直道。'],'出口开阔后再加油。'),
  clinic(10,'champions','冠军墙','montreal',13,2,'重刹',
    '直道末端重刹，右切后尽早换左。出弯为右侧的墙留余量。','到最后一个减速弯前，保持直线制动。',
    ['松开重刹，向右找第一块路肩。','向左换边，别把车送到右边的墙上。'],'车身稳定后向终点线加速。'),
  clinic(11,'nouvelle','港口减速弯','monaco',10,2,'重刹',
    '隧道出光后先在下坡直线减速，向左切向港口，再向右绕回沿岸道路。','隧道出口看向左侧港湾，在转向前完成主要减速。',
    ['左转靠近临海侧，留出右转的位置。','车头回向右侧，绕过第二个弯心。'],'沿护栏摆直车身，逐步给油。'),
  clinic(12,'torre-vip','Torre VIP','portimao',5,1,'重刹',
    '下坡进入左发卡，推迟切弯点，为上坡牵引留出空间。','顺下坡直线制动，注意路面落差。',
    ['先松刹再向左收住车头，耐心等出口。'],'出弯逐渐补油，避免上坡时后轮滑动。'),
  clinic(13,'remus','施皮尔贝格坡顶','spielberg',3,1,'重刹',
    '上坡制动，等车头越过坡顶再找右弯心。转向较大时控制油门。','接近坡顶前先把速度降下来。',
    ['右转靠近内侧，别在坡顶压上高路肩。'],'顺着下坡放开车头再加速。'),
  clinic(14,'magyar','亨格罗林减速弯','hungary',6,2,'重刹',
    '在短直道上减速，先右后左，让轮胎留在平整路面。','直线制动，避开过高的内侧路肩。',
    ['轻触右侧弯心，避免车身弹跳。','换左时留住车尾，等路面变平。'],'方向稳定后恢复驱动。'),
  clinic(15,'rettifilo','Rettifilo','monza',1,2,'重刹',
    '从主直道高速接近，重刹后释放压力，右左换向时留出第二个弯的出口。','看距离牌，先把速度降下来。',
    ['松掉重刹，再向右切第一个弯心。','及时向左，给右侧出口留余量。'],'车头指向大弧线后开始加速。'),
  clinic(16,'monumental','La Monumental','madrid',12,1,'长弯',
    '将大倾角右弯分成入坡、弯中和离坡三段，跟随坡度调整右舵。','提早看入坡点，平缓地带入右舵。',
    ['向右进入倾斜路面，先建立转向。','中段保持右舵，不急着冲向内沿。','顺着弧线带到下坡出口。'],'释放转向时逐步补油，避免滑出外沿。'),
  clinic(17,'castle','巴库城堡窄道','baku',8,4,'窄道',
    '进入老城先收住速度。靠左通过城墙入口，用短促的小幅换向穿过窄口。','入城前制动，车头提前对准左边的缺口。',
    ['向左带入城墙入口。','沿墙向左，留出车轮与护栏的距离。','小幅向右修正，避开左墙。','再次向左收住路线。'],'轻加油门，注意前方仍有左弯。'),
  clinic(18,'quadruple','伊斯坦布尔八号弯','istanbul',8,1,'长弯',
    '把四个弯心看成一条长左弧，分四段控制方向，避免反复大幅修正。','进弯前调好速度，看向第二个弯心。',
    ['第一段平顺向左，不要过早打满。','保持左舵，沿第二个弧顶前进。','第三段继续向左，稳定车尾。','最后一个弯心才准备打开方向。'],'逐步松开方向，利用下坡加速。'),
  clinic(19,'anderson','安德逊桥发卡','singapore',13,1,'重刹',
    '出桥后在短直线上制动，推迟左转时机，沿河岸加速。','过桥后稳住车身，直线减速。',
    ['松刹，再向左收紧，避免在发卡中途推头。'],'待车尾稳定再加速上桥。'),
  clinic(20,'big-red','Big Red','austin',1,1,'重刹',
    '上坡重刹，利用宽阔入口找左侧晚弯心。坡顶过后视线转向下坡。','沿主直道爬坡，进左弯前刹车。',
    ['推迟向左切入，坡顶转过弯心。'],'看清下坡出口再补油。'),
  clinic(21,'foro-sol','墨西哥体育场','mexico',13,4,'窄道',
    '入场后慢速左转，紧接两次换边。让车在看台间走一条干净的线。','进体育场减速，看左侧第一块路肩。',
    ['耐心等车头转左。','轻带右舵，避开高路肩。','卸掉右舵，顺着浅弧通过 T15。','重新向右，朝看台出口转过去。'],'让前轮打开，逐步给油离场。'),
  clinic(22,'harmon','大道尽头','vegas',14,3,'重刹',
    '长直道结束后集中制动。连续三次换向，优先保证最后一个左弯的出口。','看刹车牌，先在直道把车速降下来。',
    ['松刹后左转进入减速弯。','向右越过中段，避免后轮打滑。','再次换左，朝出口拉直路线。'],'向哈蒙大道加速。'),
  clinic(23,'triple-right','卢赛尔三连右','lusail',12,3,'连续弯',
    '三次右弯之间别把车完全放到外侧。保持节奏，为最后一个右弯保留抓地力。','先稳住速度，提前看右侧第一处弯心。',
    ['轻带右舵，别急着放到左边。','保持右转，稳住中间这一段。','最后一次右转后再打开方向。'],'松掉右舵，为接下来的左弯做准备。'),
  clinic(24,'north-hairpin','亚斯北发卡','abudhabi',5,1,'重刹',
    '入弯前制动，左转时逐渐松刹。把优先级放在通往长直道的加速段。','把车留在右侧，直线减速。',
    ['沿左弯内沿转过来，耐心等前轮指向出口。'],'打开方向，向长直道加速。')
];

export const groups = [
  {id:'solo',title:'单车飞驰圈',subtitle:'先练动作，再跑完整一圈'},
  {id:'iconic',title:'经典弯角',subtitle:'截取真实赛道的一段，专门练入弯、换向和出弯'},
  {id:'controls',title:'赛车控制',subtitle:'分辨直道模式与 DRS，练习电能释放和回收'},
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
  if(c.kind==='长弯'||c.kind==='连续弯')return '分段持舵 · 弯中稳定 · 出口牵引';
  if(c.kind==='重刹'||c.kind==='拖刹')return '入弯前制动 · 松刹转向 · 出弯补油';
  if(c.cues)return '连续弯心 · 换向时机 · 出口控制';
  switch(c.id) {
    case 'upshift':return '升挡转速 · 换挡时给油 · 直线稳定';
    case 'brake':return '刹车点 · 降挡间隔 · 入弯松刹';
    case 'pass':return '借尾流 · 并排间距 · 整车超越';
    case 'draft':case 'follow':return '跟车距离 · 横向对齐 · 相对速度';
    case 'straight-mode':return '许可区 · 前后翼联动 · 制动复位';
    case 'classic-drs':return '开翼时机 · 有效开翼 · 制动位置';
    case 'energy-deploy':return '电能输出 · 制动位置 · 电能回收';
    case 'lap':case 'race':return '弯心位置 · 轮胎滑动 · 出弯速度';
    case 'esses':case 'senna-s':case 'eau-rouge':return '换向 · 连续弯心 · 车身稳定';
    default:return '弯心位置 · 最低速度 · 出弯加速';
  }
}
