import {generations} from '../../src/cars/generations.js';
import {specFor,wingName} from '../../src/physics/formula-specs.js';
import {energyMap} from '../../src/physics/energy-2026.js';

// These are citations only. No fetches, downloaded photography or
// third-party players are needed to browse or drive the collection.
const sources={
  apex:[
    ["SF-26 发布表 · 转载","https://pitlaneitalia.com/wp-content/uploads/2026/01/sf-26_scheda_tecnica_c23dc5b1-bb88-441f-89b4-d266030cde49.pdf"],
    ["F1 发布图","https://www.formula1.com/en/latest/article/gallery-check-out-every-angle-of-ferraris-2026-f1-car.7HdOPtJJwN5VHJ8XAWVtuS"],
    ["FIA 规则 C5","https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_21_-_2026-10-19.pdf#page=64"],
    ["FIA 轮圈尺寸","https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_21_-_2026-10-19.pdf#page=111"],
    ["倍耐力轮胎","https://press.pirelli.com/pirelli-reveals-2026-f1-tyres-a-fresh-logo-design-and-new-compounds/"]
  ],
  sf25:[
    ["SF-25 技术表 · 转载","https://www.scuderiaferraritoronto.club/data/magazine/sfc_toronto_magazine_2025.pdf#page=49"],
    ["FIA 规则","https://www.fia.com/sites/default/files/documents/fia_2025_formula_1_technical_regulations_-_issue_03_-_2025-04-07.pdf#page=53"],
    ["散热改件","https://www.planetf1.com/features/f1-technical-details-gallery-mexican-grand-prix"]
  ],
  rb19:[
    ["Red Bull","https://www.redbullracing.com/int-en/cars/rb19"],
    ["Honda 技术表","https://global.honda/en/F1/machine/2023_RedBullRB19/"],
    ["FIA 规则","https://api.fia.com/sites/default/files/fia_2023_formula_1_technical_regulations_-_issue_6_-_2023-04-25.pdf#page=50"]
  ],
  rb9:[
    ["Red Bull","https://www.redbullracing.com/int-en/cars/rb9"],
    ["雷诺 RS27","https://nl.media.renaultgroup.com/wp-content/uploads/2013/06/F1_motor_presskit.pdf#page=5"],
    ["FIA 规则","https://www.fia.com/sites/default/files/regulation/file/2013%20F1TECHNICAL%20REGULATIONS%20-%20PUBLISHED%20ON%2004.07.2013.pdf#page=20"]
  ],
  mp427:[
    ["McLaren 技术表","https://www.mclaren.com/racing/heritage/formula-1/cars/2012-formula-1-mclaren-mp4-27/mp4-27--technical-specifications/"],
    ["FIA 规则","https://argent.fia.com/web/fia-public.nsf/13C06BF289E0E36FC12579C9003CB5B9/%24FILE/1-2012%20TECHNICAL%20REGULATIONS%2009-03-2012.pdf#page=21"]
  ],
  bgp001:[
    ["Racecar Engineering","https://www.racecar-engineering.com/articles/brawn-bgp001-f1-2009-f1/"],
    ["FIA 规则","https://argent.fia.com/web/fia-public.nsf/7C4F8D883039AF6AC125757D00369C58/%24FILE/1-2009_F1_TECHNICAL_REGULATIONS_Showing-Alterations_17-03-2009.pdf#page=16"]
  ],
  f2004:[
    ["发布会技术表 · 转载","https://au.motorsport.com/f1/news/ferrari-launches-f2004-at-maranello/1108359/"],
    ["展车资料 · 二手来源","https://360carmuseum.com/en/museum/45/exhibit/2355"]
  ],
  mp44:[
    ["Honda 车型资料","https://global.honda/en/F1/machine/1988_McLarenHondaMP44/"],
    ["本田技术研究所 · 图 3","https://global.honda/jp/technical-review/PDF/001/001_1.pdf#page=4"],
    ["RA168E","https://global.honda/en/POWEREDbyHONDA/1988_ra168e/"]
  ]
};
const events={
  "melbourne": "australian",
  "shanghai": "chinese",
  "suzuka": "japanese",
  "miami": "miami",
  "montreal": "canadian",
  "monaco": "monaco",
  "spielberg": "austrian",
  "silverstone": "british",
  "spa": "belgian",
  "hungary": "hungarian",
  "monza": "italian",
  "madrid": "spanish*",
  "baku": "azerbaijan",
  "singapore": "singapore",
  "austin": "united_states",
  "mexico": "mexico_city",
  "interlagos": "sao_paulo*",
  "vegas": "las_vegas",
  "lusail": "qatar*",
  "abudhabi": "abu_dhabi*"
};
function bulletin(id){
  const event=events[id];
  if(!event)return;
  const host=id==='mexico'?'api':'www';
  return 'https://'+host+'.fia.com/system/files/decision-document/2026_'+event.replace('*','')+
    '_grand_prix_-_power_unit_information'+(event.endsWith('*')?'_v2':'')+'.pdf#page=2';
}

