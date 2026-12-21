import * as THREE from 'three';
import { blenderPoint, verticalFov } from './director-world.js';

const { lerp, smoothstep, radToDeg } = THREE.MathUtils;
const up = new THREE.Vector3(0, 1, 0);

// Cubic Hermite segments, parameterized by distance. Limit each component's
// slope to the smaller adjacent secant, with zero slope at a change of sign.
// Thus every segment stays inside its anchor box, including at the doorway.
function portalPath(entry, mid, desk, handset) {
  const points = [
    entry, blenderPoint([-.22, -.37, 1.415]),
    // A tall viewport settles at a slightly farther eye. Keep the final
    // doorway anchor ahead of the threshold approach, not past the desk view.
    blenderPoint([-.145, lerp(-.16, -.274, handset), 1.44]), mid, desk,
  ];
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    distances.push(distances[i - 1] + points[i].distanceTo(points[i - 1]));
  }
  const total = distances.at(-1);
  const slopes = points.map((p, i) => {
    const tangent = new THREE.Vector3();
    for (const axis of ['x', 'y', 'z']) {
      const prev = i && (p[axis] - points[i - 1][axis]) / (distances[i] - distances[i - 1]);
      const next = i < points.length - 1 && (points[i + 1][axis] - p[axis]) / (distances[i + 1] - distances[i]);
      tangent[axis] = prev * next > 0 ? Math.sign(prev) * Math.min(Math.abs(prev), Math.abs(next)) : 0;
    }
    return tangent;
  });
  // The time curve already eases the endpoints.
  slopes[0].subVectors(points[1], entry).normalize();
  slopes.at(-1).subVectors(desk, mid).normalize();
  return {
    mid: distances[3] / total,
    sample(distanceFraction, out) {
      const d = total * distanceFraction;
      let i = 0;
      while (i < points.length - 2 && d > distances[i + 1]) i++;
      const length = distances[i + 1] - distances[i];
      const t = (d - distances[i]) / length;
      out.lerpVectors(points[i], points[i + 1], smoothstep(t, 0, 1))
        .addScaledVector(slopes[i], length * t * (1 - t) ** 2)
        .addScaledVector(slopes[i + 1], -length * t * t * (1 - t));
    },
  };
}

function artPlane(tablet) {
  const origin = tablet.pointWorld(0, 0);
  const right = tablet.pointWorld(1, 0).sub(origin);
  const top = tablet.pointWorld(0, 1).sub(origin);
  const normal = new THREE.Vector3().crossVectors(right, top).normalize();
  // pointWorld may include the nib clearance. Frame the actual LCD surface.
  const vertex = new THREE.Vector3().fromBufferAttribute(tablet.paper.geometry.attributes.position, 0);
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, tablet.paper.localToWorld(vertex));
  const center = plane.projectPoint(tablet.pointWorld(.5, .5), new THREE.Vector3());
  return {
    center, normal, width: right.length(), height: top.length(), right: right.normalize(), up: top.normalize(),
    corner: (u, v) => plane.projectPoint(tablet.pointWorld(u, v), new THREE.Vector3()),
  };
}

function deviceVertices(world, art) {
  const relative = [];
  const point = new THREE.Vector3();
  for (const mesh of world.primitiveOwners.get('HIT_tablet') ?? []) {
    mesh.updateWorldMatrix(true, false);
    const position = mesh.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      mesh.localToWorld(point.fromBufferAttribute(position, i)).sub(art.center);
      relative.push(new THREE.Vector3(point.dot(art.right), point.dot(art.up), point.dot(art.normal)));
    }
  }
  if (!relative.length) throw new Error('Missing physical body for tablet framing');
  return relative;
}

