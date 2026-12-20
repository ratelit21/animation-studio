import * as THREE from 'three';
const v=(...p)=>new THREE.Vector3(...p);
export function officePose(layout,aspect,next){
  const mobile=aspect<.8;
  if(next==='entry')return {position:v(...layout.entry),target:v(...layout.entryTarget),fov:mobile?77:49};
  if(next==='desk')return {position:v(...layout.deskEye),target:v(1.55,1.06,-1.7),fov:mobile?77:58};
  const normal=v(0,Math.sin(-layout.tabletTilt),Math.cos(layout.tabletTilt));
  const target=v(...layout.tablet).add(v(.012,0,0)).addScaledVector(normal,.0205);
  const fov=mobile?75:60,tan=Math.tan(THREE.MathUtils.degToRad(fov/2));
  // Desktop fits the entire bezel. Portrait devices prioritize the drawing
  // itself instead of wasting most of the viewport on the bezel.
  const fitWidth=mobile?(.86*320/768)*1.12:.985*1.04;
  const fitHeight=mobile?(.86*2/3*480/512)*1.12:.69*1.06;
  const distance=Math.max(.56,fitWidth/(2*tan*aspect),fitHeight/(2*tan));
  return {position:target.clone().addScaledVector(normal,distance),target,fov};
}
