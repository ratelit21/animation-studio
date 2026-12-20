import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const smoothColor=value=>{const t=Math.max(0,Math.min(1,(value-.78)/.22));return t*t*(3-2*t);};

// A single registered artwork mesh. The paper never belongs to the animation mesh.
export async function buildTablet(scene, materials) {
  const base=import.meta.env.BASE_URL;
  const response=await fetch(`${base}assets/cc-morph.json`);
  if(!response.ok)throw new Error(`Character landmarks: ${response.status}`);
  const landmarks=await response.json();
  const loader=new THREE.TextureLoader();
  const [standing,curtsy,lineart,distanceA,distanceB,inkOrder]=await Promise.all(['cc-standing.png','cc-curtsy.png','cc-lineart.png','cc-standing-distance.png','cc-curtsy-distance.png','cc-ink-order.png'].map(n=>loader.loadAsync(`${base}assets/${n}`)));
  for(const t of [standing,curtsy,lineart]){t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;}
  const group=new THREE.Group();group.position.set(0,1.66,-2.93);group.rotation.x=-1.05;scene.add(group);
  const frame=new THREE.Mesh(new RoundedBoxGeometry(2.15,1.48,.085,3,.035),materials.black);frame.castShadow=true;frame.receiveShadow=true;group.add(frame);
  const trim=new THREE.Mesh(new RoundedBoxGeometry(2.17,1.5,.015,2,.007),materials.brass);trim.position.z=-.032;group.add(trim);
  const paper=new THREE.Mesh(new THREE.PlaneGeometry(1.9,1.3),materials.paper);paper.position.set(.045,0,.045);group.add(paper);
  paper.userData.action='tablet';
  for(let i=0;i<7;i++){
    const button=new THREE.Mesh(new THREE.BoxGeometry(.058,.105,.015),materials.black);button.position.set(-1.015,.43-i*.145,.049);group.add(button);
  }
  const positions=[],endPositions=[],uv=[],uvEnd=[];
  const width=.91,height=1.19;
  for(let i=0;i<landmarks.standing.length;i++){
    const [x,y]=landmarks.standing[i],[ex,ey]=landmarks.curtsy[i];
    positions.push((x-.5)*width+.06,(.5-y)*height,0);
    endPositions.push((ex-.5)*width+.06,(.5-ey)*height,0);
    uv.push(x,1-y);uvEnd.push(ex,1-ey);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('endPosition',new THREE.Float32BufferAttribute(endPositions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('endUv',new THREE.Float32BufferAttribute(uvEnd,2));
  geo.setIndex(landmarks.indices);geo.computeBoundingSphere();
  distanceA.colorSpace=distanceB.colorSpace=inkOrder.colorSpace=THREE.NoColorSpace;
  const uniforms={inkOrder:{value:inkOrder},distanceA:{value:distanceA},distanceB:{value:distanceB},standing:{value:standing},curtsy:{value:curtsy},lineart:{value:lineart},morph:{value:0},ink:{value:0}};
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms,
    vertexShader:`
      attribute vec3 endPosition;
      attribute vec2 endUv;
      uniform float morph;
      varying vec2 vStartUv;
      varying vec2 vEndUv;
      void main(){
        vStartUv=uv;vEndUv=endUv;
        float head=smoothstep(-.05,.35,position.y);
        float hair=smoothstep(.15,.43,abs(position.x-.12))*(1.-smoothstep(.2,.48,position.y));
        float delay=mix(.055,0.,head)+hair*.08;
        float articulation=smoothstep(delay,1.,morph);
        vec3 p=mix(position,endPosition,articulation);
        // A small overlapping hair/cloth settle, zero at both registered endpoints.
        float loose=smoothstep(.15,.55,abs(position.x-.12));
        p.x+=sin(morph*3.14159265)*sin(morph*6.2831853+position.y*4.)*.017*loose;
        p.y+=sin(morph*3.14159265)*.008*loose;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
      }`,
    fragmentShader:`
      uniform sampler2D standing;
      uniform sampler2D curtsy;
      uniform sampler2D lineart;
      uniform sampler2D distanceA;
      uniform sampler2D distanceB;
      uniform sampler2D inkOrder;
      uniform float morph;
      uniform float ink;
      varying vec2 vStartUv;
      varying vec2 vEndUv;
      void main(){
        vec4 a=texture2D(standing,vStartUv);
        vec4 b=texture2D(curtsy,vEndUv);
        vec4 line=texture2D(lineart,vStartUv);
        // Premultiplied interpolation prevents dark fringes around fine strands of hair.
        float alpha=mix(a.a,b.a,morph);
        vec3 color=mix(a.rgb*a.a,b.rgb*b.a,morph)/max(alpha,0.001);
        float order=texture2D(inkOrder,vStartUv).r;
        float pen=clamp(ink/.78,0.,1.);
        float traced=smoothstep(order-.004,order+.004,pen)*step(.00001,ink);
        float colorProgress=smoothstep(.78,1.,ink);
        float lineAlpha=line.a*traced*.86*(1.-colorProgress);
        float reveal=colorProgress;
        float matteDistance=mix(texture2D(distanceA,vStartUv).r,texture2D(distanceB,vEndUv).r,morph)-0.5;
        float silhouette=smoothstep(-0.012,0.012,matteDistance);
        float fillAlpha=silhouette*reveal;
        float outAlpha=fillAlpha+lineAlpha*(1.0-fillAlpha);
        vec3 outColor=(color*fillAlpha+line.rgb*lineAlpha*(1.0-fillAlpha))/max(outAlpha,0.001);
        gl_FragColor=vec4(outColor,outAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const character=new THREE.Mesh(geo,material);character.position.z=.049;character.renderOrder=2;group.add(character);
  // Subtle ground contact is separate from the character. It stays fixed through the curtsy.
  const shadowCanvas=document.createElement('canvas');shadowCanvas.width=256;shadowCanvas.height=64;
  const ctx=shadowCanvas.getContext('2d');const grad=ctx.createRadialGradient(128,32,1,128,32,115);grad.addColorStop(0,'rgba(63,38,25,.22)');grad.addColorStop(1,'rgba(63,38,25,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,256,64);
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(.65,.07),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));shadow.position.set(.06,-.57,.047);shadow.material.opacity=0;group.add(shadow);
  let draw=0,motion=0,displayDraw=0,displayMotion=0,bridgeHold=0,replay=0,phase='drawing';
  function advance(distance){
    if(phase==='drawing'){
      draw=Math.min(1,draw+distance/2.5);
      if(draw>=1)phase='ready';
    }else{
      if(phase==='bowed'){if(displayMotion<.999)return;motion=0;replay=1;phase='returning';return;}
      if(phase==='returning')return;
      // Let the finished illustration settle before accepting the next gesture.
      if(phase==='ready' && bridgeHold<.25)return;
      if(phase==='ready')phase='moving';
      motion=Math.min(1,motion+distance/2.7);
      if(motion>=1)phase='bowed';
    }
  }
  return {
    group,paper,character,
    advance,
    update(dt,reduced=false){
      const smoothing=reduced?1:1-Math.exp(-dt*12);
      displayDraw+=(draw-displayDraw)*smoothing;displayMotion+=(motion-displayMotion)*smoothing;
      if(Math.abs(draw-displayDraw)<.001)displayDraw=draw;
      if(phase==='ready' && displayDraw===1)bridgeHold+=dt;
      if(Math.abs(motion-displayMotion)<.0001)displayMotion=motion;
      if(phase==='returning'){
        replay=reduced?0:Math.max(0,replay-dt/1.05);
        // Controlled recovery to the identical bridge pose before another curtsy.
        displayMotion=replay*replay*(3-2*replay);
        if(replay===0){motion=displayMotion=0;phase='ready';bridgeHold=0;}
      }
      uniforms.ink.value=displayDraw;
      // Anticipation, weighted descent, then a soft settle rather than constant-speed interpolation.
      const t=displayMotion;
      uniforms.morph.value=t*t*t*(t*(t*6.-15.)+10.);
      shadow.material.opacity=smoothColor(displayDraw);
    },
    reset(){draw=motion=displayDraw=displayMotion=bridgeHold=replay=0;phase='drawing';uniforms.ink.value=uniforms.morph.value=0;shadow.material.opacity=0;},
    get state(){return {phase,draw,motion,displayDraw,displayMotion};},
  };
}
