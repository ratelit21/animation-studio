import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from 'three';
import { officePose } from '../../src/manga-camera.js';
const layout=JSON.parse(await fs.readFile(new URL('../../src/manga-layout.json',import.meta.url)));
for(const [width,height] of [[1440,900],[390,844]]){
 const aspect=width/height,desk=officePose(layout,aspect,'desk'),tablet=officePose(layout,aspect,'tablet');
 assert(tablet.position.y<desk.position.y,'tablet approach physically descends');
 const distance=tablet.position.distanceTo(tablet.target),halfHeight=distance*Math.tan(THREE.MathUtils.degToRad(tablet.fov/2));
 const mobile=aspect<.8;
 assert(halfHeight*aspect>(mobile?.86*320/768:.985)/2,'drawing fits horizontally');
 assert(halfHeight>(mobile?.86*2/3*480/512:.69)/2,'drawing fits vertically');
 const camera=new THREE.PerspectiveCamera(tablet.fov,aspect,.04,65);camera.position.copy(tablet.position);camera.lookAt(tablet.target);camera.updateMatrixWorld();
 const screen=new THREE.Mesh(new THREE.PlaneGeometry(.86,.86*2/3));screen.position.set(...layout.tablet);screen.position.x+=.012;screen.rotation.x=layout.tabletTilt;screen.updateMatrixWorld();
 const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(),camera);const hit=ray.intersectObject(screen);assert(hit.length>=1);assert(Math.abs(hit[0].uv.x-.5)<.001);assert(Math.abs(hit[0].uv.y-.5)<.001);
 console.log(JSON.stringify({width,drawingFit:'PASS',centerRay:'PASS',descentMetres:desk.position.y-tablet.position.y}));
}
