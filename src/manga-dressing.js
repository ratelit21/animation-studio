import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from './materials.js';
import layout from './manga-layout.json';

// Peripheral objects stay subordinate to the single warm task light.
export function addMangaDressing(room,scene,M){
  const block=(name,size,p,mat=M.oak,bevel=.008)=>{
    const o=new THREE.Mesh(new RoundedBoxGeometry(...size,2,Math.min(bevel,...size.map(x=>x*.22))),mat);
    o.name=name;o.position.set(...p);o.castShadow=o.receiveShadow=true;room.add(o);return o;
  };
  const [width,height]=layout.size;
  const dark=new THREE.MeshStandardMaterial({color:'#171919',roughness:.78,metalness:.1});
  const warm=new THREE.MeshStandardMaterial({color:'#c6ab83',emissive:'#ffcd91',emissiveIntensity:.65,roughness:.7});
  // Two 42 mm recessed apertures. No luminous ceiling island, strips or cove lights.
  for(const z of [-.65,1.65]){
    const ring=new THREE.Mesh(new THREE.CylinderGeometry(.032,.032,.008,24),dark);ring.name='Ceiling / recessed dark baffle';ring.position.set(-.85,height-.004,z);room.add(ring);
    const aperture=new THREE.Mesh(new THREE.CircleGeometry(.021,24),warm);aperture.name='Ceiling / tiny recessed lens';aperture.rotation.x=Math.PI/2;aperture.position.set(-.85,height-.009,z);room.add(aperture);
    const light=new THREE.SpotLight('#edc49a',1.25,3.3,.57,.95,2);light.name='Ceiling / restrained floor pool';light.position.set(-.85,height-.025,z);light.target.position.set(-.85,0,z);scene.add(light,light.target);
  }
  // Thin pinned manga layout studies, authored on paper rather than a backdrop.
  const study=canvasTexture(384,512,(c,w,h)=>{
    c.fillStyle='#b9ac92';c.fillRect(0,0,w,h);c.strokeStyle='#4b4c47';c.lineWidth=2;
    for(let i=0;i<4;i++){const y=25+i*119;c.strokeRect(25,y,333,101);c.beginPath();c.moveTo(37,y+84);c.lineTo(115,y+28);c.lineTo(237,y+73);c.lineTo(345,y+42);c.stroke();c.beginPath();c.arc(194,y+44,14,0,Math.PI*2);c.stroke();}
  });
  const sideX=-width/2+.035;
  block('Left wall / narrow reference backing',[.026,.93,1.15],[sideX,1.62,-.52],M.black);
  for(let i=0;i<3;i++){
    const paper=new THREE.Mesh(new THREE.PlaneGeometry(.29,.41),new THREE.MeshStandardMaterial({map:study,color:i===1?'#c3b9a2':'#9a9484',roughness:1}));
    paper.name='Pinned manga panel study';paper.rotation.y=Math.PI/2;paper.position.set(sideX+.017,1.63+(i%2)*.10,-.93+i*.39);room.add(paper);
    block('Small brass paper clip',[.012,.025,.02],[sideX+.024,1.835+(i%2)*.10,-.93+i*.39],M.metal,.002);
  }
  // Open right-side shelves are shallow and cropped at the edge of the entry view.
  for(const y of [1.12,1.79]){
    block('Right wall / shallow open shelf',[.29,.032,1.35],[width/2-.155,y,-.55]);
    for(const z of [-1.12,-.02])block('Shelf concealed bracket',[.17,.085,.018],[width/2-.1,y-.045,z],M.black);
  }
  for(let i=0;i<4;i++)block('Shelf / thin archive folio',[.19,.028,.29],[width/2-.15,1.15+i*.031,-.83],i%2?M.paper:M.black,.003);
  block('Shelf / single archival box',[.22,.19,.31],[width/2-.15,1.90,-.35],new THREE.MeshStandardMaterial({color:'#565348',roughness:.98}));

  const contactTexture=canvasTexture(64,64,c=>{const g=c.createRadialGradient(32,32,1,32,32,32);g.addColorStop(0,'rgba(9,8,7,.85)');g.addColorStop(.4,'rgba(9,8,7,.5)');g.addColorStop(1,'rgba(9,8,7,0)');c.fillStyle=g;c.fillRect(0,0,64,64);});
  const contact=(x,z,w,h,power,y=.004)=>{
    const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:contactTexture,transparent:true,opacity:power,depthWrite:false,toneMapped:false}));
    o.name='Soft contact occlusion';o.position.set(x,y,z);o.rotation.x=-Math.PI/2;o.userData.ignoreHit=true;room.add(o);
  };
  contact(layout.desk[0],layout.desk[2],4.15,1.7,.45);
  contact(layout.slots.chair.position[0],layout.slots.chair.position[2],.95,.94,.55);
  contact(layout.tablet[0],-1.6,.88,.64,.48,.831);
  const weave=canvasTexture(128,128,(c,w,h)=>{c.fillStyle='#2c2d2b';c.fillRect(0,0,w,h);for(let i=0;i<w;i+=4){c.fillStyle=i%8?'#30322f':'#292b28';c.fillRect(i,0,1,h);c.fillRect(0,i,w,1);}});
  weave.wrapS=weave.wrapT=THREE.RepeatWrapping;weave.repeat.set(4,3);
  block('Woven pen-display mat',[1.28,.004,1.08],[1.55,.832,-1.85],new THREE.MeshStandardMaterial({map:weave,roughness:.98}),.001);
  block('Cable grommet',[.06,.013,.06],[2.12,.838,-2.41],dark,.006);
  const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(1.9,.914,-1.81),new THREE.Vector3(2.07,.845,-1.94),new THREE.Vector3(2.17,.838,-2.19),new THREE.Vector3(2.12,.839,-2.41)]);
  const cable=new THREE.Mesh(new THREE.TubeGeometry(curve,24,.0035,6,false),dark);cable.name='Pen-display cable';cable.castShadow=true;room.add(cable);
}