function frameTablet(shot, art, device, width, height) {
  // Keep the authored working distance, square to the glass. Lens shift moves
  // the drawing clear of the school controls without skewing its UV grid.
  const distance = shot.position.distanceTo(art.center);
  shot.position.copy(art.center).addScaledVector(art.normal, distance);
  shot.up.copy(art.up);
  shot.lookAt(art.center);
  const ratio = art.width / art.height;
  const portrait = width < height;
  const narrow = width <= 720;
  const bottom = Math.min(height * .46, narrow ? 166 : 76);
  const top = 14, side = 18;
  let artHeight, centerX = width * .5, centerY;
  if (portrait) {
    // Crop the sides of the physical widescreen deliberately; the expanded
    // art fits the handset and the upper/lower bezel still establish depth.
    artHeight = Math.min(width * .80 / ratio, height - top - bottom);
    centerY = Math.min(height * .455, height - bottom - artHeight / 2);
    // 768-class chrome is a 16+44+1 row; 390 keeps identity above the same
    // 44px strip. Only raise the LCD when that persistent top row collides.
    const navBottom = width <= 720 ? 96 : 61;
    const inset = navBottom + 8;
    if (centerY - artHeight / 2 < inset) {
      artHeight = Math.min(width * .80 / ratio, height - inset - bottom);
      centerY = THREE.MathUtils.clamp(
        Math.min(height * .455, height - bottom - artHeight / 2),
        inset + artHeight / 2,
        height - bottom - artHeight / 2
      );
    }
  } else {
    // Fit the REAL 3D case, not only the art: perspective-correct the
    // silhouette for each authored vertex's depth relative to the LCD.
    const silhouette = new THREE.Box2();
    const p = new THREE.Vector2();
    for (const v of device) {
      const k = distance / (distance - v.z);
      silhouette.expandByPoint(p.set(v.x * k, v.y * k));
    }
    const size = silhouette.getSize(new THREE.Vector2());
    const pixelsPerMetre = Math.min(height * .667 / art.height, (width - 2 * side) / size.x,
      (height - top - bottom) / size.y);
    artHeight = pixelsPerMetre * art.height;
    centerX = THREE.MathUtils.clamp(centerX, side - silhouette.min.x * pixelsPerMetre,
      width - side - silhouette.max.x * pixelsPerMetre);
    centerY = THREE.MathUtils.clamp((height + top - bottom) / 2, top + silhouette.max.y * pixelsPerMetre,
      height - bottom + silhouette.min.y * pixelsPerMetre);
  }
  shot.fov = radToDeg(2 * Math.atan(art.height * height / (2 * distance * artHeight)));
  shot.shiftX = .5 - centerX / width;
  shot.shiftY = .5 - centerY / height;
}

