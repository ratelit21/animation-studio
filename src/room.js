import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { buildWeather } from './weather.js';
import { canvasTexture } from './materials.js';
import { officeMaterials } from './manga-materials.js';
import layout from './manga-layout.json';
import { addMangaDressing } from './manga-dressing.js';

// Metres, Y up. Architecture and Blender export read the same explicit shell pieces.
export async function buildRoom(scene,renderer){
  let manifest={};
  try{const response=await fetch(`${import.meta.env.BASE_URL}assets/manga-office/office-manifest.json`);if(response.ok&&response.headers.get('content-type')?.includes('json'))manifest=await response.json();}catch{}
  const M=officeMaterials(manifest.materials),room=new THREE.Group(),targets=[],assets=[];
  room.name='MangaOffice';scene.add(room);
  const geometries=new Map();
  function box(name,size,pos,mat=M.oak,parent=room,bevel=.012){
    const r=Math.min(bevel,...size.map(s=>s*.22)),key=size.join(',')+r+(mat===M.oak?'oak':'plain');
    if(!geometries.has(key)){
      const geometry=new RoundedBoxGeometry(...size,2,r);
      if(mat===M.oak){
        const uv=geometry.attributes.uv,p=geometry.attributes.position,n=geometry.attributes.normal;
        for(let i=0;i<uv.count;i++){
          const top=Math.abs(n.getY(i))>.5,along=p.getX(i)/1.8,across=(top?p.getZ(i):p.getY(i))/.65;
          uv.setXY(i,M.grainVertical?across:along,M.grainVertical?along:across);
        }
      }
      geometries.set(key,geometry);
    }
    const mesh=new THREE.Mesh(geometries.get(key),mat);mesh.name=name;mesh.position.set(...pos);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  function cylinder(name,r1,r2,h,pos,mat=M.black,parent=room){
    const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,24),mat);m.name=name;m.position.set(...pos);m.castShadow=m.receiveShadow=true;parent.add(m);return m;
  }
  function beam(name,a,b,r=.012,mat=M.metal,parent=room,r2=r){
    const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),delta=bv.clone().sub(av);
    const m=cylinder(name,r2,r,delta.length(),av.add(bv).multiplyScalar(.5).toArray(),mat,parent);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return m;
  }
  function plane(name,w,h,pos,mat,parent=room){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);m.name=name;m.position.set(...pos);parent.add(m);return m;}
  function action(object,kind){object.traverse(m=>{if(m.isMesh){m.userData.action=kind;if(kind==='enter'&&object.name==='slot_chair')m.userData.chair=true;targets.push(m);}});}

  const architecture=new THREE.Group();architecture.name='SoloCompactFallback';room.add(architecture);
  for(const piece of layout.shell){
    const mesh=box(piece.name,piece.size,piece.position,M[piece.material],architecture,piece.bevel);
    if(piece.material==='floor'){
      const uv=mesh.geometry.attributes.uv,p=mesh.geometry.attributes.position;
      for(let i=0;i<uv.count;i++)uv.setXY(i,p.getX(i)/piece.size[0]+.5,p.getZ(i)/piece.size[2]+.5);
    }
  }
  // Fixed filename deliberately bypasses the legacy manifest shell/lamp/plant.
  // Replacement is atomic: fallback stays visible unless geometry AND layout match.
  try{
    const gltf=await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/manga-office/solo-shell.glb`);
    const root=gltf.scene.getObjectByName('SoloCompactShell');
    const authored=JSON.parse(root?.userData.layout??'null');
    gltf.scene.updateMatrixWorld(true);
    const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<.00001);
    if(!root||root.userData.soloShellRevision!==layout.shellRevision||!authored||!same(authored.size,layout.size)||!same(Object.values(authored.window),Object.values(layout.window))||!same(Object.values(authored.door),Object.values(layout.door))||authored.shell.length!==layout.shell.length)throw Error('Compact shell metadata does not match layout');
    for(const piece of layout.shell){
      const actual=authored.shell.find(p=>p.name===piece.name);
      // GLTFLoader sanitizes node names; original author names survive in extras.
      let mesh;root.traverse(node=>{if(node.isMesh&&(node.userData.name===piece.name||node.name===piece.name))mesh=node;});
      if(!actual||!mesh?.isMesh||!same(actual.size,piece.size)||!same(actual.position,piece.position)||actual.material!==piece.material)throw Error(`Compact shell mismatch: ${piece.name}`);
      const bounds=new THREE.Box3().setFromObject(mesh);
      if(!same(bounds.getSize(new THREE.Vector3()).toArray(),piece.size)||!same(bounds.getCenter(new THREE.Vector3()).toArray(),piece.position))throw Error(`Compact shell geometry differs: ${piece.name}`);
      // Share the runtime PBR palette; the GLB also embeds its standalone PBR maps.
      mesh.material=M[piece.material];mesh.castShadow=mesh.receiveShadow=true;
    }
    room.add(gltf.scene);architecture.visible=false;
    assets.push({name:'shell',file:'solo-shell.glb',status:'loaded',revision:layout.shellRevision});
  }catch(error){assets.push({name:'shell',file:'solo-shell.glb',status:'procedural fallback',reason:String(error)});}

  const [dx,,dz]=layout.desk;
  const desk=box('Single dark oak worktop',layout.deskSize,[dx,.7925,dz],M.desktop);action(desk,'enter');
  for(const x of [-.9,2.59]){
    box('Desk end frame',[.045,.75,1.08],[x,.375,dz],M.black);
    box('Desk foot',[.18,.025,1.12],[x,.015,dz],M.black);
  }
  box('Desk rear stretcher',[3.5,.075,.05],[dx,.57,dz-.48],M.black);
  box('Desk pedestal',[.48,.65,.78],[2.43,.335,-2.03]);
  for(let i=0;i<3;i++){box('Drawer',[.44,.19,.023],[2.43,.15+i*.205,-1.628]);box('Recessed drawer pull',[.15,.009,.012],[2.43,.2+i*.205,-1.611],M.black);}
  box('Tablet stand',[.49,.035,.3],[layout.tablet[0],.852,-1.57],M.black);
  beam('Tablet support',[1.55,.86,-1.64],[1.55,1.05,-1.71],.022);

  // One low auxiliary monitor. The pen display remains the main, larger silhouette.
  const monitor=new THREE.Group();monitor.name='Single auxiliary monitor';monitor.position.set(.35,.835,-2.16);room.add(monitor);
  box('Monitor foot',[.30,.022,.20],[0,.011,0],M.black,monitor);
  box('Monitor arm',[.035,.16,.035],[0,.08,-.04],M.metal,monitor);
  box('Monitor bezel',[.72,.405,.035],[0,.337,-.04],M.black,monitor);
  plane('Sequence monitor',.675,.36,[0,.337,-.021],M.screen,monitor);
  box('Keyboard',[.56,.017,.155],[.35,.845,-1.76],M.black);
  for(let i=0;i<11;i++)for(let j=0;j<4;j++)box('Keycap',[.033,.007,.024],[.115+i*.045,.856,-1.813+j*.033],M.metal,room,.002);

  const colors=['#8b7760','#413e38','#666c62','#9a8b73','#46525a'];
  for(let i=0;i<5;i++){
    const h=.29+(i%3)*.035,x=-.87+i*.09;
    const spine=canvasTexture(64,256,c=>{c.fillStyle=colors[i];c.fillRect(0,0,64,256);c.fillStyle='#cec2a7';c.font='15px sans-serif';c.fillText(String(i+1).padStart(2,'0'),12,35);c.save();c.translate(41,63);c.rotate(Math.PI/2);c.fillText(['LAYOUT','INK','SEQUENCE','DRAWING','TOKYO'][i],0,0);c.restore();});
    const cover=new THREE.MeshStandardMaterial({color:colors[i],roughness:.89});
    box('Five books / pages',[.065,h,.24],[x,.835+h/2,-2.13],M.paper);
    for(const side of [-1,1])box('Five books / cloth cover',[.005,h+.01,.25],[x+side*.035,.835+h/2,-2.13],cover);
    box('Five books / printed spine',[.072,h,.006],[x,.835+h/2,-2.004],new THREE.MeshStandardMaterial({map:spine,roughness:.9}));
  }
  const artbookTexture=canvasTexture(768,512,(c,w,h)=>{
    c.fillStyle='#c9beaa';c.fillRect(0,0,w,h);c.strokeStyle='#514b42';c.lineWidth=2;
    for(let page=0;page<2;page++)for(let i=0;i<3;i++){
      const x=28+page*384,y=32+i*151;c.strokeRect(x,y,325,132);c.beginPath();c.moveTo(x+8,y+108);c.lineTo(x+107,y+30);c.lineTo(x+215,y+91);c.lineTo(x+310,y+66);c.stroke();
      c.beginPath();c.arc(x+160,y+61,19,0,Math.PI*2);c.moveTo(x+160,y+80);c.lineTo(x+145,y+119);c.stroke();
    }
    c.fillStyle='#6f6250';c.fillRect(382,0,4,h);
  });
  box('Open artbook / dark cloth cover',[.65,.018,.43],[-.18,.845,-1.55],M.black);
  for(const side of [-1,1]){
    const page=plane('Open artbook / manga studies',.316,.414,[-.18+side*.16,.86,-1.55],new THREE.MeshStandardMaterial({map:artbookTexture.clone(),roughness:1}));
    page.material.map.repeat.set(.5,1);page.material.map.offset.x=side<0?0:.5;page.material.map.needsUpdate=true;
    page.rotation.x=-Math.PI/2;page.rotation.y=side*.035;
  }
  cylinder('Ceramic coffee',.048,.043,.085,[.31,.88,-1.37],M.pot);
  cylinder('Coffee surface',.042,.042,.002,[.31,.925,-1.37],new THREE.MeshStandardMaterial({color:'#30261e',roughness:.28}));
  cylinder('Pen cup',.038,.033,.09,[2.60,.88,-1.73],M.black);
  for(let i=0;i<4;i++)beam('Drawing pen',[2.58+i*.009,.87,-1.73],[2.565+i*.018,1.035+(i%2)*.025,-1.73],.003,i%2?M.black:M.oak);
  for(const [kind,spec] of Object.entries(layout.documents)){
    const tex=canvasTexture(256,320,(c,w,h)=>{c.fillStyle=kind==='program'?'#bcc8c3':'#d7cdb5';c.fillRect(0,0,w,h);c.fillStyle='#25383f';c.font='21px sans-serif';c.fillText(kind==='program'?'ПРОГРАММА':'КОНТАКТЫ',16,46);for(let i=0;i<5;i++)c.fillRect(16,87+i*32,w-48-i*15,3);});
    const doc=plane(kind,...spec.size,spec.position,new THREE.MeshStandardMaterial({map:tex,roughness:.9}));doc.rotation.x=-Math.PI/2;action(doc,kind);
  }

  const chair=new THREE.Group();chair.name='slot_chair';chair.position.set(...layout.slots.chair.position);chair.rotation.y=layout.slots.chair.yaw;room.add(chair);
  cylinder('Chair gas lift',.026,.035,.39,[0,.25,0],M.metal,chair);
  for(let i=0;i<5;i++){const a=i*Math.PI*2/5;beam('Chair star base',[0,.12,0],[Math.cos(a)*.3,.07,Math.sin(a)*.3],.019,M.black,chair);cylinder('Chair caster',.033,.033,.04,[Math.cos(a)*.3,.04,Math.sin(a)*.3],M.black,chair).rotation.z=Math.PI/2;}
  box('Chair upholstered seat',[.48,.075,.45],[0,.47,0],M.cloth,chair,.035);
  beam('Chair back support',[0,.43,.15],[0,.80,.23],.022,M.black,chair);
  const back=box('Chair low upholstered back',[.45,.40,.065],[0,.84,.225],M.cloth,chair,.035);back.rotation.x=-.1;
  action(chair,'enter');

  // Original charcoal/brass task lamp. Two tapered links and an open spun shade.
  const lamp=new THREE.Group();lamp.name='Original articulated task lamp';lamp.position.set(...layout.slots.lamp.position);room.add(lamp);
  const brass=new THREE.MeshStandardMaterial({color:'#8c7147',roughness:.39,metalness:.78});
  cylinder('Lamp / weighted cast base',.108,.12,.038,[0,.019,0],M.black,lamp);
  cylinder('Lamp / brass base collar',.032,.04,.018,[0,.047,0],brass,lamp);
  const elbow=layout.lamp.elbow,head=layout.lamp.head;
  beam('Lamp / tapered lower link',[0,.05,0],elbow,.019,M.black,lamp,.013);
  beam('Lamp / tapered upper link',elbow,head,.016,M.black,lamp,.011);
  for(const p of [[0,.057,0],elbow,head]){const joint=cylinder('Lamp / brass hinge',.026,.026,.043,p,brass,lamp);joint.rotation.z=Math.PI/2;}
  const shade=new THREE.Group();shade.name='Lamp / open spun metal shade';shade.position.set(...head);
  const direction=new THREE.Vector3(...layout.lamp.direction).normalize();shade.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),direction);lamp.add(shade);
  const profile=[[.052,.075],[.061,.061],[.079,.02],[.113,-.055],[.13,-.08],[.127,-.085],[.109,-.055],[.074,.02],[.049,.061]].map(p=>new THREE.Vector2(...p));
  const shadeMaterial=M.black.clone();shadeMaterial.side=THREE.DoubleSide;
  const metalShade=new THREE.Mesh(new THREE.LatheGeometry(profile,48),shadeMaterial);metalShade.name='Lamp / hollow conical shell, 4mm rolled lip';metalShade.castShadow=metalShade.receiveShadow=true;shade.add(metalShade);
  const linerMaterial=new THREE.MeshStandardMaterial({color:'#c7b995',roughness:.55,metalness:.25,side:THREE.DoubleSide});
  const liner=new THREE.Mesh(new THREE.LatheGeometry([[.048,.059],[.073,.018],[.108,-.055],[.125,-.080]].map(p=>new THREE.Vector2(...p)),48),linerMaterial);liner.name='Lamp / warm reflector interior';shade.add(liner);
  const emitter=new THREE.Mesh(new THREE.SphereGeometry(.027,20,12),new THREE.MeshStandardMaterial({color:'#fff1d2',emissive:'#ffce8b',emissiveIntensity:3}));
  emitter.name='Lamp / luminous bulb INSIDE mouth';emitter.position.set(...layout.lamp.sourceLocal);shade.add(emitter);
  room.updateMatrixWorld(true);
  const source=shade.localToWorld(new THREE.Vector3(...layout.lamp.sourceLocal));
  const lampLight=new THREE.SpotLight('#ffd29a',13,3.2,.64,.78,2);lampLight.name='Task lamp / source inside reflector';lampLight.position.copy(source);
  // Optical axis and physical shade use the same direction. No detached light point.
  lampLight.target.position.copy(source).add(direction);lampLight.castShadow=true;lampLight.shadow.mapSize.set(1024,1024);lampLight.shadow.camera.near=.04;lampLight.shadow.normalBias=.003;lampLight.shadow.bias=-.00015;lampLight.shadow.radius=3;scene.add(lampLight,lampLight.target);
  assets.push({name:'lamp',status:'original procedural',source:source.toArray(),direction:direction.toArray()});
  RectAreaLightUniformsLib.init();
  const softbox=new THREE.RectAreaLight('#9badc5',.68,layout.window.width,layout.window.top-layout.window.bottom);softbox.name='Single window / cool soft fill';softbox.position.set(layout.window.centerX,1.67,layout.window.z+.06);softbox.lookAt(.5,1,1);scene.add(softbox);
  addMangaDressing(room,scene,M);
  const weather=buildWeather(room);
  return {materials:M,targets,chair,lampLight,assets,update:weather.update};
}
