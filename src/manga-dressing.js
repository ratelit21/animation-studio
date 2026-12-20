import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLight } from 'three';
import { canvasTexture } from './materials.js';
import layout from './manga-layout.json';

export function addMangaDressing(room,scene,M){
  const block=(name,size,p,mat,bevel=.012)=>{
    const g=new RoundedBoxGeometry(...size,2,Math.min(bevel,...size.map(x=>x*.22)));
    const o=new THREE.Mesh(g,mat);o.name=name;o.position.set(...p);o.castShadow=o.receiveShadow=true;room.add(o);return o;
  };
  const emit=new THREE.MeshStandardMaterial({color:'#fff1d2',emissive:'#ffc380',emissiveIntensity:2});
  const graphite=new THREE.MeshStandardMaterial({color:'#242a2d',metalness:.4,roughness:.48});
  const fabric=new THREE.MeshStandardMaterial({color:'#4c4a43',roughness:1});
  // A real linear suspended light over the desk, with a thin diffuser and two cables.
  block('Linear pendant housing',[1.86,.07,.095],[1.30,2.38,-1.77],graphite,.014);
  block('Opal pendant diffuser',[1.78,.014,.066],[1.30,2.337,-1.77],emit,.006).castShadow=false;
  for(const x of [.55,2.05]){
    block('Ceiling rose',[.075,.022,.075],[x,2.755,-1.77],graphite,.007);
    const cable=new THREE.Mesh(new THREE.CylinderGeometry(.0025,.0025,.35,12),M.metal);
    cable.position.set(x,2.58,-1.77);room.add(cable);
  }
  const task=new RectAreaLight('#ffe3bc',2.8,1.78,.13);task.position.set(1.3,2.32,-1.77);task.lookAt(1.3,.8,-1.77);scene.add(task);
  const key=new THREE.SpotLight('#ffdbb0',47,4,.86,.75,2);
  key.position.set(1.25,2.32,-1.77);key.target.position.set(1.45,.55,-1.5);
  key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.007;key.shadow.bias=-.00012;scene.add(key,key.target);
  // Recessed trim and indirect lighting along the built-in shelf. The wall is the reflector.
  block('Left wall lighting pocket',[.14,.085,5.2],[-3.19,2.71,-.4],graphite,.006);
  block('Hidden wall washer',[.026,.006,5.0],[-3.18,2.66,-.4],emit,.002).castShadow=false;
  const wallWash=new RectAreaLight('#ffcf95',1.8,4.8,.18);
  wallWash.position.set(-3.02,2.57,-.4);wallWash.lookAt(-3.35,1.05,-.4);wallWash.rotation.z=Math.PI/2;scene.add(wallWash);
  const bounce=new THREE.PointLight('#ffd6a8',8,3.5,2);bounce.position.set(-2.75,2.32,-1.4);scene.add(bounce);
  // Thin, flush art board on the right, with a coherent oak frame.
  block('Artboard oak backing',[.055,1.18,1.65],[3.285,1.64,.15],M.oak);
  block('Dark cork insert',[.019,1.10,1.57],[3.245,1.64,.15],new THREE.MeshStandardMaterial({color:'#51413a',roughness:1}),.003);
  const reference=new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/sketches.webp`);
  reference.colorSpace=THREE.SRGBColorSpace;reference.anisotropy=8;
  const board=new THREE.Mesh(new THREE.PlaneGeometry(1.46,1.00),new THREE.MeshStandardMaterial({map:reference,color:'#e6d9c4',roughness:.92}));
  board.position.set(3.231,1.64,.15);board.rotation.y=-Math.PI/2;room.add(board);
  block('Artboard picture light',[.10,.04,1.38],[3.16,2.28,.15],graphite,.006);
  block('Artboard diffuser',[.06,.008,1.29],[3.145,2.256,.15],emit,.002).castShadow=false;
  const artLight=new THREE.SpotLight('#ffd0a0',9,2.7,.7,.85,2);artLight.position.set(2.98,2.27,.15);artLight.target.position.set(3.23,1.55,.15);scene.add(artLight,artLight.target);
  // Physically present woven chair mat, not a noisy floor overlay.
  const weave=canvasTexture(128,128,(c,w,h)=>{
    c.fillStyle='#414341';c.fillRect(0,0,w,h);
    for(let i=0;i<w;i+=3){c.fillStyle=i%2?'#454643':'#393b39';c.fillRect(i,0,1,h);c.fillRect(0,i,w,1);}
  });
  weave.wrapS=weave.wrapT=THREE.RepeatWrapping;weave.repeat.set(10,8);
  const rugMat=new THREE.MeshStandardMaterial({map:weave,roughness:.97});
  block('Low pile charcoal rug',[2.28,.012,1.82],[1.00,.006,-.03],rugMat,.004);
  // Contact patches keep the three key objects grounded in the absence of baked GI.
  const contactTexture=canvasTexture(128,128,c=>{
    const g=c.createRadialGradient(64,64,3,64,64,64);
    g.addColorStop(0,'rgba(8,7,6,.86)');g.addColorStop(.4,'rgba(8,7,6,.40)');g.addColorStop(1,'rgba(8,7,6,0)');
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  const contact=(x,z,w,h,opacity,y=.007)=>{
    const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:contactTexture,transparent:true,opacity,depthWrite:false,toneMapped:false}));
    o.position.set(x,y,z);o.rotation.x=-Math.PI/2;o.userData.ignoreHit=true;room.add(o);
  };
  contact(1.55,-1.85,3.05,1.6,.47);
  contact(.72,.28,1.1,1.1,.49,.014);
  contact(-2.75,1.48,1.14,1.16,.52);
  contact(-2.91,-1.65,1.0,2.82,.38);
  contact(layout.tablet[0],-1.6,.88,.64,.45,.838);
  const deskMat=weave.clone();deskMat.repeat.set(4,3);
  block('Felt pen-display mat',[1.42,.006,1.04],[1.55,.833,-1.83],new THREE.MeshStandardMaterial({map:deskMat,roughness:.94}),.002);
  block('Cable grommet',[.065,.017,.065],[2.22,.84,-2.36],graphite,.008);
  const curve=new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.9,.914,-1.81),new THREE.Vector3(2.07,.845,-1.94),
    new THREE.Vector3(2.29,.841,-2.19),new THREE.Vector3(2.22,.843,-2.36)
  ]);
  const cable=new THREE.Mesh(new THREE.TubeGeometry(curve,32,.004,8,false),graphite);cable.name='Pen-display cable';cable.castShadow=true;room.add(cable);
}
