import { widths } from './data/widths.js';
import { clamp } from '../physics/spec.js';

// Elevation relative to the timing line in metres. Published extrema and
// landmarks constrain these interpolations. Crossfall is dz/dy (+y left).
// Intermediate stations and individual bank angles are estimates, not scans.
const layouts={
  shanghai:{
    start:188,min:13,max:20,bias:1.12,
    heights:[[0,0],[174,0],[340,.96],[628,6.4],[758,-.18],[913,-.55],[1195,.17],
      [1430,1.2],[1870,-.5],[2180,.1],[2510,1.52],[2915,-.45],[3140,.23],
      [3420,1.2],[3850,-1],[4330,-.76],[4600,.15],[4920,.8],[5220,0],[5451,0]],
    banks:[[0,0],[225,0],[380,.032],[580,.047],[666,0],[746,-.041],[905,-.019],[1060,0],
      [1160,.014],[1250,0],[1380,.033],[1515,0],[1760,-.02],[1910,-.034],[2050,0],
      [2180,.035],[2330,0],[2430,-.028],[2620,0],[2910,-.026],[3010,0],
      [3120,.051],[3230,.103],[3320,.118],[3460,.021],[3600,0],[4470,0],[4640,.031],
      [4790,0],[5010,-.032],[5160,0],[5451,0]]
  },
  monza:{
    start:310,min:10,max:12,bias:1.2,
    surveyProfile:true,
    // The old oval crosses on the approach to the hollow. The lowest
    // point of the GP circuit is at Alboreto, not under the bridge.
    heights:[[0,1.34],[600,4.67],[1000,6.59],[1550,9.1],[1780,9.75],[2200,7.17],
      [2700,5.39],[3000,5.64],[3100,3.92],[3200,1.38],[3270,.46],[3310,.39],
      [3370,1.23],[3450,2.54],[3500,3.17],[3630,3.7],[3800,2.77],[4000,1.97],
      [4200,.57],[4750,-2.48],[4900,-3.05],[5050,-2.68],[5230,-1.65],[5510,-.12],
      [5670,.7],[5793,1.34]],
    banks:[[0,0],[515,0],[610,.024],[640,0],[670,-.028],[733,0],[1010,.029],[1390,.019],
      [1570,0],[1830,-.016],[1860,0],[1895,.02],[2010,0],[2220,.025],[2365,0],
      [2560,.036],[2720,0],[3180,-.008],[3530,0],[3660,-.025],[3750,.019],[3860,-.025],
      [3970,0],[4650,0],[4850,.038],[5000,.044],[5220,.014],[5450,0],[5793,0]]
  },
  spielberg:{
    start:121,min:12,max:13,bias:1.13,
    surveyProfile:true,
    // Survey metres before the 90 m control-line rotation. Scale the
    // telemetry trace to the 65 m local range, keeping Remus uphill.
    heights:[[0,0],[125,1.9],[250,9.1],[375,17.95],[500,19.2],[613,19.1],
      [750,21.9],[875,25.4],[1000,33.1],[1125,46.45],[1250,61.55],[1340,65],
      [1380,64.8],[1500,60.1],[1625,54.9],[1750,51.8],[1875,47.4],[2000,41.4],
      [2125,34.1],[2250,29.3],[2375,30.8],[2500,32.75],[2625,30.35],[2750,20.4],
      [2875,12.9],[3000,13.7],[3125,15.4],[3250,18.2],[3375,23.1],[3500,23.9],
      [3625,21.3],[3750,14.8],[3875,5.8],[4000,2.6],[4125,.8],[4250,0],[4326,0]],
    banks:[[0,0],[212,0],[332,.029],[442,0],[885,0],[1020,-.019],[1160,0],[1280,.018],
      [1380,0],[1930,0],[2095,-.032],[2190,-.014],[2330,.018],[2440,0],
      [2630,-.04],[2760,0],[2900,-.034],[3000,0],[3110,.019],[3230,0],[3510,0],
      [3660,.038],[3770,0],[3890,.026],[4028,0],[4326,0]]
  },
  // These three width curves are original game estimates (full width in m),
  // separate from the older, digitised TUM width table.
  silverstone:{
    width:[[0,15],[485,15],[900,13.5],[1110,12.5],[1340,14],[1720,14.6],[2010,13.4],
      [2250,12.8],[2760,15],[3090,14.5],[3730,13.4],[4020,12.8],[4300,14.2],
      [4850,15],[5120,14],[5540,13],[5780,15],[5891,15]],
    surveyProfile:true,
    heights:[[0,0],[175,1.85],[350,4.6],[525,6.22],[700,8.49],[875,8.92],[1050,10],
      [1400,10],[1575,9.9],[1750,9.15],[1930,7.15],[2100,7.3],[2450,5.8],
      [2625,6.1],[2975,8.4],[3325,10.54],[3500,10.83],[3675,9.4],[3850,9.8],
      [4025,7.8],[4200,6.4],[4550,4.6],[4725,3.17],[4900,4.52],[5075,6.88],
      [5250,3.22],[5425,1.78],[5600,1.5],[5775,.01],[5891,0]],
    banks:[[0,0],[375,0],[450,.025],[535,0],[610,-.021],[745,0],[1000,0],[1070,-.022],
      [1330,0],[1930,-.028],[2095,0],[2200,.023],[2420,0],[3120,.029],[3290,0],
      [3620,-.027],[3682,0],[3740,.025],[3810,0],[3880,-.024],[3960,0],
      [4060,.023],[4155,0],[4240,-.019],[4335,0],[5045,.033],[5350,0],
      [5530,-.019],[5570,0],[5770,.024],[5860,0],[5891,0]]
  },
  spa:{
    width:[[0,15.2],[375,14],[470,14.5],[930,12.5],[1110,12],[1320,12.7],
      [1780,13.6],[2300,14.2],[2490,12.5],[3030,11.6],[3300,12.5],[3920,12.3],
      [4450,12.8],[4720,12.5],[5000,12.4],[5600,13.1],[6120,13.5],[6720,12.8],[6920,15.2],[7004,15.2]],
    surveyProfile:true,
    // Eau Rouge compression, Raidillon crest and the long descent through
    // Pouhon. Heights are relative to the control line, not absolute GPS.
    heights:[[0,0],[200,3.84],[300,7.16],[380,8.2],[455,4.83],[535,-.53],
      [650,-7.72],[900,-20.35],[970,-23.31],[1000,-24.49],[1030,-25.05],
      [1060,-24.67],[1090,-22.5],[1120,-19.24],[1150,-15.26],[1180,-10.92],
      [1210,-7.05],[1240,-3.92],[1270,-1.61],[1320,1.11],[1390,4.27],
      [1645,15.87],[1935,28.93],[2225,42.19],[2370,48.7],[2515,53.04],
      [2660,53.72],[2805,50.1],[2950,42.58],[3240,22.01],[3530,1.78],
      [3820,-18.46],[3965,-28.12],[4110,-35.84],[4255,-39.14],[4400,-38.46],
      [4545,-37.35],[4690,-37.87],[4835,-40.36],[4980,-45.1],[5125,-48.24],
      [5270,-45.42],[5560,-36.49],[5850,-30.23],[6140,-22.79],[6285,-19.59],
      [6430,-17.49],[6575,-12.7],[6720,-7.78],[6865,-2.87],[7004,0]],
    banks:[[0,0],[359,0],[408,.027],[480,0],[1020,0],[1063,-.031],[1120,0],
      [1175,.032],[1257,0],[1300,-.02],[1405,0],[2424,.029],[2470,0],[2513,-.024],
      [2580,0],[2674,.022],[2760,0],[3090,.031],[3220,0],[3310,-.018],[3400,0],
      [3825,-.026],[3970,-.033],[4200,0],[4520,.024],[4600,0],[4670,-.023],[4770,0],
      [4960,.026],[5100,0],[5200,.019],[5310,0],[5860,-.025],[5985,-.021],[6088,0],
      [6200,-.027],[6360,0],[6740,.026],[6783,0],[6815,-.018],[6880,0],[7004,0]]
  },
  interlagos:{
    width:[[0,14.3],[300,14.3],[475,12.5],[780,13.6],[1260,14.2],[1510,13.1],
      [1765,12.7],[2040,12],[2300,11.5],[2765,11.4],[3025,12.6],[3310,12.9],
      [3720,13.8],[4190,14.3],[4309,14.3]],
    surveyProfile:true,
    heights:[[0,0],[100,3],[195,4.5],[280,5.28],[325,5.1],[373,2.7],[400,.1],
      [440,-5.5],[481,-8.8],[521,-10.7],[621,-13],[764,-15.05],[923,-18.4],[1080,-22.3],
      [1200,-25.9],[1300,-27.4],[1440,-31],[1560,-37.4],[1605,-37.6],[1750,-36.4],
      [1880,-30.4],[2040,-22],[2150,-15.4],[2280,-12],[2370,-12.6],[2480,-19],
      [2550,-19.5],[2660,-15.1],[2770,-11.25],[2870,-13.32],[3020,-23.92],[3150,-29.7],
      [3267,-27],[3340,-24.4],[3410,-19.3],[3550,-5.86],[3660,.14],[3790,2.54],
      [3930,.63],[4060,-.8],[4180,-2.23],[4230,-1.92],[4309,0]],
    banks:[[0,0],[282,0],[367,-.043],[438,0],[473,.028],[516,0],[660,-.034],
      [810,0],[1390,0],[1450,-.028],[1520,0],[1610,-.018],[1770,0],[2055,.041],
      [2240,.024],[2280,0],[2350,.023],[2412,0],[2495,-.031],[2620,0],
      [2770,.031],[2840,0],[2980,-.021],[3150,0],[3300,-.033],[3380,0],
      [3450,-.026],[3660,-.033],[3820,-.011],[3950,0],[4040,-.026],[4220,0],[4309,0]]
  }
};

