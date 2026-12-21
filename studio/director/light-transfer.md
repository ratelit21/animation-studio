# Blender → Three diffuse transfer, G2/G3

This is a neutral fixture, **not an export or approval of the authored room**. Run the real bake only after G2. Save the accepted native .blend first (including textures/cameras), then call from an Object Mode Blender script with the accepted scene already open. Use a fresh output directory each run; the function refuses to overwrite a bake. `lightmap-manifest.json` is written only once all atlases completed. No GLB, .blend or artist materials are saved/replaced by the helper.

```python
import sys
sys.path.insert(0, str(PROJECT / "studio/director"))
from light_transfer import bake_director_lightmaps

manifest = bake_director_lightmaps(
    FRESH_OUTPUT,
    [
        {"id": "desk", "size": 1024, "collections": ["StaticBakeDesk"]},
        {"id": "room", "size": 1024, "collections": ["StaticBakeRoom"]},
    ],
    samples=48, margin=12, uv_layer="Lightmap",
    tone_mapping_exposure=1.0,  # replace with the measured G3 display exposure
)
# Caller separately exports the accepted scene (with UVs and authored materials).
```

Receivers: mesh object names must be stable and unique, exactly two UV layers in Blender data order: original UV0 (render-active) and shared `Lightmap` UV1. Packing per atlas is on the author/exporter: unique islands across *all* assigned meshes, gap at least 2 × margin plus mip safety, edge padding at least margin. Hidden/excluded receivers, missing original materials, and duplicate assignment are errors. Bake-visible occluders, emitters and indirect bounce geometry may be outside the receiver collections. This helper checks UV layer order and bounds, not island overlap, padding or topology-changing modifiers. Confirm the final G2 evaluated mesh produces valid UV1; do not generate or repack charts per object or at runtime.

The helper makes temporary copies of each node-based material and binds a single unconnected active Image Texture per atlas. It restores slot ownership, materials, render settings and selection even on failure. All receiver objects of an atlas bake into the same scene-linear **half-float RGB EXR**; `DIFFUSE / DIRECT + INDIRECT` omits receiver albedo. Cycles uses the approved scene's real lights and bounce reflectance. The original source .blend is never touched by this transfer. Metallic, transmissive or dynamic surfaces may require another lighting strategy: they do not get meaningful diffuse irradiance from a fully metallic bake material. Keep glass, tablet displays and moving assets out of the receivers where appropriate.

## Browser bridge

Use a real `EXRLoader` result, scene-linear texture, explicitly attach to UV1 and use the exact manifest orientation. **For Blender 4.5.16 save_render EXR + Blender glTF UVs + Three r187 EXRLoader the tested value is flipY=true**, not its false default. Blender glTF exporter inverts V, EXRLoader already reverses EXR rows. The wrong orientation visibly reverses the baked gradient across the actual test tiles.

```js
const atlas = await new EXRLoader().loadAsync(exrURL);
atlas.colorSpace = THREE.LinearSRGBColorSpace;
atlas.channel = manifest.channel;               // 1 → geometry.attributes.uv1
atlas.flipY = manifest.flipY;                   // true for this export/loader pair
atlas.needsUpdate = true;
mesh.material.lightMap = atlas;
mesh.material.lightMapIntensity = manifest.lightMapIntensity; // π
mesh.material.needsUpdate = true;
```

Keep PBR base/metalness/normal/roughness on original GLB material and original UV0. If the same material is used by differing atlas assignments (including no atlas), clone that existing material per assignment, not a generic replacement. Bind by original GLB names (e.g. exporter-stable ASCII names, or parser JSON node name via node associations, not a guessed sanitized label). For multi-primitive objects, apply to all its own standard/physical primitives, not nested independent objects. A missing atlas, missing `TEXCOORD_1`, or unexpected discarded original PBR maps is an asset validation failure, not silent fallback.

Keep π as the physical bridge, independent of display exposure. Cycles outputs white-albedo diffuse outgoing radiance; Three accumulates irradiance, then multiplies by baseColor/π. Apply measured `manifest.toneMappingExposure` separately. No bake exposure or arbitrary multiplier. Use the same lighting transform on reference/browser or compare linear values; Blender AgX is not Three ACES. At full diffuse bake, exclude duplicated direct/diffuse or environment irradiance on static receivers. Reflection probes and lights for unbaked meshes need a separate specular/dynamic path; ordinary Three light layers do not independently isolate object shading in WebGL. Don't double AO / cavity already baked. EXR compression is transport size only: each 1024² RGBA16F tex is ~8 MiB GPU before mipmaps; budget based on measured mobile usage.

## Smoke reproduction

From repository root, pointing at the installed Blender 4.5.16 and existing Playwright Chromium, with the local Three dependency already available:

```sh
d=.project/evidence/transfer-smoke
"$BLENDER" --background --factory-startup --threads 4 --python-exit-code 1 \
  --python "$d/fixture.py" -- "$d/recheck"
python3 -m http.server 4197 --bind 127.0.0.1
# in a second terminal:
FIXTURE_URL='http://127.0.0.1:4197/.project/evidence/transfer-smoke/smoke.html?assets=./recheck/' \
  PLAYWRIGHT_MODULE=/absolute/path/to/playwright CHROME_EXECUTABLE=/absolute/path/to/chromium \
  node "$d/run.cjs"
```

The two tiles share one material and one atlas, with an asymmetric light on Y and a UV0 grayscale PNG. `fixture.py` saves authored.blend before postprocessing, asserts originals and UV0 still exist after the bake, exports real Blender GLB, and renders scene-linear Cycles beauty. In Chromium, the fixture samples corresponding pixels from the decoded beauty and a linear WebGL render target, then deliberately exercises wrong channel, vertical orientation and gain. This is a pipeline transfer test, not art review, final bake performance, glass/metal calibration or mobile validation.

Verified `verified/`, Blender 4.5.16 CPU (4 threads) + Chromium WebGL2 + r187: 128² atlas, 64 samples, two meshes: 0.139 s. Mean absolute error across eight linear red-channel samples: 0.001013 (correct), 0.144666 (UV0 instead of UV1), 0.175271 (flipY=false), 0.144679 (unit gain). EXR peak 1.86914, measurements below 1.0; use a float WebGL target if calibrating HDR pixels above 1.0. Details in `browser.json` + `blender.log`.

Empirical browser orientation overrides the earlier pipeline note.
