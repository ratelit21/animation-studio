"""Bake accepted Blender scene's *existing* UV1 charts to linear diffuse EXR.
Caller saves accepted .blend first; this function never saves or exports a .blend.
"""
from pathlib import Path
from time import perf_counter
import json
import re
import bpy

LIGHTMAP_UV = "Lightmap"
# Verified by the transfer smoke fixture: Cycles diffuse bake stores Lambertian
# outgoing radiance for white albedo; Three's lightMap expects irradiance.
LIGHTMAP_INTENSITY = 3.141592653589793


def bake_director_lightmaps(output_dir, atlases, *, samples=48, margin=12, uv_layer=LIGHTMAP_UV,
                            tone_mapping_exposure=1.0):
    """atlases: [{id, size, collections: [Blender collection names]}].
    Receivers need unique UV charts per atlas; layer 0 remains PBR, layer 1 is uv_layer.
    Unlisted scene objects are unchanged and can still block/bounce light.
    """
    context = bpy.context
    scene, layer = context.scene, context.view_layer
    if context.mode != 'OBJECT' or not atlases:
        raise ValueError('Object mode and a nonempty atlas manifest are required')
    if not (samples >= 1 and margin >= 0 and tone_mapping_exposure > 0):
        raise ValueError('Invalid samples, margin or runtime exposure')
    output = Path(output_dir).resolve()
    plans, seen_objects, seen_ids = [], set(), set()
    for definition in atlases:
        key, size = definition['id'], definition['size']
        if not re.fullmatch(r'[a-z0-9_-]+', key) or key in seen_ids:
            raise ValueError(f'Invalid/duplicate atlas {key!r}')
        seen_ids.add(key)
        if not isinstance(size, int) or size < max(16, 4 * margin) or size > 4096:
            raise ValueError(f'Invalid atlas size {size!r}')
        receivers = {}
        for collection in definition['collections']:
            for ob in bpy.data.collections[collection].all_objects:
                if ob.type == 'MESH':
                    receivers[ob.name] = ob
        if not receivers:
            raise ValueError(f'No receivers of atlas {key}')
        for name, ob in receivers.items():
            maps = ob.data.uv_layers
            exports = [m.material for m in ob.material_slots]
            if name in seen_objects or name not in layer.objects or not ob.visible_get() or ob.hide_render:
                raise ValueError(f'{name}: receiver repeated, excluded or invisible')
            if not ob.data.polygons or len(maps) != 2 or maps[1].name != uv_layer or not maps[0].active_render:
                raise ValueError(f'{name}: expected exactly PBR render UV0 and {uv_layer} as UV1')
            if not exports or any(not m or not m.use_nodes for m in exports):
                raise ValueError(f'{name}: all slots must have node-based materials')
            if any(not (0 <= loop.uv.x <= 1 and 0 <= loop.uv.y <= 1) for loop in maps[1].data):
                raise ValueError(f'{name}: UV1 outside 0..1')
            seen_objects.add(name)
        plans.append((key, size, receivers))
    # Authoring must validate actual chart overlap and padding in Blender; this
    # helper checks structure, not the global UV packing for the approved asset set.
    output.mkdir(parents=True, exist_ok=True)
    collisions = [p for p in (output/'lightmap-manifest.json', *(output/f'{key}.exr' for key, *_ in plans)) if p.exists()]
    if collisions:
        raise FileExistsError(f'Refusing to overwrite previous bake: {collisions}')
    prior_selection = tuple(context.selected_objects)
    prior_active = layer.objects.active
    prior_render = (scene.render.engine, scene.cycles.samples)
    image_opts = scene.render.image_settings
    prior_format = (image_opts.file_format, image_opts.color_mode, image_opts.color_depth)
    result = {"schema": 1, "encoding": "linear-srgb-openexr", "channel": 1, "flipY": True,
              "lightMapIntensity": LIGHTMAP_INTENSITY, "toneMappingExposure": tone_mapping_exposure,
              "bakePass": ["DIFFUSE", "DIRECT", "INDIRECT"], "bakeSamples": samples, "bakeMargin": margin,
              "atlases": []}
    try:
        scene.render.engine = 'CYCLES'
        scene.cycles.samples = samples
        image_opts.file_format = 'OPEN_EXR'
        image_opts.color_mode = 'RGB'
        image_opts.color_depth = '16'
        for key, size, receivers in plans:
            tick = perf_counter()
            filename = f'{key}.exr'
            image = bpy.data.images.new(f'LightTransfer_{key}', width=size, height=size,
                                        alpha=False, float_buffer=True, is_data=False)
            image.generated_color = (0, 0, 0, 1)
            materials, old_slots = {}, []
            try:
                for ob in tuple(context.selected_objects):
                    ob.select_set(False)
                for ob in receivers.values():
                    ob.select_set(True)
                    for slot in ob.material_slots:
                        original = slot.material
                        if original not in materials:
                            temp = original.copy()
                            materials[original] = temp
                            nodes = temp.node_tree.nodes
                            target = nodes.new('ShaderNodeTexImage')
                            target.image = image
                            nodes.active = target
                        # Use OBJECT-linked temporary slots to avoid changing
                        # shared mesh datablocks and other (non-receiver) objects.
                        old_slots.append((slot, slot.link, original))
                        slot.link = 'OBJECT'
                        slot.material = materials[original]
                layer.objects.active = next(iter(receivers.values()))
                flags = bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT','INDIRECT'},
                    target='IMAGE_TEXTURES', save_mode='INTERNAL', margin=margin, margin_type='EXTEND',
                    uv_layer=uv_layer, use_clear=False, use_selected_to_active=False)
                if flags != {'FINISHED'}:
                    raise RuntimeError(f'{key}: bake returned {flags}')
                image.save_render(filepath=str(output/filename), scene=scene)
            finally:
                for slot, link, original in reversed(old_slots):
                    slot.material = original
                    slot.link = link
                for mat in materials.values():
                    bpy.data.materials.remove(mat)
                bpy.data.images.remove(image)
            result['atlases'].append({"id": key, "file": filename, "size": size,
                "objects": sorted(receivers), "seconds": round(perf_counter()-tick, 3)})
        (output/'lightmap-manifest.json').write_text(json.dumps(result, indent=2)+'\n')
        return result
    finally:
        for ob in tuple(context.selected_objects):
            ob.select_set(False)
        for ob in prior_selection:
            ob.select_set(True)
        layer.objects.active = prior_active
        scene.render.engine, scene.cycles.samples = prior_render
        image_opts.file_format, image_opts.color_mode, image_opts.color_depth = prior_format
