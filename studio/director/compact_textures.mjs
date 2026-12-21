// Geometry-derived, clip-space bbox estimates; no browser, no visibility/occlusion claims.
import fs from 'node:fs';
import { Vector3, Quaternion, Matrix4, Box3 } from 'three';
const raw=fs.readFileSync(process.argv[2]);
const g=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)));
const parents=new Map();
g.nodes.forEach((v,i)=>v.children?.forEach(c=>parents.set(c,i)));
const global=(i)=>{
  const n=g.nodes[i];
  const local=n.matrix ? new Matrix4().fromArray(n.matrix) : new Matrix4().compose(
      new Vector3(...(n.translation??[0,0,0])),new Quaternion(...(n.rotation??[0,0,0,1])),
      new Vector3(...(n.scale??[1,1,1])));
  return parents.has(i) ? global(parents.get(i)).multiply(local) : local;
};
const screen = [[390,844],[1440,810]];
const select=(n)=>/stationery|binder_notebook|^birch_/.test(n);
const byImage={};
for(const [i,n] of g.nodes.entries()) {
  if(n.mesh==null) continue;
  for(const p of g.meshes[n.mesh].primitives) {
    const m=g.materials[p.material];
    const textures=[m.pbrMetallicRoughness.baseColorTexture,m.pbrMetallicRoughness.metallicRoughnessTexture,m.normalTexture,m.occlusionTexture].filter(Boolean);
    const names=[...new Set(textures.map(t=>g.images[g.textures[t.index].source].name).filter(select))];
    for(const name of names) {
      const bucket=byImage[name]??=[];
      const pos=g.accessors[p.attributes.POSITION];
      bucket.push({node:n.name,min:pos.min,max:pos.max,world:global(i)});
    }
  }
}
let measurements={};
for(const [i,n] of g.nodes.entries()) {
  if(n.camera==null) continue;
  const cam=g.cameras[n.camera].perspective;
  const result={};
  for(const [w,h] of screen) {
    const vertical=Math.tan(cam.yfov/2);
    const proj=new Matrix4().makePerspective(-vertical*w/h,vertical*w/h,vertical,-vertical,1,1000);
    const mv=global(i).invert();
    const counts={};
    for(const [map,parts] of Object.entries(byImage)) {
      let best=0;
      for(const part of parts) {
        const points=[];
        for(const x of [part.min[0],part.max[0]]) for(const y of [part.min[1],part.max[1]]) for(const z of [part.min[2],part.max[2]]) {
          const p=new Vector3(x,y,z).applyMatrix4(part.world).applyMatrix4(mv);
          if(p.z < -.05)points.push(p.applyMatrix4(proj));
        }
        if(!points.length)continue;
        const b=new Box3().setFromPoints(points);
        const width=Math.max(0,Math.min(1,b.max.x)-Math.max(-1,b.min.x))*w/2;
        const height=Math.max(0,Math.min(1,b.max.y)-Math.max(-1,b.min.y))*h/2;
        best=Math.max(best,Math.min(w*h,width*height));
      }
      counts[map]=Math.round(best);
    }
    result[`${w}x${h}`]=counts;
  }
  measurements[n.name]=result;
}
console.log(JSON.stringify({metric:'Maximum clipped bounding-box area of a single primitive sharing map, px²; excludes occlusion, does not claim layout or device measurements',authoredCameraProjection:measurements},null,2));
