import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildWeather } from './weather.js';
import { createMaterials, canvasTexture, loadTexture, random } from './materials.js';

export async function buildRoom(scene) {
  const M=createMaterials(), targets=[];
  const room=new THREE.Group();scene.add(room);
  const boxGeo=new RoundedBoxGeometry(1,1,1,2,.035), cylinderGeo=new THREE.CylinderGeometry(1,1,1,24);
  function box(w,h,d,x,y,z,mat=M.wood,parent=room){
    const m=new THREE.Mesh(boxGeo,mat);m.scale.set(w,h,d);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
  }
  function cyl(rt,rb,h,x,y,z,mat=M.brass,parent=room){
    const geom=rt===rb?cylinderGeo:new THREE.CylinderGeometry(rt,rb,h,32);
    const m=new THREE.Mesh(geom,mat);if(rt===rb)m.scale.set(rt,h,rt);
    m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
  }
  function plane(w,h,x,y,z,material,parent=room){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);m.position.set(x,y,z);parent.add(m);return m;}
  function beam(a,b,r,material=M.brass,parent=room){
    const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),delta=end.clone().sub(start);
    const m=cyl(r,r,delta.length(),...start.clone().add(end).multiplyScalar(.5).toArray(),material,parent);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return m;
  }
  const assetLoader=new GLTFLoader(), assets=[];
  async function furniture(name,dimensions,position,rotation=0){
    const gltf=await assetLoader.loadAsync(`${import.meta.env.BASE_URL}assets/models/${name}_1k.gltf`);
    const model=gltf.scene;
    const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
    const holder=new THREE.Group();holder.name=name;
    model.position.set(-center.x,-bounds.min.y,-center.z);holder.add(model);
    holder.scale.set(dimensions[0]/size.x,dimensions[1]/size.y,dimensions[2]/size.z);
    holder.position.set(...position);holder.rotation.y=rotation;room.add(holder);
    model.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
    assets.push({name,source:`https://polyhaven.com/a/${name}`,license:'CC0',local:`assets/models/${name}_1k.gltf`});
    return holder;
  }
  // Architectural volume. All parallax is actual geometry, including the window mullions.
  box(9,.16,13,0,-.12,.4,M.floor);
  box(5.7,4.7,.18,1.65,2.3,-5.7,M.wall);
  box(3.3,.85,.18,-2.85,.4,-5.7,M.darkWood);
  box(3.3,.45,.18,-2.85,4.45,-5.7,M.darkWood);
  box(.16,4.7,13,4.5,2.3,.4,M.wall);
  box(9,.2,13,0,4.65,.4,M.darkWood);
  box(.18,.8,13,-4.5,.4,.4,M.darkWood);
  for(const z of [-5.5,-3.3,-1.1,1.1,3.3,5.5]) box(9,.18,.18,0,4.42,z,M.darkWood);
  for(const x of [-4.3,-2.1,.1,2.3,4.3]) box(.14,.16,13,x,4.46,.4,M.darkWood);
  for(let x=-4.2;x<4.6;x+=1.1){box(.055,1.05,.08,x,.55,-5.55,M.darkWood);}
  box(9,.08,.08,0,1.05,-5.55,M.brass);box(9,.18,.08,0,.12,-5.55,M.darkWood);
  box(.1,.18,13,4.38,.12,.4,M.darkWood);
  const weather=buildWeather(room);
  // Long panes with real mullions, no tiled photographs of another window.
  for(let j=0;j<=7;j++){
    const z=-5.5+j*1.6;
    box(.16,3.8,.075,-4.3,2.5,z,M.darkWood);
    box(.25,.12,1.6,-4.26,.91,z+.8,M.darkWood);
    for(const y of [2.4,4.25])box(.13,.065,1.6,-4.28,y,z+.8,M.black);
  }
  for(const x of [-4.35,-3.3,-2.25,-1.25])box(.065,3.55,.12,x,2.58,-5.46,M.black);
  for(const y of [.91,2.4,4.25])box(3.2,.075,.16,-2.8,y,-5.45,M.darkWood);
  // Cool spill on the polished floor, independent of the window imagery.
  const spill=canvasTexture(256,256,(c,w,h)=>{const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'rgba(63,137,231,.20)');g.addColorStop(1,'rgba(30,65,125,0)');c.fillStyle=g;c.fillRect(0,0,w,h);});
  const spillMat=new THREE.MeshBasicMaterial({map:spill,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  for(let j=0;j<7;j++){const p=plane(3.2,1.2,-2.8,.003,-3.8+j*1.5,spillMat);p.rotation.x=-Math.PI/2;p.rotation.z=.18;}
  const rug=plane(3.3,4.5,.05,.009,.1,M.rug);rug.rotation.x=-Math.PI/2;
  // Door and inset panels remain behind/alongside the visitor, with a proper opening.
  const door=new THREE.Group();door.position.set(-1.25,0,4.45);door.rotation.y=-.48;room.add(door);
  box(1.85,4,.13,0,2,0,M.darkWood,door);
  for(const y of [1,2.75]){box(1.5,1.25,.04,0,y,.09,M.wood,door);for(const x of [-.77,.77])box(.055,1.35,.055,x,y,.12,M.brass,door);}
  box(.13,.5,.04,.65,1.65,.14,M.brass,door);
  const knob=new THREE.Mesh(new THREE.SphereGeometry(.09,20,16),M.brass);knob.position.set(.66,1.66,.25);door.add(knob);
  door.traverse(object=>{if(object.isMesh){object.userData.action='enter';targets.push(object);}});
  for(const x of [-2.25,2.25])box(.16,4.4,.23,x,2.2,4.5,M.darkWood);
  box(4.65,.18,.23,0,4.36,4.5,M.darkWood);
  // Actual licensed geometry and photographic PBR replace the old box desk.
  await furniture('WoodenTable_01',[4.8,1.39,2.1],[0,0,-3.25]);
  await furniture('drawer_cabinet',[1.35,2.2,.7],[3.5,0,-2.75],-.16);
  // Tablet support wedge and the drawing tablet itself are mounted by tablet.js.
  box(1.35,.07,.45,0,1.43,-3.25,M.black);
  // Monitor: the exact pink line art from the approved desk, on a physical screen.
  const monitor=new THREE.Group();monitor.position.set(-1.35,1.4,-4.0);monitor.rotation.y=.12;room.add(monitor);
  box(.7,.04,.42,0,.02,0,M.black,monitor);box(.1,.45,.08,0,.24,-.08,M.black,monitor);
  box(1.5,.91,.065,0,.82,0,M.black,monitor);
  const monitorArt=new THREE.MeshBasicMaterial({map:loadTexture('monitor.webp'),color:'#967f85',toneMapped:false});
  plane(1.41,.81,0,.82,.036,monitorArt,monitor);
  // Pinboard and studies. Extracted sketches stay on their own wall surface.
  box(2.15,1.72,.1,.25,2.72,-5.48,M.darkWood);
  const corkMat=new THREE.MeshStandardMaterial({color:'#383b32',roughness:1});
  box(2.03,1.6,.02,.25,2.72,-5.41,corkMat);
  const sketchMat=new THREE.MeshStandardMaterial({map:loadTexture('sketches.webp'),roughness:1});
  plane(1.48,1.48,.29,2.72,-5.38,sketchMat);
  for(const x of [-.37,.92])for(const y of [2.05,3.37])cyl(.018,.018,.02,x,y,-5.34,M.brass).rotation.x=Math.PI/2;
  // Bookcase: distinct volumes, cloth spines, shelf shadows and stacked sketchbooks.
  box(2.2,3.55,.57,3.05,1.79,-5.21,M.darkWood);
  for(const y of [.18,1,1.82,2.64,3.45])box(2.25,.07,.67,3.05,y,-5.12,M.wood);
  for(const x of [1.93,4.17])box(.09,3.55,.65,x,1.79,-5.12,M.wood);
  const colors=['#493029','#72705a','#957957','#343f42','#604945','#a58b62','#283d37'];
  const titles=['Анатомия','Наброски','Свет и цвет','Движение','Эскизы','Рисунок','Композиция'];
  for(let row=0;row<4;row++){
    let x=2.02;
    for(let i=0;i<12;i++){
      const w=.08+random()*.095,h=.38+random()*.29;
      if(x+w>4.08)break;
      const color=colors[(row*3+i)%colors.length];
      const bm=new THREE.MeshStandardMaterial({map:M.book(color,titles[(row+i)%titles.length]),roughness:.86});
      const book=box(w,h,.38,x+w/2,.22+row*.82+h/2,-4.92+(random()-.5)*.09,bm);
      book.rotation.z=(random()-.5)*.09;
      x+=w+.018;
    }
  }
  for(let i=0;i<5;i++){const m=box(.7,.07,.42,2.49+random()*.08,3.55+i*.075,-5.1,new THREE.MeshStandardMaterial({color:colors[i],roughness:1}));m.rotation.y=(random()-.5)*.12;}
  // Porcelain pencil cups with individually tilted pencils and graphite points.
  const pencilMat=new THREE.MeshStandardMaterial({color:'#b78742',roughness:.65});
  const graphite=new THREE.MeshStandardMaterial({color:'#272623',roughness:.8});
  function cup(x,z,scale=1){
    const g=new THREE.Group();g.position.set(x,1.4,z);g.scale.setScalar(scale);room.add(g);
    cyl(.105,.085,.25,0,.125,0,M.cup,g);
    cyl(.094,.094,.008,0,.252,0,new THREE.MeshStandardMaterial({color:'#33251c'}),g);
    for(let i=0;i<11;i++){
      const xx=(random()-.5)*.13,zz=(random()-.5)*.13;
      const a=[xx,.09,zz],b=[xx*2.7,.44+random()*.25,zz*2.3];
      beam(a,b,.008,i%4===0?M.black:pencilMat,g);
      const tip=new THREE.Mesh(new THREE.ConeGeometry(.009,.04,6),graphite);
      tip.position.set(...b);tip.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize());g.add(tip);
    }
  }
  cup(-1.4,-2.94);cup(2.01,-3.81,1.13);
  // Square glass ink bottle with a brass cap and nib holder.
  const ink=new THREE.MeshPhysicalMaterial({color:'#211a15',metalness:.12,roughness:.16,clearcoat:1});
  box(.17,.18,.15,-1.02,1.49,-2.8,ink);cyl(.045,.045,.055,-1.02,1.605,-2.8,M.brass);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.045,.006,8,24),M.brass);rim.rotation.x=Math.PI/2;rim.position.set(-1.02,1.635,-2.8);room.add(rim);
  beam([.99,1.41,-2.54],[1.56,1.41,-2.82],.009,M.black);
  // The program and contact slip are genuine raycastable desk objects.
  const documentGroup=new THREE.Group();documentGroup.position.set(-1.47,1.41,-2.29);documentGroup.rotation.x=-Math.PI/2;documentGroup.rotation.z=-.12;room.add(documentGroup);
  box(.64,.86,.025,0,0,0,new THREE.MeshStandardMaterial({color:'#492426'}),documentGroup);
  const program=plane(.61,.82,0,0,.015,new THREE.MeshStandardMaterial({map:loadTexture('program.webp'),roughness:.9}),documentGroup);
  program.userData.action='program';targets.push(program);
  const contactsGroup=new THREE.Group();contactsGroup.position.set(1.4,1.407,-2.43);contactsGroup.rotation.x=-Math.PI/2;contactsGroup.rotation.z=.14;room.add(contactsGroup);
  const contacts=plane(.5,.6,0,0,.003,new THREE.MeshStandardMaterial({map:loadTexture('contacts.webp'),roughness:1}),contactsGroup);
  contacts.userData.action='contacts';targets.push(contacts);
  // Articulated brass desk lamp: links, joints, spun shade and real pool of light.
  cyl(.24,.27,.055,1.5,1.42,-3.6);
  cyl(.15,.23,.09,1.5,1.48,-3.6);
  const joints=[[1.5,1.51,-3.6],[1.87,2.24,-3.85],[1.31,2.83,-3.61]];
  for(let i=0;i<2;i++){
    beam(joints[i],joints[i+1],.026);
    const aa=[...joints[i]],bb=[...joints[i+1]];aa[0]+=.09;bb[0]+=.09;beam(aa,bb,.018);
    const joint=new THREE.Mesh(new THREE.SphereGeometry(.065,16,12),M.brass);joint.position.set(...joints[i+1]);room.add(joint);
  }
  const shade=new THREE.Group();shade.position.set(1.31,2.8,-3.6);shade.rotation.z=.38;room.add(shade);
  cyl(.12,.36,.33,0,0,0,M.brass,shade);
  const insideMat=new THREE.MeshStandardMaterial({color:'#ffe1a0',emissive:'#ffbc5e',emissiveIntensity:2,side:THREE.DoubleSide});
  cyl(.11,.345,.015,0,-.17,0,insideMat,shade);
  const bulb=new THREE.Mesh(new THREE.SphereGeometry(.055,16,12),insideMat);bulb.position.y=-.19;shade.add(bulb);
  const lampLight=new THREE.SpotLight('#ffd6a2',32,8,.95,.8,1.8);
  lampLight.position.set(1.25,2.64,-3.57);lampLight.target.position.set(.25,1.3,-2.65);lampLight.castShadow=true;lampLight.shadow.mapSize.set(1024,1024);lampLight.shadow.bias=-.0002;lampLight.shadow.normalBias=.018;scene.add(lampLight,lampLight.target);
  const lampBounce=new THREE.PointLight('#ffbd80',2.2,3,2);lampBounce.position.set(1.2,2.6,-3.5);scene.add(lampBounce);
  const chair=await furniture('WoodenChair_01',[.9,1.58,.85],[-.25,0,-.55],Math.PI-.22);
  // An angled visitor's chair makes the real model readable in the room view too.
  const visitor=chair.clone();visitor.position.set(-2.85,0,-1.7);visitor.rotation.y=.62;room.add(visitor);
  // The seated carved chair is the visible enter target; clone first so the visitor stays inert.
  chair.traverse(object=>{if(object.isMesh){object.userData.action='enter';object.userData.chair=true;targets.push(object);}});
  // Plants, rolling paper, a small side table, flowers and lived-in loose studies.
  const leafMat=new THREE.MeshStandardMaterial({color:'#38482b',roughness:.7,side:THREE.DoubleSide});
  const leafGeo=new THREE.SphereGeometry(1,10,6);
  function plant(x,y,z,size){
    cyl(.18*size,.13*size,.3*size,x,y+.15*size,z,new THREE.MeshStandardMaterial({color:'#3c2d20',roughness:.75}));
    for(let i=0;i<28;i++){
      const a=random()*Math.PI*2,r=.1+random()*.3;
      const pos=[x+Math.cos(a)*r*size,y+(.5+random()*.7)*size,z+Math.sin(a)*r*size];
      beam([x,y+.25*size,z],pos,.008*size,M.darkWood);
      const leaf=new THREE.Mesh(leafGeo,leafMat);leaf.scale.set(.09*size,.21*size,.018*size);leaf.position.set(...pos);leaf.rotation.set(random(),random()*3,a);room.add(leaf);
    }
  }
  plant(-3.65,0,2,1.6);plant(3.8,3.53,-5.1,.7);plant(-3.4,.7,-3.9,.55);
  box(.7,.07,.7,-3.4,.67,-3.9,M.wood);
  for(const dx of [-.28,.28])for(const dz of [-.28,.28])box(.045,.65,.045,-3.4+dx,.32,-3.9+dz,M.darkWood);
  for(let i=0;i<4;i++){const roll=cyl(.075,.075,.65+i*.07,3.9,.5,-3.5+i*.14,M.paper);roll.rotation.z=.17;}
  cyl(.11,.18,.38,-2.06,1.58,-3.65,new THREE.MeshStandardMaterial({color:'#343c31',metalness:.3,roughness:.23}));
  const petalMat=new THREE.MeshStandardMaterial({color:'#e4bfb1',roughness:.85});
  for(let i=0;i<9;i++){
    const tip=[-2.06+(random()-.5)*.55,1.98+random()*.55,-3.65+(random()-.5)*.35];
    beam([-2.06,1.65,-3.65],tip,.006,M.darkWood);
    for(let j=0;j<5;j++){const a=j/5*Math.PI*2;const petal=new THREE.Mesh(leafGeo,petalMat);petal.scale.set(.025,.045,.014);petal.position.set(tip[0]+Math.cos(a)*.035,tip[1]+Math.sin(a)*.035,tip[2]);petal.rotation.z=a;room.add(petal);}
  }
  // Hanging lamps establish depth along the actual path through the room.
  for(const z of [3.8,.5]){
    beam([0,4.5,z],[0,3.9,z],.012,M.black);cyl(.07,.25,.16,0,3.83,z,M.black);
    cyl(.23,.23,.01,0,3.743,z,insideMat);
    const light=new THREE.PointLight('#ffbe7b',4.5,6,2);light.position.set(0,3.65,z);scene.add(light);
  }
  // Soft contact occlusion grounds furniture; no global particle decoration.
  const contact=canvasTexture(128,128,(c,w,h)=>{const g=c.createRadialGradient(w/2,h/2,4,w/2,h/2,w/2);g.addColorStop(0,'rgba(0,0,0,.72)');g.addColorStop(.55,'rgba(0,0,0,.32)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(0,0,w,h);});
  function contactShadow(w,d,x,z){const p=plane(w,d,x,.015,z,new THREE.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false}));p.rotation.x=-Math.PI/2;}
  contactShadow(6.3,3.6,0,-3.3);contactShadow(2.1,2.1,0,-.58);contactShadow(1.7,1.7,-3.65,2);
  // Painted light reflections are locked to the floor in perspective, never to the viewport.
  const reflection=canvasTexture(512,512,(c,w,h)=>{
    c.clearRect(0,0,w,h);
    for(let i=0;i<7;i++){
      const x=35+i*73;const g=c.createLinearGradient(x-22,0,x+22,0);
      g.addColorStop(0,'rgba(77,145,185,0)');g.addColorStop(.45,'rgba(95,154,182,.16)');g.addColorStop(.55,'rgba(125,181,201,.22)');g.addColorStop(1,'rgba(77,145,185,0)');c.fillStyle=g;c.fillRect(x-22,10,44,h-20);
    }
    c.globalCompositeOperation='destination-in';const fade=c.createLinearGradient(0,0,0,h);fade.addColorStop(0,'rgba(255,255,255,.9)');fade.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=fade;c.fillRect(0,0,w,h);
  });
  const reflectionPlane=plane(6.8,9,-.9,.004,-.3,new THREE.MeshBasicMaterial({map:reflection,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));reflectionPlane.rotation.x=-Math.PI/2;reflectionPlane.rotation.z=-.16;
  // Warm lamp pool skims the polished desk edge.
  const pool=canvasTexture(128,128,(c,w,h)=>{const g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(245,174,88,.25)');g.addColorStop(1,'rgba(245,174,88,0)');c.fillStyle=g;c.fillRect(0,0,w,h);});
  const lampPool=plane(2.1,1.4,1.2,1.397,-3.05,new THREE.MeshBasicMaterial({map:pool,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));lampPool.rotation.x=-Math.PI/2;
  return { materials:M, targets, chair, lampLight, assets, update:weather.update };
}
