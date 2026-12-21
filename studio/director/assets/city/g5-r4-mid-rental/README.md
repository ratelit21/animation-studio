# G5 authored central rental module

This is the accepted camera-facing central rental module from the G5 review: **`module-located.glb`**. Do not select any of the earlier evidence variants. It replaces only the active exported `CITY_03_mid_rentals_G5 …` group in R4 after the already approved lamp and AB3 stages. The new city meshes retain `CITY_` for the runtime city reflection. The far Walkerssk photo, original BIN prefix, rig, room, lightmaps, models outside this group and variant lighting are not replaced.

From the project checkout, passing actual staging directories:

```sh
python3 studio/director/assets/city/g5-r4-mid-rental/merge.py R4_STAGE/studio.glb NEW_STAGE/studio.glb
python3 studio/director/assets/city/g5-r4-mid-rental/merge.py R4_STAGE/studio-compact.glb NEW_STAGE/studio-compact.glb
```

This recipe uses the Python 3 standard library and the adjacent accepted GLB. The output path must be fresh. It removes the former target group from the active scene (not from the original immutable buffer), installs the accepted meshes and reports hashes. It never writes to the input.

Editable assembly: `author.py` reproduces the 33 real Blender meshes, layered façade, balcony, glazing, recessed rooms, pictured working furniture and service hardware. Their PBR source is the [Poly Haven Concrete Tile Facade material (CC0)](https://polyhaven.com/a/concrete_tile_facade), existing author-made ceramic and room gradients from the parent directory, plus authored glass reflection maps. No other external image, figure, photo or imported model is added. `textures.py` documents the local Pillow preauthoring if derivatives need to be rebuilt; the approved maps are already included. To reproduce an editable variant without overriding the reviewed asset:

```sh
blender -b --factory-startup --python-exit-code 1 \
  --python studio/director/assets/city/g5-r4-mid-rental/author.py -- /tmp/central-new-module.glb
```

Re-render and re-review desktop and mobile if the authority model or camera changes. The accepted binary is the release reference; a fresh Blender export is not silently selected.
