# G6 near facade (isolated candidate D)

Affected group only: `CITY_01_near_tiled_left_G5 ...` (29 active roots).
Original world buffers, medium R5, far projection, lights/rig, baked room EXR and source assets are not modified. Merged object count, byte sizes and SHA verified in each `cycles-d/*.manifest.json`. No closed mesh imported and there is no publication. We remove only exact matching active old scene roots; the original binary prefix and every original definition remain byte-identical where appropriate.

Evidence: ../../../../../.project/evidence/g6/city/{comparison-1440-city.jpg,comparison-390-city.jpg,near-window-g5-c-d.png,D-comparison.json}. The underlying six pairs are `review-base-*` vs `cycles-d-*`: both use the same working 4201 camera/UI, same actual user entry action. A test-only delay-injected freeze at 53.6% stabilizes the actual crossing interpolation for exact before-after; the site files are never changed by the probe. Raw ray hits and normalized screen coordinates are in the adjacent JSON; initial sparse grid began at x=.12, so at 390 the nearest group appeared missing at entry until full pixel comparison located it in x 0..41. Current new camera sees this on the narrow far-left sliver only. Native Cycles images reproduce module alone, not integrated scene/camera cropping parity.

B = cast facade and real balcony/window depth, without full bounce at first. Raw A = tiled rental, B = cast rental: both rejected visually in browser because they flattened the lived-in apertures. B with Cycles diffuse transfer adds GI and actual balcony occlusion but the body went dark. C has another real diffuse bake with more fill, physical trims/expansion joints, pendant, plant, curtains and wall panel. D keeps exactly C geometry and the warm room, corrects only the cold-side baked facade fill/tint (not world exposure, photograph, Bloom, or studio's lighting). In matched desktop entry D leaves pixels outside x=325–628/y=115–386 identical. Body median goes from 51 to 73, center 63/right 75, inside remains 130 (Rec.709-weighted RGB display sample, not linear energy). D retains true separation in motion; the plaster detail is subtle, not a scan of a full apartment, and the pendant is partially hidden by the lamp in some sightlines. Full exterior photogrammetry is not demonstrated nor claimed.

## Asset sources and rights

- [Poly Haven Plastered Wall 02](https://polyhaven.com/a/plastered_wall_02), CC0 photo-PBR albedo/GL normal/roughness; locally graded for the night scene. Original byte counts and MD5 checked against [publisher API](https://api.polyhaven.com/files/plastered_wall_02) via `fetch.py`.
- [Poly Haven Exterior Aircon Unit, Monsta3D](https://polyhaven.com/a/exterior_aircon_unit), CC0 (verified original glTF and textures through [publisher API](https://api.polyhaven.com/files/exterior_aircon_unit)); clean unit only. The original source glTF includes a rusty version, which was deliberately left out; downloaded maps were locally resized to 512 before import. Aircon is modeled/texture-source third party, not independently claimed as photogrammetry.
- A-only rejected test: [Poly Haven Rectangular Facade Tiles 02](https://polyhaven.com/a/rectangular_facade_tiles_02), CC0; not present in D.
- Existing far background: [Walkerssk, Tokyo/Minato skyline](https://commons.wikimedia.org/wiki/File:Illuminated_buildings_and_Tokyo_Tower_at_night_-_Cityscape_in_Minato-ku,_Tokyo_(2017-03_by_Walkerssk_@Pixabay_2138168).jpg), CC0, retained untouched. Not licensed here on behalf of unrelated assets.
- References only: rear balcony depth for privacy/floor structure [Lyra, Araki Architecture](https://www.t-araki.co.jp/works/lyra/), translucent rail and angle-dependent privacy [Ikebukuro Rental, Studio YY](https://studioyy.co.jp/projects/ikebukuro-apartment.html), local diffuse transfer [Basement Digital HQ](https://basement.studio/post/new-digital-hq-pt-1). No imagery or geometry from these three ships. [PLATEAU](https://www.mlit.go.jp/plateau/learning/tpc01-2/) LOD2 roof/city massing doesn't supply physical window frames and apertures; not selected for this close three-camera shot. Kristian Stevens' CC BY apartment photo is reference only, projection rejected without matching depth and day/night lighting. None of the candidate modules use a front facade billboard. Exterior depth is real mesh; glass approximation is physical sashes and blended PBR, does not trace through to accurate reflected objects.

## Reproduce entirely offline

Both physical authoring (`facade-C.blend`) and final atlas (`facade-D-Cycles.blend`) are packed, with no external texture dependencies. Start directly at light_bake to rebuild from the editable physical source offline. Only reconstructing that source from Python needs original checksum-verified local inputs: `python3 fetch.py` fetches CC0 source inputs and creates the 512px condenser texture set. From this folder:
```sh
Blender -b --python author.py -- C
Blender -b facade-C.blend --python light_bake.py -- C
python3 local_grade.py
Blender -b facade-C-Cycles.blend --python grade-export.py
python3 compact.py facade-D-Cycles.glb facade-D-Cycles-compact.glb
python3 merge.py facade-D-Cycles.glb INPUT_STUDIO_GLBFRESH OUTPUT_STUDIO_GLBFRESH
python3 merge.py facade-D-Cycles-compact.glb INPUT_COMPACT_GLBFRESH OUTPUT_COMPACT_GLBFRESH
```
`merge.py` requires the original active G5 group; it errors on reapplying. Desktop D module: 1,900,536 bytes; compact D module: 1,449,856 bytes. Compact replaces only the new 2048px texture with 1024px; all geometry, alpha and scan textures unchanged. Specs: Blender 4.5.16 LTS, Pillow for grade/compact, regular glTF GLB, no custom runtime patch. Exact camera before/after and desktop/handset emulation tested in Chromium on Mac. Physical phone, Safari, sustained FPS under integration and combined QA still need final production verification.
