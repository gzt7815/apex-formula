import {prepareSurvey} from '../startup/survey-store.js';
import {mapPath} from './map-outline.js';

export function courseMap(track,highlight) {
  const {d,viewBox}=mapPath(track);
  const start=track.at(0);
  const r=Math.max(...viewBox.split(' ').slice(2).map(Number))*.023;
  let line='<path d="'+d+'"/>';
  if(track.sectors?.length===3){
    const ends=[...track.sectors,track.length];
    const xy=d=>{const p=track.at(d);return p.x.toFixed(1)+' '+(-p.y).toFixed(1);};
    line=track.sectors.map((lo,i)=>{
      const points=[xy(lo)];
      for(let d=lo+6;d<ends[i+1];d+=6)points.push(xy(d));
      points.push(xy(ends[i+1]));
      return '<path class="split-'+i+'" d="M'+points.join('L')+'"/>';
    }).join('');
  }
  if(highlight){
    const [low,high]=highlight,points=[];
    for(let d=low;d<=high;d+=2){
      const p=track.at(d);
      points.push(p.x.toFixed(1)+' '+(-p.y).toFixed(1));
    }
    line+='<path class="lesson-sector" d="M'+points.join('L')+'"/>';
  }
  if(track.sectors)line+='<g class="tour" visibility="hidden"><circle r="'+r*.91+
    '" fill="#fff" fill-opacity=".23"/><circle r="'+r*.51+'" fill="#fff" stroke="#121315" stroke-width="'+r*.16+'"/></g>';
  return '<svg aria-hidden="true" viewBox="'+viewBox+'"><path class="map-rail" d="'+d+'"/>'+line+
    '<circle fill="#fff" stroke="#111" stroke-width="'+r*.29+'" cx="'+start.x+'" cy="'+(-start.y)+'" r="'+r+'"/></svg>';
}

// Only advance the visible map marker. The long fallback SVGs stay in the
// DOM beneath WebGL and on inactive screens, where SMIL would keep sampling
// an entire path even on frames which never display it.
function routeMarker(host,track){
  const dot=host?.querySelector('.tour');
  if(!dot||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const steps=128,ds=track.length/steps,timeline=[0];
  for(let j=0;j<steps;j++){
    let bend=0;
    for(const u of [.1,.5,.9,1.3])bend=Math.max(bend,Math.abs(track.at((j+u)*ds).k));
    timeline.push(timeline[j]+ds/Math.max(16,Math.min(87,Math.sqrt(28/Math.max(.0001,bend)))));
  }
  let last=0,frame;
  const start=performance.now();
  function tick(now){
    if(!dot.isConnected||host.dataset.survey==='ready')return;
    if(!last||now-last>=32){
      last=now;
      const t=(Math.max(0,now-start)*.009)%timeline.at(-1);
      let i=0;
      while(i<steps-1&&timeline[i+1]<t)i++;
      const p=track.at(ds*(i+(t-timeline[i])/(timeline[i+1]-timeline[i])));
      dot.setAttribute('transform','translate('+p.x+' '+(-p.y)+')');
      dot.setAttribute('visibility','visible');
    }
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
  return ()=>cancelAnimationFrame(frame);
}

// The SVG route and the event controls work before the 3D survey arrives.
// A quick switch during a download must not resurrect a dismissed panel.
export function surveyPanel(){
  let table,timer,stopMarker,disposed=false,ticket=0;
  return {
    activate(host,track){
      const current=++ticket;
      clearTimeout(timer);
      table?.activate(null);
      stopMarker?.();
      if(!host||disposed)return;
      stopMarker=routeMarker(host,track);
      const open=async()=>{
        try{
          const [{circuitTable}]=await Promise.all([import('./circuit-table.js'),prepareSurvey(track)]);
          if(current!==ticket||disposed)return;
          table??=circuitTable();
          table.activate(host,track);
        }catch(e){
          if(current===ticket&&!disposed)console.warn('3D 赛道图暂时不可用，已保留路线图',e);
        }
      };
      // The route is visible immediately. Avoid a second WebGL context
      // if the driver goes straight from the event card to the grid.
      if(table||host.id==='survey-map')open();
      else timer=setTimeout(open,390);
    },
    dispose(){disposed=true;stopMarker?.();clearTimeout(timer);table?.dispose();}
  };
}
