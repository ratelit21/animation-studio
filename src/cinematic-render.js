import * as THREE from 'three';

// R2 keeps the baked diffuse and AgX. All edits are on existing materials/lights.
export function applyCinematicRender(world) {
  const lamp = world.lights.get('KEY_fluorescent_panel');
  if (lamp) lamp.intensity *= 1.12;
  world.scene.updateMatrixWorld(true);
  const copies = new Set();
  let lcd = null, lcdBase = 1;
  function tune(id, matches, adjust) {
    for (const mesh of world.primitiveOwners.get(id) ?? []) {
      const replace = material => {
        if (!material || !matches(material)) return material;
        const copy = material.clone();
        copy.onBeforeCompile = material.onBeforeCompile;
        copy.customProgramCacheKey = material.customProgramCacheKey;
        adjust(copy);
        copies.add(copy);
        return copy;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(replace) : replace(mesh.material);
    }
  }
  tune('DESK_ply_17', m => m.isMeshStandardMaterial && /Birch|birch/.test(m.name), m => {
    m.roughness *= 0.92;
  });

  // Intersect the reflected view ray with the actual rig light's plane. The
  // footprint is clipped to its real rectangle with a soft edge. It is added
  // to the existing glass shader before normal alpha blending, not to the city.
  const reflection = lamp?.isRectAreaLight && world.scene.environment ? {
    position: new THREE.Vector3().setFromMatrixPosition(lamp.matrixWorld),
    right: new THREE.Vector3().setFromMatrixColumn(lamp.matrixWorld, 0).normalize(),
    up: new THREE.Vector3().setFromMatrixColumn(lamp.matrixWorld, 1).normalize(),
    normal: new THREE.Vector3().setFromMatrixColumn(lamp.matrixWorld, 2).normalize(),
    halfSize: new THREE.Vector2(lamp.width / 2, lamp.height / 2),
  } : null;
  if (reflection) for (const id of ['AR_window_glass_0', 'AR_window_glass_1', 'AR_window_glass_2']) {
    tune(id, m => m.isMeshStandardMaterial && m.transparent, m => {
      m.envMap = world.scene.environment;
      m.envMapIntensity = 0.72;
      const previousCompile = m.onBeforeCompile;
      const previousKey = m.customProgramCacheKey;
      m.onBeforeCompile = function (shader, renderer) {
        previousCompile.call(this, shader, renderer);
        Object.assign(shader.uniforms, {
          atelierLampPosition: { value: reflection.position },
          atelierLampRight: { value: reflection.right },
          atelierLampUp: { value: reflection.up },
          atelierLampNormal: { value: reflection.normal },
          atelierLampHalfSize: { value: reflection.halfSize },
        });
        shader.vertexShader = 'varying vec3 atelierWorldPosition;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>',
          '#include <worldpos_vertex>\natelierWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = `varying vec3 atelierWorldPosition;
          uniform vec3 atelierLampPosition, atelierLampRight, atelierLampUp, atelierLampNormal;
          uniform vec2 atelierLampHalfSize;
        ` + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          vec3 atelierView = normalize(cameraPosition - atelierWorldPosition);
          vec3 atelierNormal = inverseTransformDirection(normal, viewMatrix);
          vec3 atelierRay = reflect(-atelierView, atelierNormal);
          float atelierDenom = dot(atelierRay, atelierLampNormal);
          float atelierSafeDenom = (atelierDenom < 0.0 ? -1.0 : 1.0) * max(abs(atelierDenom), 0.0001);
          float atelierDistance = dot(atelierLampPosition - atelierWorldPosition, atelierLampNormal) / atelierSafeDenom;
          vec3 atelierOffset = atelierWorldPosition + atelierRay * atelierDistance - atelierLampPosition;
          vec2 atelierLocal = abs(vec2(dot(atelierOffset, atelierLampRight), dot(atelierOffset, atelierLampUp)));
          vec2 atelierEdge = 1.0 - smoothstep(atelierLampHalfSize - vec2(0.035), atelierLampHalfSize + vec2(0.035), atelierLocal);
          float atelierFresnel = 0.35 + 0.65 * pow(1.0 - abs(dot(atelierNormal, atelierView)), 3.0);
          float atelierHighlight = atelierEdge.x * atelierEdge.y * step(0.0, atelierDistance) * smoothstep(0.01, 0.05, abs(atelierDenom));
          outgoingLight += vec3(1.0, 0.62, 0.30) * (1.25 * atelierHighlight * atelierFresnel);
          #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => previousKey.call(m) + '|atelier-window-r2';
    });
  }

  tune('PROP_monitor_workprint_panel', m => m.isMeshStandardMaterial && m.name.includes('calibrated Cut 07 workstation LCD'), m => {
    lcd = m;
    lcdBase = m.emissiveIntensity;
  });
  let used = false, started = null, lastStep = -Infinity;
  function update(time, eligible, approach) {
    if (!lcd) return false;
    if (!eligible) {
      if (started === null) return false;
      started = null;
      const changed = lcd.emissiveIntensity !== lcdBase;
      lcd.emissiveIntensity = lcdBase;
      return changed;
    }
    if (!used && approach) { used = true; started = time; }
    if (started === null) return false;
    const progress = (time - started) / 900;
    if (progress >= 1) {
      started = null;
      lcd.emissiveIntensity = lcdBase;
      return true;
    }
    if (time - lastStep < 75) return false;
    lastStep = time;
    lcd.emissiveIntensity = lcdBase * (1 + 0.035 * Math.sin(Math.PI * progress) ** 2);
    return true;
  }
  const dispose = world.dispose;
  world.dispose = () => { for (const m of copies) m.dispose(); dispose(); };
  return { update };
}
