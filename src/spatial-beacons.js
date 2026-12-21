import * as THREE from 'three';

// Only the named clear window panes transmit a pick. The fluted slider also
// carries architecture_glazing, and tinted acrylic writes no depth. Both block.
export function createSurfaceRay(world, camera) {
  const owners = new Map(), windows = new Set();
  for (const [id, meshes] of world.primitiveOwners) {
    const clear = /^AR_window_glass_\d+$/.test(id) && world.nodes.get(id).userData.architecture_glazing;
    for (const mesh of meshes) {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      owners.set(mesh, id);
      if (clear) windows.add(mesh);
    }
  }
  // The moving stylus and the markers themselves aren't exported primitives.
  const surfaces = [...owners.keys()];
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
  function visible({ object, face }) {
    const material = Array.isArray(object.material) ? object.material[face.materialIndex] : object.material;
    if (!material?.visible) return false;
    if (material.transparent && !material.depthWrite &&
      (material.opacity === 0 || (windows.has(object) && material.opacity < 1))) return false;
    for (let node = object; node; node = node.parent) if (!node.visible) return false;
    return true;
  }
  function cast(x, y, rect) {
    pointer.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
    if (Math.abs(pointer.x) > 1 || Math.abs(pointer.y) > 1) return null;
    ray.setFromCamera(pointer, camera);
    return ray.intersectObjects(surfaces, false).find(visible) ?? null;
  }
  return { owners, cast };
}

// Drop a ray onto the exported top/printed face once. Use only its own
// primitives, excluding children (notably the pen). Neither a box center nor
// the pen's offset nib plane is a reliable point on the curved sheets or LCD.
function bindSurface(meshes, u, v) {
  const bounds = new THREE.Box3();
  for (const mesh of meshes) bounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
  const origin = bounds.getCenter(new THREE.Vector3());
  origin.x = THREE.MathUtils.lerp(bounds.min.x, bounds.max.x, u);
  origin.y = bounds.max.y + .01;
  origin.z = THREE.MathUtils.lerp(bounds.min.z, bounds.max.z, v);
  const ray = new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0));
  const hit = ray.intersectObjects(meshes, false)[0];
  if (!hit) return null;
  return {
    mesh: hit.object, face: hit.faceIndex, local: hit.object.worldToLocal(hit.point),
    normal: hit.face.normal, eye: new THREE.Vector3(), clear: null,
  };
}