function curve(nodes,d){
  for(let i=1;i<nodes.length;i++){
    const [end,h]=nodes[i];
    if(end<d) continue;
    const [start,z]=nodes[i-1], f=Math.PI/(end-start),a=f*(d-start);
    return [z+(h-z)*.5*(1-Math.cos(a)),(h-z)*.5*f*Math.sin(a)];
  }
  return [0,0];
}

// For stations along a sustained grade, a cosine segment would flatten
// the road at every sample. Monotone Hermite slopes keep crests and
// hollows, with a continuous first derivative across survey stations.
function roadGrade(nodes){
  const slope=nodes.map(([d,z],i)=>{
    if(!i||i===nodes.length-1)return 0;
    const [a,u]=nodes[i-1],[b,v]=nodes[i+1];
    const left=(z-u)/(d-a),right=(v-z)/(b-d);
    if(left*right<=0)return 0;
    const r=2*(b-d)+d-a,l=2*(d-a)+b-d;
    return (r+l)/(r/left+l/right);
  });
  // Keep the grade across the survey seam on a sloping start straight.
  const n=nodes.length-1,first=(nodes[1][1]-nodes[0][1])/(nodes[1][0]-nodes[0][0]);
  const last=(nodes[n][1]-nodes[n-1][1])/(nodes[n][0]-nodes[n-1][0]);
  if(first*last>0)slope[n]=slope[0]=2*first*last/(first+last);
  return d=>{
    const j=nodes.findIndex(([s],i)=>i>0&&s>=d);
    if(j===-1)return [0,0];
    const [s,z]=nodes[j-1],[e,h]=nodes[j],w=e-s,t=(d-s)/w;
    const a=slope[j-1],b=3*(h-z)/w-2*a-slope[j],c=a+slope[j]-2*(h-z)/w;
    return [z+t*w*(a+t*(b+t*c)),a+t*(2*b+3*t*c)];
  };
}

