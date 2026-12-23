import {FrameTimes} from '../../src/graphics/frame-times.js';
import {cameraNames,qualityNames,motionNames} from '../../src/controls/preferences.js';

const size=frame=>frame.width+'×'+frame.height;
const seconds=t=>(t/1000).toFixed(1)+'s';

// The first event is throttle on a completed grid. The second trial keeps
// the same WebGL context. Capture small counters, never a synchronous readback.
export function startTrace(grid){
  let previous=grid,release;
  const changes=[size(grid)];
  return {
    end:Infinity,
    moving:false,
    release(t){this.moving=true;release=t;this.end=t+15000;},
    sample(t,image){
      const notes=[];
      if(image.width!==previous.width||image.height!==previous.height)notes.push(size(image));
      for(const [key,name] of [['programs','程序'],['textures','贴图'],['geometries','几何体']]){
        const n=image[key]-previous[key];
        if(n>0)notes.push(name+'+'+n);
      }
      if(notes.length)changes.push(seconds(t)+' '+notes.join(' '));
      previous=image;
    },
    finish(report,work,refresh){
      const spans=release>0?[['起跑灯',0,release]]:[];
      spans.push(['起步',release,release+5000],['后段',release+5000,Infinity]);
      let i=0,t=0;
      this.rows=spans.map(([name,from,to])=>{
        const slice=new FrameTimes();
        slice.complete(t);
        // Charge a gap crossing a boundary once to its starting window.
        while(i<report.times.length&&t<to){
          t+=report.times[i++];
          slice.complete(t);
        }
        const {fps,p95,n}=slice.result(),worst=Math.max(0,...slice.times);
        return {name,n,fps:fps.toFixed(1),p95:p95.toFixed(1),worst:Math.round(worst),
          long:slice.times.filter(ms=>ms>100).length};
      });
      const busy=work.sim+work.draw+work.hud;
      const frames=Math.max(1,work.submitted);
      this.note=changes.slice(0,10).join(' → ')+(changes.length>10?' …':'')+
        '。首帧 '+Math.round(report.times[0])+' ms，单帧主线程用时约 '+(busy/frames).toFixed(1)+
        ' ms，主画面 '+(work.triangles/frames/10000).toFixed(1)+' 万三角形，回调 '+refresh.result().fps.toFixed(1)+' Hz。';
    }
  };
}

export function showStarts(dialog,results,start,motion){
  dialog.querySelector('h1').textContent='发车检测 · '+qualityNames[start.quality]+' · '+cameraNames[start.camera];
  dialog.querySelector('#measure-info').textContent='从踩下油门开始。起步取车辆放行后前 5 秒，后段取随后 10 秒。重开沿用同一场景。';
  const table=document.createElement('table');
  table.innerHTML='<thead><tr><th>分段</th><th>FPS</th><th>P95</th><th>最慢</th><th>超 100 ms</th></tr></thead>';
  const body=table.createTBody();
  const detail=dialog.querySelector('#measure-detail');
  results.forEach(({trace,lateGaps,skips},i)=>{
    const trial=i?'重开':'首次';
    for(const r of trace.rows){
      const row=body.insertRow();
      for(const value of [trial+' · '+r.name,r.n?r.fps:'—',r.p95+' ms',r.worst+' ms',r.long]){
        row.insertCell().textContent=value;
      }
    }
    const p=document.createElement('p');
    p.textContent=trial+'　'+trace.note+'队列满跳过 '+skips+' 次，长间隔中 '+lateGaps+' 次含浏览器回调延迟。';
    detail.before(p);
  });
  dialog.querySelector('#measure-pairs').replaceChildren(table);
  dialog.querySelector('#measure-device').textContent=results[0].gpu+' · 动态模糊 '+motionNames[motion];
  detail.textContent='统计 GPU 完成的画面与资源计数变化。仅本页显示，不保存成绩或设置。';
}
