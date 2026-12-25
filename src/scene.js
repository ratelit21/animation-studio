import { openWindow } from './open-window.js';
import * as THREE from 'three';
import {
  loadDirectorWorld, tuneRegistrationWorld, REGISTRATION_G5_TUNING, configureDirectorRenderer,
} from './director-world.js';
import { createDirectorRig } from './director-camera.js';
import { applyCinematicRender } from './cinematic-render.js';
import { buildTablet } from './tablet.js';
import { createFallback } from './manga-fallback.js';
import { createSpatialBeacons, createSurfaceRay } from './spatial-beacons.js';
import { prepareFirstRender } from './render-warmup.js';
import { createPortalClock, portalPixelRatio } from './portal-motion.js';
import { createAdaptiveMotionQuality } from './adaptive-motion-quality.js';
import './spatial-beacons.css';

const documents = new Map([
  ['PROP_program_printed_face', 'program'],
  ['PROP_contacts_printed_face', 'contacts'],
  ['binder_notebook_closed', 'notebook'],
]);
const arrows = new Map([
  ['ArrowLeft', [-1, 0]], ['ArrowRight', [1, 0]], ['ArrowUp', [0, 1]], ['ArrowDown', [0, -1]],
]);

function actionFor(id, view) {
  if (view === 'entry' && /^(CHAIR_|DESK_)/.test(id)) return 'enter';
  if (id === 'GFX_display' || id === 'HIT_tablet') {
    if (view === 'entry') return 'enter';
    if (view === 'desk') return 'tablet';
  }
  if (view === 'desk') return documents.get(id);
}

function createPicker(world, tablet, rig, canvas) {
  const { camera } = rig;
  const { owners, cast } = createSurfaceRay(world, camera);
  const bounds = id => new THREE.Box3().setFromObject(world.nodes.get(id), true);
  const chair = bounds('CHAIR_tensioned_open_knit');
  const desk = bounds('DESK_ply_17');
  const sheets = [...documents.keys()].filter(id => world.nodes.get(id)).map(id => [id, bounds(id).getCenter(new THREE.Vector3())]);

  function pick(x, y, rect = canvas.getBoundingClientRect(), acceptDrawingEdge = false) {
    const hit = cast(x, y, rect);
    if (!hit) return null;
    let point = hit.object === tablet.paper ? tablet.logicalUV(hit.uv) : null;
    if (!point && acceptDrawingEdge && hit.object === tablet.paper) {
      // DOM pointer coordinates may round the first/last row outward by a
      // fraction of a CSS pixel. Snap a tiny margin only on the physical LCD.
      // Keep the accepted point on the real surface and recheck occlusion.
      const tl = project(rig.artCorner(0, 1), rect);
      const br = project(rig.artCorner(1, 0), rect);
      const xx = THREE.MathUtils.clamp(x, tl.x + .04, br.x - .04);
      const yy = THREE.MathUtils.clamp(y, tl.y + .04, br.y - .04);
      if (Math.max(Math.abs(xx - x), Math.abs(yy - y)) <= 1.5) {
        const edge = cast(xx, yy, rect);
        if (edge?.object === tablet.paper) point = tablet.logicalUV(edge.uv);
      }
    }
    return { id: owners.get(hit.object), point };
  }

  function project(position, rect = canvas.getBoundingClientRect()) {
    const p = position.clone().project(camera);
    return { x: rect.left + (p.x + 1) * rect.width / 2, y: rect.top + (1 - p.y) * rect.height / 2, z: p.z };
  }

  // Expose only current, reachable points. A projected center behind another
  // prop or under a navigation button is not a target.
  function targets(view) {
    const rect = canvas.getBoundingClientRect();
    const result = [];
    function add(position, match) {
      const { x, y, z } = project(position, rect);
      if (Math.abs(z) > 1 || x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) return false;
      const top = document.elementFromPoint(x, y);
      const hit = pick(x, y, rect);
      if (!hit || !match(hit)) return false;
      const kind = view === 'tablet' && hit.point ? 'tablet' : actionFor(hit.id, view);
      if (!kind || (top !== canvas && top?.closest('[data-beacon]')?.dataset.beacon !== kind)) return false;
      result.push({ kind, x, y, owner: hit.id });
      return true;
    }
    if (view === 'entry') {
      for (const y of [.82, .93, .69, .55]) {
        if (add(chair.getCenter(new THREE.Vector3()).setY(THREE.MathUtils.lerp(chair.min.y, chair.max.y, y)),
          hit => hit.id.startsWith('CHAIR_'))) break;
      }
      for (const x of [.62, .55, .48, .69, .39]) {
        const point = new THREE.Vector3(THREE.MathUtils.lerp(desk.min.x, desk.max.x, x), desk.max.y,
          THREE.MathUtils.lerp(desk.min.z, desk.max.z, .94));
        if (add(point, hit => hit.id.startsWith('DESK_'))) break;
      }
    } else {
      add(tablet.pointWorld(.5, .5), hit => Boolean(hit.point));
      if (view === 'desk') for (const [id, center] of sheets) add(center, hit => hit.id === id);
    }
    return result;
  }

  return { pick, project, targets, cast };
}

