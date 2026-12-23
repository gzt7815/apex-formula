import {routes} from '../src/circuits/data/routes.js';

// Keep the whole calendar available for instant map selection. Encode
// coordinate differences, with exact integer round-trips for each source.
// Only the Pages bundle is packed. Editable survey points stay in routes.js.
export function routeModule(){
  const sheets={};
  for(const [key,points] of Object.entries(routes)){
    const precision=[1e6,1e7,1e8,1e9].find(m=>points.every(pair=>pair.every(x=>Math.round(x*m)/m===x)));
    if(!precision)throw Error('Non-integral GPS precision in '+key);
    const bytes=[],prev=[0,0];
    for(const pair of points)pair.forEach((v,i)=>{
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
      while(i<b.length)path.push([(x+=next())/m,(y+=next())/m]);
      out[key]=path;
    }
    return out;
  };
  if(JSON.stringify(unpack(sheets))!==JSON.stringify(routes))throw Error('Route conversion changed coordinates');
  return 'export const routes=('+unpack.toString()+')('+JSON.stringify(sheets)+');';
}
