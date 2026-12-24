import {recover} from './network.js';
import {assets} from './assets.js';

// The browser build redirects the four raw atlas imports here. Scripts and
// published source tests keep using the canonical per-layer collections.
// Course and timing geometry always come from the synchronous road model.
export const heights=Object.create(null),ridges=Object.create(null);
export const places=Object.create(null),waterfronts=Object.create(null);

export const courseLines=Object.create(null),courseFlags=Object.create(null);
const pending=new Map();
async function read(source){
  const path=assets().sheets[source];
  if(!path)throw Error('Missing course survey '+source);
  const url=new URL(path,document.baseURI);
  const sheet=await recover(async(retry,signal)=>{
    const src=new URL(url);
    if(retry)src.searchParams.set('retry','1');
    const response=await fetch(src,{signal,priority:'high'});
    if(!response.ok){
      const error=Error('Course survey '+source+' HTTP '+response.status);
      error.response=response;
      throw error;
    }
    return response.json();
  },error=>{
    const {status,headers}=error.response??{};
    if(status&&status!==408&&status!==429&&status<500)return null;
    const wait=Number(headers?.get('Retry-After'));
    return wait>2?null:wait>0?wait*1000:120;
  });
  if(sheet.source!==source||!sheet.heights||!sheet.ridges||!sheet.places)
    throw Error('Incomplete course survey '+source);
  if(sheet.line)courseLines[source]=sheet.line;
  if(sheet.flag)courseFlags[source]=sheet.flag;
  heights[source]=sheet.heights;
  ridges[source]=sheet.ridges;
  places[source]=sheet.places;
  if(sheet.waterfronts)waterfronts[source]=sheet.waterfronts;
}

// A preview and a quick launch share a single request. Publish a sheet as a
// unit, never as a partially populated venue, and allow retry after failure.
export function prepareSurvey({source,points}){
  if(points)return Promise.resolve();
  if(!pending.has(source)){
    pending.set(source,read(source).catch(error=>{
      pending.delete(source);
      throw error;
    }));
  }
  return pending.get(source);
}
