import { setupFor,clamp } from './spec.js';

// UI units are mm, degrees or percentages. The physics engine always receives
// metres and dimensionless factors, plus brake bias as a separate fraction.
// Ranges deliberately leave room above and below the factory configurations.
export const compounds=['soft','medium','hard'];
export const shortCompoundLabel={soft:'软胎',medium:'中胎',hard:'硬胎'};
export const tyreName={soft:'软胎',medium:'中性胎',hard:'硬胎'};
export const compoundLabel=index=>tyreName[compounds[index]];
export const groups=[
  {id:'aero',name:'空气动力',note:'高速弯推头，先试着提高前翼。直道尾速不足，再少量降低两翼。',keys:['frontWing','rearWing','rideFront','rideRear']},
  {id:'brakes',name:'制动与差速器',note:'降挡时车尾不稳，先减小发动机制动。每趟只改一项，比较同一弯。',keys:['bias','brakePressure','engineBrake','diffCoast','diffPower']},
  {id:'suspension',name:'悬架与车轮',note:'碰路肩跳动明显，先试软一点的弹簧。高速触底时要留意离地间隙。',keys:['spring','damping','rollFront','camberFront','camberRear']},
  {id:'alignment',name:'前束与冷却',note:'前束改变左右轮的初始指向。散热设置影响持续高负荷时的温度。',keys:['toeFront','toeRear','radiator']},
  {id:'stint',name:'轮胎与燃油',note:'轻油软胎适合短距离冲刺。起步圈跑完，第二圈再比飞驰圈速。燃油不足时需要重新起跑。',keys:['compound','fuel']}
];

// [label, minimum, maximum, step, multiplier, suffix, higher setting]
export const fields={
  compound:['干地轮胎',0,2,1,1,'','软胎抓地强但磨损快，硬胎适合长距离'],
  fuel:['起步燃油',6,90,1,1,' kg','少带油能减轻车重，也会缩短续航'],
  frontWing:['前翼负载',74,130,1,100,'%','增加前轮下压力，也增加阻力'],
  rearWing:['尾翼负载',70,138,1,100,'%','后轴更稳，直道阻力更大'],
  rideFront:['前离地间隙',28,48,1,1000,' mm','更不易触底，车底气流会改变'],
  rideRear:['后离地间隙',44,72,1,1000,' mm','增加后部离地间隙与俯角'],
  bias:['前轮制动力占比',52,62,.1,100,'%','后轮更不易抱死，前轮负担加大'],
  brakePressure:['最大制动压力',80,110,1,100,'%','相同踏板行程下制动更强'],
  engineBrake:['发动机制动',50,130,1,100,'%','收油和降挡时后轴减速更明显'],
  diffCoast:['收油差速锁止',55,150,1,100,'%','更限制左右后轮转速差，入弯偏稳'],
  diffPower:['加速差速锁止',55,150,1,100,'%','更限制出弯时单侧后轮空转'],
  spring:['弹簧刚度',78,130,1,100,'%','车身支撑增强，压路肩更颠'],
  damping:['减振器阻尼',75,135,1,100,'%','悬架运动更慢，抑制车身反复起伏'],
  rollFront:['前轴侧向载荷转移占比',40,56,.1,100,'%','前轴内外轮负荷差更大'],
  camberFront:['前轮负外倾角',1,4,.1,1,'°','增加前胎内侧负担，影响胎温分布'],
  camberRear:['后轮负外倾角',.5,3,.1,1,'°','增加后胎内侧负担，影响胎温分布'],
  toeFront:['前轮前束',-.20,.20,.01,1,'°','正值向内，负值向外'],
  toeRear:['后轮前束',-.18,.22,.01,1,'°','正值向内，负值向外'],
  radiator:['散热能力',70,130,1,100,'%','加快冷却，减轻过热造成的动力衰减']
};
export const presets={
  stock:{name:'原厂',changes:{}},
  qualifying:{name:'轻油软胎',changes:{compound:-1,fuel:-16}},
  speed:{name:'长直道',changes:{frontWing:-9,rearWing:-14,diffCoast:5}},
  grip:{name:'连续弯',changes:{frontWing:11,rearWing:12,damping:4}},
  stable:{name:'稳入弯',changes:{bias:1,engineBrake:-15,brakePressure:-3,diffCoast:10,rearWing:5}},
  kerbs:{name:'过路肩',changes:{rideFront:3,rideRear:4,spring:-8,damping:-4}}
};
const quantize=(k,value)=>{
  const [,lo,hi,step]=fields[k];
  return Number((lo+Math.round((clamp(value,lo,hi)-lo)/step)*step).toFixed(3));
};
export function baseline(car){
  const base={...setupFor(car.setup),bias:car.bias,compound:1,fuel:24};
  return Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,quantize(k,base[k]*f[4])]));
}
export function planFor(car,preset='stock'){
  const changes=presets[Object.hasOwn(presets,preset)?preset:'stock'].changes;
  const base=baseline(car);
  for(const [k,delta] of Object.entries(changes))base[k]=quantize(k,base[k]+delta);
  return base;
}
export function sanitize(car,values){
  const result=baseline(car);
  for(const [k,[,lo,hi]] of Object.entries(fields)){
    const v=values?.[k];
    if(Number.isFinite(v)&&v>=lo&&v<=hi)result[k]=quantize(k,v);
  }
  return result;
}
const storageKey=(car,track)=>'apex.setup.1.'+car.id+'.'+track.id;
export function loadTune(car,track,storage){
  try{return sanitize(car,JSON.parse((storage??localStorage).getItem(storageKey(car,track))));}
  catch{return baseline(car);}
}
export function saveTune(car,track,values,storage){
  const key=storageKey(car,track);
  const base=baseline(car),deltas=Object.entries(sanitize(car,values)).filter(([k,v])=>v!==base[k]);
  try{
    const db=storage??localStorage;
    if(!deltas.length)db.removeItem(key);
    else db.setItem(key,JSON.stringify(Object.fromEntries(deltas)));
    return true;
  }catch{return false;}
}
export function prepareCar(car,values){
  const base=baseline(car);
  const {bias,fuel,compound,...tune}=sanitize(car,values);
  const setup={...car.setup};
  let changed=bias!==base.bias;
  for(const [k,v] of Object.entries(tune)){
    if(v===base[k])continue;
    changed=true;
    setup[k]=v/fields[k][4];
  }
  if(!changed && fuel===base.fuel && compound===base.compound)return car;
  return {...car,custom:true,modifiedChassis:changed,fuel,compound:compounds[compound],bias:bias/100,setup:setupFor(setup),
    wing:car.wing+(tune.rearWing-base.rearWing)*.006,
    nose:(car.nose??1)+(tune.frontWing-base.frontWing)*.0025};
}
