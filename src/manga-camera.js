import * as THREE from 'three';
import { PEN_DISPLAY } from './pen-display-geometry.js';
const v=(...p)=>new THREE.Vector3(...p);
export function officePose(layout,aspect,next){
  const mobile=aspect<.8;
  if(next==='entry')return {position:v(layout.entry[0]+.10,layout.entry[1],layout.entry[2]-.26),target:v(...layout.entryTarget),fov:mobile?75:45};
  if(next==='desk')return {position:v(...layout.deskEye),target:v(layout.tablet[0],1.13,layout.tablet[2]-.26),fov:mobile?75:57};
  const target=v(...layout.tablet).add(v(PEN_DISPLAY.centerX,0,0));
  const direction=v(0,Math.sin(-layout.tabletTilt),Math.cos(layout.tabletTilt));
  const fov=mobile?113:71;
  const halfTan=Math.tan(THREE.MathUtils.degToRad(fov/2));
  const distance=Math.max(.586,(PEN_DISPLAY.bezelWidth+.055)/(2*halfTan*aspect),(PEN_DISPLAY.bezelHeight+.038)/(2*halfTan));
  return {position:target.clone().addScaledVector(direction,distance),target,fov};
}
