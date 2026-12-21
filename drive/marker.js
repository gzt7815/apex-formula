import * as T from 'three';
import {texture} from '../model/parts/studio.js';
import {brakeMarker} from '../src/brake-cue.js';
import {lessonZones} from '../src/instructor.js';
import {wrap} from '../src/circuit.js';
import {pointAtMarker} from './projection.js';

// A thin crossing on the banked asphalt and two translucent light posts.
// The textures and meshes are reused as the next marker changes.
function crossing(g,w,h){
  const beam=g.createLinearGradient(0,0,w,0);
  for(const [stop,color] of [[0,'#ff301000'],[.35,'#ff271980'],[.4,'#ff3029'],[.48,'#ff4832'],
    [.49,'#fff9ed'],[.51,'#fff9ed'],[.52,'#ff4832'],[.6,'#ff3029'],[.65,'#ff271980'],[1,'#ff301000']])
    beam.addColorStop(stop,color);
  g.fillStyle=beam;g.fillRect(0,0,w,h);
  g.fillStyle='#fff6e8';
  for(let j=0;j<h;j+=h/24)g.fillRect(w*.35,j,w*.08,h/100);
}
function beacon(g,w,h){
  const glow=g.createLinearGradient(0,0,w,0);
  for(const [stop,color] of [[0,'#ff311600'],[.3,'#ff30280c'],[.43,'#ff291dea'],
    [.495,'#fff9e9'],[.505,'#fff9e9'],[.57,'#ff291dea'],[.7,'#ff30280c'],[1,'#ff311600']])glow.addColorStop(stop,color);
  g.fillStyle=glow;g.fillRect(0,0,w,h);
  g.globalCompositeOperation='destination-in';
  const fade=g.createLinearGradient(0,0,0,h);
  fade.addColorStop(0,'#fff0');fade.addColorStop(.4,'#fffb');fade.addColorStop(1,'#fff');
  g.fillStyle=fade;g.fillRect(0,0,w,h);
  g.globalCompositeOperation='source-over';
  g.lineJoin='round';
  for(const y of [.32,.46]){
    g.beginPath();g.moveTo(w*.21,h*y);g.lineTo(w*.5,h*y+w*.19);g.lineTo(w*.79,h*y);
    g.lineWidth=19;g.strokeStyle='#b2180d';g.stroke();
    g.lineWidth=9;g.strokeStyle='#fff9ee';g.stroke();
  }
}

export function mountBoards(scene,renderer,camera){
  const surface=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:texture(128,512,crossing),side:T.DoubleSide,toneMapped:false,
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  const material=new T.SpriteMaterial({map:texture(192,384,beacon),transparent:true,depthWrite:false,toneMapped:false});
  const left=new T.Sprite(material),right=new T.Sprite(material);
  for(const side of [left,right]){side.center.set(.5,0);side.scale.set(2.05,4.1,1);}
  if(renderer){
    // These programs and the two atlases first become visible at speed.
    // Link and upload them before the first braking prompt.
    renderer.compile(new T.Group().add(surface,left,right),camera,scene);
    renderer.initTexture(material.map);
    renderer.initTexture(surface.material.map);
  }
  scene.add(surface,left,right);
  const pin=new T.Vector3();
  return (game,camera)=>{
    const {track,pose}=game;
    const legacy=game.projection===false && game.lesson!=='free';
    const z=game.guided?null:legacy?lessonZones(game).find(x=>wrap(x.start-pose.d+8,track.length)<245):brakeMarker(game);
    surface.visible=!!z;
    left.visible=right.visible=!!z&&!legacy;
    if(!z){pointAtMarker(null);return;}
    const q=track.at(z.start),edge=track.halfWidth(q.d);
    surface.position.set(q.x,q.z+.045,-q.y);
    surface.rotation.set(Math.atan(q.cross||0),q.heading,Math.atan(q.slope),'YZX');
    surface.scale.set(5.6,1,2*edge-.16);
    if(legacy){pointAtMarker(null);return;}
    const a=track.at(q.d,edge),b=track.at(q.d,-edge);
    left.position.set(a.x,a.z+.03,-a.y);
    right.position.set(b.x,b.z+.03,-b.y);
    // Project the ground point, not a distant turn's screen-space heading.
    camera.updateMatrixWorld();
    pin.copy(z.side>0?right.position:left.position).project(camera);
    pointAtMarker(pin,document.getElementById('hud').dataset.camera);
  };
}
