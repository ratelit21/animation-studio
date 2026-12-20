import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { fileURLToPath } from 'node:url';
import { fitOfficeProp } from '../../src/manga-props.js';
const root=fileURLToPath(new URL('../..',import.meta.url)),base=path.join(root,'public/assets/manga-office');
globalThis.self=globalThis;
globalThis.ProgressEvent??=class ProgressEvent extends Event{constructor(type,values={}){super(type);Object.assign(this,values);}};
const manifest=JSON.parse(await fs.readFile(path.join(base,'office-manifest.json'),'utf8'));
const layout=JSON.parse(await fs.readFile(path.join(root,'src/manga-layout.json'),'utf8'));
const png=await fs.readFile(path.join(base,'academy-original.png'));
assert.equal(png.readUInt32BE(16),1024);assert.equal(png.readUInt32BE(20),1536);
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
for(const name of ['shell','chair','lamp','plant']){
 const spec=manifest[name];assert(spec,`${name} manifest`);
 const file=path.resolve(base,spec.file);assert(file.startsWith(base+path.sep));
 const bytes=await fs.readFile(file);assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.readUInt32LE(8),bytes.length);
 const size=bytes.readUInt32LE(12),j=JSON.parse(bytes.toString('utf8',20,20+size));
 assert(!j.images?.some(image=>image.uri),'GLB textures must be embedded');
 const binStart=20+size,binSize=bytes.readUInt32LE(binStart);
 // Decode the exact supplied geometry with the same Three loader and Meshopt decoder as runtime.
 // Texture removal is test-only: no GPU/image decoder is available in this CPU check.
 for(const mesh of j.meshes??[])for(const primitive of mesh.primitives)delete primitive.material;
 delete j.materials;delete j.textures;delete j.images;
 j.extensionsRequired=(j.extensionsRequired??[]).filter(x=>x!=='KHR_texture_basisu');
 if(j.buffers?.length)j.buffers[0].uri='data:application/octet-stream;base64,'+bytes.subarray(binStart+8,binStart+8+binSize).toString('base64');
 const gltf=await loader.parseAsync(JSON.stringify(j),'');
 const bounds=new THREE.Box3().setFromObject(gltf.scene),dimensions=bounds.getSize(new THREE.Vector3());assert(dimensions.y>.1);
 if(name==='shell'){
  const floor=gltf.scene.getObjectByName('Floor__continuous_cast_concrete');
  // Exporter sanitizes punctuation; select by the original floor prefix where needed.
  let floorMesh=floor;gltf.scene.traverse(o=>{if(o.isMesh&&/^Floor/.test(o.name))floorMesh=o;});assert(floorMesh,'authored floor exists');
  const extent=new THREE.Box3().setFromObject(floorMesh).getSize(new THREE.Vector3());assert(Math.abs(extent.x-9.5)<.01);assert(Math.abs(extent.z-8)<.01);
 }else{
  const group=fitOfficeProp(gltf.scene,layout.slots[name]);group.updateMatrixWorld(true);
  const normal=new THREE.Box3().setFromObject(group),expectedBase=layout.slots[name].baseOffset??0;
  assert(Math.abs(normal.min.y-expectedBase)<1e-5);assert(Math.abs(normal.max.y-layout.slots[name].height)<1e-5);
  if(name==='plant')assert(normal.getSize(new THREE.Vector3()).x<1.6,'plant is one room-sized variant');
 }
 console.log(JSON.stringify({name,geometry:'PASS',sourceDimensions:dimensions.toArray(),embeddedImages:(JSON.parse(bytes.toString('utf8',20,20+size)).images??[]).length}));
}
assert(await fs.stat(path.join(base,manifest.city.file)));
for(const file of ['basis_transcoder.js','basis_transcoder.wasm'])assert((await fs.stat(path.join(base,'basis',file))).size>1000);
console.log('Original portrait dimensions, local city, local decoders: PASS');
