// The browser build redirects the four raw atlas imports here. Scripts and
// published source tests keep using the canonical per-layer collections.
// Course and timing geometry always come from the synchronous road model.
export const heights=Object.create(null),ridges=Object.create(null);
export const places=Object.create(null),waterfronts=Object.create(null);

export const courseLines=Object.create(null);
const sheets=APEX_SURVEYS;
const pending=new Map();
async function read(source){
  const path=sheets[source];
  if(!path)throw Error('Missing course survey '+source);
  const url=new URL(path,document.baseURI);
  let sheet;
  for(let attempt=0;attempt<2;attempt++){
    let response;
    try{
      response=await fetch(url,attempt?{cache:'reload'}:{});
      if(!response.ok)throw Error('Course survey '+source+' HTTP '+response.status);
      sheet=await response.json();
      break;
    }catch(error){
      const status=response?.status;
      const transient=!status||status===408||status===429||status>=500||response.ok;
      if(attempt||!transient||navigator.onLine===false)throw error;
      const wait=Number(response?.headers.get('Retry-After'));
      if(wait>2)throw error;
      await new Promise(done=>setTimeout(done,wait>0?wait*1000:120));
    }
  }
  if(sheet.source!==source||!sheet.heights||!sheet.ridges||!sheet.places)
    throw Error('Incomplete course survey '+source);
  if(sheet.line)courseLines[source]=sheet.line;
  heights[source]=sheet.heights;
  ridges[source]=sheet.ridges;
  places[source]=sheet.places;
  if(sheet.waterfronts)waterfronts[source]=sheet.waterfronts;
}

// A preview and a quick launch share a single request. Publish a sheet as a
// unit, never as a partially populated venue, and allow retry after failure.
export function prepareSurvey({source}){
  if(!pending.has(source)){
    pending.set(source,read(source).catch(error=>{
      pending.delete(source);
      throw error;
    }));
  }
  return pending.get(source);
}
