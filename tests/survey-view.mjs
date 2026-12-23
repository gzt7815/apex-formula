import assert from 'node:assert/strict';

// A moving sector marker can look correct even when the map behind it
// has been hidden or desaturated by a menu skin.
export async function assertSurveyGround(host){
  const state=await host.evaluate(panel=>{
    const ground=panel.querySelector('canvas.survey-ground');
    const route=panel.querySelector('canvas.survey-path');
    if(!ground||!route)return null;
    const style=getComputedStyle(ground),rect=ground.getBoundingClientRect(),frame=getComputedStyle(panel);
    const ink=route.getContext('2d');
    return {
      visible:style.visibility==='visible'&&rect.width>0&&rect.height>0,
      opacity:Number(style.opacity),filter:style.filter,blend:style.mixBlendMode,
      frameless:frame.backgroundColor==='rgba(0, 0, 0, 0)'&&frame.backgroundImage==='none'&&
        !parseFloat(frame.borderTopWidth)&&!parseFloat(frame.borderLeftWidth)&&frame.boxShadow==='none',
      feathered:ground.getContext('webgl2').getContextAttributes().alpha&&
        style.maskImage!=='none'&&getComputedStyle(route).maskImage==='none',
      clearCorners:[0,route.width-1].every(x=>[0,route.height-1].every(y=>ink.getImageData(x,y,1,1).data[3]===0)),
      aligned:ground.width===route.width&&ground.height===route.height&&ground.width>80&&ground.height>60
    };
  });
  assert.deepEqual(state,{visible:true,opacity:1,filter:'none',blend:'normal',
    frameless:true,feathered:true,clearCorners:true,aligned:true},
    'Fade the edges of the terrain while preserving the full racing line');
}
