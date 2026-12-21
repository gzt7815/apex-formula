// WebHID takes the report ID separately. Offsets below start at the first
// common byte, after the USB ID or the Bluetooth ID, sequence and tag.
// https://github.com/nondebug/dualsense/blob/main/dualsense-explorer.html
// https://gist.github.com/Nielk1/6d54cc2c00d2201ccb8c2720ad7538db
const unit=x=>Number.isFinite(x)?Math.min(1,Math.max(0,x)):0;

// Each of ten travel zones has a separate enable bit and three force
// bits. A zero force field with its enable bit set is the lightest force.
// At low gain, rounding both pedals up to the first motor step makes
// them feel alike. Leave the early throttle travel on the return spring
// alone. L2 takes up immediately after the first zone, then firms up.
const curves={
  brakeForce:[0,2,4.3,5,5.6,6.3,6.8,7.2,7.6,8],
  throttleForce:[0,.2,.4,.6,.8,1,1.25,1.5,1.8,2.25]
};
// The settings preview and the encoder use the same quantized motor steps.
export function zoneForce(key,i,gain,knee=10,hz=0){
  if(!i||!unit(gain))return 0;
  const level=curves[key][i]+(i>=knee?1:0);
  return Math.max(hz?1:0,Math.min(8,Math.round(level*unit(gain))));
}
function trigger(view,offset,key,gain,hz,knee=10){
  if(!unit(gain)){
    view.setUint8(offset,0x05); // Explicitly release a previously armed trigger.
    return;
  }
  let mask=0,packed=0;
  for(let i=1;i<10;i++){
    const strength=zoneForce(key,i,gain,knee,hz);
    if(!strength)continue;
    mask|=1<<i;
    packed|=(strength-1)<<(3*i);
  }
  view.setUint8(offset,hz?0x26:0x21);
  view.setUint16(offset+1,mask,true);
  view.setUint32(offset+3,packed,true);
  view.setUint8(offset+9,hz);
}

export function effects({weak,strong,brakeForce,throttleForce,brakeLimit=1,abs,tc}={}){
  const data=new Uint8Array(47),view=new DataView(data.buffer);
  // Compatible rumble, motor selection and both triggers only. Never
  // change the player's audio routing, mic, light bar or player LEDs.
  data[0]=0x0f;
  data[2]=Math.round(255*unit(weak));
  data[3]=Math.round(255*unit(strong));
  trigger(view,10,'throttleForce',throttleForce,tc?24:0);
  trigger(view,21,'brakeForce',brakeForce,abs?14:0,Math.max(2,Math.round(unit(brakeLimit)*10)));
  return data;
}

// CRC-32/ISO-HDLC over the HIDP output prefix, report ID and all bytes
// before the checksum. Bluetooth requires a new sequence for each write.
export function packet(common,report,sequence){
  const data=new Uint8Array(report.size);
  if(report.id===0x02){
    data.set(common);
    return data;
  }
  data[0]=(sequence&15)<<4;
  data[1]=0x10;
  data.set(common,2);
  let crc=-1;
  for(let i=-2;i<data.length-4;i++){
    crc^=i===-2?0xa2:i===-1?report.id:data[i];
    for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  new DataView(data.buffer).setUint32(data.length-4,~crc,true);
  return data;
}

export function outputReport(device){
  for(const c of device.collections){
    if(c.usagePage!==1||c.usage!==5)continue;
    for(const {reportId:id,items} of c.outputReports){
      const size=items.reduce((bits,item)=>bits+item.reportSize*item.reportCount,0)/8;
      if(id===0x02&&(size===47||size===63))return {id,size,name:'USB'};
      if(id===0x31&&size===77)return {id,size,name:'蓝牙'};
    }
  }
}