export function createDirectorRig(world, tablet) {
  const camera = world.getCamera('entry', 16 / 9);
  const art = artPlane(tablet);
  const device = deviceVertices(world, art);
  const shots = {};
  const looking = new THREE.PerspectiveCamera();
  let width, height, path;

  function resize(w, h) {
    width = w;
    height = h;
    const aspect = width / height;
    const portrait = 1 - smoothstep(aspect, .60, 1.15);
    const handset = 1 - smoothstep(aspect, .54, .85);
    for (const id of ['entry', 'mid', 'desk', 'tablet']) {
      const shot = shots[id] = world.getCamera(id, aspect);
      shot.shiftX = shot.shiftY = 0;
      if (id === 'entry') {
        const cinematicLandscape = smoothstep(aspect, 1.15, 1.45);
        const original = shot.quaternion.clone();
        shot.lookAt(blenderPoint([-.31, 1.30, 1.23]));
        shot.quaternion.slerp(original, 1 - cinematicLandscape);
        shot.fov *= lerp(1, .94, cinematicLandscape);
      }
      if (id === 'tablet') {
        frameTablet(shot, art, device, width, height);
        continue;
      }
      if (id === 'desk') {
        // Bring the right-hand contact card into the landscape crop while
        // keeping the exact seated eye and authored direction of view.
        shot.fov = verticalFov(90, aspect);
        shot.shiftX = .095 * smoothstep(aspect, 1.04, 1.36) - .07 * portrait;
      } else if (portrait) {
        const target = id === 'entry' ? [-.445, 1.3, 1.015] : [-.19, 1.14, 1.01];
        const authored = shot.quaternion.clone();
        shot.lookAt(blenderPoint(target));
        shot.quaternion.slerp(authored, 1 - portrait);
      }
      shot.fov = Math.min(id === 'entry' ? 70 : 73, shot.fov);
      if (handset) {
        // Vertical composition is authored independently of the desktop
        // crop. A modest horizontal field of view (about 56° at 390×844
        // seated) keeps perspective natural; the farther eye fits both
        // instruments without moving any objects or touching the drawing lens.
        const position = id === 'desk' ? [.115, -.100, 1.45]
          : id === 'mid' ? [-.115, -.217, 1.46] : null;
        const aim = id === 'entry' ? [.17, 1.30, 1.115]
          : id === 'mid' ? [.02, 1.25, 1.04] : [.025, 1.30, 1.080];
        const authored = shot.quaternion.clone();
        if (position) shot.position.lerp(blenderPoint(position), handset);
        shot.lookAt(blenderPoint(aim));
        shot.quaternion.slerp(authored, 1 - handset);
        shot.fov = lerp(shot.fov, id === 'entry' ? 69 : id === 'mid' ? 79 : 90, handset);
        shot.shiftX = lerp(shot.shiftX, 0, handset);
        shot.shiftY = id === 'entry' ? .050 * handset : id === 'desk' ? -.056 * handset : 0;
      }
    }
    path = portalPath(shots.entry.position, shots.mid.position, shots.desk.position, handset);
  }

  function compose(from, to, t) {
    camera.position.lerpVectors(from.position, to.position, t);
    camera.quaternion.slerpQuaternions(from.quaternion, to.quaternion, t);
    camera.fov = lerp(from.fov, to.fov, t);
    camera.setViewOffset(width, height, width * lerp(from.shiftX, to.shiftX, t),
      height * lerp(from.shiftY, to.shiftY, t), width, height);
  }

  function show(view, gaze, next = null, progress = 0) {
    const t = smoothstep(progress, 0, 1);
    if (view === 'entry' && next === 'desk') {
      if (t <= path.mid) compose(shots.entry, shots.mid, smoothstep(t, 0, path.mid));
      else compose(shots.mid, shots.desk, smoothstep(t, path.mid, 1));
      path.sample(t, camera.position);
    } else if (view === 'desk' && next === 'entry') {
      // Exact reverse of the entry→desk portal: same path, FOV and shift blends.
      const reverseT = 1 - t;
      let deskShot = shots.desk;
      if (gaze.yaw || gaze.pitch) {
        const amount = 1 - t;
        looking.copy(shots.desk, false);
        looking.shiftX = shots.desk.shiftX;
        looking.shiftY = shots.desk.shiftY;
        looking.rotateOnWorldAxis(up, -gaze.yaw * amount);
        looking.rotateX(gaze.pitch * amount);
        deskShot = looking;
      }
      if (reverseT <= path.mid) compose(shots.entry, shots.mid, smoothstep(reverseT, 0, path.mid));
      else compose(shots.mid, deskShot, smoothstep(reverseT, path.mid, 1));
      path.sample(reverseT, camera.position);
    } else {
      let start = shots[view];
      if (view === 'desk' && (gaze.yaw || gaze.pitch)) {
        looking.copy(start, false);
        looking.shiftX = start.shiftX;
        looking.shiftY = start.shiftY;
        looking.rotateOnWorldAxis(up, -gaze.yaw);
        looking.rotateX(gaze.pitch);
        start = looking;
      }
      compose(start, next ? shots[next] : start, t);
    }
    camera.updateMatrixWorld();
  }

  return { camera, resize, show, artCorner: art.corner };
}
