import * as T from 'three';

export function panorama(scene,sky) {
  sky.wrapS=T.RepeatWrapping;
  sky.anisotropy=1;
  // Keep the same horizon angle and extend the top row of sky through the
  // upper corners of a wide cockpit lens, including on steep climbs.
  const shell=new T.CylinderGeometry(310,310,2100,128,1,true);
  const uv=shell.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setY(i,.5+(uv.getY(i)-.5)*2100/487);
  const dome=new T.Mesh(shell,
    new T.MeshBasicMaterial({map:sky,side:T.BackSide,fog:false,depthWrite:false,toneMapped:false}));
  // Fill only uncovered sky pixels, including through the openings in the
  // halo. Put the cylinder at the far plane so it never masks distant hills.
  dome.renderOrder=100;
  dome.material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\ngl_Position.z=gl_Position.w;');
  };
  scene.add(dome);
  return dome;
}