// TUM station zero and our timing line differ. Filter the satellite
// silhouette, rescale for its systematic under-read, then honour the
// published range. Smooth width changes before generating either edge.
export function prepareSections(config,line,step,station=d=>d) {
  const spec=layouts[config.id]??config.profileData,table=widths[config.id];
  if(config.profileData){
    const heights=spec.heights.map(([d,v])=>[station(d),v]);
    const width=spec.width.map(([d,v])=>[station(d),v]);
    const elevation=config.surveyProfile?roadGrade(heights):d=>curve(heights,d);
    const banks=line.map(({k},i)=>{
      const d=i*step;
      if(d<135||d>config.length-135)return 0;
      if(config.id==='monaco'&&d>station(2010)&&d<station(2250))return 0;
      const urban=config.street||config.urban&&d>=config.urban[0]&&d<=config.urban[1];
      return -Math.tanh(100*k)*(urban?.014:.035);
    });
    // Signed dz/dy, before the station rotation. Preserve the full bank
    // through the apex with gentle easements into neighbouring crossfalls.
    // Jeddah's 12 is in degrees, Madrid's 24 and Yas's 5 in percent.
    const bank={
      madrid:[2135,2340,2600,2840,.24],
      jeddah:[2160,2330,2440,2645,-Math.tan(Math.PI/15)],
      abudhabi:[3370,3510,3640,3790,-.05],
      bahrain:[2390,2460,2590,2640,.026]
    }[config.id];
    if(bank){
      const [a,b,c,e]=bank.slice(0,4).map(d=>station(config.surveyProfile?d*config.length/config.scaleFrom:d));
      for(let i=0;i<banks.length;i++){
        const d=i*step,t=clamp(Math.min((d-a)/(b-a),(e-d)/(e-c)),0,1);
        banks[i]+=(bank[4]-banks[i])*t*t*(3-2*t);
      }
    }
    const cross=banks.map((_,i)=>{
      let sum=0;
      for(let j=-15;j<=15;j++)sum+=banks[(i+j+banks.length)%banks.length]*(16-Math.abs(j));
      return sum/256;
    });
    return line.map((_,i)=>{
      const d=i*step,[z,slope]=elevation(d),n=line.length;
      return {z,slope,cross:cross[i],rate:(cross[(i+1)%n]-cross[(i+n-1)%n])/(2*step),edge:curve(width,d)[0]/2+(line[i].flare??0)};
    });
  }
  if(spec.width){
    const remap=nodes=>nodes.map(([d,value])=>[station(d),value]);
    const heights=remap(spec.heights),banks=remap(spec.banks),width=remap(spec.width);
    const elevation=spec.surveyProfile?roadGrade(heights):d=>curve(heights,d);
    return line.map((_,i)=>{
      const d=i*step,[z,slope]=elevation(d),[cross,rate]=curve(banks,d);
      return {z,slope,cross,rate,edge:curve(width,d)[0]/2};
    });
  }
  const elevation=spec.surveyProfile?roadGrade(spec.heights):d=>curve(spec.heights,d);
  return line.map((_,i)=>{
    const d=i*step;
    const [z,slope]=elevation(d);
    const [cross,rate]=curve(spec.banks,d);
    const u=(d+spec.start)/config.length*table.length, j=Math.floor(u);
    let sum=0;
    for(let k=-7;k<=7;k++){
      const a=(j+k+table.length)%table.length;
      sum+=(8-Math.abs(k))*(table[a]+(u-j)*(table[(a+1)%table.length]-table[a]));
    }
    let width=sum*spec.bias/64000;
    if(config.id==='shanghai' && Math.abs(d-4630)<112)
      width=Math.max(width,14+5.8*Math.cos((d-4630)*Math.PI/224)**2);
    return {z,slope,cross,rate,edge:clamp(width,spec.min,spec.max)/2};
  });
}

export function sectionAt(track,d,y=0) {
  const t=d/track.step,i=Math.min(track.sections.length-1,Math.floor(t));
  const a=track.sections[i],b=track.sections[(i+1)%track.sections.length];
  const lerp=k=>a[k]+(t-i)*(b[k]-a[k]);
  const edge=lerp('edge'),cross=lerp('cross');
  const span=clamp(y,-edge-2,edge+2);
  return {edge,z:lerp('z')+span*cross,cross:span===y?cross:0,
    slope:(lerp('slope')+span*lerp('rate'))/Math.max(.45,1-track.line[i].k*span)};
}
