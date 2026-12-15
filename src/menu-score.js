// Original instrumental for the menu. All instruments are made here from
// oscillators and filtered noise. One sixteenth is exactly 3200 frames at
// 112.5 bpm so the loop never needs a tempo correction.
export const scoreRate=24000;
const step=3200,bar=16*step,bars=32,length=bars*bar;
const tau=2*Math.PI;
const sine=new Float32Array(65536);
for(let i=0;i<sine.length;i++)sine[i]=Math.sin(tau*i/65536);
const sin=x=>sine[(x*65536)&65535];
const hz=note=>440*2**((note-69)/12);

// Bass note, close-position upper voices, then notes for the moving line.
const chords={
  f:[30,[54,57,61,64,68],[61,64,66,69,73]],  // F#m9
  d:[38,[54,57,61,64],   [61,64,66,69,76]],  // Dmaj9
  a:[33,[52,57,59,61,64],[59,61,64,69,73]],  // Aadd9
  e:[40,[54,56,59,64],   [59,64,66,68,71]],  // Eadd9
  b:[35,[54,57,61,62],   [57,62,66,69,73]],  // Bm9
  s:[37,[52,56,59,64],   [59,61,64,68,71]]   // C#m7
};
const sections=['ffddaaee','ffddbbse','ddaabbfe','ffddaaes'];
// [sixteenth, voice, velocity]. Gaps leave room for the returning echoes.
const lines=[
  [[0,2,.91],[3,4,.67],[7,3,.8],[13,1,.46]],
  [[2,0,.61],[6,2,.72]],
  [[0,1,.88],[6,2,.52],[9,3,.85]],
  [[5,2,.56],[11,0,.54],[14,1,.38]],
  [[0,2,.77],[3,4,.54],[7,3,.74],[10,2,.56]],
  [[2,0,.48],[6,1,.64],[12,3,.5]],
  [[1,4,.67],[4,3,.58],[10,1,.72]],
  [[3,2,.52],[8,0,.54]]
];

function instruments(){
  const bank=new Map();
  let seed=84181;
  function noise(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/2147483648-1;
  }
  return (kind,note=0,steps=1)=>{
    const key=kind+' '+note+' '+steps;
    if(bank.has(key))return bank.get(key);
    const sustain=steps*step/scoreRate;
    const seconds={pad:sustain+1.13,bass:sustain+.066,key:1.45,kick:.44,rim:.31,hat:.128,brush:.38,swell:1.36}[kind];
    const pcm=new Float32Array(Math.round(seconds*scoreRate));
    const freq=hz(note);
    let low=0,mid=0;
    for(let i=0;i<pcm.length;i++){
      const t=i/scoreRate,p=freq*t;
      let sample;
      if(kind==='pad'){
        const onset=Math.min(1,t/.30);
        const release=Math.max(0,t-sustain)/1.13;
        const amp=onset*onset*(3-2*onset)*(1-release)**2*(.85+.15*sin(t*.67+note*.17));
        const phase=p+.006*sin(t*1.4+note*.31);
        sample=amp*(.50*sin(phase)+.36*sin(phase*1.0029+.24)+.13*sin(2*phase)+.054*sin(3*phase));
      }else if(kind==='bass'){
        const phase=p+.035*(1-Math.exp(-t*53));
        const amp=(1-Math.exp(-t*186))*(.59+.41*Math.exp(-t*6))*Math.max(0,1-Math.max(0,t-sustain)/.066)**2;
        sample=amp*(.70*sin(phase)+.34*sin(phase*2)+(.11+.24*Math.exp(-t*17))*sin(phase*3));
      }else if(kind==='key'){
        const strike=Math.exp(-t*14),amp=(1-Math.exp(-t*380))*Math.exp(-t*3.85);
        const phase=p+(.034+.095*strike)*sin(2.002*p);
        sample=amp*(.70*sin(phase)+.21*sin(2.005*p)+.11*strike*sin(4.02*p)+.12*sin(p*.998));
      }else if(kind==='kick'){
        const phase=51*t+2.25*(1-Math.exp(-t*52));
        sample=(sin(phase)+.21*sin(phase*2)*Math.exp(-t*21))*Math.exp(-t*12)+.10*noise()*Math.exp(-t*350);
      }else{
        const n=noise();
        low+=.19*(n-low);mid+=.75*(n-mid);
        const band=mid-low,high=n-mid;
        if(kind==='rim'){
          sample=(.5*sin(t*209)+.18*sin(t*318))*Math.exp(-t*36)
            +(.61*band+.52*high)*Math.exp(-t*19)*(1+.42*sin(t*74));
        }else if(kind==='swell'){
          sample=(.75*band+.32*high)*Math.sin(Math.PI*(t/seconds)**3)**2;
        }else{
          sample=(high+.10*band+.053*sin(t*5981)*sin(t*8371))*Math.exp(-t*(kind==='hat'?67:16));
        }
      }
      // Every sampled attack and tail starts/ends at zero, including hats.
      pcm[i]=sample*Math.min(1,i/28,(pcm.length-1-i)/210);
    }
    bank.set(key,pcm);
    return pcm;
  };
}

