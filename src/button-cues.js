// Original menu sounds. The switch, housing and air all share one short
// mono buffer, so a phone speaker keeps the impact and the pitch gesture.
export const buttonRate=24000;
// Duration (ms), contact resonance, body resonance, weight, sweep (Hz).
const voices={
  move:   [42, 1880,410,.35],
  tap:    [82, 1440,238,.78],
  select: [142,1320,165,.94,415,660],
  back:   [124, 986,138,.79,554,277],
  start:  [236,1175, 92,1,  165,740]
};
const sin=cycles=>Math.sin(2*Math.PI*cycles);
const decay=x=>Math.exp(-x);

export function renderButton(kind){
  const [ms,metal,body,weight,from,to]=voices[kind];
  const pcm=new Float32Array(ms*buttonRate/1000);
  const start=kind==='start';
  // Two inharmonic contacts a few milliseconds apart, like a paddle
  // snapping into its detent. The second strike is lighter and shorter.
  function contact(t){
    if(t<0)return 0;
    const p=metal*t;
    return (.17*sin(p)+.105*sin(1.71*p)+.065*sin(2.79*p))*decay(t*248);
  }
  let seed=127,lo=0,hi=0,vent=0;
  for(let i=0;i<pcm.length;i++){
    const t=i/buttonRate,u=i/pcm.length;
    seed=Math.imul(seed,1664525)+1013904223|0;
    const n=seed/2147483648;
    lo+=.17*(n-lo);hi+=.83*(n-hi);
    const air=hi-lo;
    const snap=contact(t)+.52*contact((t-.008)*1.24)+.32*air*decay(235*t);
    // The initial pitch drop gives the switch housing some mass.
    // Keep the second harmonic for small speakers with no deep bass.
    const p=body*t+1.35*(1-decay(114*t));
    let hit=(.31*sin(p)+.13*sin(2*p+.035)+.05*sin(3.04*p))*decay(5.7*u);
    if(from){
      const sweep=t*(from+(to-from)*u*.5);
      const swell=Math.sin(Math.PI*u);
      // A narrow rush of air follows the pitch, opening on launch and
      // closing on return. Reserve the brightest noise for the contact.
      vent+=(.24+.00043*(from+(to-from)*u))*(n-vent);
      hit+=swell*swell*((vent-lo)*(start?.34:.14)+(.08*sin(sweep)+.028*sin(2*sweep))*decay(1.1*u));
    }
    if(start&&t>.043){
      const s=t-.043,q=82*s+1.7*(1-decay(62*s));
      hit+=.6*contact(s)+(.22*sin(q)+.095*sin(2*q))*decay(22*s);
    }
    pcm[i]=weight*(hit+snap)*Math.min(1,i/9,(pcm.length-1-i)/144);
  }
  return pcm;
}
