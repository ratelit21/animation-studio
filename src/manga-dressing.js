import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from './materials.js';
import layout from './manga-layout.json';

// Original stage dressing at fixed real-world scale. Art remains a physical pinboard
// in the room and does not become an image composited over the viewport.
export function addMangaDressing(room, scene, M) {
  const block=(name,size,p,mat,bevel=.014)=>{
    const g=new RoundedBoxGeometry(...size,2,Math.min(bevel,...size.map(x=>x*.24)));
    const o=new THREE.Mesh(g,mat);o.name=name;o.position.set(...p);o.castShadow=o.receiveShadow=true;room.add(o);return o;
  };
  const emit=new THREE.MeshStandardMaterial({color:'#fff1d2',emissive:'#ffb96a',emissiveIntensity:2});
  const brushed=new THREE.MeshStandardMaterial({color:'#574239',metalness:.67,roughness:.36});
  const grid=new THREE.MeshStandardMaterial({color:'#363839',metalness:.1,roughness:.87});
  const ash=new THREE.MeshStandardMaterial({color:'#877873',map:M.oak.map,roughness:.5});
  const dark=new THREE.MeshStandardMaterial({color:'#151c21',roughness:.7,metalness:.25});
  // One ribbed acoustic island gives the ceiling a studio function, as opposed
  // to a naked white box. Light is recessed in its perimeter, not floating.
  block('Ceiling acoustic island',[4.32,.095,3.54],[-.13,3.225,-1.23],grid,.024);
  for(let i=0;i<15;i++)block('Slatted ceiling diffuser',[.062,.07,3.39],[-2.08+i*.278,3.141,-1.23],i%4===0?brushed:dark,.007);
  for(const x of [-2.276,2.088]){
    block('Dark cove lip',[.09,.075,3.55],[x,3.214,-1.23],dark,.012);
    const strip=block('Recessed warm cove',[.017,.006,3.44],[x,3.176,-1.23],emit,.002);strip.castShadow=false;
  }
  const bounce=new THREE.PointLight('#ffd29b',15,3.7,2);bounce.position.set(-2.2,2.88,-1.25);scene.add(bounce);
  const cove=new THREE.PointLight('#ffe3b5',15,4,2);cove.position.set(2.1,2.95,-1.28);scene.add(cove);
  const deskBounce=new THREE.PointLight('#f0b978',11,2.6,2);deskBounce.position.set(2.15,1.56,-1.67);scene.add(deskBounce);

  // The left wall is the foreground and contains a flush pinboard with actual
  // paper art. The separate image supplied by the user stays in the tablet.
  block('Framed reference rail',[.095,1.42,1.65],[-4.55,1.73,1.47],ash);
  block('Cork inset',[.024,1.34,1.57],[-4.493,1.73,1.47],new THREE.MeshStandardMaterial({color:'#635144',roughness:1}));
  const reference=new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/sketches.webp`);
  reference.colorSpace=THREE.SRGBColorSpace;reference.anisotropy=4;
  const board=new THREE.Mesh(new THREE.PlaneGeometry(1.47,1.21),
    new THREE.MeshStandardMaterial({map:reference,color:'#c9b9a2',roughness:.97,emissive:'#362619',emissiveIntensity:.3}));
  board.position.set(-4.478,1.73,1.47);board.rotation.y=Math.PI/2;room.add(board);
  block('Pinboard picture light',[.16,.045,1.31],[-4.409,2.48,1.47],brushed);
  block('Pinboard downlight diffuser',[.031,.006,1.25],[-4.365,2.453,1.47],emit,.001).castShadow=false;
  const leftSplash=new THREE.PointLight('#ffc888',13,2.95,2);leftSplash.position.set(-4.11,2.35,1.47);scene.add(leftSplash);

  // Soft small-scale contact occlusion is independent of the global key light.
  const contactTexture = canvasTexture(64,64,c=>{
    const g=c.createRadialGradient(32,32,1,32,32,32);
    g.addColorStop(0,'rgba(9,8,7,.9)');g.addColorStop(.38,'rgba(9,8,7,.62)');g.addColorStop(1,'rgba(9,8,7,0)');
    c.fillStyle=g;c.fillRect(0,0,64,64);
  });
  const contact=(x,z,w,h,power,y=.004)=>{
    const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:contactTexture,transparent:true,opacity:power,depthWrite:false,toneMapped:false}));
    o.position.set(x,y,z);o.rotation.x=-Math.PI/2;o.userData.ignoreHit=true;room.add(o);
  };
  contact(1.55,-1.85,3.4,1.65,.53);
  contact(.72,.28,1.15,1.05,.65);
  contact(-3.83,.40,1.3,1.36,.63);
  contact(-1.7,-3.26,2.38,1.25,.36);
  contact(-4.17,-1.66,1.19,3.38,.38);
  contact(layout.tablet[0],-1.6,.88,.64,.59,.831);

  // Large subtly woven felt mat and subtle gaps among access panels close to
  // the station give the furniture a believable weight in the desktop pose.
  const weave=canvasTexture(128,128,(c,w,h)=>{
    c.fillStyle='#484a4b';c.fillRect(0,0,w,h);
    for(let i=0;i<w;i+=4){c.fillStyle=i%8?'#4d5152':'#414445';c.fillRect(i,0,1,h);c.fillRect(0,i,w,1);}
  });
  weave.wrapS=weave.wrapT=THREE.RepeatWrapping;weave.repeat.set(4,3);
  const mat=new THREE.MeshStandardMaterial({map:weave,roughness:.94});
  block('Woven pen-display desk mat',[1.42,.006,1.04],[1.55,.832,-1.83],mat,.002);
  block('Cable grommet',[.065,.017,.065],[2.22,.84,-2.36],dark,.008);
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.9,.914,-1.81),new THREE.Vector3(2.07,.845,-1.94),
    new THREE.Vector3(2.29,.841,-2.19),new THREE.Vector3(2.22,.843,-2.36),
  ]);
  const cable=new THREE.Mesh(new THREE.TubeGeometry(cableCurve,32,.004,6,false),dark);
  cable.name='Pen display cable';cable.castShadow=true;room.add(cable);
}