export function renderScore(){
  const left=new Float32Array(length),right=new Float32Array(length);
  const sound=instruments();
  // Mix *through* the loop boundary. Chord releases, room reflections and
  // pickups from the final bar are already present on the first downbeat.
  function mix(pcm,at,level,pan=0){
    const l=level*Math.sqrt(1-pan),r=level*Math.sqrt(1+pan);
    let j=(Math.round(at*step)+length)%length;
    for(let i=0;i<pcm.length;i++){
      left[j]+=pcm[i]*l;right[j]+=pcm[i]*r;
      if(++j===length)j=0;
    }
  }
  for(let b=0;b<bars;b++){
    const part=b>>3,pos=b%8,start=b*16;
    const [root,voices,keys]=chords[sections[part][pos]];
    const quiet=part===2&&pos<4 || b===31;
    const full=part===1 || part===3&&pos<7;
    const pair=pos%2===0 && sections[part][pos]===sections[part][pos+1];
    if(pos%2===0 || !chordHeld(b)){
      voices.forEach((note,i)=>{
        const pan=[-.35,.42,-.57,.31,.14][i];
        const pad=sound('pad',note,pair?31:15);
        mix(pad,start-.68+i*.069,.094,pan);
        mix(pad,start-.47+i*.069,.038,-pan);
      });
    }
    // The kick and bass leave each other space on each downbeat.
    const pattern=quiet?[[0,10,0,.73]]:full?
      [[.38,3,0,1],[5.92,1.6,12,.62],[8.35,2.3,0,.92],[11,1.24,0,.77],[14,1,12,.48]]:
      [[.32,4.6,0,.91],[7,2.5,0,.75],[11.9,2.45,12,.46]];
    for(const [at,duration,interval,v] of pattern)mix(sound('bass',root+interval,duration),start+at,.31*v);
    if(!quiet){
      const hits=full?[0,6,8,14]:pos%2?[0,7,10]:[0,8];
      for(const k of hits)mix(sound('kick'),start+k,k%8?.23:.33);
      if(part!==0||pos>1){
        for(const k of [4,12])mix(sound('rim'),start+k+.053,.168,k===4?-.09:.12);
        if(full&&pos%2)mix(sound('rim'),start+15.09,.046,-.22);
      }
      for(let k=2;k<16;k+=2){
        mix(sound(k===14&&pos%2?'brush':'hat'),start+k+.042,k%4?.165:.077,k%4?.32:-.23);
        if(full&&k%4)mix(sound('hat'),start+k+1.10,.063,-.31);
      }
    }
    if(part===2 && pos<4 || pos===7)mix(sound('swell'),start+6,.048,pos%2?-.41:.4);
    if(b!==31){
      const line=lines[(pos+(part===1?4:0))%8];
      for(const [at,voice,v] of line){
        if(quiet && at>6)continue;
        const key=sound('key',keys[voice]+(part===2&&pos>=4?12:0));
        const when=start+at+(at%2?.052:0);
        const amp=(part===2?.131:.177)*v;
        mix(key,when,amp,pos%2?-.18:.12);
        mix(key,when+3,amp*.26,-.64);
        mix(key,when+6,amp*.14,.63);
        mix(key,when+9,amp*.066,-.22);
      }
    }
    if(full){
      for(const k of [2,6,10,13]){
        const note=voices[(k+pos)%voices.length];
        mix(sound('key',note),start+k+.04,.052,k>8?-.51:.47);
      }
    }
  }
  // Softly round coincident transients without pumping the entire mix.
  for(const channel of [left,right]){
    for(let i=0;i<channel.length;i++){
      const v=channel[i]*1.24;
      channel[i]=v/Math.sqrt(1+v*v*1.4);
    }
  }
  return [left,right];
}

function chordHeld(b){
  const line=sections[b>>3];
  return b%8>0&&line[b%8]===line[b%8-1];
}

// Render once off the UI thread. Only the native looping buffer runs while
// browsing the paddock. No external samples, audio requests or timing ticks.
if(typeof DedicatedWorkerGlobalScope!=='undefined' && self instanceof DedicatedWorkerGlobalScope){
  const channels=renderScore();
  self.postMessage({channels,rate:scoreRate},channels.map(channel=>channel.buffer));
}
