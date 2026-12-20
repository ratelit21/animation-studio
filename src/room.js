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
          const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));
          const face=nx>ny&&nx>nz?'x':ny>nz?'y':'z';
          // Project in metres rather than stretching one image across every object.
          const u=face==='x'?p.getZ(i):p.getX(i);
          const v=face==='y'?p.getZ(i):p.getY(i);
          uv.setXY(i,u/.9+.5,v/1.35+.5);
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
  // A single, compact architectural envelope. All surfaces use metres and the same palette.
  const architecture=new THREE.Group();architecture.name='AfterHoursArchitecture';room.add(architecture);
  const ceiling=new THREE.MeshStandardMaterial({color:'#c3b9a8',roughness:.88});
  const graphite=new THREE.MeshStandardMaterial({color:'#252a2b',roughness:.82});
  const veneer=M.oak.clone();veneer.color.set('#a99a85');
  const floor=box('Continuous honed concrete',[6.8,.16,6.0],[0,-.08,-.4],M.floor,architecture);
  const uv=floor.geometry.attributes.uv,p=floor.geometry.attributes.position;
  for(let i=0;i<uv.count;i++)uv.setXY(i,p.getX(i)/6.8+.5,p.getZ(i)/6+.5);
  box('Left limewash wall',[.16,2.78,6],[-3.4,1.39,-.4],M.wall,architecture);
  box('Right limewash wall',[.16,2.78,6],[3.4,1.39,-.4],M.wall,architecture);
  box('Ceiling',[6.8,.12,6],[0,2.84,-.4],ceiling,architecture);
  // One continuous window, not a photograph wrapped around a corner.
  box('Window base',[6.8,.48,.20],[0,.24,-3.4],graphite,architecture);
  box('Window header',[6.8,.22,.24],[0,2.67,-3.4],graphite,architecture);
  box('Oak window sill',[6.8,.05,.31],[0,.48,-3.33],M.oak,architecture);
  for(const x of [-3.34,-1.7,0,1.7,3.34])box('Anodized window mullion',[.045,2.1,.08],[x,1.54,-3.39],M.black,architecture,.004);
  for(const y of [.51,2.56])box('Window horizontal frame',[6.8,.045,.085],[0,y,-3.39],M.black,architecture,.004);
  for(const x of [-3.31,3.31])box('Shadow-gap skirting',[.045,.075,6],[x,.049,-.4],graphite,architecture);
  // Material continuity: dark oak wall lining with quiet, narrow shadow joints.
  for(let i=0;i<9;i++){
    const z=-3.07+i*.63;
    box('Right lower veneer panel',[.06,.87,.618],[3.29,.49,z],veneer,architecture,.003);
  }
  box('Right panel cap',[.095,.035,5.75],[3.28,.94,-.4],M.oak,architecture,.004);
  // Door behind the fixed entrance camera. A complete room rather than an open stage.
  box('Front left return',[.48,2.78,.16],[-3.16,1.39,2.60],M.wall,architecture);
  box('Front right return',[4.96,2.78,.16],[.92,1.39,2.60],M.wall,architecture);
  box('Front door header',[1.36,.40,.16],[-2.24,2.58,2.60],M.wall,architecture);
  for(const x of [-2.94,-1.54])box('Dark entry jamb',[.075,2.38,.22],[x,1.19,2.58],M.black,architecture,.003);
  box('Dark entry head',[1.45,.07,.22],[-2.24,2.37,2.58],M.black,architecture,.003);
  box('Floor threshold',[1.38,.012,.22],[-2.24,.006,2.6],M.metal,architecture,.001);

  // Built-in shelf: three curated book groups, open negative spaces, recessed backs.
  box('Shelf back',[.07,2.5,2.65],[-3.17,1.31,-1.65],M.oak);
  for(const z of [-3,-.3])box('Shelf cheek',[.56,2.65,.055],[-2.91,1.29,z]);
  for(const y of [.13,.72,1.36,2.02,2.55])box('Shelf',[.59,.055,2.75],[-2.9,y,-1.65]);
  const shelfGlow=new THREE.MeshStandardMaterial({color:'#f9e3bf',emissive:'#ffbc74',emissiveIntensity:1.9});
  for(const y of [1.32,1.98,2.51])box('Recessed shelf light',[.012,.01,2.49],[-2.64,y,-1.65],shelfGlow,room,.002).castShadow=false;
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
    box('Artbook',[.35,height,.083],[-2.76,.75+group*.65+height/2,z],new THREE.MeshStandardMaterial({map:spine,roughness:.9}));
  }
  for(let i=0;i<3;i++)book('Oversize folio',[.35,.045,.53],[-2.76,2.1+i*.054,-.74],colors[i],.02*i);
  // Cabinet stays against the same built-in wall, not against the glazing.
  box('Low cabinet',[.50,.64,1.32],[-3.0,.34,.50]);
  for(const z of [.19,.81]){box('Cabinet front',[.025,.52,.59],[-2.735,.36,z],M.oak);box('Inset pull',[.025,.015,.15],[-2.71,.52,z],M.black);}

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
  // The secondary workstation has been removed. The pen display is the hero.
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
      for(const name of ['chair','lamp','plant']){
        const spec=manifest[name];if(!spec?.file)continue;
        if(name!=='shell'&&(!spec.license||!spec.source)){assets.push({name,status:'skipped: license/source missing'});continue;}
        try{
          const gltf=await loader.loadAsync(`${import.meta.env.BASE_URL}assets/manga-office/${spec.file}`);
          const model=gltf.scene;model.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true;});
          // Original CC0 props are fitted to their named, physical slots.
          if(!spec.normalized){
            const normalized=fitOfficeProp(model,layout.slots[name]);
            const slot=slots[name],pot=name==='plant'?slot.getObjectByName('Planter'):null;
            slot.clear();slot.add(normalized);if(pot)slot.add(pot);if(name==='chair')action(slot,'enter');
          }else{const slot=slots[name];slot.clear();slot.add(model);if(name==='chair')action(slot,'enter');}
          assets.push({name,status:'loaded',...spec});
        }catch(error){assets.push({name,status:'fallback',reason:String(error)});}
      }
      ktx2.dispose();
    }
  }catch(error){assets.push({name:'manifest',status:'procedural fallback'});}
  RectAreaLightUniformsLib.init();
  // Cool window fill and warm, directional task lighting. No second false window.
  const softbox=new THREE.RectAreaLight('#92b8ec',.95,6.2,1.9);softbox.position.set(0,1.64,-3.22);softbox.lookAt(.8,.85,.7);scene.add(softbox);
  const lampLight=new THREE.SpotLight('#ffc38b',23,3.4,.74,.85,2);lampLight.position.set(2.4,1.36,-2.09);lampLight.target.position.set(1.7,.78,-1.45);lampLight.castShadow=true;lampLight.shadow.mapSize.set(1024,1024);lampLight.shadow.normalBias=.009;lampLight.shadow.bias=-.00015;scene.add(lampLight,lampLight.target);
  addMangaDressing(room,scene,M);
  const weather=buildWeather(room);
  return {materials:M,targets:targets.filter(object=>{for(let p=object;p;p=p.parent)if(p===room)return true;return false;}),chair,lampLight,assets,update:weather.update};
}
