import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createInkSurface } from './ink-surface.js';
import { PEN_DISPLAY, EDITOR, DRAW_UV } from './pen-display-geometry.js';
import { remainingPatch, GUIDE_COMMON, GUIDE_APPLY, GUIDE_RETICLE } from './tablet-guide.js';

function editorTexture(compact=false) {
  const {width:w,height:h,artRect:a}=EDITOR;
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d');
  const box=(x,y,W,H,color)=>{c.fillStyle=color;c.fillRect(x,y,W,H);};
  const text=(s,x,y,color='#afb7b4',weight=400,size=13)=>{
    c.font=`${weight} ${size}px ui-monospace, Menlo, monospace`;
    c.fillStyle=color;c.fillText(s,x,y);
  };
  box(0,0,w,h,'#252b2c');box(0,0,w,33,'#171c1e');box(0,32,w,1,'#646b66');
  text('ATELIER  /  REGISTRATION',22,22,'#e1e2d7',600,16);
  text('SCENE 04     CUT 012     FRAME 001',578,22);
  text('LINE WORKSPACE',1246,22,'#d7ddd4',500,14);
  box(0,33,45,734,'#1b2022');box(44,34,1,730,'#555d58');
  const tools=['+','╱','⌑','◇','↶'];
  tools.forEach((g,i)=>{const y=53+i*44;if(i===1)box(7,y-4,31,34,'#3f504d');text(g,14,y+18,'#dce2da',500,21);});
  box(57,42,405,720,'#353a39');box(978,42,450,720,'#353a39');
  box(a.x-6,a.y-5,a.w+12,a.h+10,'#191e20');box(a.x,a.y,a.w,a.h,'#f4f3eb');
  // Fine registration crosses are outside the crop; the drawing is never stamped.
  for(const x of [a.x-14,a.x+a.w+14]) for(const y of [a.y+21,a.y+a.h-21]){
    box(x-6,y,13,1,'#a86d5f');box(x,y-6,1,13,'#a86d5f');
  }
  text('SHEET  A.12',86,79,'#dae0d6',600,15);
  text('INDIVIDUAL REGISTRATION',86,103,'#aeb6ae',400,13);
  box(87,118,332,1,'#606860');
  text('1024 × 1536  /  sRGB',86,738,'#aeb6ae',400,13);
  if(!compact)text('LAYERS',1009,74,'#dce2d8',600,16);
  for(const [i,t] of ['01  LINE WORK','02  COLOR PASS','⊕   REGISTRATION GUIDE'].entries()){
    box(1007,88+i*37,382,32,i===0?'#53605a':'#424944');
    if(!compact)text(t,1020,110+i*37,'#e1e4da',500,14);
  }
  if(!compact)text('INK  /  WARM GRAYS',1009,232,'#dae0d6',500,14);
  ['#35302f','#68625c','#8d8276','#c8b7a3','#e5d7c4'].forEach((v,i)=>box(1009+i*31,242,25,24,v));
  box(0,768,w,42,'#171c1e');box(0,768,w,1,'#646b66');
  text('EXPOSURE / FRAME',19,794,'#dce1d7',600,13);
  for(let i=0;i<24;i++){const x=238+i*48;box(x,775,1,26,'#454e48');if(i%4===0)text(String(i+1).padStart(2,'0'),x+8,791);}
  box(239,795,39,4,'#a88e72');
  const texture=new THREE.CanvasTexture(canvas);texture.flipY=false;texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;return texture;
}

