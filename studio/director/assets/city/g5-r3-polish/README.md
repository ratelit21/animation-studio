# G5 / AB3 — accepted Tokyo window polish

**Apply to both profiles after the lamp-adjustment stage.** Start from the chosen R3-export GLBs that already carry the separate lamp adjustment. Use fresh output filenames; this tool rejects an in-place replacement or an existing output.

From the project checkout, passing the actual staging directories:

```sh
python3 studio/director/assets/city/g5-r3-polish/apply.py LAMP_STAGE/studio.glb REVIEW_STAGE/studio.glb
python3 studio/director/assets/city/g5-r3-polish/apply.py LAMP_STAGE/studio-compact.glb REVIEW_STAGE/studio-compact.glb
```

The Python 3 standard library is sufficient. The output report records before/after SHA-256, selective changes and byte length. It asserts the entire incoming binary data prefix, all old texture references, the geometry, rig/cameras, lighting and all materials/images outside the approved city allowlist remain untouched. Only the five listed image references and the right façade's own roughness/normal intensity are changed. Runtime GLBs and the Blender master are not modified by the recipe itself.

- `facade-PBR3.jpg` and `facade-orm3.png`: final calibrated façade albedo and packed roughness from the authored G5 mineral layer over [Concrete Tile Facade by Poly Haven (CC0)](https://polyhaven.com/a/concrete_tile_facade). Dark-grade input and original maps are one directory up. The accepted albedo mixes 31% of the trial mineral layer; the roughness map mixes 59% of its varied layer with the neutral roughness.
- `sash-PBR-{0,1,2}.jpg`: authored gradients for real divided window meshes; no external image is used.
- `photo-airlight.jpg`: edited solely from the existing CC0 [Walkerssk Tokyo photo](https://commons.wikimedia.org/wiki/File:Illuminated_buildings_and_Tokyo_Tower_at_night_-_Cityscape_in_Minato-ku,_Tokyo_(2017-03_by_Walkerssk_@Pixabay_2138168).jpg). Local right-horizon airlight and gentle attenuation of fine contrast; near/middle city remain physical geometry.
- Original R3 `studio.glb` and `studio-compact.glb` both passed the separate packing check. The selected cropped real Chromium screenshots and earlier visual controls are under `.project/evidence/g5/city/browser-r3-ab`. Only the AB3 recipe and its six input images are production dependencies; candidate GLBs are not.
