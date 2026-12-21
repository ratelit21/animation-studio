import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fitOfficeProp } from './manga-props.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from './materials.js';
import layout from './manga-layout.json';

// Authored as supporting elements, deliberately not a second work station.
export async function finishStudioComposition(scene,room){
  const deskBounce=new THREE.PointLight('#f0a565',11,2.95,2);
  deskBounce.name='Soft secondary bounce beneath the practical';
  deskBounce.position.set(1.81,1.26,-1.89);scene.add(deskBounce);
  const grouping=scene.getObjectByName('MangaOffice');
  if(!grouping)return;
  const block=(name,size,pos,material,bevel=.012)=>{
    const mesh=new THREE.Mesh(new RoundedBoxGeometry(...size,2,Math.min(bevel,...size.map(x=>x*.23))),material);
    mesh.name=name;mesh.position.set(...pos);mesh.castShadow=mesh.receiveShadow=true;grouping.add(mesh);return mesh;
  };
  const neutral=new THREE.MeshStandardMaterial({color:'#3a2a20',roughness:.89});
  const darkOak=room.materials.oak.clone();darkOak.color.set('#725542');
  const brass=new THREE.MeshStandardMaterial({color:'#957955',roughness:.45,metalness:.76});
  const left=layout.desk[0]-layout.deskSize[0]/2+.37;
  block('Built-in oak plan chest',[.56,.694,1.04],[left,.35,layout.desk[2]-.037],darkOak);
  for(let i=0;i<3;i++){
    const y=.18+.178*i;
    block('Archive drawer with a perimeter reveal',[.527,.132,.029],[left,y,layout.desk[2]+.495],darkOak,.007);
    block('Solid narrow drawer pull',[.105,.012,.025],[left,y+.027,layout.desk[2]+.519],brass,.004);
  }

  const x=layout.size[0]/2-.037;
  block('Travertine and oak artwork mount',[.027,.69,.97],[x,1.48,-1.69],neutral);
  const study=new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/sketches.webp`);
  study.colorSpace=THREE.SRGBColorSpace;study.anisotropy=6;
  const board=new THREE.Mesh(new THREE.PlaneGeometry(.91,.635),new THREE.MeshStandardMaterial({map:study,color:'#b3a997',roughness:1}));
  board.name='Pinned artist study sheets';board.rotation.y=-Math.PI/2;board.position.set(x-.017,1.48,-1.69);grouping.add(board);
  const folios=['#483b2d','#686152','#8b6653','#534a3e','#515b58'];
  for(let i=0;i<folios.length;i++){
    const y=1.79+.134+(i%3)*.016,z=-.98+i*.083;
    const cover=new THREE.MeshStandardMaterial({color:folios[i],roughness:.89});
    block('Right shelf / true artbook cloth spine',[.187,.27+(i%3)*.032,.053],[x-.141,y,z],cover,.004);
    block('Right shelf / uncoated paper edges',[.171,.005,.046],[x-.141,y+.133+(i%3)*.016,z],room.materials.paper,.001);
  }
  const rugTexture=canvasTexture(128,128,(c,w,h)=>{
    c.fillStyle='#564e48';c.fillRect(0,0,w,h);
    for(let i=0;i<w;i+=3){c.fillStyle=i%6?'#605446':'#4c4540';c.fillRect(i,0,1,h);c.fillRect(0,i,w,1);}
  });
  rugTexture.wrapS=rugTexture.wrapT=THREE.RepeatWrapping;rugTexture.repeat.set(28,21);
  const rug=new THREE.Mesh(new THREE.PlaneGeometry(2.18,1.58),new THREE.MeshStandardMaterial({map:rugTexture,color:'#a9a198',roughness:.98}));
  rug.name='Tightly woven muted studio rug';rug.rotation.x=-Math.PI/2;rug.position.set(1.27,.006,-.18);rug.receiveShadow=true;rug.userData.ignoreHit=true;grouping.add(rug);
  const planter=new THREE.Group();
  planter.name='Calathea on the studio floor';
  planter.position.set(-1.92,0,-2.16);grouping.add(planter);
  const pottery=new THREE.MeshStandardMaterial({color:'#695745',roughness:.7,metalness:.06});
  const soil=new THREE.MeshStandardMaterial({color:'#2b241f',roughness:1});
  const pot=new THREE.Mesh(new THREE.CylinderGeometry(.156,.121,.235,36),pottery);
  pot.name='Matte ceramic floor planter';pot.position.y=.118;pot.castShadow=pot.receiveShadow=true;planter.add(pot);
  const earth=new THREE.Mesh(new THREE.CylinderGeometry(.138,.138,.006,32),soil);
  earth.position.y=.237;planter.add(earth);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.144,.012,10,40),pottery);
  rim.rotation.x=Math.PI/2;rim.position.y=.24;rim.castShadow=true;planter.add(rim);
  try{
    const gltf=await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/manga-office/plant-web.glb`);
    const fitted=fitOfficeProp(gltf.scene,{height:.91,baseOffset:.228,node:'calathea_orbifolia_01_b',assetYaw:.31});
    fitted.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;}});
    planter.add(fitted);
    room.assets.push({name:'plant',status:'loaded',source:'Poly Haven Calathea Orbifolia 01 / CC0, one variant only'});
  }catch(error){room.assets.push({name:'plant',status:'fallback',reason:String(error)});}
}