const details={
  apex:'前后推杆。低鼻通过双支柱连接前翼，窄前轮外侧留有导流面。前后翼在直道联动，制动时复位。',
  sf25:'前后拉杆。发动机罩两侧采用高散热开口配置，原型在不同站次会增减百叶。DRS 只作用于尾翼。',
  rb19:'前拉杆、后推杆。注意侧箱进气口前伸的下唇和侧箱下方的深切口。DRS 只作用于尾翼。',
  rb9:'高鼻、短跨桥与窄尾翼。KERS 满功率可持续约 6.7 秒，直道起点回正方向后再加力。',
  mp427:'平滑的高鼻与外侧排气槽。连续升挡时留意转速灯，直道上分别控制 KERS 和尾翼。',
  bgp001:'宽前翼、高窄尾翼与双层扩散器。这款车没有配备 KERS，出弯提速靠选挡和油门。',
  f2004:'低前翼、密集的导流片和四沟槽干胎。V10 在高转速输出功率，重刹时连续降挡要留意后轴。',
  mp44:'低置双涡轮 V6、短风挡与带侧开口的平直侧箱。按住加力键切至高功率，松开回节油。两种工况均有涡轮迟滞。'
};

const origins={
  apex:'770 kg 为发布表所列的含车手及液体质量。350 kW 是直流母线功率上限，模拟传动效率会降低轴端输出。',
  sf25:'车队发布表给出含车手和液体的质量。15,000 rpm 是转速上限，发动机和电机的峰值未必同时出现。',
  rb19:'红牛公开的 900 HP 未拆分动力来源。游戏按动力系统合计约 671 kW 标定。798 kg 是含车手、不含燃油的规则下限。',
  rb9:'红牛标称 750 HP。游戏按 V8 约 559 kW 另计 KERS。642 kg 是不含燃油的规则下限。',
  mp427:'车队公布的 95 kg 是发动机最低质量。整车采用当年规则下限，内燃机输出按同期 V8 估算。',
  bgp001:'整车采用 2009 年规则下限。FO 108W 的输出按同期 V8 估算，保留当年的固定尾翼。',
  f2004:'发布资料载明轴距、轮距与含车手的质量。功率点取自展车资料，尚未由原厂发动机曲线核实。',
  mp44:'本田车型资料给出 540 kg，游戏另计 70 kg 车手。504 kW 与 456 kW 为两套台架标定，按键切换是游戏操作。'
};

