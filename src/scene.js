import * as THREE from 'three';
import { buildRoom } from './room.js';
import { buildTablet } from './tablet.js';
import { canvasTexture } from './materials.js';

const v = (x,y,z) => new THREE.Vector3(x,y,z);
const ease = t => t*t*t*(t*(t*6-15)+10);

export async function createAtelier(root) {
  const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.08;
  renderer.setClearColor('#101c25');
  const canvas=renderer.domElement;
  canvas.tabIndex=0;
  canvas.setAttribute('role','application');
  canvas.setAttribute('aria-label','Трёхмерная мастерская. Кнопки навигации находятся сверху. Для входа нажмите на дверь или проход. На планшете двигайте указателем или пальцем; с клавиатуры — стрелкой вправо или пробелом. R очищает лист.');
  canvas.setAttribute('aria-keyshortcuts','ArrowRight Space Enter R Escape');
  root.prepend(canvas);
  const scene=new THREE.Scene();
  scene.background=new THREE.Color('#101c25');
  const environment=canvasTexture(512,256,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#2c221b');g.addColorStop(.5,'#82715f');g.addColorStop(1,'#2b1d13');c.fillStyle=g;c.fillRect(0,0,w,h);
    c.fillStyle='#bad8f4';c.fillRect(30,60,55,80);c.fillRect(100,60,55,80);
    c.fillStyle='#ffddb0';c.fillRect(325,45,75,30);c.fillRect(220,65,35,40);
  });
  environment.mapping=THREE.EquirectangularReflectionMapping;scene.environment=environment;scene.environmentIntensity=.24;
  scene.fog=new THREE.FogExp2('#15222a',.023);
  scene.add(new THREE.HemisphereLight('#95b4c8','#302b29',.38));
  const blue=new THREE.DirectionalLight('#8bbbdc',1.8);blue.position.set(-5,4,-3);blue.castShadow=true;blue.shadow.mapSize.set(1024,1024);blue.shadow.camera.left=-7;blue.shadow.camera.right=7;blue.shadow.camera.top=6;blue.shadow.camera.bottom=-6;blue.shadow.normalBias=.035;scene.add(blue);
  const warm=new THREE.DirectionalLight('#e4b58b',.18);warm.position.set(1,4,3);scene.add(warm);
  const room=buildRoom(scene);
  const tablet=await buildTablet(scene,room.materials);
  const targets=[...room.targets,tablet.paper];
  const camera=new THREE.PerspectiveCamera(54,innerWidth/innerHeight,.04,45);
  const reducedQuery=matchMedia('(prefers-reduced-motion: reduce)');
  const pointer=new THREE.Vector2(),raycaster=new THREE.Raycaster();
  const look=v(0,1.75,-3.3);
  let ui,view='entry',transition=null,previousTime=0,lastPoint=null,pointerDown=false,hidden=false;
  let lastProgress=-1,lastPhase='';
  const status=document.querySelector('#scene-status');
  const caption=document.querySelector('#drawing-caption');
  const home=v(.95,2.6,6.1);
  camera.position.copy(home);camera.lookAt(look);
  function isDocumentOpen(){return Boolean(document.querySelector('.school-ui[data-doc]'));}
  function announce(message){status.textContent=message;}
  function cameraPose(next){
    const mobile=camera.aspect<.8;
    if(next==='entry')return {position:home.clone(),target:v(-.45,1.93,-3.0),fov:mobile?67:49};
    if(next==='desk')return {position:v(.15,2.19,-.38),target:v(-.05,1.69,-3.3),fov:mobile?131:59};
    const target=v(.045,1.66,-2.93);
    const direction=v(0,.83,.56).normalize();
    const fov=mobile?84:48;
    const distance=Math.max(2.15,2.5/(2*Math.tan(THREE.MathUtils.degToRad(fov/2))*camera.aspect));
    return {position:target.clone().addScaledVector(direction,distance),target,fov};
  }
  function arrive(next){
    view=next;ui?.setView(view);canvas.dataset.view=view;
    caption.textContent=view==='tablet'?(tablet.state.phase==='drawing'?'01 / Рисунок':'02 / Движение'):'';
    if(view==='tablet')canvas.focus({preventScroll:true});
    if(view==='tablet')announce('Планшет перед вами. Двигайте указателем или пальцем по бумаге. Стрелка вправо и пробел также рисуют и двигают персонажа.');
    if(view==='desk')announce('Вы за столом. Программа и контакты открываются независимо от рисунка.');
    if(view==='entry')announce('Вы у входа в мастерскую.');
    lastPoint=null;
  }
  function go(next,duration=1.25){
    if(transition||view===next)return;
    ui?.showDocument(null);
    lastPoint=null;
    const pose=cameraPose(next);
    transition={start:performance.now(),duration:reducedQuery.matches ? .02 : duration,from:camera.position.clone(),to:pose.position,fromLook:look.clone(),toLook:pose.target,fromFov:camera.fov,toFov:pose.fov,next};
    root.setAttribute('aria-busy','true');
  }
  function enter(){
    if(transition||view!=='entry')return;
    const pose=cameraPose('desk');
    const path=new THREE.CatmullRomCurve3([camera.position.clone(),v(.95,2.6,4.2),v(.65,2.63,2.4),v(.28,2.62,.8),v(.15,2.64,-.38)]);
    transition={start:performance.now(),duration:reducedQuery.matches ? .04 : 5.4,path,from:camera.position.clone(),to:pose.position,fromLook:look.clone(),toLook:pose.target,fromFov:camera.fov,toFov:pose.fov,next:'desk'};
    root.setAttribute('aria-busy','true');announce('Входим, подходим к стулу и садимся за рабочий стол.');
  }
  function openDocument(kind){
    if(view==='entry'||transition)return;
    lastPoint=null;ui.showDocument(kind);
  }
  function resetDrawing(){
    tablet.reset();lastPoint=null;lastProgress=-1;lastPhase='';ui?.setProgress(0);
    if(view==='tablet')caption.textContent='01 / Рисунок';
    announce('Чистый лист. Нарисуйте C.C. новым жестом, оставаясь за столом.');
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
  function hit(event){
    const rect=canvas.getBoundingClientRect();
    pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
    raycaster.setFromCamera(pointer,camera);
    return raycaster.intersectObjects(targets,false)[0];
  }
  function onMove(event){
    if(transition||isDocumentOpen()){lastPoint=null;return;}
    const intersection=hit(event);
    canvas.style.cursor=intersection?(intersection.object===tablet.paper?(view==='tablet'?'crosshair':'pointer'):'pointer'):'default';
    if(view!=='tablet'||!intersection||intersection.object!==tablet.paper){lastPoint=null;return;}
    if(event.pointerType==='touch'&&!pointerDown)return;
    const point=intersection.uv.clone();
    if(lastPoint){
      const distance=point.distanceTo(lastPoint);
      // Reject jumps when a pointer re-enters the canvas or a browser coalesces a long gap.
      if(distance<.27)tablet.advance(distance);
    }
    lastPoint=point;
  }
  function onDown(event){pointerDown=true;lastPoint=null;if(event.pointerType==='touch')canvas.setPointerCapture(event.pointerId);}
  function onUp(event){pointerDown=false;lastPoint=null;if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);}
  function onClick(event){
    if(transition||isDocumentOpen())return;
    const intersection=hit(event);if(!intersection)return;
    const action=intersection.object.userData.action;
    if(action==='enter'){if(view==='entry')enter();}
    else if(action==='tablet'){if(view==='desk')go('tablet');}
    else openDocument(action);
  }
  function onKey(event){
    if(isDocumentOpen()||transition)return;
    if(view==='tablet'&&['ArrowRight',' '].includes(event.key)){
      event.preventDefault();tablet.advance(.22);
    }else if(view==='tablet'&&event.key.toLowerCase()==='r'){event.preventDefault();resetDrawing();}
    else if(view==='entry'&&['Enter',' '].includes(event.key)){event.preventDefault();enter();}
    else if(view==='tablet'&&event.key==='Escape'){event.preventDefault();go('desk');}
  }
  canvas.addEventListener('pointermove',onMove);
  canvas.addEventListener('pointerdown',onDown);
  canvas.addEventListener('pointerup',onUp);
  canvas.addEventListener('pointercancel',onUp);
  canvas.addEventListener('pointerleave',()=>{lastPoint=null;});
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
        // Walking occupies the first 80%; the last 20% is a distinct, continuous seated descent.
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
    room.update(time/1000,reducedQuery.matches);
    if(!isDocumentOpen())tablet.update(dt,reducedQuery.matches);
    const state=tablet.state;
    const fraction=state.phase==='drawing'?state.draw:state.phase==='ready'?1:state.motion;
    if(Math.round(fraction*100)!==lastProgress){lastProgress=Math.round(fraction*100);ui?.setProgress(fraction);}
    if(lastPhase!==state.phase){
      lastPhase=state.phase;
      if(view==='tablet')caption.textContent=state.phase==='drawing'?'01 / Рисунок':'02 / Движение';
      if(state.phase==='ready')announce('Рисунок завершён. Следующее движение запускает реверанс из этой же позы.');
      if(state.phase==='bowed')announce('Реверанс завершён. Следующий жест повторяет движение; R очищает лист без возврата к двери.');
    }
    renderer.render(scene,camera);
  }
  renderer.setAnimationLoop(frame);
  // Read-only diagnostics support concrete route checks without bypassing the real input path.
  const diagnostic=()=>({view,transition:transition?.next??null,art:tablet.state,camera:camera.position.toArray(),renderer:{calls:renderer.info.render.calls,triangles:renderer.info.render.triangles},targets:targets.map(object=>{
    const p=new THREE.Vector3();object.getWorldPosition(p);p.project(camera);
    return {kind:object.userData.action,x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2};
  })});
  Object.defineProperty(window,'__atelier',{configurable:true,value:Object.freeze({inspect:diagnostic})});
  return {
    connectUI(value){ui=value;arrive('entry');},enter,
    lookDown(){if(view!=='entry')go('tablet');},lookUp(){if(view!=='entry')go('desk');},openDocument,reset,resetDrawing,
  };
}
