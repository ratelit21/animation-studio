import * as THREE from 'three';
import { buildRoom } from './room.js';
import { buildTablet } from './tablet.js';
import { PEN_DISPLAY, DRAW_UV } from './pen-display-geometry.js';
import { canvasTexture } from './materials.js';
import layout from './manga-layout.json';
import { createFallback } from './manga-fallback.js';
import { officePose } from './manga-camera.js';
import { finishStudioComposition } from './manga-composition.js';

const v = (x,y,z) => new THREE.Vector3(x,y,z);
const ease = t => t*t*t*(t*(t*6-15)+10);

export async function createAtelier(root) {
  let renderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});}catch{return createFallback(root);}
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.17;
  renderer.setClearColor('#090f17');
  const canvas=renderer.domElement;
  canvas.tabIndex=0;
  canvas.setAttribute('role','application');
  canvas.setAttribute('aria-label','Трёхмерная мастерская. Кнопки навигации находятся сверху. Вход по клику на офисное кресло или стол. За столом: перетаскивание и стрелки поворачивают взгляд; Enter открывает планшет. На планшете стрелки двигают стилус, пробел включает рисование, H указывает незакрашенную область, R очищает экран, Escape возвращает к столу.');
  canvas.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown Space Enter R H Escape');
  root.prepend(canvas);
  const scene=new THREE.Scene();
  scene.background=new THREE.Color('#090f17');
  const environment=canvasTexture(512,256,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#36475d');g.addColorStop(.5,'#536479');g.addColorStop(1,'#41362c');c.fillStyle=g;c.fillRect(0,0,w,h);
    c.fillStyle='#849ab7';c.fillRect(45,65,125,70);c.fillStyle='#907052';c.fillRect(205,65,50,70);
  });
  environment.mapping=THREE.EquirectangularReflectionMapping;scene.environment=environment;scene.environmentIntensity=.26;
  scene.add(new THREE.HemisphereLight('#9aa8c2','#745746',.69));
  const blue=new THREE.DirectionalLight('#98b5e3',.29);blue.position.set(6,7,-5);blue.castShadow=true;blue.shadow.mapSize.set(2048,2048);blue.shadow.camera.left=-7;blue.shadow.camera.right=7;blue.shadow.camera.top=6;blue.shadow.camera.bottom=-6;blue.shadow.normalBias=.018;scene.add(blue);

  const room=await buildRoom(scene,renderer);
  // One soft reflection from the open threshold lifts the oak grain, but the
  // physical desk lamp remains the warm key and the window the cool flank.
  const hallway=new THREE.RectAreaLight('#ffbb7d',3.3,1.85,1.43);
  hallway.name='Soft warm return at the open threshold';
  hallway.position.set(-1.7,1.91,1.7);hallway.lookAt(.4,1,-1.08);scene.add(hallway);
  if(room.lampLight)room.lampLight.intensity=23;
  await finishStudioComposition(scene,room);
  const tablet=await buildTablet(scene,room.materials);
  const targets=[...room.targets,tablet.paper];
  tablet.group.children.filter(object=>object.isMesh&&object!==tablet.paper).forEach(object=>{object.userData.action='tablet';});
  const camera=new THREE.PerspectiveCamera(54,innerWidth/innerHeight,.04,240);
  const reducedQuery=matchMedia('(prefers-reduced-motion: reduce)');
  const pointer=new THREE.Vector2(),raycaster=new THREE.Raycaster();
  const look=v(...layout.entryTarget);
  let ui,view='entry',transition=null,previousTime=0,lastPoint=null,pointerDown=false,hidden=false;
  let lastProgress=-1,lastPhase='';
  const gaze={yaw:0,pitch:0,targetYaw:0,targetPitch:0};
  let gesture=null,suppressClick=false,keyPen={x:.5,y:.5},keyDrawing=false;
  const status=document.querySelector('#scene-status');
  const caption=document.querySelector('#drawing-caption');
  const home=v(...layout.entry);
  camera.position.copy(home);camera.lookAt(look);
  function isDocumentOpen(){return Boolean(document.querySelector('.school-ui[data-doc]'));}
  function announce(message){status.textContent=message;}
  function cameraPose(next){return officePose(layout,camera.aspect,next);}

  function arrive(next){
    view=next;ui?.setView(view);canvas.dataset.view=view;tablet.setActive(view==='tablet');
    caption.textContent=view==='tablet'?'Академия / Контур, затем цвет':'';
    if(view!=='entry')canvas.focus({preventScroll:true});
    if(view==='tablet')announce('Сначала проявите полный контур. После него станет доступен цвет. Стрелки перемещают стилус, пробел включает рисование. H — следующая область, R — очистить.');
    if(view==='desk')announce('Вы за столом. Перетащите фон или нажимайте стрелки, чтобы осмотреть комнату. Клик по планшету приближает экран; документы открываются отдельно.');
    if(view==='entry')announce('Вы у входа в мастерскую.');
    lastPoint=null;tablet.movePen(null);gesture=null;keyDrawing=false;
    gaze.yaw=gaze.pitch=gaze.targetYaw=gaze.targetPitch=0;
  }
  function go(next,duration=1.25){
    if(transition||view===next)return;
    ui?.showDocument(null);
    lastPoint=null;tablet.movePen(null);
    const pose=cameraPose(next);
    transition={start:performance.now(),duration:reducedQuery.matches ? .02 : duration,from:camera.position.clone(),to:pose.position,fromLook:look.clone(),toLook:pose.target,fromFov:camera.fov,toFov:pose.fov,next};
    root.setAttribute('aria-busy','true');
  }
  function enter(){
    if(transition||view!=='entry')return;
    const pose=cameraPose('desk');
    const door=layout.door??{centerX:layout.entry[0],z:layout.size[2]/2};
    const seat=layout.deskEye;
    const steps=layout.walk??[[door.centerX,layout.entry[1],door.z-.44],
      [door.centerX+.24,layout.entry[1],door.z-1.25],
      [seat[0]-.42,Math.max(layout.entry[1],seat[1]),seat[2]+.83],
      [seat[0],seat[1],seat[2]+.09]];
    const path=new THREE.CatmullRomCurve3([camera.position.clone(),...steps.map(point=>v(...point))]);
    transition={start:performance.now(),duration:reducedQuery.matches ? .04 : 2.85,path,from:camera.position.clone(),to:pose.position,fromLook:look.clone(),toLook:pose.target,fromFov:camera.fov,toFov:pose.fov,next:'desk'};
    root.setAttribute('aria-busy','true');announce('Подходим к офисному креслу и рабочему столу.');
  }
  function openDocument(kind){
    if(transition)return;
    lastPoint=null;tablet.movePen(null);gesture=null;pointerDown=false;ui.showDocument(kind);
  }
  function resetDrawing(){
    tablet.reset();lastPoint=null;keyDrawing=false;keyPen={x:.5,y:.5};lastProgress=-1;lastPhase='';ui?.setStage?.('outline');ui?.setProgress(0);
    if(view==='tablet')caption.textContent='Академия / Чистый экран. Проводите стилусом; H — подсказка';
    announce('Экран очищен. Сначала проявляется контур.');
  }
  function reset(){
    transition=null;resetDrawing();ui?.showDocument(null);
    const pose=cameraPose('entry');camera.position.copy(pose.position);look.copy(pose.target);camera.fov=pose.fov;camera.updateProjectionMatrix();camera.lookAt(look);
    root.removeAttribute('aria-busy');arrive('entry');
  }
  function resize(){
    camera.aspect=innerWidth/innerHeight;
    if(!transition){const pose=cameraPose(view);camera.position.copy(pose.position);look.copy(pose.target);camera.fov=pose.fov;camera.lookAt(look);}
    else{const pose=cameraPose(transition.next);transition.to.copy(pose.position);transition.toFov=pose.fov;transition.toLook.copy(pose.target);}
    camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);
  }
  function opaqueHit(object){
    if(!object.isMesh||object.userData.ignoreHit)return false;
    for(let parent=object;parent;parent=parent.parent)if(!parent.visible)return false;
    const mats=Array.isArray(object.material)?object.material:[object.material];
    return mats.some(material=>material.visible && !(material.transparent && (material.opacity<.25 || !material.depthWrite)));
  }
  function hitRay(){
    // Whole-room occlusion: furniture without an action still blocks documents and the tablet.
    // Enter meshes stay solid at the desk so a chair click cannot pass through.
    return raycaster.intersectObjects(scene.children,true).find(intersection=>opaqueHit(intersection.object));
  }
  function hit(event){
    const rect=canvas.getBoundingClientRect();
    pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
    raycaster.setFromCamera(pointer,camera);
    return hitRay();
  }
  function hitAt(x,y,width=innerWidth,height=innerHeight){
    pointer.set(x/width*2-1,-(y/height)*2+1);
    raycaster.setFromCamera(pointer,camera);
    return hitRay();
  }
  function projectPoint(world,width=innerWidth,height=innerHeight){
    const p=world.clone().project(camera);
    return {x:(p.x+1)*width/2,y:(1-p.y)*height/2,z:p.z};
  }
  function chairTapPoint(object){
    object.updateWorldMatrix(true,true);
    const box=new THREE.Box3().setFromObject(object);
    const candidates=[];
    if(!box.isEmpty())candidates.push(box.getCenter(new THREE.Vector3()));
    const position=object.geometry?.attributes?.position;
    if(position){
      const vertex=new THREE.Vector3(),step=Math.max(1,Math.floor(position.count/96));
      for(let i=0;i<position.count;i+=step){
        vertex.fromBufferAttribute(position,i);object.localToWorld(vertex);candidates.push(vertex.clone());
      }
    }
    for(const world of candidates){
      const screen=projectPoint(world);
      if(screen.z<-1||screen.z>1||screen.x<0||screen.y<0||screen.x>innerWidth||screen.y>innerHeight)continue;
      const intersection=hitAt(screen.x,screen.y);
      if(intersection?.object===object||intersection?.object.userData.chair)return screen;
    }
    return projectPoint(box.isEmpty()?object.getWorldPosition(new THREE.Vector3()):box.getCenter(new THREE.Vector3()));
  }
  function onMove(event){
    if(transition||isDocumentOpen()){lastPoint=null;tablet.movePen(null);return;}
    if(view==='entry'&&pointerDown&&gesture){
      if(Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)>7)gesture.dragged=true;
      if(gesture.dragged)return;
    }
    if(view==='desk'&&pointerDown&&gesture){
      const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
      if(Math.hypot(dx,dy)>6)gesture.dragged=true;
      if(gesture.dragged){
        gaze.targetYaw=THREE.MathUtils.clamp(gesture.yaw-dx*.0025,-.53,.53);
        gaze.targetPitch=THREE.MathUtils.clamp(gesture.pitch+dy*.002,-.23,.25);
        canvas.style.cursor='grabbing';return;
      }
    }
    const intersection=hit(event);
    const action=intersection?.object.userData.action;
    canvas.style.cursor=action?(action==='tablet'&&view==='tablet'?'crosshair':'pointer'):(view==='desk'?'grab':'default');
    if(view!=='tablet'||intersection?.object!==tablet.paper){lastPoint=null;tablet.movePen(null);return;}
    if(event.pointerType==='touch'&&!pointerDown)return;
    const point=intersection.uv.clone();tablet.movePen(point);
    if(lastPoint)tablet.stroke(lastPoint,point);
    lastPoint=point;
  }
  function onDown(event){
    if(transition||isDocumentOpen()||event.button!==0)return;
    pointerDown=true;lastPoint=null;suppressClick=false;
    gesture={x:event.clientX,y:event.clientY,yaw:gaze.targetYaw,pitch:gaze.targetPitch,dragged:false};
    canvas.setPointerCapture(event.pointerId);
    if(view==='tablet'){
      const intersection=hit(event);
      if(intersection?.object===tablet.paper){lastPoint=intersection.uv.clone();tablet.movePen(lastPoint);}
    }
  }
  function onUp(event){
    suppressClick=Boolean(gesture?.dragged)||event.type==='pointercancel';
    pointerDown=false;lastPoint=null;gesture=null;
    if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    if(event.pointerType==='touch')tablet.movePen(null);
  }
  function onClick(event){
    if(suppressClick){suppressClick=false;return;}
    if(transition||isDocumentOpen())return;
    const intersection=hit(event);if(!intersection)return;
    const action=intersection.object.userData.action;
    if(action==='enter'||(action==='tablet'&&view==='entry')){if(view==='entry')enter();}
    else if(action==='tablet'){if(view==='desk')go('tablet');}
    else if(view==='desk'&&(action==='program'||action==='contacts'))openDocument(action);
  }
  function onKey(event){
    if(isDocumentOpen()||transition)return;
    const arrows={ArrowLeft:[-.012,0],ArrowRight:[.012,0],ArrowUp:[0,.018],ArrowDown:[0,-.018]};
    if(view==='desk'&&arrows[event.key]){
      event.preventDefault();const [x,y]=arrows[event.key];
      gaze.targetYaw=THREE.MathUtils.clamp(gaze.targetYaw-x*3,-.53,.53);
      gaze.targetPitch=THREE.MathUtils.clamp(gaze.targetPitch+y*2,-.23,.25);
    }else if(view==='tablet'&&arrows[event.key]){
      event.preventDefault();const [x,y]=arrows[event.key],from={...keyPen};
      keyPen={x:THREE.MathUtils.clamp(keyPen.x+x,.01,.99),y:THREE.MathUtils.clamp(keyPen.y+y,.01,.99)};
      tablet.movePen(keyPen);if(keyDrawing)tablet.stroke(from,keyPen);
    }else if(view==='tablet'&&event.key===' '){
      event.preventDefault();if(!event.repeat){keyDrawing=!keyDrawing;announce(keyDrawing?'Стилус опущен. Рисуйте стрелками.':'Стилус поднят. Стрелки перемещают его без рисования.');}
    }else if(view==='tablet'&&event.key.toLowerCase()==='h'){
      event.preventDefault();keyPen=tablet.hint();tablet.movePen(keyPen);lastPoint=null;
      announce('Стилус у следующей незаполненной части текущего этапа.');
    }else if(view==='tablet'&&event.key.toLowerCase()==='r'){event.preventDefault();resetDrawing();}
    else if(view==='entry'&&['Enter',' '].includes(event.key)){event.preventDefault();enter();}
    else if(view==='desk'&&event.key==='Enter'){event.preventDefault();go('tablet');}
    else if(view==='tablet'&&event.key==='Escape'){event.preventDefault();go('desk');}
  }
  canvas.addEventListener('pointermove',onMove);
  canvas.addEventListener('pointerdown',onDown);
  canvas.addEventListener('pointerup',onUp);
  canvas.addEventListener('pointercancel',onUp);
  canvas.addEventListener('pointerleave',()=>{lastPoint=null;tablet.movePen(null);});
  canvas.addEventListener('click',onClick);
  canvas.addEventListener('keydown',onKey);
  addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{hidden=document.hidden;previousTime=0;lastPoint=null;});
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();renderer.setAnimationLoop(null);caption.textContent='Сцена приостановлена. Ожидаем восстановления графики…';announce(caption.textContent);});
  canvas.addEventListener('webglcontextrestored',()=>{renderer.shadowMap.needsUpdate=true;previousTime=0;arrive(view);renderer.setAnimationLoop(frame);});
  resize();
  function frame(time){
    if(hidden)return;
    const dt=previousTime?Math.min((time-previousTime)/1000,.06):1/60;previousTime=time;
    if(transition){
      const t=Math.min(1,Math.max(0,(time-transition.start)/(transition.duration*1000)));
      if(transition.path){
        // Walking occupies the first 80%; the final segment settles at the desk without a cut.
        if(t<.8){
          const walk=Math.min(1,Math.max(0,ease(t/.8)));camera.position.copy(transition.path.getPointAt(walk));
          const envelope=Math.sin(Math.PI*walk);camera.position.y+=Math.sin(walk*Math.PI*8)*.018*envelope;camera.position.x+=Math.sin(walk*Math.PI*4)*.009*envelope;
        }
        else{camera.position.lerpVectors(transition.path.getPointAt(1),transition.to,ease((t-.8)/.2));}
      }else camera.position.lerpVectors(transition.from,transition.to,ease(t));
      look.lerpVectors(transition.fromLook,transition.toLook,ease(t));
      camera.fov=THREE.MathUtils.lerp(transition.fromFov,transition.toFov,ease(t));
      camera.updateProjectionMatrix();camera.lookAt(look);
      if(t===1){const next=transition.next;transition=null;root.removeAttribute('aria-busy');arrive(next);}
    }
    if(!transition&&view==='desk'){
      const damping=reducedQuery.matches?1:1-Math.exp(-dt*12);
      gaze.yaw+=(gaze.targetYaw-gaze.yaw)*damping;gaze.pitch+=(gaze.targetPitch-gaze.pitch)*damping;
      const baseDirection=cameraPose(view).target.sub(camera.position),length=baseDirection.length();
      const yaw=Math.atan2(baseDirection.x,-baseDirection.z)+gaze.yaw;
      const pitch=Math.asin(baseDirection.y/length)+gaze.pitch;
      look.copy(camera.position).add(v(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(length));
      camera.lookAt(look);
    }
    room.update(time/1000,reducedQuery.matches);
    if(!isDocumentOpen())tablet.update(dt,reducedQuery.matches);
    const state=tablet.state;
    const fraction=state.draw;
    if(lastPhase!==state.phase){
      lastPhase=state.phase;lastProgress=-1;
      ui?.setStage?.(state.phase);
      if(view==='tablet'){
        if(state.phase==='color'){caption.textContent='Академия / Цвет';announce('Контур готов целиком. Продолжайте вести стилусом, чтобы добавить цвет.');}
        if(state.phase==='ready'){caption.textContent='Академия / Готовый рисунок';announce('Рисунок завершён. Несколько прядей и лепестков мягко двигаются; при уменьшении движения рисунок неподвижен. R очищает экран.');}
      }
    }
    if(Math.round(fraction*100)!==lastProgress){lastProgress=Math.round(fraction*100);ui?.setProgress(fraction);}
    renderer.render(scene,camera);
  }
  renderer.setAnimationLoop(frame);
  // Read-only diagnostics support concrete route checks without bypassing the real input path.
  const projectPaper=(u,w)=>projectPoint(tablet.paper.localToWorld(v((u-.5)*PEN_DISPLAY.width,(w-.5)*PEN_DISPLAY.height,0)));
  const diagnostic=()=>({view,transition:transition?.next??null,art:tablet.state,tip:tablet.inspectTip(),camera:camera.position.toArray(),cameraAngle:camera.quaternion.toArray(),artCorners:view==='tablet'?[projectPaper(DRAW_UV.left,DRAW_UV.top),projectPaper(DRAW_UV.right,DRAW_UV.bottom)]:null,gaze:{...gaze},assets:room.assets,renderer:{calls:renderer.info.render.calls,triangles:renderer.info.render.triangles},targets:targets.map(object=>{
    camera.updateMatrixWorld();
    const screen=object.userData.chair?chairTapPoint(object):projectPoint(object.getWorldPosition(new THREE.Vector3()));
    return {kind:object.userData.action,x:screen.x,y:screen.y};
  })});
  Object.defineProperty(window,'__atelier',{configurable:true,value:Object.freeze({inspect:diagnostic})});
  return {
    connectUI(value){ui=value;arrive('entry');ui.setStage?.(tablet.state.phase);},enter,
    lookDown(){if(view!=='entry')go('tablet');},lookUp(){if(view!=='entry')go('desk');},openDocument,reset,resetDrawing,
  };
}