export function createSpatialBeacons({ world, tablet, camera, canvas, cast, focusCanvas, windowControl }) {
  const layer = document.createElement('div');
  layer.className = 'spatial-beacons';
  canvas.after(layer);
  const disc = new THREE.CircleGeometry(1, 24);
  const gold = new THREE.MeshBasicMaterial({
    color: 0xffda92, toneMapped: false, depthTest: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const markers = new Map();
  function add(kind, id, u, v, text, label) {
    const meshes = world.primitiveOwners.get(id);
    if (!meshes?.length || (kind === 'tablet' && !meshes.includes(tablet.paper))) return;
    const anchor = bindSurface(kind === 'tablet' ? [tablet.paper] : meshes, u, v);
    if (!anchor) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.hidden = true;
    button.className = 'spatial-beacon';
    button.dataset.beacon = kind;
    button.dataset.side = kind === 'contacts' || kind === 'notebook' ? 'left' : 'right';
    button.setAttribute('aria-label', label);
    const caption = document.createElement('span');
    caption.className = 'spatial-beacon__label';
    caption.textContent = text;
    button.append(caption);
    layer.append(button);

    const cue = new THREE.Mesh(disc, gold);
    cue.visible = false;
    world.scene.add(cue);
    markers.set(button, { ...anchor, button, cue, kind, view: kind === 'enter' ? 'entry' : 'desk' });
  }
  add('enter', 'DESK_ply_17', .57, .94, 'К столу', 'К столу в мастерской');
  add('tablet', 'GFX_display', .967, .62, 'Рисовать', 'Рисовать на планшете');
  add('program', 'PROP_program_printed_face', .84, .57, 'Программа', 'Программа на столе');
  add('contacts', 'PROP_contacts_printed_face', .28, .6, 'Контакты', 'Контакты на столе');
  add('notebook', 'binder_notebook_closed', .5, .5, 'Записная книжка', 'Записная книжка на столе');
  const windowButton = document.createElement('button');
  windowButton.type = 'button';
  windowButton.hidden = true;
  windowButton.className = 'spatial-beacon';
  windowButton.dataset.beacon = 'window';
  windowButton.dataset.side = 'left';
  const windowCaption = document.createElement('span');
  windowCaption.className = 'spatial-beacon__label';
  windowButton.append(windowCaption);
  layer.append(windowButton);
  const windowCue = new THREE.Mesh(disc, gold);
  windowCue.visible = false;
  world.scene.add(windowCue);
  markers.set(windowButton, { button: windowButton, cue: windowCue, kind: 'window', view: 'desk' });


  const eye = new THREE.Vector3(), towardEye = new THREE.Vector3(), normal = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3(), screen = new THREE.Vector3(), size = new THREE.Vector2();
  const facing = new THREE.Vector3();
  function locate(mark, rect, fresh = false) {
    if (mark.kind === 'window') {
      const point = windowControl.center();
      const depth = -screen.copy(point).applyMatrix4(camera.matrixWorldInverse).z;
      if (depth < camera.near || depth > camera.far) return null;
      screen.applyMatrix4(camera.projectionMatrix);
      const x = (1 + screen.x) * rect.width / 2, y = (1 - screen.y) * rect.height / 2;
      if (Math.min(x, y, rect.width - x, rect.height - y) < 22) return null;
      const px = rect.left + x, py = rect.top + y;
      if (document.elementsFromPoint(px, py).find(node => !layer.contains(node)) !== canvas) return null;
      const hit = cast(px, py, rect);
      if (hit && hit.point.distanceToSquared(eye) < point.distanceToSquared(eye) - .0001) return null;
      mark.cue.position.copy(point);
      mark.cue.lookAt(eye);
      const radius = 3.5 * camera.getViewSize(depth, size).y / rect.height;
      mark.cue.scale.set(radius, radius, 1);
      return { x, y };
    }
    const { mesh, local, cue } = mark;
    const point = cue.position.copy(local).applyMatrix4(mesh.matrixWorld);
    normal.copy(mark.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(mesh.matrixWorld));
    towardEye.subVectors(eye, point).normalize();
    const incidence = normal.dot(towardEye);
    if (incidence <= 0) return null;
    const depth = -screen.copy(point).applyMatrix4(camera.matrixWorldInverse).z;
    if (depth < camera.near || depth > camera.far) return null;
    screen.applyMatrix4(camera.projectionMatrix);
    const x = (1 + screen.x) * rect.width / 2, y = (1 - screen.y) * rect.height / 2;
    // Keep the entire 44px button usable. Never clamp a cue onto a screen edge.
    if (Math.min(x, y, rect.width - x, rect.height - y) < 22) return null;
    const px = rect.left + x, py = rect.top + y;
    if (document.elementsFromPoint(px, py).find(node => !layer.contains(node)) !== canvas) return null;

    // Rotating the seated camera changes the projection, not the physical
    // eye-to-surface segment. Always trace that segment again on activation.
    if (fresh || mark.clear === null || !mark.eye.equals(eye)) {
      const hit = cast(px, py, rect);
      mark.clear = hit?.object === mesh && hit.faceIndex === mark.face && hit.point.distanceToSquared(point) < 1e-10;
      mark.eye.copy(eye);
    }
    if (!mark.clear) return null;
    // Keep the inlay flush, compensating for foreshortening along the gaze.
    const radius = 3.5 * camera.getViewSize(depth, size).y / rect.height;
    cue.up.copy(towardEye);
    cue.lookAt(facing.copy(point).add(normal));
    cue.scale.set(radius, radius / Math.max(.25, incidence), 1);
    return { x, y };
  }

  function invalidate() {
    for (const mark of markers.values()) mark.clear = null;
  }

  function hover(kind) {
    for (const mark of markers.values()) {
      mark.button.toggleAttribute('data-hover', mark.kind === kind && !mark.button.hidden);
    }
  }

  function sync(view) {
    // The existing dialog makes #atelier inert and restores focus synchronously
    // on close. Let inert hide the buttons without losing its saved opener.
    const aperture = windowControl.inspect();
    const text = aperture.target ? 'Закрыть окно' : 'Открыть окно';
    windowButton.setAttribute('aria-label', text);
    windowCaption.textContent = text;
    const panel = layer.parentElement.inert;
    const active = !panel && (view === 'entry' || view === 'desk');
    const rect = active && canvas.getBoundingClientRect();
    eye.setFromMatrixPosition(camera.matrixWorld);
    for (const mark of markers.values()) {
      mark.position = active && mark.view === view ? locate(mark, rect) : null;
    }
    for (const { button, cue, position, kind } of markers.values()) {
      cue.visible = Boolean(position);
      if (panel) continue;
      if (kind === 'window') {
        // The narrow free stile may pass behind its casing mid-swing. Do
        // not steal native keyboard focus during that transient occlusion;
        // the unseen control must not accept pointer hits.
        const holdFocus = view === 'desk' && !position && aperture.phase !== 'settled' &&
          !button.hidden && document.activeElement === button;
        button.style.opacity = holdFocus ? '0' : '';
        button.style.pointerEvents = holdFocus ? 'none' : '';
        if (holdFocus) continue;
      }
      if (!position && document.activeElement === button) focusCanvas();
      if (!position) {
        button.hidden = true;
        button.classList.remove('is-live');
        button.removeAttribute('data-hover');
        continue;
      }
      if (button.hidden) button.classList.add('is-live');
      button.hidden = false;
      const { x, y } = position;
      button.style.transform = `translate3d(${x}px,${y}px,0)`;
      // Fold the caption toward the cue at the edge instead of flipping
      // abruptly from one side of the object to the other mid-pan.
      const room = button.dataset.side === 'left' ? x : rect.width - x;
      const inset = Math.max(0, 122 - room);
      button.style.setProperty('--beacon-inset', String(inset));
      button.style.setProperty('--beacon-lift', `${Math.min(27, inset * 1.5, y - 13)}px`);
    }
  }

  function action(button, view, keyboardActivation = false) {
    const mark = markers.get(button);
    if (!mark || mark.view !== view || button.hidden || layer.parentElement.inert) return;
    if (!mark.position) {
      if (mark.kind === 'window' && keyboardActivation && document.activeElement === button &&
          windowControl.inspect().phase !== 'settled') return 'window';
      return;
    }
    eye.setFromMatrixPosition(camera.matrixWorld);
    const point = locate(mark, canvas.getBoundingClientRect(), true);
    if (point && Math.hypot(point.x - mark.position.x, point.y - mark.position.y) < 1) return mark.kind;
  }

  return { buttons: [...markers.keys()], sync, invalidate, action, hover };
}
