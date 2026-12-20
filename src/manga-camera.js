import * as THREE from 'three';
const v=(...p)=>new THREE.Vector3(...p);
export function officePose(layout,aspect,next){
  const mobile=aspect<.8;
  if(next==='entry')return {position:v(...layout.entry),target:v(...layout.entryTarget),fov:mobile?80:54};
  if(next==='desk')return {position:v(...layout.deskEye),target:v(1.55,1,-1.7),fov:mobile?77:62};
  const target=v(...layout.tablet).add(v(.012,0,0));
  const direction=v(0,Math.sin(-layout.tabletTilt),Math.cos(layout.tabletTilt));
  const fov=mobile?112:70;
  // Fit the whole physical bezel while descending towards its normal, including portrait phones.
  const distance=Math.max(.62,.99/(2*Math.tan(THREE.MathUtils.degToRad(fov/2))*aspect));
  return {position:target.clone().addScaledVector(direction,distance),target,fov};
}
