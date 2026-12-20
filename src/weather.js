import * as THREE from 'three';
import { canvasTexture, random } from './materials.js';

// Local, procedural scenery. Rain lives on glass; the city is several metres beyond it.
export function buildWeather(room) {
  const clock={value:0};
  const vertexShader=`varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
  const city=new THREE.ShaderMaterial({uniforms:{time:clock},vertexShader,fragmentShader:`
    varying vec2 vUv; uniform float time;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    void main(){
      vec2 uv=vUv; vec3 col=mix(vec3(.012,.025,.048),vec3(.045,.105,.17),uv.y);
      // Three independent skyline scales, deliberately non-repeating along the room.
      for(int l=0;l<3;l++){
        float layer=float(l); vec2 p=uv*vec2(18.+layer*11.,22.+layer*13.);
        float block=floor(p.x/3.); float height=4.+hash(vec2(block,layer))*15.;
        float roof=step(p.y,height);
        col=mix(col,vec3(.015,.028,.043)+layer*.004,roof*.65);
        vec2 cell=floor(p); vec2 q=fract(p);
        float lit=step(.73,hash(cell+layer*31.));
        float window=step(.26,q.x)*step(q.x,.64)*step(.25,q.y)*step(q.y,.64)*lit*roof;
        vec3 light=mix(vec3(.14,.43,.68),vec3(.95,.48,.18),step(.72,hash(cell+21.)));
        col+=light*window*(.19+layer*.085);
      }
      // Distant out-of-focus lights have different sizes, colours and slow changes.
      for(int i=0;i<22;i++){
        float f=float(i); vec2 p=vec2(hash(vec2(f,8.)),.08+hash(vec2(f,12.))*.65);
        vec2 d=(uv-p)*vec2(1.,.75); float r=.002+hash(vec2(f,3.))*.006;
        float disk=1.-smoothstep(r*.5,r,length(d));
        float halo=exp(-dot(d,d)/(r*r*5.))*.14;
        vec3 color=mix(vec3(.14,.55,1.),vec3(1.,.43,.13),step(.6,hash(vec2(f,9.))));
        col+=color*(disk+halo)*(.7+.08*sin(time*.45+f));
      }
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  const glass=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:clock},vertexShader,fragmentShader:`
    varying vec2 vUv; uniform float time;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    void main(){
      float edge=0.; float trail=0.;
      for(int l=0;l<3;l++){
        float f=float(l); vec2 p=vUv*vec2(63.+f*22.,18.+f*9.);
        p.y+=time*(.17+f*.08); vec2 id=floor(p); vec2 q=fract(p);
        float rnd=hash(id+f*17.); float center=.2+rnd*.6;
        float x=(q.x-center)*1.8;
        float y=(q.y-.28)*(.8+f*.2);
        float d=length(vec2(x,y*2.7));
        float drop=(1.-smoothstep(.036,.073,d))*step(.34,rnd);
        float rim=(1.-smoothstep(.008,.025,abs(d-.058)))*step(.34,rnd);
        edge+=rim*.24+drop*.035;
        trail+=(1.-smoothstep(.004,.016,abs(x)))*smoothstep(.28,.44,q.y)*(1.-smoothstep(.75,1.,q.y))*step(.7,rnd)*.12;
      }
      // Much smaller fixed beads coexist with sliding drops.
      vec2 p=vUv*vec2(240.,110.); vec2 id=floor(p); vec2 q=fract(p)-.5;
      float bead=(1.-smoothstep(.04,.13,length(q*vec2(1.,1.4))))*step(.89,hash(id));
      float a=clamp(edge+trail+bead*.19,0.,.65);
      gl_FragColor=vec4(mix(vec3(.12,.27,.39),vec3(.56,.73,.83),edge*2.+bead*.4),a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  function sheet(w,h,x,y,z,rotation,material){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);m.position.set(x,y,z);m.rotation.y=rotation;room.add(m);return m;}
  sheet(17,7,-8,3,-.4,Math.PI/2,city);
  const halo=canvasTexture(64,64,(c,w,h)=>{const g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.15,'rgba(255,255,255,.85)');g.addColorStop(.3,'rgba(255,255,255,.25)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,w,h);});
  const warmLight=new THREE.MeshBasicMaterial({map:halo,color:'#ffc58a',transparent:true,opacity:.8,depthWrite:false,blending:THREE.AdditiveBlending});
  const coldLight=new THREE.MeshBasicMaterial({map:halo,color:'#80bcdf',transparent:true,opacity:.65,depthWrite:false,blending:THREE.AdditiveBlending});
  // Discrete lamps at varying world depths provide parallax against the skyline.
  for(let i=0;i<32;i++){
    const size=.07+random()*.2;
    sheet(size,size,-5.7-random()*1.5,1.1+random()*2.2,-6+random()*13,Math.PI/2,i%3?coldLight:warmLight);
  }
  sheet(11.25,3.4,-4.41,2.6,.1,Math.PI/2,glass);
  // Corner return: the blue exterior remains in the seated composition too.
  sheet(3.1,3.4,-2.8,2.6,-5.56,0,city);
  sheet(3.1,3.4,-2.8,2.6,-5.53,0,glass);
  return {update(time,reduced){clock.value=reduced?0:time;}};
}
