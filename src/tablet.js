import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createInkSurface } from './ink-surface.js';
import { canvasTexture } from './materials.js';
import layout from './manga-layout.json';

export async function buildTablet(scene, materials){
  const original=await new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}assets/manga-office/academy-original.png`);
  original.colorSpace=THREE.SRGBColorSpace;original.anisotropy=8;
  const width=768,height=512,artRect={x:224,y:16,w:320,h:480};
  const artCanvas=document.createElement('canvas');artCanvas.width=width;artCanvas.height=height;
  const ac=artCanvas.getContext('2d',{willReadFrequently:true});ac.drawImage(original.image,artRect.x,artRect.y,artRect.w,artRect.h);
  const rgba=ac.getImageData(0,0,width,height).data;
  const surface=createInkSurface(width,height,Uint8Array.from({length:width*height},(_,i)=>rgba[i*4+3]));
  const maskCanvas=document.createElement('canvas');maskCanvas.width=width;maskCanvas.height=height;
  const mc=maskCanvas.getContext('2d'),maskImage=mc.createImageData(width,height);
  const mask=new THREE.CanvasTexture(maskCanvas);mask.colorSpace=THREE.NoColorSpace;
  const editor=canvasTexture(width,height,(c,w,h)=>{
    c.fillStyle='#192127';c.fillRect(0,0,w,h);c.fillStyle='#303c43';c.fillRect(0,0,w,25);c.fillRect(0,h-19,w,19);
    c.font='12px sans-serif';c.fillStyle='#c9d5d9';c.fillText('STUDIO / ACADEMY    •    INK → COLOR',16,17);c.fillText('1024 × 1536  /  sRGB',16,h-6);
    c.fillStyle='#10171c';c.fillRect(12,40,130,148);c.fillRect(w-146,40,134,206);
    c.fillStyle='#a5b2b7';c.fillText('SOFT BRUSH',24,60);c.fillText('LAYERS',w-133,60);
    for(let i=0;i<5;i++){c.fillStyle=['#a5bac1','#c4a0a5','#8c889f','#bab9a4','#617b73'][i];c.fillRect(24+i*20,80,15,16);c.fillStyle='#60737c';c.fillRect(w-133,84+i*27,104,17);}
    c.fillStyle='#e3e5e3';c.fillRect(artRect.x,artRect.y,artRect.w,artRect.h);
  });
  const group=new THREE.Group();group.position.set(...layout.tablet);group.rotation.x=layout.tabletTilt;scene.add(group);
  function part(geometry,material,pos){const m=new THREE.Mesh(geometry,material);m.position.set(...pos);m.castShadow=true;group.add(m);return m;}
  part(new RoundedBoxGeometry(.98,.685,.039,4,.022),materials.black,[0,0,0]);
  part(new RoundedBoxGeometry(.985,.69,.012,3,.019),materials.metal,[0,0,-.018]);
  const uniforms={original:{value:original},reveal:{value:mask},editor:{value:editor},motion:{value:0},age:{value:0}};
  const screenMaterial=new THREE.ShaderMaterial({uniforms,toneMapped:false,
    vertexShader:'varying vec2 screenUV;void main(){screenUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      varying vec2 screenUV;uniform sampler2D original,reveal,editor;uniform float motion,age;
      float localDisplacement(vec2 p,vec2 c,vec2 r){vec2 d=(p-c)/r;return pow(max(0.,1.-dot(d,d)),3.);}
      void main(){
        vec3 outColor=texture2D(editor,screenUV).rgb;
        vec2 uv=(screenUV-vec2(${artRect.x/width},${1-(artRect.y+artRect.h)/height}))/vec2(${artRect.w/width},${artRect.h/height});
        if(all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.)))){
          vec2 offset=vec2(0.);
          // Tapered displacement masks registered on the original trailing hair, away from face and clothing.
          float hair=localDisplacement(uv,vec2(.335,.708),vec2(.042,.072))+localDisplacement(uv,vec2(.702,.728),vec2(.025,.065));
          float petals=localDisplacement(uv,vec2(.687,.284),vec2(.022,.025))+localDisplacement(uv,vec2(.749,.403),vec2(.022,.02));
          offset.x=motion*(hair*.0022*sin(age*1.7)+petals*.0018*sin(age*1.4));
          offset.y=motion*petals*.0012*sin(age*1.4);
          vec3 art=texture2D(original,uv+offset).rgb;
          vec2 stepUV=vec2(1./1024.,1./1536.);
          float gx=length(texture2D(original,uv+vec2(stepUV.x,0.)).rgb-texture2D(original,uv-vec2(stepUV.x,0.)).rgb);
          float gy=length(texture2D(original,uv+vec2(0.,stepUV.y)).rgb-texture2D(original,uv-vec2(0.,stepUV.y)).rgb);
          float ink=clamp((gx+gy)*3.2,0.,.9);
          vec3 line=mix(vec3(.89,.90,.89),vec3(.11,.14,.17),ink);
          vec2 painted=texture2D(reveal,screenUV).rg;
          outColor=mix(outColor,line,painted.r);outColor=mix(outColor,art,painted.g);
        }
        gl_FragColor=vec4(outColor,1.);#include <colorspace_fragment>
      }`.replace(';#include',';\n#include')});
  const paper=part(new THREE.PlaneGeometry(.86,.86*2/3),screenMaterial,[.012,0,.0205]);paper.userData.action='tablet';
  // An authored 151 mm professional pen; the origin is the nib tip.
  const stylus=new THREE.Group();stylus.visible=false;group.add(stylus);
  const direction=new THREE.Vector3(.37,.54,.75).normalize();
  stylus.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction);
  const rubber=new THREE.MeshStandardMaterial({color:'#171a1c',roughness:.87});
  const barrel=new THREE.MeshStandardMaterial({color:'#24292d',roughness:.42,metalness:.18});
  function penSegment(from,to,r1,r2,material){
    const m=new THREE.Mesh(new THREE.CylinderGeometry(r2,r1,to-from,24),material);
    m.position.y=(to+from)/2;m.userData.ignoreHit=true;stylus.add(m);return m;
  }
  penSegment(0,.006,.0005,.0014,materials.black);  // replaceable nib
  penSegment(.006,.021,.0014,.0052,barrel);       // tapered nose
  penSegment(.021,.025,.0052,.0061,materials.metal);
  penSegment(.025,.079,.0061,.0061,rubber);       // soft grip
  penSegment(.079,.139,.0061,.0047,barrel);       // taper at rear
  penSegment(.139,.151,.0047,.0024,barrel);
  const rocker=new THREE.Mesh(new RoundedBoxGeometry(.004,.020,.0017,3,.00075),materials.metal);
  rocker.position.set(0,.059,.0061);rocker.userData.ignoreHit=true;stylus.add(rocker);
  const seam=new THREE.Mesh(new RoundedBoxGeometry(.0036,.00055,.0018,1,.0002),rubber);
  seam.position.set(0,.059,.0069);seam.userData.ignoreHit=true;stylus.add(seam);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.00615,.0005,8,32),materials.metal);
  ring.rotation.x=Math.PI/2;ring.position.y=.080;ring.userData.ignoreHit=true;stylus.add(ring);

  for(let i=0;i<5;i++)part(new RoundedBoxGeometry(.016,.029,.006,2,.003),materials.metal,[-.464,.1-i*.05,.022]);
  part(new THREE.CircleGeometry(.003,10),new THREE.MeshBasicMaterial({color:'#86c8dd'}),[.455,-.307,.022]);
  let age=0;
  function flush(){maskImage.data.set(surface.pixels);mc.putImageData(maskImage,0,0);mask.needsUpdate=true;}
  return {group,paper,
    stroke(from,to){if(surface.stroke(from,to))flush();},
    movePen(point){stylus.visible=Boolean(point);if(point)stylus.position.set(.012+(point.x-.5)*.86,(point.y-.5)*.86*2/3,.0215);},
    hint:()=>surface.hint(),
    update(dt,reduced){const ready=surface.phase==='ready';if(ready&&!reduced)age+=dt;else age=0;uniforms.age.value=age;uniforms.motion.value=ready&&!reduced?Math.min(age/1.5,1):0;},
    reset(){surface.reset();age=0;uniforms.age.value=uniforms.motion.value=0;flush();stylus.visible=false;},
    get state(){const draw=surface.progress;return {phase:surface.phase,draw,motion:uniforms.motion.value,displayDraw:draw,displayMotion:uniforms.motion.value};}
  };
}
