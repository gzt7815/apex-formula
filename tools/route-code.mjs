import {routes} from '../src/circuits/data/routes.js';
import {widths} from '../src/circuits/data/widths.js';

// Keep the whole calendar available for instant map selection. Encode
// signed differences, preserving the exact survey values. GPS has two
// interleaved coordinates. Width has one channel in integer millimetres.
// Only the Pages bundle is packed. Source and download remain readable.
export function surveyModule(name){
  const scalar=name==='widths',data=scalar?widths:routes;
  const sheets={};
  for(const [key,points] of Object.entries(data)){
    const precision=scalar?1:[1e6,1e7,1e8,1e9].find(m=>points.every(pair=>pair.every(x=>Math.round(x*m)/m===x)));
    if(!precision)throw Error('Non-integral GPS precision in '+key);
    const bytes=[],prev=[0,0];
    for(const point of points)(scalar?[point]:point).forEach((v,i)=>{
      const x=Math.round(v*precision),d=x-prev[i];
      prev[i]=x;
      let n=d<0?-d*2-1:d*2;
      while(n>=128){bytes.push(128+n%128);n=Math.floor(n/128);}
      bytes.push(n);
    });
    sheets[key]=[precision,Buffer.from(bytes).toString('base64')];
  }
  const unpack=(data)=>{
    const out={};
    for(const [key,[m,encoded]] of Object.entries(data)){
      const b=atob(encoded),path=[];
      let i=0,x=0,y=0;
      const next=()=>{
        let a,n=0,f=1;
        do{a=b.charCodeAt(i++);n+=(a&127)*f;f*=128;}while(a&128);
        return n%2?-(n+1)/2:n/2;
      };
      if(m===1)while(i<b.length)path.push(x+=next());
      else while(i<b.length)path.push([(x+=next())/m,(y+=next())/m]);
      out[key]=path;
    }
    return out;
  };
  if(JSON.stringify(unpack(sheets))!==JSON.stringify(data))throw Error('Lossy circuit data conversion: '+name);
  return 'export const '+name+'=('+unpack.toString()+')('+JSON.stringify(sheets)+');';
}
