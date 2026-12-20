import * as THREE from 'three';
import { canvasTexture } from './materials.js';
export function officeMaterials(options={}){
  const loader=new THREE.TextureLoader();
  function map(name,color=false,repeat=[1,1]){
    const [family,channel]=name.split('-');
    const file=options[family]?.[channel]??`pbr/${name}.png`;
    const t=loader.load(`${import.meta.env.BASE_URL}assets/manga-office/${file}`);
    t.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(...repeat);t.anisotropy=8;return t;
  }
  const standard=(color,roughness=.7,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const oak=new THREE.MeshStandardMaterial({map:map('oak-color',true),roughnessMap:map('oak-roughness'),normalMap:options.oak?.normal?map('oak-normal'):null,normalScale:new THREE.Vector2(.2,.2),color:'#d2bda6',roughness:.58});
  const floor=new THREE.MeshStandardMaterial({map:map('concrete-color',true,[3.4,3]),roughnessMap:map('concrete-roughness',false,[3.4,3]),normalMap:map('concrete-normal',false,[3.4,3]),normalScale:new THREE.Vector2(.45,.45),color:'#a7a29b',roughness:.86});
  const screen=canvasTexture(768,432,(c,w,h)=>{
    c.fillStyle='#19252d';c.fillRect(0,0,w,h);c.fillStyle='#2c3b44';c.fillRect(0,0,w,32);
    c.font='13px sans-serif';c.fillStyle='#cad6da';c.fillText('STUDIO / SEQUENCE 04',20,22);
    for(let i=0;i<5;i++){c.fillStyle=i===2?'#bb9d78':'#4b6471';c.fillRect(40+i*139,65,123,170);c.strokeStyle='#d2c4ac';c.beginPath();c.moveTo(50+i*139,200);c.quadraticCurveTo(100+i*139,80,150+i*139,180);c.stroke();}
    for(let i=0;i<7;i++){c.fillStyle=i%2?'#466579':'#6c777c';c.fillRect(40,285+i*14,170+i*53,9);}
  });
  return {grainVertical:Boolean(options.oak?.color),floor,oak,wood:oak,desktop:oak,wall:standard('#a69b89',.91),black:standard('#212629',.36,.35),metal:standard('#515c62',.32,.82),cloth:standard('#424a4d',.94),paper:standard('#ddd8c9',.95),leaf:standard('#3c6047',.68),pot:standard('#a39b89',.95),screen:new THREE.MeshBasicMaterial({map:screen,toneMapped:false})};
}
