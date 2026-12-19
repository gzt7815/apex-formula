// The browser build redirects the four raw atlas imports here. Scripts and
// published source tests keep using the canonical per-layer collections.
// Course and timing geometry always come from the synchronous road model.
export const heights=Object.create(null),ridges=Object.create(null);
export const places=Object.create(null),waterfronts=Object.create(null);

const sheets=APEX_SURVEYS;
const pending=new Map();
async function read(source){
  const path=sheets[source];
  if(!path)throw Error('Missing course survey '+source);
  const response=await fetch(new URL(path,document.baseURI));
  if(!response.ok)throw Error('Course survey '+source+' HTTP '+response.status);
  const sheet=await response.json();
  if(sheet.source!==source||!sheet.heights||!sheet.ridges||!sheet.places)
    throw Error('Incomplete course survey '+source);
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