const digits=x=>x.toLocaleString('en-US');
const clean=x=>Math.round(x*1000)+' mm';
function record(car,track,mode){
  const C=specFor(car),id=C.model,headline=generations[id];
  const base=id==='mp44'?['本田记录车重',C.bareMass+' kg']:
    [['rb19','rb9','mp427','bgp001'].includes(id)?'规则最低质量':'发布表质量',C.dryMass+' kg'];
  const map=id==='apex'?energyMap(track):null;
  const v6=C.hybrid==='ers';
  const rows=[];
  const links=[...sources[id]];
  const group=(name,pairs)=>rows.push({name,pairs});
  if(!mode){
    group('车辆规格',[
      ['发动机',C.engine],
      ['构型',C.bank+'° V'+C.cylinders+'　'+(C.induction==='na'?'自然吸气':C.induction==='twin'?'双涡轮':'单涡轮')],
      ['排量',digits(C.cc)+' cm³'],
      ['变速箱',C.gearKph.length+' 挡　'+(id==='mp44'?'手动':'序列式')],
      base
    ]);
    const limits=[];
    if(C.regRPM)limits.push([id==='mp44'?'最高转速':'转速上限',digits(C.regRPM)+' rpm']);
    if(map)limits.push(['燃油能流上限',digits(C.energyFlow)+' MJ/h'],['电机上限 · 直流','350 kW'],['储能可用范围','4 MJ'],['轮圈全宽 · 前 / 后','334 / 420.3 mm']);
    if(v6)limits.push(['燃油流量上限',C.maxFlow+' kg/h'],['MGU-K 上限',C.motor/1000+' kW'],['储能释放 / 回收','4 / 2 MJ 每圈']);
    if(id==='rb9'||id==='rb19')limits.push(['车队标称功率',C.ratedHP+' HP']);
    if(C.hybrid==='kers')limits.push(['KERS 上限',C.motor/1000+' kW'],['每圈释放上限',C.release/1000+' kJ']);
    if(id==='bgp001')limits.push(['车身长 / 宽','4,700 / 1,800 mm'],['动能回收','未装配']);
    if(id==='f2004')limits.push(['车身长 / 宽','4,545 / 1,796 mm'],['前 / 后轮距','1,470 / 1,405 mm'],['轴距',clean(C.wheelbase)],
      ['资料功率点',C.power/1000+' kW · '+digits(C.peakRPM)+' rpm']);
    if(id==='mp44')limits.push(['燃油容量 / 增压上限','150 L · 2.5 bar'],['节油 / 高功率','456 / 504 kW'],['最低比油耗',C.economyBSFC+' g/kWh']);
    group(id==='f2004'?'发布尺寸与展车记录':'公开参数与规则限制',limits);
  }else{
    group('游戏标定',[
      ['车辆质量 · 含车手无油',C.dryMass+' kg'],
      [id==='f2004'?'轴距 · 发布值':'轴距 · 模型',clean(C.wheelbase)],
      ['自动升挡',digits(C.shiftRPM)+' rpm'],
      ['轮圈',C.rim+' 英寸'],
      ['空气动力',map?.fixedWing?'本站锁止':wingName(C)]
    ]);
    if(map){
      rows[0].pairs.push(['整轮宽度 · 估算','340 / 430 mm']);
      group(track.name+'　·　'+(map.documented?'单圈回收':'模拟回收'),[
        ['练习 / 排位',map.practice/1e6+' / '+map.qualifying/1e6+' MJ'],
        ['正赛 / 超车',map.race/1e6+' / '+map.pass/1e6+' MJ'],
        ['检测 / 激活',Math.round(map.detection)+' / '+Math.round(map.activation)+' m']
      ]);
      if(map.documented)links.unshift(['FIA 赛站通告',bulletin(track.id)]);
    }else{
      const mechanical=C.power-C.motor;
      const engine=Math.round((v6?Math.min(mechanical,(C.maxFlow/3600-.00045)*43e6*C.efficiency):mechanical)/1000);
      group('动力模拟',[
        [C.economyPower?'节油 / 高功率':v6?'内燃机设定上限':'内燃机峰值',C.economyPower?'456 / 504 kW':engine+' kW'],
        ['升挡用时',Math.round(C.upTime*1000)+' ms'],
        ['轮胎',C.grooves?'四沟槽干胎':'光头干胎']
      ]);
    }
  }
  const notes=[mode?details[id]:origins[id]];
  if(mode){
    if(map){
      notes.push((map.documented?'按 2026 年通告换算到本站长度，个别通告含暂定值。':'本场没有匹配的 2026 年通告，采用模拟参数。')+
        '正赛检测线落后前车不足一秒，过激活线后才获得超车资格。');
      if(map.street)notes.push('低速街道站的功率曲线按公开图示近似。');
    }else if(v6)notes.push('实际输出还受燃油流量、转速、温度和牵引力限制。');
    else if(C.induction==='na')notes.push('生涯赛统一使用全程备油、进站只换胎的规则。');
    notes.push('除标明出处的数值，轴距、换挡时间、空气动力和轮胎抓地均为游戏估算。');
  }
  return {id,headline,rows,links,notes};
}

