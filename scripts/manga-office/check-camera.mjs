import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from 'three';
import { officePose } from '../../src/manga-camera.js';
import { PEN_DISPLAY } from '../../src/pen-display-geometry.js';
const d=JSON.parse(await fs.readFile(new URL('../../src/manga-layout.json',import.meta.url)));
for(const [w,h] of [[1440,900],[390,844]]){
 const desk=officePose(d,w/h,'desk'),tablet=officePose(d,w/h,'tablet');
 const dist=tablet.position.distanceTo(tablet.target),half=dist*Math.tan(THREE.MathUtils.degToRad(tablet.fov/2));
 assert(half*w/h>PEN_DISPLAY.bezelWidth/2);
 assert(half>PEN_DISPLAY.bezelHeight/2);
 const camera=new THREE.PerspectiveCamera(tablet.fov,w/h,.04,240);
 camera.position.copy(tablet.position);camera.lookAt(tablet.target);camera.updateMatrixWorld();
 const screen=new THREE.Mesh(new THREE.PlaneGeometry(PEN_DISPLAY.width,PEN_DISPLAY.height));
 screen.position.set(...d.tablet);screen.position.x+=PEN_DISPLAY.centerX;
 screen.rotation.x=d.tabletTilt;screen.translateZ(PEN_DISPLAY.surfaceZ);screen.updateMatrixWorld();
 const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(),camera);
 const h0=ray.intersectObject(screen)[0];assert(h0);assert(Math.abs(h0.uv.x-.5)<.001);assert(Math.abs(h0.uv.y-.5)<.001);
 console.log(JSON.stringify({w,h,fullBezel:true,tipCenterUv:h0.uv.toArray(),tabletDropMetres:desk.position.y-tablet.position.y}));
}