export async function createAtelier(root, {onLoad, onExperience = () => {}} = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch {
    return createFallback(root);
  }
  const model = window.innerWidth <= 700 ? 'studio-compact.glb' : 'studio.glb';
  const world = await loadDirectorWorld({
    assetBase: `${import.meta.env.BASE_URL}assets/registration-window/`, layout: 'rig.json',
    preparation: 'export-preparation.json', mipLightmaps: true, model, onLoad,
  });
  tuneRegistrationWorld(world, REGISTRATION_G5_TUNING);
  const cinematic = applyCinematicRender(world);
  const windowControl = openWindow(world);
  configureDirectorRenderer(renderer, world);
  world.scene.updateMatrixWorld(true);
  const tablet = await buildTablet(world);
  onLoad?.({ phase: 'assets', resource: 'scene' });
  const readArt = () => typeof tablet.state === 'function' ? tablet.state() : tablet.state;
  const rig = createDirectorRig(world, tablet);
  const { camera } = rig;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'Трёхмерная мастерская. Нажмите на кресло или стол, чтобы войти. За столом перетаскивание и стрелки поворачивают взгляд. Enter приближает планшет. На планшете стрелки двигают стилус, пробел включает и завершает штрих. Ctrl или Command+Z — отмена, Shift+Z — повтор. Escape возвращает к столу.');
  canvas.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown Space Enter Control+Z Meta+Z Control+Y Escape');
  root.prepend(canvas);
  const picker = createPicker(world, tablet, rig, canvas);
  const status = document.querySelector('#scene-status');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const gaze = { yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0 };
  const keyPen = new THREE.Vector2(.5, .5);
  let ui, view = 'entry', transition = null, previousTime = 0, dirty = true;
  let gesture = null, suppressClick = false, lastSample = null, keyDrawing = false;
  let drawingSignature = '', firstFrame = false, pendingFirstFrame = false;
  const portalClock = createPortalClock();
  const motionQuality = createAdaptiveMotionQuality();
  // Query hard limits once, without any renderer identity or per-frame GL query.
  const context = renderer.getContext();
  const viewportLimit = context.getParameter(context.MAX_VIEWPORT_DIMS);
  const maxBufferDimension = Math.min(context.getParameter(context.MAX_RENDERBUFFER_SIZE), ...viewportLimit);
  let viewportWidth = 0, viewportHeight = 0, deviceRatio = 0;
  let bufferWidth = 0, bufferHeight = 0, bufferRatio = 0;

  const isDocumentOpen = () => Boolean(document.querySelector('.school-ui[data-doc]'));
  const announce = message => { status.textContent = message; };
  let keyboardFocus = false;
  function paintFocus() {
    canvas.style.outline = keyboardFocus && document.activeElement === canvas
      ? '2px solid #e8bb84' : 'none';
  }
  const focusCanvas = () => { canvas.focus({ preventScroll: true }); paintFocus(); };
  const beacons = createSpatialBeacons({ world, tablet, camera, canvas, cast: picker.cast, focusCanvas, windowControl });
  function invalidateBeacons() {
    beacons.invalidate();
    dirty = true;
  }
  // The school UI closes its own dialogs, including via Escape.
  new MutationObserver(() => { if (root.inert || isDocumentOpen()) releaseInput(); invalidateBeacons(); }).observe(root, { attributes: true, attributeFilter: ['inert'] });
  root.addEventListener('focusin', () => { if (view !== 'tablet') invalidateBeacons(); });
  // Programmatic focus after a click must not decorate the entire canvas.
  // Actual keyboard navigation still gets a visible, warm focus outline.
  window.addEventListener('keydown', event => {
    if (event.isTrusted && !event.altKey && !event.ctrlKey && !event.metaKey) {
      keyboardFocus = true;
      paintFocus();
    }
  }, { capture: true });
  window.addEventListener('pointerdown', () => { keyboardFocus = false; paintFocus(); }, { capture: true });
  canvas.addEventListener('focus', paintFocus);
  canvas.addEventListener('blur', () => {
    paintFocus();
    if (view === 'tablet') releaseInput();
  });

  function syncBeacons(stage) {
    beacons.sync(stage);
    const visible = stage === "desk" && !isDocumentOpen()
      ? beacons.buttons.filter(button => !button.hidden).map(button => button.dataset.beacon) : [];
    ui.setSpatialActions?.(visible);
  }

  function movePen(point) {
    tablet.movePen(point);
    if (!point) onExperience('stop-stroke');
    if (view === "tablet") canvas.style.cursor = point && !transition && !isDocumentOpen() ? "none" : "default";
    dirty = true;
  }

  function releaseInput() {
    const { id, source } = gesture ?? {};
    if (gesture) suppressClick = true;
    gesture = null;
    if (source?.hasPointerCapture(id)) source.releasePointerCapture(id);
    keyDrawing = false;
    lastSample = null;
    tablet.endStroke();
    syncDrawingState();
    movePen(null);
  }

  function tabletProjection() {
    if (view !== 'tablet' || transition) return null;
    const corners = [[0, 1], [1, 1], [1, 0], [0, 0]];
    const rect = canvas.getBoundingClientRect();
    return {
      glassQuad: corners.map(([u, v]) => picker.project(tablet.glassCorner(u, v), rect)),
      artQuad: corners.map(([u, v]) => picker.project(rig.artCorner(u, v), rect)),
      viewport: { left: Math.max(0, rect.left), top: Math.max(0, rect.top),
        right: Math.min(window.innerWidth, rect.right), bottom: Math.min(window.innerHeight, rect.bottom) },
    };
  }

  function syncPortalResolution() {
    const moving = Boolean(transition?.portal && !reduced.matches && !document.hidden);
    const ratio = portalPixelRatio(viewportWidth, viewportHeight, deviceRatio, moving,
      moving ? motionQuality.scale : 1, maxBufferDimension);
    if (bufferWidth === viewportWidth && bufferHeight === viewportHeight && bufferRatio === ratio) return;
    const initialized = bufferWidth === viewportWidth && bufferHeight === viewportHeight && bufferRatio > 0;
    // Keep learning for the next route without a last-moment moving reallocation.
    if (moving && transition.progress >= .9 && initialized) return;
    // r187 changes logical size, ratio and viewport together. Only do this
    // immediately before rendering: resizing clears the previous canvas.
    renderer.setDrawingBufferSize(viewportWidth, viewportHeight, ratio);
    bufferWidth = viewportWidth; bufferHeight = viewportHeight; bufferRatio = ratio;
    motionQuality.resized(true);
  }

  function resetMotionQuality() {
    motionQuality.reset();
    if (transition?.portal && !reduced.matches && !document.hidden) motionQuality.begin();
  }

  function resize() {
    const w = Math.max(1, root.clientWidth), h = Math.max(1, root.clientHeight);
    if (w !== viewportWidth || h !== viewportHeight || window.devicePixelRatio !== deviceRatio) {
      viewportWidth = w; viewportHeight = h; deviceRatio = window.devicePixelRatio;
      bufferRatio = 0;
      resetMotionQuality();
      portalClock.reset();
    }
    rig.resize(w, h);
    rig.show(view, gaze, transition?.next, transition?.progress);
    ui?.setTabletProjection?.(tabletProjection());
    beacons.hover(null);
    invalidateBeacons();
    releaseInput();
  }

  function arrive(next) {
    const from = view;
    const after = transition?.after ?? null;
    motionQuality.end();
    transition = null;
    portalClock.reset();
    if (next === 'desk' && after === 'entry') {
      releaseInput();
      gaze.yaw = gaze.pitch = gaze.targetYaw = gaze.targetPitch = 0;
      view = next;
      rig.show(view, gaze);
      invalidateBeacons();
      tablet.setActive(false);
      canvas.dataset.view = view;
      onExperience('arrive', { view });
      canvas.style.cursor = 'default';
      go('entry');
      return;
    }
    root.removeAttribute('aria-busy');
    releaseInput();
    gaze.yaw = gaze.pitch = gaze.targetYaw = gaze.targetPitch = 0;
    view = next;
    rig.show(view, gaze);
    invalidateBeacons();
    tablet.setActive(view === 'tablet');
    ui.setTabletProjection?.(tabletProjection());
    ui.setView(view);
    syncDrawingState(true);
    canvas.dataset.view = view;
    onExperience('arrive', { view });
    canvas.style.cursor = view === 'desk' ? 'grab' : 'default';
    if (view === 'entry') {
      announce('Вы у входа в мастерскую.');
      if (from !== 'entry') {
        document.querySelector('.school-ui [data-action="enter"]')?.focus({ preventScroll: true });
      }
    } else {
      focusCanvas();
      if (view === 'desk') announce('Вы за столом. Перетащите фон или нажимайте стрелки, чтобы осмотреть комнату. Нажмите на планшет или откройте документы на столе.');
      if (view === 'tablet') announce('Рисуйте на чистом листе. Стрелки перемещают стилус, пробел начинает и завершает штрих. Ctrl или Command+Z — отмена; Shift+Z — повтор. Escape — к столу.');
    }
  }

  function go(next, trustedEntry = false, after = null) {
    if (transition || view === next || isDocumentOpen()) return;
    releaseInput();
    const portal = (view === 'entry' && next === 'desk') || (view === 'desk' && next === 'entry');
    transition = { next, portal, progress: 0, duration: portal ? 2.85 : 1.2, after };
    portalClock.reset();
    if (portal && !reduced.matches && !document.hidden) motionQuality.begin();
    onExperience('route', { to: next, portal, trustedEntry: view === 'entry' && next === 'desk' && trustedEntry === true });
    syncBeacons(null);
    ui.setTransition?.(next);
    ui.setTabletProjection?.(null);
    root.setAttribute('aria-busy', 'true');
    canvas.style.cursor = 'default';
    if (view === 'entry') announce('Подходим к рабочему столу.');
    if (next === 'entry') announce('Возвращаемся ко входу.');
  }

  function enter(trustedEntry = false) { if (view === 'entry') go('desk', trustedEntry); }
  function lookDown() { if (view === 'desk') go('tablet'); }
  function lookUp() { if (view === 'tablet') go('desk'); }
  function openDocument(kind, source = document.activeElement) {
    if (transition || view === 'entry') return;
    releaseInput();
    ui.showDocument(kind, { source });
  }

  function syncDrawingState(force = false) {
    const state = readArt(), signature = JSON.stringify(state);
    if (ui && (force || signature !== drawingSignature)) {
      drawingSignature = signature;
      ui.setDrawingState?.(state);
    }
  }

  function changeDrawing(method, value) {
    releaseInput();
    const changed = tablet[method](value);
    syncDrawingState(); dirty = true;
    return changed;
  }
  const setDrawingTool = value => changeDrawing('setDrawingTool', value);
  const setDrawingColor = value => changeDrawing('setDrawingColor', value);
  const setDrawingSize = value => changeDrawing('setDrawingSize', value);
  const undoDrawing = () => changeDrawing('undoDrawing');
  const redoDrawing = () => changeDrawing('redoDrawing');
  function clearDrawing() {
    const changed = changeDrawing('clearDrawing');
    if (changed) { onExperience('reset-drawing'); announce('Лист очищен. Действие можно отменить.'); }
    return changed;
  }
  const resetDrawing = clearDrawing; // Existing UI action remains a reversible edit.
  const getDrawingState = () => ({ ...readArt() });
  function exportDrawing() { releaseInput(); return tablet.exportDrawing(); }

  function reset() {
    if (transition || isDocumentOpen()) return;
    ui.showDocument(null);
    if (view === 'entry') return;
    if (view === 'tablet') {
      go('desk', false, 'entry');
      return;
    }
    go('entry');
  }

  function aim(yaw, pitch) {
    beacons.hover(null);
    const mobile = canvas.clientWidth <= 700;
    // Keep an intentional view of the atelier and its physical controls, not the blank side wall.
    gaze.targetYaw = THREE.MathUtils.clamp(yaw, mobile ? -.19 : -.32, mobile ? .285 : .31);
    gaze.targetPitch = THREE.MathUtils.clamp(pitch, mobile ? -.14 : -.20, mobile ? .18 : .23);
  }

  function strokeSample(from, to, input = {}, begin = false) {
    const changed = begin ? tablet.beginStroke(to, input) : tablet.stroke(to, input);
    if (changed) {
      const speed = from ? Math.min(1, Math.hypot((from.x - to.x) * .667, from.y - to.y) / .025) : .08;
      // Preserve the existing audio observer's two accepted timbres, without
      // reintroducing phases or changing the audio graph.
      const phase = ['pencil', 'pen'].includes(readArt().tool) ? 'outline' : 'color';
      onExperience('stroke', { phase, speed, changedPhase: false });
      dirty = true;
    }
    return changed;
  }

  function availablePoint(x, y, rect) {
    return document.elementFromPoint(x, y) === canvas ? picker.pick(x, y, rect, true)?.point : null;
  }

  function unobstructed(from, x, y) {
    if (!from) return true;
    const steps = Math.ceil(Math.hypot(x - from.x, y - from.y) / 4);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (document.elementFromPoint(from.x + (x - from.x) * t, from.y + (y - from.y) * t) !== canvas) return false;
    }
    return true;
  }

  function drawSample(event, rect, begin = false) {
    const { pointerId, clientX: x, clientY: y } = event;
    const point = availablePoint(x, y, rect);
    let previous = lastSample?.id === pointerId ? lastSample : null;
    movePen(point);
    if (!point) { lastSample = null; tablet.breakStroke(); return; }
    // Hover must not relocate an in-progress keyboard stroke's anchor.
    if (!keyDrawing || gesture?.drawing) keyPen.copy(point);
    // Hover positions the nib only; contact must have started on the LCD.
    if (!gesture?.drawing) return;
    if (!unobstructed(previous, x, y)) { tablet.breakStroke(); previous = null; }
    strokeSample(previous?.point, point, event, begin);
    lastSample = { id: pointerId, point, x, y };
    return point;
  }

  function onMove(event) {
    if (transition || !event.isPrimary || isDocumentOpen()) return;
    if (view === 'tablet' && keyDrawing && !gesture) return;
    if (gesture && gesture.id !== event.pointerId) return;
    if (gesture && view !== 'tablet') {
      const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
      if (Math.hypot(dx, dy) > 6) gesture.dragged = true;
      if (gesture.dragged && view === 'desk') {
        aim(gesture.yaw - dx * (canvas.clientWidth <= 700 ? .0038 : .0025), gesture.pitch + dy * .002);
        canvas.style.cursor = 'grabbing';
      }
      if (gesture.dragged) return;
    }
    if (event.pointerType === 'touch' && !gesture) return;
    if (view !== 'tablet') {
      if (event.currentTarget !== canvas) return;
      const hit = picker.pick(event.clientX, event.clientY);
      const action = actionFor(hit?.id, view);
      beacons.hover(action);
      canvas.style.cursor = action ? 'pointer' : view === 'desk' ? 'grab' : 'default';
      return;
    }
    const rect = canvas.getBoundingClientRect();
    // Only the dispatched event establishes primary/hover and capture state.
    // Keep intermediate exits, and consume the actual endpoint exactly once.
    const samples = event.type === 'pointermove' ? event.getCoalescedEvents?.() : null;
    for (const sample of samples ?? []) {
      if (sample.pointerId !== event.pointerId || sample.pointerType !== event.pointerType) continue;
      if (sample === samples.at(-1) && sample.clientX === event.clientX && sample.clientY === event.clientY && sample.pressure === event.pressure) continue;
      drawSample(sample, rect);
    }
    drawSample(event, rect);
  }

  function onDown(event) {
    if (transition || gesture || !event.isPrimary || event.button !== 0 || isDocumentOpen()) return;
    suppressClick = false;
    if (view === 'tablet') releaseInput();
    const source = event.currentTarget;
    gesture = { id: event.pointerId, source, x: event.clientX, y: event.clientY, yaw: gaze.targetYaw, pitch: gaze.targetPitch };
    source.setPointerCapture(event.pointerId);
    if (source === canvas) focusCanvas();
    else source.focus({ preventScroll: true });
    if (view === 'tablet') {
      keyDrawing = false;
      lastSample = null;
      gesture.drawing = source === canvas && Boolean(availablePoint(event.clientX, event.clientY, canvas.getBoundingClientRect()));
      drawSample(event, canvas.getBoundingClientRect(), true);
    }
  }

  function onUp(event) {
    if (gesture?.id !== event.pointerId) {
      if (lastSample?.id === event.pointerId) movePen(null);
      return;
    }
    if (view === 'tablet' && gesture.drawing && event.type === 'pointerup') drawSample(event, canvas.getBoundingClientRect());
    tablet.endStroke();
    syncDrawingState();
    const { source, x, y } = gesture;
    // Pointer capture may outlive a button moving away under the held pointer.
    suppressClick = Boolean(gesture.dragged) || event.type !== 'pointerup' ||
      Math.hypot(event.clientX - x, event.clientY - y) > 6 ||
      (source !== canvas && !source.contains(document.elementFromPoint(event.clientX, event.clientY)));
    gesture = null;
    lastSample = null;
    if (source.hasPointerCapture(event.pointerId)) source.releasePointerCapture(event.pointerId);
    if (view === 'tablet') onExperience('stop-stroke');
    if (view === 'desk') canvas.style.cursor = 'grab';
    if (event.pointerType === 'touch' || event.type !== 'pointerup') movePen(null);
  }

  function onClick(event) {
    if (transition || view === 'tablet' || isDocumentOpen() || (event.detail && suppressClick)) return;
    let action;
    if (event.currentTarget === canvas) {
      action = actionFor(picker.pick(event.clientX, event.clientY)?.id, view);
    } else {
      action = beacons.action(event.currentTarget, view, event.isTrusted && event.detail === 0);
      if (!action) invalidateBeacons();
    }
    if (action === 'enter') enter(event.isTrusted);
    else if (action === 'tablet') lookDown();
    else if (action === 'window') {
      onExperience('window-aperture', windowControl.toggle(reduced.matches));
      invalidateBeacons();
    }
    else if (action) openDocument(action, event.currentTarget);
  }

  function keyboardSample(from, begin = false) {
    const p = picker.project(tablet.pointWorld(keyPen.x, keyPen.y));
    const prior = lastSample?.id === 'keyboard' ? lastSample : null;
    const point = availablePoint(p.x, p.y);
    movePen(point);
    if (!point) {
      if (begin) tablet.beginStroke(null, {});
      tablet.breakStroke(); lastSample = null; return;
    }
    if (!keyDrawing) return;
    if (!unobstructed(prior, p.x, p.y)) tablet.breakStroke();
    strokeSample(from, point, {}, begin);
    lastSample = { id: 'keyboard', point, x: p.x, y: p.y };
  }

  function onKey(event) {
    if (transition || isDocumentOpen() || event.altKey) return;
    const key = event.key, delta = arrows.get(key), command = event.ctrlKey || event.metaKey;
    const beaconArrow = view === 'desk' && delta && !command && beacons.buttons.includes(event.currentTarget);
    if (!beaconArrow && event.target?.closest?.('input, textarea, select, button, [contenteditable]:not([contenteditable="false"])')) return;
    if (command) {
      if (view !== 'tablet') return;
      if (key.toLowerCase() === 'z') event.shiftKey ? redoDrawing() : undoDrawing();
      else if (key.toLowerCase() === 'y' && event.ctrlKey) redoDrawing();
      else return;
    } else if (view === 'desk' && delta) {
      aim(gaze.targetYaw + delta[0] * .055, gaze.targetPitch + delta[1] * .04);
    } else if (view === 'tablet' && delta) {
      if (gesture) return;
      const from = keyPen.clone();
      keyPen.x = THREE.MathUtils.clamp(keyPen.x + delta[0] * .012, 0, 1);
      keyPen.y = THREE.MathUtils.clamp(keyPen.y + delta[1] * .018, 0, 1);
      keyboardSample(from);
    } else if (view === 'tablet' && key === ' ') {
      if (!event.repeat && !gesture) {
        keyDrawing = !keyDrawing;
        if (keyDrawing) keyboardSample(null, true);
        else { tablet.endStroke(); lastSample = null; onExperience('stop-stroke'); syncDrawingState(); }
        announce(keyDrawing ? 'Стилус опущен. Рисуйте стрелками.' : 'Стилус поднят. Стрелки перемещают его без рисования.');
      }
    } else if (view === 'entry' && (key === 'Enter' || key === ' ')) enter(event.isTrusted);
    else if (view === 'desk' && key === 'Enter') lookDown();
    else if (view === 'tablet' && key === 'Escape') lookUp();
    else return;
    event.preventDefault();
  }

  function frame(time) {
    if (document.hidden) return;
    const elapsed = previousTime ? Math.max(0, (time - previousTime) / 1000) : 1 / 60;
    const dt = Math.min(elapsed, .1);
    previousTime = time;
    const reducedMotion = reduced.matches;
    if (window.devicePixelRatio !== deviceRatio) resize();
    if (transition) {
      const duration = reducedMotion ? .08 : transition.duration;
      const routeElapsed = transition.portal && !reducedMotion ? portalClock.tick(time) : elapsed;
      transition.progress = transition.portal && !reducedMotion && motionQuality.shouldComplete
        ? 1 : Math.min(1, transition.progress + routeElapsed / duration);
      onExperience('route-progress', { progress: transition.progress, reduced: reducedMotion, elapsed });
      if (transition.progress === 1) arrive(transition.next);
      else rig.show(view, gaze, transition.next, transition.progress);
      dirty = true;
    } else if (view === 'desk' && (gaze.yaw !== gaze.targetYaw || gaze.pitch !== gaze.targetPitch)) {
      const damping = reducedMotion ? 1 : 1 - Math.exp(-dt * 12);
      const follow = (value, target) => Math.abs(target - value) < .00001 ? target : THREE.MathUtils.lerp(value, target, damping);
      gaze.yaw = follow(gaze.yaw, gaze.targetYaw);
      gaze.pitch = follow(gaze.pitch, gaze.targetPitch);
      rig.show(view, gaze);
      dirty = true;
    }
    if (windowControl.update(elapsed, reducedMotion)) {
      invalidateBeacons();
    }
    const cinematicEligible = !reducedMotion && document.hasFocus() && !isDocumentOpen() &&
      (view === 'desk' || (view === 'entry' && transition?.next === 'desk'));
    if (cinematic.update(time, cinematicEligible,
      view === 'entry' && transition?.next === 'desk' && transition.progress >= 0.45)) dirty = true;
    if (tablet.update()) dirty = true;
    syncDrawingState();
    const gl = renderer.getContext();
    if (pendingFirstFrame && !firstFrame && !dirty && gl && !gl.isContextLost()) {
      pendingFirstFrame = false;
      firstFrame = true;
      onLoad?.({ phase: 'first-frame' });
      dirty = true;
      return;
    }
    if (dirty) {
      dirty = false;
      if (!transition && view !== 'tablet') syncBeacons(view);
      try {
        syncPortalResolution();
        renderer.render(world.scene, camera);
        motionQuality.idle(time, false);
        if (transition?.portal && !reducedMotion && !gl.isContextLost()) motionQuality.rendered(time);
        if (!firstFrame) {
          const drawn = renderer.getContext();
          if (drawn && !drawn.isContextLost() && renderer.info.render.calls > 0) {
            pendingFirstFrame = true;
          } else {
            pendingFirstFrame = false;
            dirty = true;
          }
        }
      } catch (error) {
        portalClock.reset();
        resetMotionQuality();
        pendingFirstFrame = false;
        onLoad?.({
          phase: 'error',
          message: firstFrame
            ? 'Не удалось отрисовать мастерскую. Перезагрузите страницу.'
            : 'Не удалось собрать первый кадр мастерской. Перезагрузите страницу.',
        });
      }
    } else motionQuality.idle(time, firstFrame && !transition && !reducedMotion && !isDocumentOpen());
  }

  for (const source of [canvas, ...beacons.buttons]) {
    source.addEventListener('pointermove', onMove);
    source.addEventListener('pointerdown', onDown);
    source.addEventListener('pointerup', onUp);
    source.addEventListener('pointercancel', onUp);
    source.addEventListener('lostpointercapture', onUp);
    source.addEventListener('click', onClick);
    source.addEventListener('keydown', event => {
      if (source === canvas || arrows.has(event.key)) onKey(event);
    });
  }
  canvas.addEventListener('pointerleave', event => {
    if (view === 'tablet' && keyDrawing && !gesture) return;
    if (view !== 'tablet') beacons.hover(null);
    const id = gesture?.id ?? lastSample?.id;
    if (id == null || id === event.pointerId) { movePen(null); lastSample = null; tablet.breakStroke(); }
  });
  window.addEventListener('resize', resize);
  window.addEventListener('blur', releaseInput);
  document.addEventListener('visibilitychange', () => {
    previousTime = 0;
    portalClock.reset();
    resetMotionQuality();
    if (cinematic.update(0, false, false)) dirty = true;
    releaseInput();
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    pendingFirstFrame = false;
    portalClock.reset();
    resetMotionQuality();
    renderer.setAnimationLoop(null);
    if (ui) syncBeacons(null);
    ui?.setTabletProjection?.(null);
    releaseInput();
    announce('Сцена приостановлена. Ожидаем восстановления графики…');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    previousTime = 0;
    portalClock.reset();
    bufferWidth = bufferHeight = bufferRatio = 0;
    resetMotionQuality();
    resize();
    if (ui) renderer.setAnimationLoop(frame);
    announce('Графика восстановлена.');
  });
  reduced.addEventListener('change', () => {
    portalClock.reset();
    resetMotionQuality();
    dirty = true;
  });

  resize();
  syncPortalResolution();
  await prepareFirstRender(renderer, world.scene, camera);
  const antialias = renderer.getContext().getContextAttributes()?.antialias;
  const assets = [model, ...world.manifest.atlases.map(a => a.file), world.layout.environment.file];
  function inspect() {
    const projection = tabletProjection();
    const artQuad = view === 'tablet'
      ? [[0, 1], [1, 1], [1, 0], [0, 0]].map(([u, v]) => picker.project(rig.artCorner(u, v)))
      : null;
    return {
      view, transition: transition?.next ?? null, art: { ...readArt() }, tip: tablet.inspectTip(),
      camera: camera.position.toArray(), cameraAngle: camera.quaternion.toArray(), fov: camera.fov,
      artCorners: artQuad ? [artQuad[0], artQuad[2]] : null, artQuad,
      glassQuad: projection?.glassQuad ?? null,
      window: { ...windowControl.inspect(), projected: picker.project(windowControl.center()) },
      gaze: { ...gaze }, assets: assets.map(name => ({ name, status: 'loaded' })),
      renderer: { antialias, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles },
      targets: transition || isDocumentOpen() ? [] : picker.targets(view),
    };
  }
  return {
    connectUI(value) {
      ui = value;
      arrive('entry');
      syncDrawingState(true);
      Object.defineProperty(window, '__atelier', { configurable: true, value: Object.freeze({ inspect }) });
      renderer.setAnimationLoop(frame);
    },
    enter, lookDown, lookUp, openDocument, reset, resetDrawing,
    setDrawingTool, setDrawingColor, setDrawingSize, undoDrawing, redoDrawing, clearDrawing, exportDrawing, getDrawingState,
  };
}
