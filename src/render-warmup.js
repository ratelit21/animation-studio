import * as THREE from 'three';

// Optional first-entry preparation only. Never renders or signals readiness.
// A slice bounds work BETWEEN driver calls; an individual upload/compile cannot
// be preempted. The deadline is a bailout, not a minimum loading duration.
const SLICE_MS = 6;
const MAX_PREPARATION_MS = 1000;
const yieldTask = () => new Promise(resolve => setTimeout(resolve, 0));

export async function prepareFirstRender(renderer, scene, camera) {
  const canvas = renderer.domElement;
  const gl = renderer.getContext();
  let stopped = false, watchdog;
  let stopWaiting;
  const interrupted = new Promise(resolve => { stopWaiting = resolve; });
  const stop = () => { stopped = true; stopWaiting(); };
  const lost = event => { event.preventDefault(); stop(); };
  const expired = () => stopped || gl.isContextLost();
  canvas.addEventListener('webglcontextlost', lost);
  watchdog = setTimeout(stop, MAX_PREPARATION_MS);

  try {
    if (expired()) return;
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      camera.coordinateSystem, camera.reversedDepth,
    );
    const entries = [];
    scene.traverseVisible(object => {
      if (!(object.isMesh || object.isLine || object.isPoints || object.isSprite) ||
          !object.layers.test(camera.layers)) return;
      if (object.frustumCulled && !(object.isSprite
        ? frustum.intersectsSprite(object) : frustum.intersectsObject(object))) return;
      const materials = Array.isArray(object.material)
        ? object.geometry.groups.map(group => object.material[group.materialIndex])
        : [object.material];
      const visible = [...new Set(materials.filter(material => material?.visible))];
      if (visible.length) entries.push({ object, materials: visible });
    });

    const canCompile = typeof renderer.compileAsync === 'function' &&
      renderer.extensions.has('KHR_parallel_shader_compile');
    const textures = new Set();
    const pending = [];
    let sliceStart = performance.now();
    for (const { object, materials } of entries) {
      if (expired()) break;
      for (const material of materials) {
        for (const [slot, value] of Object.entries(material)) {
          // Environment conversion belongs to Three's PMREM path. Do not upload
          // a second, raw probe, render targets, or hidden later-view textures.
          // Hook-private samplers (LCD canvases) stay on the normal draw path.
          if (slot !== 'envMap' && value?.isTexture && !value.isRenderTargetTexture &&
              value.image && value.version > 0) textures.add(value);
        }
      }
      if (canCompile) {
        // compileAsync traverses hidden children in r187. A shallow object copy
        // retains geometry/features and ORIGINAL materials, without reparenting
        // or changing the authored scene. The target supplies real lights/env.
        const candidate = object.clone(false);
        candidate.material = Array.isArray(object.material) ? materials : materials[0];
        const sides = materials.map(material => material.side);
        try {
          pending.push(renderer.compileAsync(candidate, camera, scene));
        } finally {
          // r187 temporarily changes double-sided materials during compile.
          // Restore that setting even if a custom shader hook throws midway.
          materials.forEach((material, i) => { material.side = sides[i]; });
        }
        // Attach rejection handling immediately, including when a later item fails.
        pending.at(-1).catch(stop);
      }
      if (performance.now() - sliceStart >= SLICE_MS) {
        await yieldTask();
        sliceStart = performance.now();
      }
    }

    // Native compilation is already in flight while real texture uploads run.
    // Deduplicate shared atlases, retaining every original sampler/UV/color setting.
    for (const texture of textures) {
      if (expired()) break;
      if (typeof renderer.initTexture === 'function') renderer.initTexture(texture);
      if (performance.now() - sliceStart >= SLICE_MS) {
        await yieldTask();
        sliceStart = performance.now();
      }
    }
    if (!expired() && pending.length) {
      // Public compileAsync has no cancellation API; bound OUR wait only.
      await Promise.race([Promise.all(pending), interrupted]);
    }
  } catch {
    // Nonessential preparation failure: let the unchanged render path try.
  } finally {
    clearTimeout(watchdog);
    canvas.removeEventListener('webglcontextlost', lost);
  }
}