function el(tag,content,extra){
  const node=document.createElement(tag);
  if(content!=null)node.textContent=content;
  if(extra)node.className=extra;
  return node;
}
document.querySelector('style[data-panel-style="technical"]').textContent=APEX_TECHNICAL_CSS;

export function vehicleSheet(dialog,vehicles,course,preview){
  const header=el('div',null,'spec-caption'),title=el('h2'),subtitle=el('span');
  title.id='sheet-heading';
  const main=el('div',null,'spec-body'),bar=el('div',null,'spec-bar'),tabs=el('div',null,'spec-tabs');
  const links=el('div',null,'spec-links');
  const button=(name,fn,id,label)=>{
    const b=el('button',name);
    b.type='button';b.onclick=fn;b.id=id;
    if(label)b.setAttribute('aria-label',label);
    return b;
  };
  let index=0,mode=0;
  const count=el('span');
  const close=button('关闭　×',()=>dialog.close(),'sheet-close','关闭技术档案');
  const specs=button('公开规格',()=>switchTab(0),'sheet-public');
  const drive=button('驾驶与调校',()=>switchTab(1),'sheet-sim');
  function step(dir){
    index=(index+dir+vehicles.length)%vehicles.length;
    preview(vehicles[index]);
    render();
  }
  function switchTab(value){mode=value;render();}
  function render(){
    const car=vehicles[index];
    const {id,headline:h,rows,notes,links:sources}=record(car,course(),mode);
    dialog.dataset.model=id;
    dialog.style.setProperty('--foil',car.accent);
    specs.setAttribute('aria-pressed',String(!mode));
    drive.setAttribute('aria-pressed',String(!!mode));
    count.textContent=String(index+1).padStart(2,'0')+' / '+String(vehicles.length).padStart(2,'0');
    subtitle.textContent=[h.make,h.year,'技术档案'].join('　/　');
    title.textContent=id==='apex'?h.type+'　·　'+h.name:h.type;
    const content=document.createDocumentFragment();
    for(const {name,pairs} of rows){
      const list=el('dl');
      for(const [label,value] of pairs)list.append(el('dt',label),el('dd',value));
      content.append(el('h3',name),list);
    }
    for(const n of notes)content.append(el('p',n));
    links.replaceChildren();
    for(const [caption,url] of sources){
      const link=el('a',caption+' ↗');
      link.target='_blank';link.rel='noreferrer noopener';
      link.href=url;
      links.append(link);
    }
    content.append(links);
    main.replaceChildren(content);main.scrollTop=0;
  }
  bar.append(button('←',()=>step(-1),'sheet-prev','上一辆'),count,
    button('→',()=>step(1),'sheet-next','下一辆'),close);
  header.append(subtitle,title);
  header.setAttribute('aria-live','polite');
  tabs.append(specs,drive);
  main.tabIndex=0;
  dialog.replaceChildren(bar,header,tabs,main);
  dialog.setAttribute('aria-labelledby',title.id);
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const b=dialog.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();
  });
  return {
    show(car){
      index=vehicles.indexOf(car);if(index<0)index=0;
      mode=0;render();dialog.showModal();close.focus({preventScroll:true});
    },
    pad(input){
      if(input.press(4)||input.press(5)){input.cue('tap');step(input.press(4)?-1:1);return;}
      if(input.press(9)){input.cue('tap');switchTab(1-mode);return;}
      const stick=input.driver.visual?.ry??0;
      if(Math.abs(stick)>.24)main.scrollBy(0,20*stick);
      input.navigate(dialog,close,()=>dialog.close());
    },
    key(e,input){
      if(e.code==='Escape'){e.preventDefault();dialog.close();return;}
      if(e.code==='PageUp'||e.code==='PageDown'){
        e.preventDefault();main.scrollBy(0,main.clientHeight*(e.code==='PageUp'?-.8:.8));return;
      }
      if(e.target===main&&['ArrowUp','ArrowDown'].includes(e.code))return;
      input.arrow(e,dialog,close);
    }
  };
}
