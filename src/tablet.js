import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createInkSurface } from './ink-surface.js';
import { canvasTexture } from './materials.js';
import layout from './manga-layout.json';

import { PEN_DISPLAY, EDITOR } from './pen-display-geometry.js';
const {width,height,artRect}=EDITOR;

export async function buildTablet(scene, materials){
  const original=await new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}assets/manga-office/academy-original.png`);
  original.colorSpace=THREE.SRGBColorSpace;original.anisotropy=8;
  const artCanvas=document.createElement('canvas');artCanvas.width=width;artCanvas.height=height;
  const ac=artCanvas.getContext('2d',{willReadFrequently:true});ac.drawImage(original.image,artRect.x,artRect.y,artRect.w,artRect.h);
  const rgba=ac.getImageData(0,0,width,height).data;
  const surface=createInkSurface(width,height,Uint8Array.from({length:width*height},(_,i)=>rgba[i*4+3]));
  const maskCanvas=document.createElement('canvas');maskCanvas.width=width;maskCanvas.height=height;
  const mc=maskCanvas.getContext('2d'),maskImage=mc.createImageData(width,height);
  const mask=new THREE.CanvasTexture(maskCanvas);mask.colorSpace=THREE.NoColorSpace;mask.generateMipmaps=false;
  const editor=canvasTexture(width,height,(c,w,h)=>{
    c.fillStyle='#192025';c.fillRect(0,0,w,h);
    c.fillStyle='#232b31';c.fillRect(0,0,w,9);c.fillRect(0,h-9,w,9);
    c.fillStyle='#11191e';c.fillRect(20,54,132,195);c.fillRect(564,54,136,195);
    c.fillStyle='#a5aeb1';c.font='11px ui-monospace, monospace';c.fillText('ATELIER WORKSPACE',20,32);
    c.fillText('STYLUS',32,76);c.fillText('LAYERS',580,76);
    c.font='10px ui-monospace, monospace';c.fillStyle='#728089';
    c.fillText('1024 × 1536  /  sRGB',20,h-30);
    c.fillText('LINE WORK',580,111);c.fillText('COLOR',580,143);
    c.fillStyle='#68757c';c.fillRect(580,122,98,2);c.fillRect(580,154,66,2);
    c.fillStyle='#0d1519';c.fillRect(artRect.x-1,artRect.y-1,artRect.w+2,artRect.h+2);
    c.fillStyle='#e2e0d9';c.fillRect(artRect.x,artRect.y,artRect.w,artRect.h);
  });
  const group=new THREE.Group();group.position.set(...layout.tablet);group.rotation.x=layout.tabletTilt;scene.add(group);
  const part=(geometry,material,pos)=>{const m=new THREE.Mesh(geometry,material);m.position.set(...pos);m.castShadow=true;group.add(m);return m;};
  part(new RoundedBoxGeometry(PEN_DISPLAY.bezelWidth,PEN_DISPLAY.bezelHeight,.04,4,.026),materials.black,[0,0,0]);
  part(new RoundedBoxGeometry(PEN_DISPLAY.bezelWidth+.004,PEN_DISPLAY.bezelHeight+.004,.01,3,.019),materials.metal,[0,0,-.017]);
  const uniforms={original:{value:original},reveal:{value:mask},editor:{value:editor},motion:{value:0},age:{value:0},panelOn:{value:0}};
  const screenMaterial=new THREE.ShaderMaterial({uniforms,toneMapped:false,
    vertexShader:'varying vec2 screenUV;void main(){screenUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      varying vec2 screenUV;uniform sampler2D original,reveal,editor;uniform float motion,age,panelOn;
      float localDisplacement(vec2 p,vec2 c,vec2 r){vec2 d=(p-c)/r;return pow(max(0.,1.-dot(d,d)),3.);}
      float prominence(vec2 p){return dot(texture2D(original,p).rgb,vec3(.2126,.7152,.0722));}
      void main(){
        vec3 outColor=texture2D(editor,screenUV).rgb;
        if(panelOn<.5)outColor=outColor*.135+vec3(.012,.017,.024);
        vec2 uv=(screenUV-vec2(${artRect.x/width},${1-(artRect.y+artRect.h)/height}))/vec2(${artRect.w/width},${artRect.h/height});
        if(panelOn>.5&&all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.)))){
          vec2 painted=texture2D(reveal,screenUV).rg;
          if(painted.r>.001 && painted.g<.999){
            // A luminance-only outline derived from the exact supplied art.
            vec2 d=vec2(1.65/1024.,1.65/1536.);
            float a=prominence(uv+vec2(-d.x,d.y)), b=prominence(uv+vec2(0.,d.y)), c=prominence(uv+d);
            float e=prominence(uv+vec2(-d.x,0.)), f=prominence(uv+vec2(d.x,0.));
            float g=prominence(uv-d), h=prominence(uv+vec2(0.,-d.y)), i=prominence(uv+vec2(d.x,-d.y));
            vec2 edge=vec2((c+2.*f+i)-(a+2.*e+g),(a+2.*b+c)-(g+2.*h+i));
            float ink=smoothstep(.04,.44,length(edge)*.41);
            outColor=mix(outColor,mix(vec3(.79),vec3(.019),ink),painted.r);
          }
          if(painted.g>.001){
            float hair=localDisplacement(uv,vec2(.335,.708),vec2(.042,.072))+localDisplacement(uv,vec2(.702,.728),vec2(.025,.065));
            float petals=localDisplacement(uv,vec2(.687,.284),vec2(.022,.025))+localDisplacement(uv,vec2(.749,.403),vec2(.022,.02));
            vec2 offset=motion*vec2(hair*.003*sin(age*1.7)+petals*.0029*sin(age*1.4),petals*.0021*sin(age*1.4));
            outColor=mix(outColor,texture2D(original,uv+offset).rgb,painted.g);
          }
        }
        gl_FragColor=vec4(outColor,1.);
        #include <colorspace_fragment>
      }
      `});
  const paper=part(new THREE.PlaneGeometry(PEN_DISPLAY.width,PEN_DISPLAY.height),screenMaterial,[PEN_DISPLAY.centerX,0,PEN_DISPLAY.surfaceZ]);
  paper.userData.action='tablet';
  // This group origin IS the nib tip. The pen axis is +Y; its pose never
  // shifts the origin away from the screen ray intersection.
  const penAnchor=new THREE.Group();penAnchor.visible=false;group.add(penAnchor);
  const shell=new THREE.MeshStandardMaterial({color:'#1c2028',roughness:.43,metalness:.08});
  const grip=new THREE.MeshStandardMaterial({color:'#252a32',roughness:.81});
  const nib=new THREE.MeshStandardMaterial({color:'#303840',roughness:.52});
  const ring=new THREE.MeshStandardMaterial({color:'#828d97',roughness:.37,metalness:.66});
  const axis=new THREE.Vector3(.64,-.42,.64).normalize();
  penAnchor.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
  const component=(geometry,material,x,y,z)=>{const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.userData.ignoreHit=true;penAnchor.add(m);return m;};
  const segment=(a,b,r0,r1,mat)=>component(new THREE.CylinderGeometry(r1,r0,b-a,24),mat,0,(a+b)*.5,0);
  segment(0,.006,.00038,.00165,nib);
  segment(.0058,.022,.00165,.00505,shell);
  segment(.022,.025,.00505,.0058,ring);
  segment(.025,.066,.0058,.00655,grip);
  segment(.066,.145,.00655,.0058,shell);
  segment(.145,.153,.0058,.0043,grip);
  const keyMat=new THREE.MeshStandardMaterial({color:'#363e47',roughness:.45,metalness:.12});
  for(const [y,length] of [[.055,.009],[.069,.012]]){
    const button=component(new RoundedBoxGeometry(.0053,length,.0025,2,.00115),keyMat,0,y,.0061);button.rotation.y=-.23;
  }
  for(let i=0;i<5;i++)part(new RoundedBoxGeometry(.015,.026,.004,2,.0027),materials.black,[-.486,.105-i*.042,.021]);
  part(new THREE.CircleGeometry(.0025,10),new THREE.MeshBasicMaterial({color:'#86c8dd'}),[.483,-.33,.022]);
  let age=0,pause=0,dirty=false;
  function flush(){maskImage.data.set(surface.pixels);mc.putImageData(maskImage,0,0);mask.needsUpdate=true;dirty=false;}
  return {group,paper,
    setActive(active){uniforms.panelOn.value=active?1:0;},
    stroke(from,to){
      if(pause>0)return;
      const started=surface.phase;
      if(surface.stroke(from,to))dirty=true;
      if(started==='outline'&&surface.phase==='color')pause=.36;
    },
    movePen(point){
      penAnchor.visible=Boolean(point);
      if(point)penAnchor.position.set(PEN_DISPLAY.centerX+(point.x-.5)*PEN_DISPLAY.width,(point.y-.5)*PEN_DISPLAY.height,PEN_DISPLAY.surfaceZ+.00035);
    },
    hint:()=>surface.hint(),
    update(dt,reduced){
      if(dirty)flush();
      pause=Math.max(0,pause-dt);
      if(surface.phase==='ready'&&!reduced)age+=dt;else age=0;
      uniforms.age.value=age;uniforms.motion.value=surface.phase==='ready'&&!reduced?Math.min(age/1.5,1):0;
    },
    reset(){surface.reset();age=pause=0;uniforms.age.value=uniforms.motion.value=0;flush();penAnchor.visible=false;},
    inspectTip(){
      if(!penAnchor.visible)return null;
      const local=penAnchor.position;
      return {uv:[(local.x-PEN_DISPLAY.centerX)/PEN_DISPLAY.width+.5,local.y/PEN_DISPLAY.height+.5],planeGap:local.z-PEN_DISPLAY.surfaceZ};
    },
    get state(){
      const motion=uniforms.motion.value;
      return {phase:surface.phase,draw:surface.progress,line:surface.line,color:surface.color,motion,displayDraw:surface.progress,displayMotion:motion};
    }
  };
}