export async function buildTablet(world) {
  const papers=world.primitiveOwners.get('GFX_display');
  if (papers?.length !== 1 || !papers[0].material?.emissiveMap) throw new Error('Missing authored GFX display or UI');
  const paper=papers[0], material=paper.material;
  const {width,height,artRect}=EDITOR;
  const original=await new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}assets/manga-office/academy-original.png`);
  if(original.image.width!==1024 || original.image.height!==1536) throw new Error('Unexpected artwork dimensions');
  original.colorSpace=THREE.SRGBColorSpace;original.flipY=false;original.needsUpdate=true;
  const canvas=document.createElement('canvas');canvas.width=artRect.w;canvas.height=artRect.h;
  const context=canvas.getContext('2d',{willReadFrequently:true});
  context.drawImage(original.image,0,0,canvas.width,canvas.height);
  const rgba=context.getImageData(0,0,canvas.width,canvas.height).data;
  const artworkAlpha=Uint8Array.from({length:canvas.width*canvas.height},(_,i)=>rgba[4*i+3]);
  const trace=await new THREE.TextureLoader().loadAsync(new URL('./academy-ink.svg',import.meta.url).href);
  trace.flipY=false;trace.needsUpdate=true;
  const surface=createInkSurface(canvas.width,canvas.height,artworkAlpha,{radius:34});
  const maskImage=context.createImageData(canvas.width,canvas.height);
  context.clearRect(0,0,canvas.width,canvas.height);
  const mask=new THREE.CanvasTexture(canvas);mask.flipY=false;mask.generateMipmaps=false;mask.minFilter=THREE.LinearFilter;
  const narrow=window.matchMedia('(max-width: 700px)');
  const uiModes=new Map();
  function currentEditor(){
    if(!uiModes.has(narrow.matches))uiModes.set(narrow.matches,editorTexture(narrow.matches));
    return uiModes.get(narrow.matches);
  }
  const uniforms={tabletTrace:{value:trace},tabletEditor:{value:currentEditor()},tabletOpen:{value:0},tabletArt:{value:original},tabletMask:{value:mask},tabletHasInk:{value:0},tabletAge:{value:0},tabletMotion:{value:0},tabletGuide:{value:0},tabletPhase:{value:0},tabletTarget:{value:new THREE.Vector4(0,0,0,0)}};
  const prior=material.onBeforeCompile;
  const priorKey=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>priorKey+'|g4-lcd-editor-v4';
  material.onBeforeCompile=function(shader,renderer){
    prior.call(this,shader,renderer);
    Object.assign(shader.uniforms,uniforms);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D tabletArt,tabletMask,tabletEditor,tabletTrace;
      uniform float tabletOpen,tabletHasInk,tabletAge,tabletMotion;
      float artLum(vec2 uv){return dot(texture2D(tabletArt,uv).rgb,vec3(.2126,.7152,.0722));}
      float artWeight(vec2 p,vec2 c,vec2 r){vec2 q=(p-c)/r;return pow(max(0.,1.-dot(q,q)),3.);}
      ${GUIDE_COMMON}
    `).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      if(tabletOpen>.5 || tabletHasInk>.5){
        totalEmissiveRadiance=emissive*texture2D(tabletEditor,vEmissiveMapUv).rgb;
        vec2 a=(vEmissiveMapUv-vec2(${artRect.x/width},${artRect.y/height}))/vec2(${artRect.w/width},${artRect.h/height});
        if(all(greaterThan(a,vec2(0.))) && all(lessThan(a,vec2(1.)))){
          vec2 stage=texture2D(tabletMask,a).rg;
          vec3 page=vec3(.91,.90,.88);
          vec2 px=vec2(1.7/1024.,1.7/1536.);
          float edge=length(vec2(artLum(a+vec2(px.x,0.))-artLum(a-vec2(px.x,0.)),
                                 artLum(a+vec2(0.,px.y))-artLum(a-vec2(0.,px.y))));
          float photoInk=.37*smoothstep(.04,.31,edge);
          float traced=texture2D(tabletTrace,a).a;
          vec3 line=mix(page,vec3(.036,.030,.031),max(photoInk,traced*.92));
          vec3 art=mix(page,line,stage.r);
          ${GUIDE_APPLY}
          float strands=artWeight(a,vec2(.335,.292),vec2(.043,.072))+artWeight(a,vec2(.702,.272),vec2(.026,.065));
          float petals=artWeight(a,vec2(.687,.716),vec2(.022,.025))+artWeight(a,vec2(.749,.597),vec2(.020,.022));
          vec2 drift=tabletMotion*vec2(strands*.003*sin(tabletAge*1.7)+petals*.0027*sin(tabletAge*1.4),
                                       petals*.0019*sin(tabletAge*1.4));
          vec4 pigment=texture2D(tabletArt,a+drift);
          art=mix(art,mix(page,pigment.rgb,pigment.a),stage.g);
          ${GUIDE_RETICLE}
          // Keep the editor page border seamless with its registration marks.
          vec2 border=min(a,1.-a)*vec2(${artRect.w}.,${artRect.h}.);
          float compose=smoothstep(1.,4.,min(border.x,border.y));
          totalEmissiveRadiance=mix(totalEmissiveRadiance,emissive*art,compose);
        }
      }`);
  };
  material.needsUpdate=true;
  const {left,right,bottom,top}=DRAW_UV;
  function logicalUV(hitUv){
    if (!hitUv)return null;
    const u=(hitUv.x-left)/(right-left),v=((1-hitUv.y)-bottom)/(top-bottom);
    if(u< -1e-8||v< -1e-8||u>1+1e-8||v>1+1e-8)return null;
    return new THREE.Vector2(THREE.MathUtils.clamp(u,0,1),THREE.MathUtils.clamp(v,0,1));
  }
  function pointLocal(u,v){
    const U=THREE.MathUtils.lerp(left,right,u),V=THREE.MathUtils.lerp(bottom,top,v);
    return new THREE.Vector3((U-.5)*PEN_DISPLAY.width,PEN_DISPLAY.nibGap,(.5-V)*PEN_DISPLAY.height);
  }
  const pointWorld=(u,v)=>paper.localToWorld(pointLocal(u,v));
  const penAnchor=new THREE.Group();penAnchor.visible=false;paper.add(penAnchor);
  const graphite=new THREE.MeshPhysicalMaterial({color:'#132438',roughness:.57,metalness:.12,specularIntensity:.51,envMapIntensity:.30});
  const rubber=new THREE.MeshPhysicalMaterial({color:'#111c29',roughness:.89,specularIntensity:.29,envMapIntensity:.25});
  const nib=new THREE.MeshStandardMaterial({color:'#3c4656',roughness:.55,metalness:.02});
  const trim=new THREE.MeshStandardMaterial({color:'#566477',roughness:.38,metalness:.51});
  const axis=new THREE.Vector3(.58,.65,.49).normalize();
  penAnchor.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
  const component=(geometry,material,x=0,y=0,z=0)=>{
    const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);
    mesh.userData.ignoreHit=true;penAnchor.add(mesh);return mesh;
  };
  const lathe=(profile,material)=>component(new THREE.LatheGeometry(
    profile.map(([y,r])=>new THREE.Vector2(r,y)),36),material);
  // Only the replaceable polymer point occupies the first millimetres.
  lathe([[0,0],[.00005,.00019],[.003,.00065],[.006,.00102],[.0085,.00111],[.0085,0]],nib);
  lathe([[.0076,0],[.0076,.00131],[.009,.00148],[.013,.00247],[.018,.00405],
    [.023,.00508],[.026,.0055],[.028,.00562],[.028,0]],graphite);
  lathe([[.0255,0],[.0255,.00556],[.0265,.00568],[.0273,.00565],[.0274,0]],trim);
  const grip=[[.0275,0],[.0275,.00555],[.032,.0058]];
  // Microscopic circumferential ridges are one mesh, not separate draw calls.
  for(let i=0;i<24;i++){
    const y=.033+i*.00138,r=.00582+i*.000016;
    grip.push([y,r],[y+.00043,r+.00008],[y+.00104,r]);
  }
  grip.push([.067,.00624],[.069,.00616],[.069,0]);
  lathe(grip,rubber);
  lathe([[.0685,0],[.0685,.00619],[.073,.00628],[.098,.00619],[.116,.00591],
    [.129,.00538],[.140,.00451],[.147,.00380],[.1511,.00321],[.1514,0]],graphite);
  lathe([[.1494,0],[.1494,.00342],[.1500,.00341],[.15045,.00335],[.15055,0]],trim);
  lathe([[.1505,0],[.1505,.00335],[.15155,.00319],[.1524,.00286],[.15292,.00211],[.153,0]],rubber);
  const keyMat=new THREE.MeshPhysicalMaterial({color:'#3c526b',roughness:.53,metalness:.08,specularIntensity:.58,envMapIntensity:.25});
  const upper=new THREE.Vector3(0,1,0).applyQuaternion(penAnchor.quaternion.clone().invert());
  upper.y=0;upper.normalize();
  const heading=Math.atan2(upper.x,upper.z);
  for(const [y,length,depth] of [[.0565,.009,.00613],[.0670,.010,.00626]]){
    const button=component(new RoundedBoxGeometry(.0050,length,.0016,2,.00068),
      keyMat,upper.x*depth,y,upper.z*depth);button.rotation.y=heading;
  }
  let active=false,dirty=false,age=0,pause=0,penPoint=null;
  function syncGuide(){
    const working=active&&surface.phase!=='ready';
    uniforms.tabletGuide.value=working?1:0;
    uniforms.tabletPhase.value=surface.phase==='color'?1:0;
    if(working&&surface.progress>=.90){
      const channel=surface.phase==='outline'?0:1;
      const patch=remainingPatch(surface.pixels,canvas.width,canvas.height,channel,surface.progress,surface.hint,artworkAlpha);
      if(patch)uniforms.tabletTarget.value.set(patch.x,patch.y,patch.hw,patch.hh);
      else uniforms.tabletTarget.value.set(0,0,0,0);
    }else uniforms.tabletTarget.value.set(0,0,0,0);
  }
  function flush(){
    maskImage.data.set(surface.pixels);context.putImageData(maskImage,0,0);
    mask.needsUpdate=true;uniforms.tabletHasInk.value=surface.line>0||surface.color>0?1:0;dirty=false;
    syncGuide();
  }
  return {
    paper, logicalUV, pointWorld,
    setActive(x){
      active=Boolean(x);uniforms.tabletOpen.value=active?1:0;
      if(!active){penAnchor.visible=false;penPoint=null;pause=0;uniforms.tabletMotion.value=0;}
      syncGuide();
    },
    movePen(p){penPoint=active&&p?p:null;penAnchor.visible=Boolean(penPoint);if(penPoint)penAnchor.position.copy(pointLocal(p.x,p.y));},
    stroke(from,to){
      if(!active||!from||!to||pause>0)return false;
      const before=surface.phase;
      if(surface.stroke(from,to))dirty=true;
      if(before==='outline'&&surface.phase==='color')pause=.36;
      return before!==surface.phase;
    },
    hint:()=>surface.hint(),
    update(dt,reduced=false){
      const editor=currentEditor();
      const animate=active&&surface.phase==='ready'&&!reduced;
      if(animate)age+=dt;
      const motion=animate?Math.min(age/1.5,1):0;
      // A change to zero still needs one render to replace the distorted frame.
      const needsRender=dirty||editor!==uniforms.tabletEditor.value||
        age!==uniforms.tabletAge.value||motion!==uniforms.tabletMotion.value;
      uniforms.tabletEditor.value=editor;
      if(dirty)flush();
      pause=Math.max(0,pause-dt);
      uniforms.tabletAge.value=age;
      uniforms.tabletMotion.value=motion;
      return needsRender;
    },
    reset(){surface.reset();age=pause=0;uniforms.tabletAge.value=uniforms.tabletMotion.value=0;flush();penAnchor.visible=false;penPoint=null;syncGuide();},
    inspectTip(){
      if(!penPoint)return null;
      return {uv:[penPoint.x,penPoint.y],planeGap:penAnchor.position.y,world:paper.localToWorld(penAnchor.position.clone()).toArray()};
    },
    get state(){
      const motion=uniforms.tabletMotion.value;
      return {phase:surface.phase,draw:surface.progress,line:surface.line,color:surface.color,motion,displayDraw:surface.progress,displayMotion:motion};
    }
  };
}
