import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { buildWeather } from './weather.js';
import { canvasTexture } from './materials.js';
import { officeMaterials } from './manga-materials.js';
import layout from './manga-layout.json';
import { addMangaDressing } from './manga-dressing.js';
import { fitOfficeProp } from './manga-props.js';

export async function buildRoom(scene,renderer){
  let manifest={};
  try{const response=await fetch(`${import.meta.env.BASE_URL}assets/manga-office/office-manifest.json`);if(response.ok&&response.headers.get('content-type')?.includes('json'))manifest=await response.json();}catch{}
  const M=officeMaterials(manifest.materials), room=new THREE.Group(), targets=[], assets=[];
  room.name='MangaOffice';scene.add(room);
  const geometries=new Map();
  function box(name,size,pos,mat=M.oak,parent=room,bevel=.012){
    const r=Math.min(bevel,...size.map(s=>s*.22)),key=size.join(',')+r+(mat===M.oak?'oak':'plain');
    if(!geometries.has(key)){
      const geometry=new RoundedBoxGeometry(...size,2,r);
      if(mat===M.oak){
        const uv=geometry.attributes.uv,p=geometry.attributes.position,n=geometry.attributes.normal;
        for(let i=0;i<uv.count;i++){
          const top=Math.abs(n.getY(i))>.5;
          const along=p.getX(i)/1.8,across=(top?p.getZ(i):p.getY(i))/.65;
          uv.setXY(i,M.grainVertical?across:along,M.grainVertical?along:across);
        }
      }
      geometries.set(key,geometry);
    }
    const mesh=new THREE.Mesh(geometries.get(key),mat);mesh.name=name;mesh.position.set(...pos);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  function cylinder(name,r1,r2,h,pos,mat=M.black,parent=room){
    const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,20),mat);m.name=name;m.position.set(...pos);m.castShadow=m.receiveShadow=true;parent.add(m);return m;
  }
  function beam(name,a,b,r=.012,mat=M.metal,parent=room){
    const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),delta=bv.clone().sub(av);
    const m=cylinder(name,r,r,delta.length(),av.add(bv).multiplyScalar(.5).toArray(),mat,parent);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return m;
  }
  function plane(name,w,h,pos,mat,parent=room){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);m.name=name;m.position.set(...pos);parent.add(m);return m;}
  function action(object,kind){object.traverse(m=>{if(m.isMesh){m.userData.action=kind;if(kind==='enter'&&object.name==='slot_chair')m.userData.chair=true;targets.push(m);}});}
  // Architecture in metres. Far/right glazing leaves the left oak wall in profile.
  const architecture=new THREE.Group();architecture.name='Architecture';room.add(architecture);
  const floor=box('Floor',[9.5,.16,8],[0,-.08,0],M.floor,architecture);
  // Floor UVs use world X/Z rather than cube islands; maps repeat once per 2 m.
  const uv=floor.geometry.attributes.uv,p=floor.geometry.attributes.position;
  for(let i=0;i<uv.count;i++)uv.setXY(i,p.getX(i)/9.5+.5,p.getZ(i)/8+.5);
  box('Oak wall',[.18,3.35,8],[-4.75,1.675,0],M.wall,architecture);
  box('Ceiling',[9.5,.12,8],[0,3.41,0],M.wall,architecture);
  box('Window base back',[9.5,.42,.22],[0,.21,-4],M.wall,architecture);
  box('Window base right',[.22,.42,8],[4.75,.21,0],M.wall,architecture);
  box('Window header back',[9.5,.19,.3],[0,3.255,-4],M.wall,architecture);
  box('Window header right',[.3,.19,8],[4.75,3.255,0],M.wall,architecture);
  box('Deep sill back',[9.5,.055,.34],[0,.45,-3.93],M.oak,architecture);
  box('Deep sill right',[.34,.055,8],[4.68,.45,0],M.oak,architecture);
  for(const x of [-4.6,-3.05,-1.5,.05,1.6,3.15,4.7])box('Mullion back',[.045,2.77,.075],[x,1.87,-3.97],M.black,architecture,.004);
  for(const z of [-3.96,-2.4,-.8,.8,2.4,3.95])box('Mullion right',[.075,2.77,.045],[4.71,1.87,z],M.black,architecture,.004);
  for(const y of [.5,2.77,3.2]){box('Transom back',[9.4,.035,.075],[0,y,-3.97],M.black,architecture,.004);box('Transom right',[.075,.035,8],[4.71,y,0],M.black,architecture,.004);}
  box('Skirting left',[.045,.095,8],[-4.62,.06,0],M.oak,architecture);
  // Actual threshold behind the visitor; the left jamb enters the composition narrowly.
  for(const x of [-4.12,-2.55])box('Door jamb',[.11,2.7,.19],[x,1.35,3.76],M.black,architecture);
  box('Door head',[1.68,.11,.19],[-3.335,2.7,3.76],M.black,architecture);
  box('Entry return',[2.1,3.35,.2],[-1.45,1.675,4],M.wall,architecture);
  // Built-in shelf: three curated book groups, open negative spaces, recessed backs.
  box('Shelf back',[.07,2.5,2.65],[-4.49,1.4,-1.65],M.oak);
  for(const z of [-3,-.3])box('Shelf cheek',[.56,2.65,.055],[-4.21,1.35,z]);
  for(const y of [.13,.72,1.36,2.02,2.65])box('Shelf',[.59,.055,2.75],[-4.2,y,-1.65]);
  const colors=['#c7c1af','#566976','#ad6653','#293c44','#c5a77f','#59665b'];
  function book(name,size,pos,color,rotation=0){
    const g=new THREE.Group();g.name=name;g.position.set(...pos);g.rotation.y=rotation;room.add(g);
    const cover=new THREE.MeshStandardMaterial({color,roughness:.87});
    box('Pages',size,[0,0,0],M.paper,g,.002);
    for(const dy of [-size[1]/2,size[1]/2])box('Cloth cover',[size[0]+.012,.006,size[2]+.012],[0,dy,0],cover,g,.001);
    box('Spine',[.012,size[1],size[2]],[-size[0]/2,0,0],cover,g,.001);return g;
  }
  for(let group=0;group<3;group++)for(let i=0;i<7;i++){
    const height=.28+(i%3)*.035,z=-2.83+i*.115;
    const spine=canvasTexture(64,256,c=>{c.fillStyle=colors[(i+group)%6];c.fillRect(0,0,64,256);c.fillStyle='#e6dfcc';c.font='15px sans-serif';c.fillText(String(group+1).padStart(2,'0'),10,32);c.save();c.translate(40,64);c.rotate(Math.PI/2);c.fillText(['LAYOUT','ANIMATION','INK / VOL.'][group],0,0);c.restore();});
    box('Artbook',[.35,height,.083],[-4.07,.75+group*.65+height/2,z],new THREE.MeshStandardMaterial({map:spine,roughness:.9}));
  }
  for(let i=0;i<3;i++)book('Oversize folio',[.35,.045,.53],[-4.06,2.1+i*.054,-.74],colors[i],.02*i);
  box('Low cabinet',[1.45,.64,.48],[-3.35,.34,-3.34]);
  for(const x of [-3.7,-3.02]){box('Cabinet front',[.66,.52,.025],[x,.36,-3.08],M.oak);box('Inset pull',[.19,.015,.025],[x,.52,-3.055],M.black);}
  // Main oak desk: real edge radii and a deep pedestal instead of scaled template furniture.
  const desk=box('Desk top',[2.85,.075,1.15],[1.55,.7925,-1.85],M.desktop);action(desk,'enter');
  for(const x of [.28,2.82])box('Desk leg',[.055,.75,.9],[x,.375,-1.85],M.metal);
  box('Desk pedestal',[.54,.66,.85],[2.43,.34,-1.91]);
  for(let i=0;i<3;i++){box('Drawer',[.49,.195,.026],[2.43,.15+i*.207,-1.467]);box('Pull',[.16,.012,.018],[2.43,.21+i*.207,-1.448],M.black);}
  box('Tablet stand',[.49,.035,.3],[1.55,.852,-1.57],M.black);
  beam('Tablet support',[1.55,.86,-1.64],[1.55,1.05,-1.71],.022);
  // Two real displays: a foreground editing monitor and a small workstation in depth.
  function monitor(x,y,z,scale=1){const g=new THREE.Group();g.position.set(x,y,z);g.scale.setScalar(scale);room.add(g);box('Monitor foot',[.35,.025,.22],[0,.012,0],M.black,g);box('Monitor arm',[.038,.3,.04],[0,.15,-.04],M.metal,g);box('Monitor bezel',[.84,.5,.035],[0,.49,-.04],M.black,g);plane('Sequence monitor',.79,.445,[0,.49,-.019],M.screen,g);}
  monitor(.68,.835,-2.12);
  box('Depth workstation',[1.7,.055,.65],[-1.7,.76,-3.26]);
  for(const x of [-2.4,-1])box('Workstation leg',[.04,.74,.5],[x,.37,-3.26],M.metal);
  monitor(-1.65,.79,-3.4,.8);
  box('Tower',[.22,.47,.44],[-1.02,.25,-3.31],M.black);
  const keyboard=box('Keyboard',[.58,.018,.17],[.68,.845,-1.65],M.black);
  for(let i=0;i<12;i++)for(let j=0;j<4;j++)box('Keycap',[.034,.009,.027],[.43+i*.043,.859,-1.71+j*.035],M.metal);
  // Original process print: abstract thumbnails, never the tablet illustration.
  const storyboard=canvasTexture(512,320,(c,w,h)=>{c.fillStyle='#d9d4c6';c.fillRect(0,0,w,h);c.fillStyle='#37454e';c.font='14px sans-serif';c.fillText('SEQUENCE 04 / TIMING STUDY',24,28);for(let i=0;i<6;i++){const x=24+(i%3)*161,y=50+Math.floor(i/3)*130;c.strokeStyle='#68757a';c.strokeRect(x,y,145,95);c.beginPath();c.moveTo(x+10,y+75);c.lineTo(x+70,y+20+i*3);c.lineTo(x+132,y+74);c.stroke();}});
  const print=plane('Printed storyboard',.48,.3,[2.42,.84,-1.61],new THREE.MeshStandardMaterial({map:storyboard,roughness:1}));print.rotation.x=-Math.PI/2;print.rotation.z=.13;
  for(let i=0;i<3;i++)book('Desk artbook',[.33,.025,.44],[.35,.858+i*.033,-1.77],colors[i],-.08+i*.04);
  const cup=cylinder('Pen cup',.045,.039,.1,[2.75,.89,-1.62],M.pot);
  for(let i=0;i<5;i++)beam('Drawing pen',[2.73+i*.01,.87,-1.62],[2.72+i*.015,1.065+(i%2)*.025,-1.62],.0035,i%2?M.black:M.oak);
  cylinder('Ceramic coffee',.05,.045,.085,[.31,.88,-1.37],M.pot);
  cylinder('Coffee surface',.044,.044,.002,[.31,.925,-1.37],new THREE.MeshStandardMaterial({color:'#30261e',roughness:.28}));
  for(const [kind,x,z,w,h] of [['program',.7,-1.4,.25,.34],['contacts',2.45,-1.35,.22,.16]]){
    const tex=canvasTexture(256,320,(c,ww,hh)=>{c.fillStyle=kind==='program'?'#bcc8c3':'#d7cdb5';c.fillRect(0,0,ww,hh);c.fillStyle='#25383f';c.font='21px sans-serif';c.fillText(kind==='program'?'ПРОГРАММА':'КОНТАКТЫ',16,46);for(let i=0;i<5;i++)c.fillRect(16,87+i*32,ww-48-i*15,3);});
    const doc=plane(kind,w,h,[x,.841,z],new THREE.MeshStandardMaterial({map:tex,roughness:.9}));doc.rotation.x=-Math.PI/2;action(doc,kind);
  }
  // Named prop slots use metres, Y-up, feet on the floor/base. Fallbacks remain until a valid GLB arrives.
  const slots={};
  for(const [name,spec] of Object.entries(layout.slots)){const g=new THREE.Group();g.name='slot_'+name;g.position.set(...spec.position);g.rotation.y=spec.yaw;room.add(g);slots[name]=g;}
  const chair=slots.chair;
  cylinder('Gas lift',.03,.04,.42,[0,.25,0],M.metal,chair);
  for(let i=0;i<5;i++){const a=i*Math.PI*2/5;beam('Star base',[0,.12,0],[Math.cos(a)*.34,.08,Math.sin(a)*.34],.022,M.metal,chair);cylinder('Caster',.044,.044,.045,[Math.cos(a)*.34,.055,Math.sin(a)*.34],M.black,chair).rotation.z=Math.PI/2;}
  box('Seat',[.52,.085,.5],[0,.49,0],M.cloth,chair,.04);
  const back=box('Ergonomic back',[.48,.57,.065],[0,.84,.225],M.cloth,chair,.04);back.rotation.x=-.12;
  for(const x of [-.3,.3]){beam('Arm upright',[x,.47,.1],[x,.69,.08],.015,M.black,chair);box('Arm pad',[.065,.035,.3],[x,.7,0],M.black,chair);}
  const lamp=slots.lamp;cylinder('Lamp base',.105,.12,.028,[0,.014,0],M.black,lamp);
  beam('Lamp link A',[0,.025,0],[.1,.38,-.1],.012,M.black,lamp);beam('Lamp link B',[.1,.38,-.1],[-.27,.64,.04],.012,M.black,lamp);
  cylinder('Lamp shade',.055,.13,.115,[-.27,.6,.04],M.black,lamp);
  const emitter=new THREE.MeshStandardMaterial({color:'#fff1d2',emissive:'#ffcd8b',emissiveIntensity:2});cylinder('Lamp diffuser',.118,.118,.004,[-.27,.54,.04],emitter,lamp);
  const plant=slots.plant;cylinder('Planter',.24,.19,.43,[0,.215,0],M.pot,plant);
  const leafGeo=new THREE.SphereGeometry(1,12,8);
  for(let i=0;i<19;i++){const a=i*2.3999,h=.72+(i%7)*.18,r=.23+(i%4)*.12,tip=[Math.cos(a)*r,h,Math.sin(a)*r];beam('Plant stem',[0,.38,0],tip,.007,M.leaf,plant);const leaf=new THREE.Mesh(leafGeo,M.leaf);leaf.position.set(...tip);leaf.scale.set(.12,.29,.026);leaf.rotation.set(.3,a,.45*Math.sin(a));leaf.castShadow=true;plant.add(leaf);}
  action(chair,'enter');
  // Manifest opt-in avoids 404s and ambiguous unlicensed files; optional shell and props load independently.
  try{
    if(manifest.schema){
      const loader=new GLTFLoader();
      const ktx2=new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}assets/manga-office/basis/`).detectSupport(renderer);
      loader.setKTX2Loader(ktx2);loader.setMeshoptDecoder(MeshoptDecoder);
      for(const name of ['shell','chair','lamp','plant']){
        const spec=manifest[name];if(!spec?.file)continue;
        if(name!=='shell'&&(!spec.license||!spec.source)){assets.push({name,status:'skipped: license/source missing'});continue;}
        try{
          const gltf=await loader.loadAsync(`${import.meta.env.BASE_URL}assets/manga-office/${spec.file}`);
          const model=gltf.scene;model.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true;});
          if(name==='shell'){
            const floorMaterial=M.floor.clone();
            for(const channel of ['map','normalMap','roughnessMap'])if(floorMaterial[channel]){
              floorMaterial[channel]=floorMaterial[channel].clone();floorMaterial[channel].repeat.set(1,1);floorMaterial[channel].needsUpdate=true;
            }
            model.traverse(object=>{if(object.isMesh&&/^Floor/.test(object.name))object.material=floorMaterial;});
            architecture.visible=false;room.add(model);
          }
          else{
            if(!spec.normalized){
              const normalized=fitOfficeProp(model,layout.slots[name]);
              const slot=slots[name],pot=name==='plant'?slot.getObjectByName('Planter'):null;
              slot.clear();slot.add(normalized);if(pot)slot.add(pot);if(name==='chair')action(slot,'enter');
            }else{const slot=slots[name];slot.clear();slot.add(model);if(name==='chair')action(slot,'enter');}
          }
          assets.push({name,status:'loaded',...spec});
        }catch(error){assets.push({name,status:'fallback',reason:String(error)});}
      }
      ktx2.dispose();
    }
  }catch(error){assets.push({name:'manifest',status:'procedural fallback'});}
  RectAreaLightUniformsLib.init();
  const softbox=new THREE.RectAreaLight('#a8c2e6',1.12,7,2.4);softbox.position.set(1,2,-3.82);softbox.lookAt(0,.8,1);scene.add(softbox);
  const sidebox=new THREE.RectAreaLight('#8faed9',.71,6,2.4);sidebox.position.set(4.5,2,0);sidebox.lookAt(0,.8,-1);scene.add(sidebox);
  const lampLight=new THREE.SpotLight('#ffbd79',29,4,.85,.7,2);lampLight.position.set(2.4,1.36,-2.09);lampLight.target.position.set(1.7,.78,-1.45);lampLight.castShadow=true;lampLight.shadow.mapSize.set(1024,1024);lampLight.shadow.normalBias=.012;scene.add(lampLight,lampLight.target);
  addMangaDressing(room,scene,M);
  const weather=buildWeather(room);
  return {materials:M,targets:targets.filter(object=>{for(let p=object;p;p=p.parent)if(p===room)return true;return false;}),chair,lampLight,assets,update:weather.update};
}
