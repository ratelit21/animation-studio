import * as THREE from 'three';
// One model variant per slot. Never scale an asset-library arrangement as one piece of furniture.
export function fitOfficeProp(source,spec){
  source.updateMatrixWorld(true);
  const selected=spec.node?source.getObjectByName(spec.node):source;
  if(!selected)throw new Error(`Missing prop variant: ${spec.node}`);
  const model=selected===source?source:selected.clone(true);
  const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
  if(!Number.isFinite(size.y)||size.y<.001)throw new Error('Empty prop bounds');
  const base=spec.baseOffset??0,scale=(spec.height-base)/size.y;
  model.position.sub(new THREE.Vector3(center.x,bounds.min.y,center.z));
  const normalized=new THREE.Group();normalized.add(model);normalized.scale.setScalar(scale);normalized.position.y=base;normalized.rotation.y=spec.assetYaw??0;
  return normalized;
}
