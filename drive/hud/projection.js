import {brakeCue} from '../../src/brake-cue.js';

const $=id=>document.getElementById(id);
const put=(id,value)=>{
  const el=$(id),str=String(value);
  if(el.textContent!==str)el.textContent=str;
};

export function updateProjection(game,input){
  const box=$('projection'),hud=$('hud');
  const simplified=input.touch&&(game.lesson==='free'||game.challenge?.group==='controls'&&!game.demonstrating);
  const blocked=game.guided||game.runIn?.automatic||simplified||!$('menu').hidden||!$('academy-result').hidden||
    game.demonstrating&&$('academy-demo').dataset.state==='done';
  const cue=blocked?null:brakeCue(game);
  if(!cue){
    if(!box.hidden){
      box.hidden=true;
      hud.removeAttribute('data-projecting');
      $('brake-link').style.visibility='hidden';
    }
    return false;
  }
  const {z,phase,gap,gear,braking,assisted,demo,shift,manual,dropping,queued}=cue;
  const prepare=phase==='prepare',press=phase==='brake',controls=gear==null;
  const mobile=input.touch;
  const distance=gap>30?Math.ceil(gap/5)*5:Math.ceil(gap);
  const turn=controls?(game.challenge.id==='straight-mode'?'直道':game.challenge.id==='classic-drs'?'DRS':'ERS'):'T'+z.turn+(z.side>0?' 左弯':' 右弯');
  const automated=game.lesson==='follow'&&game.car.assists.braking==='full';
  const action=prepare?'刹车点':phase==='release'?(automated?'自动松刹':'逐渐松刹'):phase==='balance'?'稳住车速':
    assisted||automated?'辅助制动':braking?(demo?'教练制动':'正在制动'):'现在刹车';
  let detail=controls?(game.challenge.id!=='energy-deploy'?'制动关翼':'制动回收'):Math.round(z.speed*3.6)+' km/h';
  if(press&&!controls){
    if(shift)detail=(mobile?'−':input.keys.down)+' 降至 '+shift+' 挡';
    else if(queued)detail='等待接合';
    else if(dropping&&manual&&braking)detail='等转速回落';
    else if(dropping&&braking)detail='逐挡降至 '+gear+' 挡';
    else if(game.state.gear===gear)detail=gear+' 挡已到位';
  }
  if(box.hidden){
    box.hidden=false;
    hud.setAttribute('data-projecting','');
  }
  if(box.dataset.phase!==phase)box.dataset.phase=phase;
  box.classList.toggle('can-shift',!!shift);
  box.toggleAttribute('data-hold',press && manual && braking && dropping && !shift);
  put('brake-turn',turn);
  put('brake-detail',detail);
  put('brake-action',action);
  $('brake-distance').hidden=!prepare;
  if(prepare)put('brake-gap',distance);
  $('brake-key').hidden=!press||demo||assisted||automated||braking||mobile;
  put('brake-key',input.keys.brake);
  $('brake-target').hidden=controls;
  put('brake-gear',gear??'');
  $('brake-fill').style.transform='scaleX('+cue.remaining.toFixed(3)+')';
  return true;
}

// The text stays stable through steering and changes in pitch. Only this
// thin leader follows the actual outside edge of the braking stripe.
let origin=null;
const invalidate=()=>{origin=null;};
addEventListener('resize',invalidate);
export function pointAtMarker(point,camera){
  const link=$('brake-link'),box=$('projection');
  if(!point||box.hidden||box.dataset.phase!=='prepare'||$('hud').hasAttribute('data-focus')){
    if(link.style.visibility!=='hidden')link.style.visibility='hidden';
    origin=null;return;
  }
  if(!origin||origin.camera!==camera){
    const r=box.getBoundingClientRect();
    origin={x:r.left+r.width*.5,y:r.bottom,camera};
  }
  const x=Math.round((1+point.x)*innerWidth*.5-origin.x);
  const y=Math.round((1-point.y)*innerHeight*.5-origin.y);
  if(point.z<0||point.z>1||Math.abs(point.x)>.50||y<14||y>innerHeight*.35){
    link.style.visibility='hidden';return;
  }
  link.style.visibility='visible';
  link.style.opacity=String(Math.min(1,(y-14)/15,(.5-Math.abs(point.x))*8));
  const h=Math.min(14,Math.round(y*.32));
  $('brake-path').setAttribute('d','M0 0v'+h+' L'+x+' '+(y-6));
  $('brake-pin').setAttribute('transform','translate('+x+' '+y+')');
}
