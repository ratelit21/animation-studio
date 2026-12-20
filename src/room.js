import * as THREE from 'three';
import { createMaterials, canvasTexture, loadTexture, random } from './materials.js';

export function buildRoom(scene) {
  const M=createMaterials(), targets=[];
  const room=new THREE.Group();scene.add(room);
  const boxGeo=new THREE.BoxGeometry(1,1,1), cylinderGeo=new THREE.CylinderGeometry(1,1,1,24);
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
  // Architectural volume. All parallax is actual geometry, including the window mullions.
  box(9,.16,13,0,-.12,.4,M.floor);
  box(9,4.7,.18,0,2.3,-5.7,M.wall);
  box(.16,4.7,13,4.5,2.3,.4,M.wall);
  box(9,.2,13,0,4.65,.4,M.darkWood);
  box(.18,.8,13,-4.5,.4,.4,M.darkWood);
  for(const z of [-5.5,-3.3,-1.1,1.1,3.3,5.5]) box(9,.18,.18,0,4.42,z,M.darkWood);
  for(const x of [-4.3,-2.1,.1,2.3,4.3]) box(.14,.16,13,x,4.46,.4,M.darkWood);
  for(let x=-4.2;x<4.6;x+=1.1){box(.055,1.05,.08,x,.55,-5.55,M.darkWood);}
  box(9,.08,.08,0,1.05,-5.55,M.brass);box(9,.18,.08,0,.12,-5.55,M.darkWood);
  box(.1,.18,13,4.38,.12,.4,M.darkWood);
  const windowMat=new THREE.MeshBasicMaterial({map:loadTexture('rain-window.webp'),color:'#6da6e0',toneMapped:false});
  for(let j=0;j<9;j++){
    const z=-5.1+j*1.25;
    const pane=plane(1.22,3.45,-4.43,2.55,z,windowMat);pane.rotation.y=Math.PI/2;
    box(.16,3.8,.075,-4.3,2.5,z-.63,M.darkWood);
    box(.24,.1,1.25,-4.26,.91,z,M.darkWood);
    for(const y of [1,2.1,3.2,4.25])box(.13,.065,1.25,-4.28,y,z,M.darkWood);
    box(.1,3.4,.025,-4.29,2.6,z,M.black);
  }
  // Cool spill on the polished floor, independent of the window imagery.
  const spill=canvasTexture(256,256,(c,w,h)=>{const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'rgba(63,137,231,.20)');g.addColorStop(1,'rgba(30,65,125,0)');c.fillStyle=g;c.fillRect(0,0,w,h);});
  const spillMat=new THREE.MeshBasicMaterial({map:spill,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  for(let j=0;j<7;j++){const p=plane(3.2,1.2,-2.8,.012,-3.8+j*1.5,spillMat);p.rotation.x=-Math.PI/2;p.rotation.z=.18;}
  const rug=plane(3.3,4.5,.05,.009,.1,M.rug);rug.rotation.x=-Math.PI/2;
  // Door and inset panels remain behind/alongside the visitor, with a proper opening.
  const door=new THREE.Group();door.position.set(-.65,0,3.7);door.rotation.y=-.63;room.add(door);
  box(1.85,4,.13,0,2,0,M.darkWood,door);
  for(const y of [1,2.75]){box(1.5,1.25,.04,0,y,.09,M.wood,door);for(const x of [-.77,.77])box(.055,1.35,.055,x,y,.12,M.brass,door);}
  box(.13,.5,.04,.65,1.65,.14,M.brass,door);
  const knob=new THREE.Mesh(new THREE.SphereGeometry(.09,20,16),M.brass);knob.position.set(.66,1.66,.25);door.add(knob);
  // Large drawing desk with real drawer pedestals, apron and a gently bevelled edge.
  box(4.8,.16,2.1,0,1.31,-3.25,M.desktop);
  box(4.84,.045,2.14,0,1.28,-3.25,M.darkWood);
  box(4.5,.4,.1,0,1.04,-4.18,M.darkWood);
  for(const x of [-1.88,1.88]){
    box(.67,1.22,1.7,x,.61,-3.35,M.darkWood);
    for(const y of [.29,.65,1.01]){
      box(.62,.31,.06,x,y,-2.47,M.wood);beam([x-.12,y+.02,-2.42],[x+.12,y+.02,-2.42],.018);
    }
    box(.75,.075,1.8,x,.06,-3.35,M.wood);
  }
  // Tablet support wedge and the drawing tablet itself are mounted by tablet.js.
  box(1.35,.07,.45,0,1.43,-3.25,M.black);
  // Monitor: the exact pink line art from the approved desk, on a physical screen.
  const monitor=new THREE.Group();monitor.position.set(-1.16,1.4,-3.93);monitor.rotation.y=.12;room.add(monitor);
  box(.7,.04,.42,0,.02,0,M.black,monitor);box(.1,.45,.08,0,.24,-.08,M.black,monitor);
  box(1.5,.91,.065,0,.82,0,M.black,monitor);
  const monitorArt=new THREE.MeshBasicMaterial({map:loadTexture('monitor.webp'),color:'#edb9aa',toneMapped:false});
  plane(1.41,.81,0,.82,.036,monitorArt,monitor);
  // Pinboard and studies. Extracted sketches stay on their own wall surface.
  box(2.15,1.72,.1,.25,2.72,-5.48,M.darkWood);
  const corkMat=new THREE.MeshStandardMaterial({color:'#745336',roughness:1});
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
      box(w,h,.38,x+w/2,.22+row*.82+h/2,-4.92,bm);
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
  cup(-1.4,-2.94);cup(.7,-4);cup(1.05,-4.03,.86);cup(2.01,-3.81,1.13);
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
  const lampLight=new THREE.SpotLight('#ffd29a',42,9,.85,.58,1.6);
  lampLight.position.set(1.25,2.64,-3.57);lampLight.target.position.set(.25,1.3,-2.65);lampLight.castShadow=true;lampLight.shadow.mapSize.set(1024,1024);lampLight.shadow.bias=-.0002;lampLight.shadow.normalBias=.018;scene.add(lampLight,lampLight.target);
  const lampBounce=new THREE.PointLight('#ffbb70',6,3,2);lampBounce.position.set(1.2,2.6,-3.5);scene.add(lampBounce);
  // Leather and cane swivel chair, low enough to stay naturally below the seated camera.
  const chair=new THREE.Group();chair.position.set(0,0,-.58);chair.rotation.y=-.18;room.add(chair);
  cyl(.055,.055,.56,0,.33,0,M.black,chair);
  for(let i=0;i<5;i++){
    const a=i/5*Math.PI*2;beam([0,.14,0],[Math.cos(a)*.5,.08,Math.sin(a)*.5],.025,M.black,chair);
    const wheel=cyl(.055,.055,.045,Math.cos(a)*.5,.055,Math.sin(a)*.5,M.black,chair);wheel.rotation.z=Math.PI/2;
  }
  box(.8,.12,.72,0,.68,0,M.leather,chair);
  box(.73,.83,.08,0,1.08,.32,M.darkWood,chair);
  box(.65,.71,.085,0,1.08,.325,M.cane,chair);
  for(const x of [-.46,.46]){beam([x,.72,0],[x,1.01,.04],.024,M.black,chair);box(.09,.06,.5,x,1.02,-.04,M.leather,chair);}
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
  for(const z of [3.8,.5,-3.1]){
    beam([0,4.5,z],[0,3.9,z],.012,M.black);cyl(.07,.25,.16,0,3.83,z,M.black);
    cyl(.23,.23,.01,0,3.743,z,insideMat);
    const light=new THREE.PointLight('#ffbe7b',12,7,2);light.position.set(0,3.65,z);scene.add(light);
  }
  // Atmospheric motes are the only ambient moving room element; camera rest is stable.
  const particles=new Float32Array(80*3);
  for(let i=0;i<80;i++)particles.set([(random()-.5)*7,.5+random()*3,random()*10-5],i*3);
  const dustGeometry=new THREE.BufferGeometry();dustGeometry.setAttribute('position',new THREE.BufferAttribute(particles,3));
  const dust=new THREE.Points(dustGeometry,new THREE.PointsMaterial({color:'#d9af72',size:.013,transparent:true,opacity:.22,depthWrite:false}));room.add(dust);
  return { materials:M, targets, chair, dust, lampLight };
}
