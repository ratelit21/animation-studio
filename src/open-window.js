import * as THREE from 'three';

// Both shipped GLBs consolidate AR_latch_handle into this fixed rail mesh.
// Indices 264–827 are only its 188 triangles. Separate fixed plate removed; moving lever extraction untouched.
function detachWindowLever(world, geometries) {
  const members = world.primitiveOwners.get('STATIC_architecture_AR Brushed rail facet.001');
  const fixed = members?.[0];
  const source = fixed?.geometry;
  const index = source?.getIndex();
  const positions = source?.getAttribute('position');
  const normals = source?.getAttribute('normal');
  const begin = 88 * 3, end = 276 * 3;
  if (members?.length !== 1 || index?.count !== 5604 || positions?.count !== 3589 ||
      normals?.count !== 3589 || source.groups.length) {
    throw new Error('Unexpected fixed window rail geometry');
  }

  const vertices = new Map(), movedPositions = [], movedNormals = [], movedIndices = [];
  const point = new THREE.Vector3(), normal = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(fixed.matrixWorld);
  for (let i = begin; i < end; i += 1) {
    const sourceIndex = index.getX(i);
    if (!vertices.has(sourceIndex)) {
      point.fromBufferAttribute(positions, sourceIndex).applyMatrix4(fixed.matrixWorld);
      if (point.x < -.5581 || point.x > -.4609 || point.y < 1.5619 || point.y > 1.5771 ||
          point.z < -2.2421 || point.z > -2.2279) {
        throw new Error('Window lever range intersects the fixed rail');
      }
      normal.fromBufferAttribute(normals, sourceIndex).applyNormalMatrix(normalMatrix);
      // The old lever pointed +X when closed. Put it pointing down, into
      // the new sash's local frame, preserving bevels and front-face relief.
      vertices.set(sourceIndex, vertices.size);
      movedPositions.push(point.y - 1.5695, -.548 - point.x, point.z + 2.242);
      movedNormals.push(normal.y, -normal.x, normal.z);
    }
    movedIndices.push(vertices.get(sourceIndex));
  }
  if (vertices.size !== 384) throw new Error('Unexpected source window lever topology');

  const railIndices = new index.array.constructor(index.count - (end - begin));
  railIndices.set(index.array.subarray(0, begin));
  railIndices.set(index.array.subarray(end), begin);
  const rail = source.clone();
  rail.setIndex(new THREE.BufferAttribute(railIndices, 1));
  fixed.geometry = rail;
  geometries.push(rail);

  const lever = new THREE.BufferGeometry();
  lever.setAttribute('position', new THREE.Float32BufferAttribute(movedPositions, 3));
  lever.setAttribute('normal', new THREE.Float32BufferAttribute(movedNormals, 3));
  lever.setIndex(movedIndices);
  geometries.push(lever);
  return lever;
}

// The middle glazing is an independent GLB node in both shipped profiles. Keep
// the existing pane and its optical material; only its parent transform changes.
export function openWindow(world) {
  const pane = world.nodes.get('AR_window_glass_1');
  const members = world.primitiveOwners.get('AR_window_glass_1');
  if (!pane || members?.length !== 1) throw new Error('Middle window pane is missing');
  world.scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(pane);
  const expected = [-.518, 1.34, -2.324, .469, 2.14, -2.324];
  const actual = [...bounds.min.toArray(), ...bounds.max.toArray()];
  if (actual.some((n, i) => Math.abs(n - expected[i]) > .002)) throw new Error('Unexpected middle window dimensions');

  world.nodes.get("AR_latch_base")?.removeFromParent();
  world.primitiveOwners.delete("AR_latch_base");
  world.nodes.delete("AR_latch_base");

  // Hinge axis is forward of the fixed mullion face. The sash clears the
  // original receiver and gasket as it opens inward into the room.
  const sash = new THREE.Group();
  sash.name = 'Open middle window sash';
  sash.position.set(.469, 0, -2.324);
  world.scene.add(sash);
  sash.attach(pane);
  sash.position.z = -2.205;
  sash.rotation.y = .38;

  const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x777e7f, metalness: .8, roughness: .38 });
  const frameGeometry = [];
  function bar(x, y, w, h) {
    const geometry = new THREE.BoxGeometry(w, h, .022);
    frameGeometry.push(geometry);
    const mesh = new THREE.Mesh(geometry, frameMaterial);
    mesh.position.set(x, y, 0);
    sash.add(mesh);
  }
  bar(-.987, 1.74, .022, .822);
  bar(0, 1.74, .022, .822);
  bar(-.4935, 1.34, .965, .022);
  bar(-.4935, 2.14, .965, .022);
  // The one moving lever sits on the room-side face of the free stile,
  // opposite the right-hand hinges. Separate fixed plate removed; moving lever extraction untouched.
  const leverGeometry = detachWindowLever(world, frameGeometry);
  const leverMaterial = frameMaterial.clone();
  leverMaterial.color.setHex(0x929996);
  leverMaterial.roughness = .33;
  const lever = new THREE.Mesh(leverGeometry, leverMaterial);
  lever.position.set(-.987, 1.553, .021);
  sash.add(lever);
  const seatGeometry = new THREE.BoxGeometry(.020, .040, .010);
  frameGeometry.push(seatGeometry);
  const seat = new THREE.Mesh(seatGeometry, frameMaterial);
  seat.position.set(-.987, 1.553, .016);
  sash.add(seat);
  // Two short knuckles and mounting tabs make the offset hinge legible.
  for (const y of [1.46, 2.02]) {
    const pinGeometry = new THREE.CylinderGeometry(.008, .008, .065, 12);
    const tabGeometry = new THREE.BoxGeometry(.035, .035, .050);
    frameGeometry.push(pinGeometry, tabGeometry);
    const pin = new THREE.Mesh(pinGeometry, frameMaterial);
    pin.position.set(.469, y, -2.205);
    world.scene.add(pin);
    const tab = new THREE.Mesh(tabGeometry, frameMaterial);
    tab.position.set(.482, y, -2.23);
    world.scene.add(tab);
  }
  // Openness is the current pose; target is the last accepted endpoint.
  // Reversals start from the current pose and take time proportional to distance.
  let openness = 1, target = 1, start = 1, elapsed = 0, duration = 0;
  function pose(value) {
    openness = value;
    sash.rotation.y = .38 * value;
    sash.position.z = value === 1 ? -2.205 : value === 0 ? -2.324 : -2.324 + .119 * value;
    sash.updateMatrixWorld(true);
  }
  function toggle(reduced) {
    target = target === 1 ? 0 : 1;
    start = openness;
    elapsed = 0;
    duration = reduced ? 0 : .8 * Math.abs(target - start);
    if (!duration) pose(target);
    return { openness: target, duration };
  }
  function update(dt, reduced) {
    if (openness === target) return false;
    if (reduced) pose(target);
    else {
      elapsed = Math.min(duration, elapsed + dt);
      const t = elapsed / duration;
      pose(t === 1 ? target : start + (target - start) * (t * t * (3 - 2 * t)));
    }
    return true;
  }
  const anchor = new THREE.Vector3(0, -.025, .004);
  function center() { return lever.localToWorld(anchor.clone()); }
  function inspect() {
    return { angle: sash.rotation.y, openness, target,
      phase: openness === target ? 'settled' : target ? 'opening' : 'closing', center: center().toArray() };
  }
  const dispose = world.dispose;
  world.dispose = () => { frameGeometry.forEach(g => g.dispose()); frameMaterial.dispose(); leverMaterial.dispose(); dispose(); };
  return { toggle, update, center, inspect };
}
