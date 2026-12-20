import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createInkSurface } from './ink-surface.js';

export async function buildTablet(scene, materials) {
  const loader = new THREE.TextureLoader();
  const [standing, lineart] = await Promise.all(['cc-standing.png', 'cc-lineart.png'].map(name => loader.loadAsync(`${import.meta.env.BASE_URL}assets/${name}`)));
  for (const texture of [standing, lineart]) { texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; }
  const width = 768, height = 512;
  // Register the original detailed illustration inside the display, with no crop or stretching.
  const artRect = { x: 208, y: 15, w: 377, h: 482 };
  const artCanvas = document.createElement('canvas'); artCanvas.width = width; artCanvas.height = height;
  const ac = artCanvas.getContext('2d', { willReadFrequently: true });
  ac.drawImage(standing.image, artRect.x, artRect.y, artRect.w, artRect.h);
  const rgba = ac.getImageData(0, 0, width, height).data;
  const surface = createInkSurface(width, height, Uint8Array.from({ length: width * height }, (_, i) => rgba[i * 4 + 3]));
  const maskCanvas = document.createElement('canvas'); maskCanvas.width = width; maskCanvas.height = height;
  const mc = maskCanvas.getContext('2d');
  const maskImage = mc.createImageData(width, height);
  const mask = new THREE.CanvasTexture(maskCanvas); mask.colorSpace = THREE.NoColorSpace;
  const group = new THREE.Group(); group.position.set(0, 1.66, -2.93); group.rotation.x = -1.05; scene.add(group);
  const body = new THREE.Mesh(new RoundedBoxGeometry(2.15, 1.48, .085, 4, .035), materials.black); body.castShadow = true; group.add(body);
  const rim = new THREE.Mesh(new RoundedBoxGeometry(2.17, 1.5, .018, 3, .025), new THREE.MeshStandardMaterial({ color: '#707d86', metalness: .88, roughness: .25 })); rim.position.z = -.032; group.add(rim);
  const uniforms = { standing: { value: standing }, lineart: { value: lineart }, reveal: { value: mask } };
  const screenMaterial = new THREE.ShaderMaterial({
    uniforms, toneMapped: false,
    vertexShader: `varying vec2 screenUV; void main(){screenUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform sampler2D standing, lineart, reveal;
      varying vec2 screenUV;
      void main(){
        vec2 artUV=(screenUV-vec2(${artRect.x / width},${1 - (artRect.y + artRect.h) / height}))/vec2(${artRect.w / width},${artRect.h / height});
        vec3 background=vec3(.86,.90,.92);
        vec3 outColor=background;
        if(all(greaterThanEqual(artUV,vec2(0.)))&&all(lessThanEqual(artUV,vec2(1.)))){
          vec4 art=texture2D(standing,artUV),line=texture2D(lineart,artUV);
          vec2 ink=texture2D(reveal,screenUV).rg;
          outColor=mix(outColor,line.rgb,line.a*ink.r*.94);
          outColor=mix(outColor,art.rgb,art.a*ink.g);
        }
        gl_FragColor=vec4(outColor,1.);
        #include <colorspace_fragment>
      }`,
  });
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.3), screenMaterial); paper.position.set(.045, 0, .045); paper.userData.action = 'tablet'; group.add(paper);
  // The barrel rises away from the contact tip; it is a tool, with no avatar hands.
  const stylus = new THREE.Group(); stylus.visible = false; group.add(stylus);
  function penPart(start, end, radius, material) {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end), delta = b.clone().sub(a);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * .85, delta.length(), 16), material);
    mesh.userData.ignoreHit=true;
    mesh.position.copy(a).add(b).multiplyScalar(.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), delta.normalize()); stylus.add(mesh);
  }
  penPart([0,0,0],[.035,.05,.05],.006,materials.brass);
  penPart([.035,.05,.05],[.21,.30,.30],.018,materials.black);
  penPart([.21,.30,.30],[.235,.335,.335],.019,materials.brass);
  const led = new THREE.Mesh(new THREE.SphereGeometry(.008,12,8),new THREE.MeshBasicMaterial({color:'#8bcbd9'})); led.position.set(.98,-.698,.049); group.add(led);
  const cameraDot = new THREE.Mesh(new THREE.CircleGeometry(.011,12),materials.black); cameraDot.position.set(.04,.704,.044);group.add(cameraDot);
  for(let i=0;i<5;i++){const button=new THREE.Mesh(new THREE.BoxGeometry(.035,.075,.014),materials.black);button.position.set(-1.015,.3-i*.14,.05);group.add(button);}
  function flush() { maskImage.data.set(surface.pixels); mc.putImageData(maskImage,0,0); mask.needsUpdate = true; }
  return {
    group, paper,
    stroke(from,to) { if(surface.stroke(from,to)) flush(); },
    movePen(point) { stylus.visible=Boolean(point); if(point)stylus.position.set(.045+(point.x-.5)*1.9,(point.y-.5)*1.3,.055); },
    hint: () => surface.hint(),
    update() {}, // Rendering never mutates the artwork.
    reset() { surface.reset(); flush(); stylus.visible=false; },
    get state() { const draw=surface.progress; return {phase:draw>=.995?'ready':'drawing',draw,motion:0,displayDraw:draw,displayMotion:0}; },
  };
}
