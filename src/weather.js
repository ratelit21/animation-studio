import * as THREE from 'three';
import layout from './manga-layout.json';

// One level rectilinear city plate in world space, no photo stuck to either
// pane and no shared UVs around a corner. Glass and mullions are near layers.
export function buildWeather(room) {
  const opening=layout.window??{centerX:.4,width:4.7,bottom:.82,top:2.55,z:-3.40};
  const clock={value:0};
  const vertexShader=`varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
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
  const plane=(w,h,x,y,z,material)=>{
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);
    mesh.position.set(x,y,z);mesh.userData.ignoreHit=true;room.add(mesh);return mesh;
  };
  const backdrop=new THREE.MeshBasicMaterial({color:'#0b1420',toneMapped:false});
  const farWidth=238,farHeight=farWidth*708/1080,depth=133;
  const horizonUv=.42;
  const horizonEyeY=1.47;
  const city=plane(farWidth,farHeight,opening.centerX,horizonEyeY+(0.5-horizonUv)*farHeight,opening.z-depth,backdrop);
  city.name='Level distant Tokyo plate';city.frustumCulled=false;
  const cy=(opening.bottom+opening.top)*.5;
  plane(opening.width,opening.top-opening.bottom,opening.centerX,cy,opening.z+.012,glass);
  const glazing=new THREE.MeshPhysicalMaterial({
    color:'#7695ae',transparent:true,opacity:.042,roughness:.18,metalness:.4,depthWrite:false,side:THREE.DoubleSide
  });
  const window=plane(opening.width,opening.top-opening.bottom,opening.centerX,cy,opening.z+.008,glazing);
  window.name='Vertical glazing';
  new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/manga-office/solo-skyline.webp`,texture=>{
    texture.colorSpace=THREE.SRGBColorSpace;
    backdrop.map=texture;backdrop.color.set('#e5e9f1');backdrop.needsUpdate=true;
  });
  return {update(time,reduced){clock.value=reduced?0:time;},city};
}
