"""Blender 4.5: disposable G2 copy -> evaluated geometry, budget and atlas plans.

This module neither saves the source nor publishes. Run headless in a fresh
process and explicitly guard G2 at the call site. See evidence/export-fixture.
"""
from collections import defaultdict
from pathlib import Path
import json
import math
import re
import shutil

import bpy

from light_transfer import LIGHTMAP_UV, bake_director_lightmaps

KEEP = ('HIT_', 'GFX_', 'CAM_', 'DYNAMIC_')
SEMANTIC = {'PROP_program_printed_face', 'PROP_contacts_printed_face'}
GEOMETRY = {'MESH', 'CURVE', 'FONT', 'SURFACE'}


def open_export_copy(source, copy_path):
    """Make an exclusive on-disk copy and open it. Keep it beside the master so // links resolve."""
    source, copy_path = Path(source).resolve(strict=True), Path(copy_path).resolve()
    if source.parent != copy_path.parent or not copy_path.name.endswith('.blend'):
        raise ValueError('Place a new .blend copy beside its source to preserve relative assets')
    with source.open('rb') as src, copy_path.open('xb') as dst:
        shutil.copyfileobj(src, dst)
    bpy.ops.wm.open_mainfile(filepath=str(copy_path))
    return copy_path


def _select(objects):
    for ob in tuple(bpy.context.selected_objects):
        ob.select_set(False)
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def _shader_nodes(material):
    seen = set()
    def descend(tree):
        if not tree or tree in seen:
            return
        seen.add(tree)
        for node in tree.nodes:
            yield node
            if node.type == 'GROUP':
                yield from descend(node.node_tree)
    return descend(material.node_tree)


def _material_warnings(originals):
    warnings = {}
    for material in originals:
        found = set()
        for node in _shader_nodes(material):
            if (node.type.startswith('TEX_') and node.type not in {'TEX_IMAGE'}) or node.type in {
                    'GROUP','SCRIPT','BSDF_GLASS','BSDF_TRANSPARENT','OBJECT_INFO','TEX_COORD'}:
                found.add(node.type)
        if found:
            warnings[material.name] = sorted(found)
    return warnings


def _snapshot(ob):
    return (ob.name, ob.parent, ob.matrix_parent_inverse.copy(), ob.matrix_basis.copy(), ob.matrix_world.copy())


def _triangles(ob):
    mesh = ob.data
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


def _small_static(ob, section, atlas, max_triangles, preserve_materials):
    if (not section or (ob.name.startswith(KEEP) or ob.name in SEMANTIC) or ob.parent or ob.children or ob.constraints or
        ob.animation_data or ob.matrix_world.to_3x3().determinant() <= 0 or
        any(key not in {'atelier_section', 'atelier_no_lightmap'} for key in ob.keys()) or
        len(ob.data.materials) != 1 or ob.data.materials[0] in preserve_materials or _triangles(ob) > max_triangles):
        return None
    return (section, atlas, ob.data.materials[0].name, tuple(uv.name for uv in ob.data.uv_layers))


def _project_and_pack(objects, size, margin, mip_safety):
    """One temporary world-space mesh: projection density accounts for object scale.
    Face order maps packed loops back to the untouched receiver vertex topology.
    """
    coords, faces = [], []
    for ob in objects:
        mesh = ob.data
        start = len(coords)
        coords.extend(ob.matrix_world @ v.co for v in mesh.vertices)
        faces.extend(tuple(start + i for i in p.vertices) for p in mesh.polygons)
    carrier = bpy.data.meshes.new('__atelier_pack')
    carrier.from_pydata(coords, [], faces)
    carrier.update()
    if any(p.area <= 1e-14 for p in carrier.polygons):
        bpy.data.meshes.remove(carrier)
        raise ValueError('Degenerate receiver polygon; fix topology or exclude it from the bake')
    helper = bpy.data.objects.new('__atelier_pack', carrier)
    bpy.context.scene.collection.objects.link(helper)
    carrier.uv_layers.new(name=LIGHTMAP_UV)
    # Reserve the UV tile border explicitly. Double bake dilation plus a mip guard
    # is the intended *island-to-island* gap; over-request in pack for conservatism.
    edge = (margin + mip_safety) / size
    span = 1 - 2*edge
    if span <= 0:
        raise ValueError('UV budget unavailable at this atlas resolution')
    required = (2*margin + mip_safety) / size
    try:
        _select([helper])
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        if bpy.ops.uv.smart_project(angle_limit=math.radians(66), area_weight=0,
                                    correct_aspect=False, scale_to_bounds=False) != {'FINISHED'}:
            raise RuntimeError('Smart UV failed')
        bpy.ops.uv.select_all(action='SELECT')
        if bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL',
                                   margin_method='FRACTION', margin=required / span,
                                   shape_method='CONCAVE') != {'FINISHED'}:
            raise RuntimeError('Atlas packing failed')
        bpy.ops.object.mode_set(mode='OBJECT')
        values = [(edge + span*v.uv.x, edge + span*v.uv.y) for v in carrier.uv_layers[LIGHTMAP_UV].data]
        if not values or len(values) != sum(len(ob.data.loops) for ob in objects):
            raise RuntimeError('UV carrier loop correspondence lost')
        actual_edge_px = size * min(min(u,v,1-u,1-v) for u,v in values)
        if actual_edge_px + .01 < margin + mip_safety:
            raise RuntimeError(f'Packed UVs outside padded tile: border {actual_edge_px:.4f}px; '
                               f'requires {margin + mip_safety}px for {len(faces)} receiver polygons')
        cursor = 0
        for ob in objects:
            mesh = ob.data
            original = mesh.uv_layers[0]
            uv = mesh.uv_layers.new(name=LIGHTMAP_UV, do_init=False)
            for i, loop in enumerate(uv.data):
                loop.uv = values[cursor+i]
            cursor += len(uv.data)
            mesh.uv_layers.active_index = 0
            original.active_render = True
    finally:
        if bpy.context.mode == 'EDIT_MESH':
            bpy.ops.object.mode_set(mode='OBJECT')
        bpy.data.objects.remove(helper, do_unlink=True)
        bpy.data.meshes.remove(carrier)


def _cross(a, b, p):
    return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])


def _area(poly):
    if len(poly) < 3:
        return 0
    return sum(_cross(poly[0], poly[i-1], poly[i]) for i in range(2,len(poly)))/2


def _intersection_area(a, b):
    poly = list(a)
    direction = 1 if _area(b) > 0 else -1
    for j in range(3):
        q, r = b[j-1], b[j]
        if not poly:
            return 0
        new = []
        for i,p in enumerate(poly):
            last = poly[i-1]
            d0, d1 = direction*_cross(q,r,last), direction*_cross(q,r,p)
            if (d0 >= 0) != (d1 >= 0):
                t = d0/(d0-d1)
                new.append(tuple(x+(y-x)*t for x,y in zip(last,p)))
            if d1 >= 0:
                new.append(p)
        poly = new
    return abs(_area(poly))


def _point_segment_sq(p,a,b):
    x,y = b[0]-a[0], b[1]-a[1]
    d = x*x+y*y
    t = min(1,max(0,((p[0]-a[0])*x+(p[1]-a[1])*y)/d)) if d else 0
    return (p[0]-a[0]-t*x)**2+(p[1]-a[1]-t*y)**2


def validate_atlas_uv1(objects, size, margin, mip_safety):
    """Triangle clipping + island clearance in texels, not a sampled occupancy map."""
    entries, parents, edges = [], [], {}
    border, coverage = size, 0
    def root(i):
        while parents[i] != i:
            parents[i] = parents[parents[i]]
            i = parents[i]
        return i
    for ob in objects:
        mesh = ob.data
        uv = mesh.uv_layers[LIGHTMAP_UV].data
        mesh.calc_loop_triangles()
        for loop_tri in mesh.loop_triangles:
            t = tuple((uv[i].uv.x*size, uv[i].uv.y*size) for i in loop_tri.loops)
            area = abs(_area(t))
            if area <= 1e-8:
                raise ValueError(f'{ob.name}: degenerate packed UV triangle')
            coverage += area
            border = min(border, *(min(x,y,size-x,size-y) for x,y in t))
            idx = len(entries)
            parents.append(idx)
            xs,ys = zip(*t)
            entries.append((ob.name, t, (min(xs),min(ys),max(xs),max(ys))))
            for j in range(3):
                # Include mesh topology so disconnected UV islands cannot be
                # accidentally joined by equal packed coordinates.
                edge = (ob.name, *sorted(((loop_tri.vertices[j-1],t[j-1]),(loop_tri.vertices[j],t[j]))))
                if edge in edges:
                    parents[root(idx)] = root(edges[edge])
                else:
                    edges[edge] = idx
    if not entries or border < margin + mip_safety - .01:
        raise ValueError(f'Atlas border padding insufficient: {border:.4f}px')
    gapsq = (2*margin + mip_safety - .01)**2
    width = max(16, 2*margin + mip_safety)
    cells = defaultdict(list)
    def bins(bb, expand=0):
        x0,y0,x1,y1=bb
        for x in range(int((x0-expand)//width),int((x1+expand)//width)+1):
            for y in range(int((y0-expand)//width),int((y1+expand)//width)+1):
                yield x,y
    labels = [root(i) for i in range(len(entries))]
    step = math.sqrt(gapsq)
    for i,(name,t,bb) in enumerate(entries):
        x0,y0,x1,y1 = bb
        for j in {j for cell in bins(bb, step) for j in cells.get(cell,())}:
            other,s,(u0,v0,u1,v1) = entries[j]
            dx,dy=max(0,x0-u1,u0-x1),max(0,y0-v1,v0-y1)
            if dx == dy == 0 and _intersection_area(t,s) > 1e-6:
                raise ValueError(f'Packed UV overlap: {name} triangle {i} / {other} triangle {j}')
            if labels[i] != labels[j] and dx*dx+dy*dy < gapsq:
                if (any(_point_segment_sq(p,s[k-1],s[k]) < gapsq for p in t for k in range(3)) or
                    any(_point_segment_sq(p,t[k-1],t[k]) < gapsq for p in s for k in range(3))):
                    raise ValueError(f'Packed UV island clearance below {step:.2f}px: {name} / {other}')
        for cell in bins(bb):
            cells[cell].append(i)
    return {'triangles': len(entries), 'islands': len(set(labels)), 'borderPx': round(border,3),
            'minRequiredIslandGapPx': 2*margin + mip_safety, 'occupiedFraction': round(coverage/size**2,4)}


def prepare_director_export(atlases, *, margin=12, mip_safety=4, max_merge_triangles=384,
                            max_batch_triangles=8000, exclude_names=(), preserve_names=(), receiver_uv0=None):
    """Edit a disposable open .blend in OBJECT mode; return (manifest, bake_atlases).

    atlases = [{id, size, collections, include?: [exact object names], exclude?: [...]}].
    Only explicitly assigned visible geometry receives lightmaps. Objects outside
    atlases stay authored PBR. Lights remain for Cycles, not selected for GLB.
    Preserve moving or semantic nodes via name prefixes, custom props, parenting
    or explicit preserve_names. Duplicately linked objects are evaluated once.
    """
    ctx = bpy.context
    if ctx.mode != 'OBJECT' or not atlases or margin < 0 or mip_safety < 1:
        raise ValueError('Object mode with nonempty atlases and valid padding required')
    layer, scene = ctx.view_layer, ctx.scene
    visible = sorted((o for o in layer.objects if o.visible_get() and not o.hide_render), key=lambda o: o.name)
    if any(o.instance_type != 'NONE' for o in visible):
        raise ValueError('Realize instances in the disposable scene before export (preserve semantics as needed)')
    receiver_uv0 = dict(receiver_uv0 or {})
    excluded = set(exclude_names)
    preserved = set(preserve_names)
    if (excluded | preserved) - {o.name for o in visible}:
        raise ValueError('Unknown or invisible explicit export exclusion/preservation')
    geom = {o for o in visible if o.type in GEOMETRY and o.name not in excluded}
    ancillary = [o for o in visible if ((o.name.startswith(KEEP) or o.name in SEMANTIC) or o.name in preserved)
                 and o.name not in excluded and o.type not in GEOMETRY]
    if any(o.type not in {'EMPTY', 'CAMERA'} for o in ancillary):
        raise ValueError('Reserved non-geometry browser node must be an Empty or Camera')
    membership, definitions = {}, {}
    for a in atlases:
        key, size = a['id'], a['size']
        if (not re.fullmatch('[a-z0-9_-]+', key) or key in definitions or
            not isinstance(size, int) or size not in {128, 256, 512, 1024, 2048} or
            size < 8*(margin+mip_safety)):
            raise ValueError(f'Bad atlas: {a}')
        receivers = set()
        for name in a['collections']:
            col = bpy.data.collections.get(name)
            if col is None:
                raise ValueError(f'Missing atlas input collection: {name}')
            receivers.update(o for o in col.all_objects if o in geom)
        names = {o.name for o in receivers}
        ignored = set(a.get('exclude', ()))
        whitelisted = set(a['include']) if 'include' in a else names
        if (ignored | whitelisted) - names:
            raise ValueError(f'{key}: unknown atlas names {(ignored | whitelisted) - names}')
        if 'include' in a and ignored & whitelisted:
            raise ValueError(f'{key}: same object explicitly included and excluded')
        receivers = {o for o in receivers if not (o.name.startswith(KEEP) or o.name in SEMANTIC)
                     and o.name in whitelisted and o.name not in ignored
                     and not o.get('architecture_glazing') and not o.get('atelier_no_lightmap')}
        if 'include' in a and {o.name for o in receivers} != whitelisted:
            raise ValueError(f'{key}: explicit include conflicts with a protected/no-lightmap node')
        if not receivers or receivers.intersection(membership):
            raise ValueError(f'{key}: empty atlas or duplicate assignment')
        for o in receivers:
            if o.animation_data or o.constraints or o.name in preserved or o.get('atelier_dynamic'):
                raise ValueError(f'{o.name}: exclude moving nodes from the atlas')
            membership[o] = key
        definitions[key] = size

    if set(receiver_uv0) - {o.name for o in membership}:
        raise ValueError('receiver_uv0 contains unknown or non-receiver names')

    # Main selections cannot implicitly export excluded light/hidden parents.
    selected = geom | set(ancillary)
    for ob in list(selected):
        p = ob.parent
        while p is not None:
            if p not in selected and (p not in visible or p.type != 'EMPTY' or p.name in excluded):
                raise ValueError(f'{ob.name}: parent {p.name} is not export-safe')
            selected.add(p)
            p = p.parent
    unsupported = [o.name for o in visible if o.type not in GEOMETRY | {'EMPTY','LIGHT','CAMERA'} and o.name not in excluded]
    if unsupported:
        raise ValueError(f'Unsupported visible object types: {unsupported}')
    # Freeze all source data before swapping anything; modifiers may read other objects.
    deps = ctx.evaluated_depsgraph_get()
    remap, mat_copies, snapshots = {}, {}, {}
    for ob in sorted(geom, key=lambda o: o.name):
        snapshots[ob] = _snapshot(ob)
        if any(m.type == 'NODES' or m.show_render != m.show_viewport or
               (m.type == 'SUBSURF' and m.levels != m.render_levels) for m in ob.modifiers):
            raise ValueError(f'{ob.name}: realize Geometry Nodes/align viewport and render modifier settings first')
        eo = ob.evaluated_get(deps)
        mesh = bpy.data.meshes.new_from_object(eo, preserve_all_data_layers=True, depsgraph=deps)
        if not mesh.polygons:
            raise ValueError(f'{ob.name}: evaluated object has no polygonal geometry')
        original_slots = [slot.material for slot in eo.material_slots]
        if not original_slots or any(mat is None or not mat.use_nodes for mat in original_slots):
            raise ValueError(f'{ob.name}: use explicit material slots backed by node materials')
        if len(original_slots) != len(mesh.materials):
            raise ValueError(f'{ob.name}: evaluated material slot count was not preserved')
        if ob.type == 'MESH' and ob.data.uv_layers and (not mesh.uv_layers or
           mesh.uv_layers[0].name != ob.data.uv_layers[0].name):
            raise ValueError(f'{ob.name}: evaluated UV0 changed identity')
        if len(mesh.uv_layers) > 1 and ob in membership:
            uv0 = receiver_uv0.get(ob.name)
            if not uv0 or uv0 not in mesh.uv_layers:
                raise ValueError(f'{ob.name}: multi-UV receiver needs explicit receiver_uv0; available: {list(mesh.uv_layers.keys())}')
            for mat in original_slots:
                for node in _shader_nodes(mat):
                    if node.type in {'UVMAP', 'NORMAL_MAP', 'TANGENT'} and node.uv_map and node.uv_map != uv0:
                        raise ValueError(f'{ob.name}: material {mat.name} explicitly refers to different UV {node.uv_map}')
            for item in list(mesh.uv_layers.keys()):
                if item != uv0:
                    mesh.uv_layers.remove(mesh.uv_layers[item])
        for idx, original in enumerate(original_slots):
            if original not in mat_copies:
                clone = original.copy()
                clone['atelier_source_material'] = original.name
                mat_copies[original] = clone
            mesh.materials[idx] = mat_copies[original]
        if not mesh.uv_layers:
            if any(node.type in {'TEX_IMAGE','UVMAP','NORMAL_MAP'}
                   for mat in original_slots for node in _shader_nodes(mat)):
                raise ValueError(f'{ob.name}: no authored UV0 on a potentially UV-mapped material')
            if ob in membership:
                mesh.uv_layers.new(name='UVMap', do_init=False)
        if len(mesh.uv_layers) == 1:
            mesh.uv_layers.active_index = 0
            mesh.uv_layers[0].active_render = True
        remap[ob] = mesh

    # Replace curve/text with mesh while maintaining original name, parent basis
    # and direct child transforms. Curve rigs and special parenting are explicit blockers.
    others = [o for o in selected if o.type not in GEOMETRY]
    atlas_names = {o.name: k for o,k in membership.items()}
    material_review = _material_warnings(mat_copies)
    unbatchable_materials = {clone for original,clone in mat_copies.items() if original.name in material_review}
    replacements = {}
    for ob, mesh in remap.items():
        name, _, _, _, _ = snapshots[ob]
        parent, inverse, basis = ob.parent, ob.matrix_parent_inverse.copy(), ob.matrix_basis.copy()
        if ob.type == 'MESH':
            if ob.animation_data or ob.constraints or (ob.data.shape_keys is not None):
                raise ValueError(f'{name}: animated or shape-key mesh needs a separate export path')
            ob.modifiers.clear()
            ob.data = mesh
            for slot in ob.material_slots:
                slot.link = 'DATA'
            target = ob
        else:
            if ob.animation_data or ob.constraints or ob.parent_type != 'OBJECT' or any(c.parent_type != 'OBJECT' for c in ob.children):
                raise ValueError(f'{name}: rigging/non-object parenting cannot be frozen safely')
            target = bpy.data.objects.new('__atelier_evaluated', mesh)
            for col in ob.users_collection:
                col.objects.link(target)
            target.parent = parent
            target.matrix_parent_inverse = inverse
            target.matrix_basis = basis
            for key, value in ob.items():
                target[key] = value
            for child in list(ob.children):
                child_inverse, child_basis = child.matrix_parent_inverse.copy(), child.matrix_basis.copy()
                child.parent = target
                child.matrix_parent_inverse = child_inverse
                child.matrix_basis = child_basis
            bpy.data.objects.remove(ob, do_unlink=True)
            target.name = name
        replacements[name] = target
    ctx.view_layer.update()
    for name, _, _, _, world in snapshots.values():
        actual = replacements[name].matrix_world
        if any(abs(actual[i][j]-world[i][j]) > 1e-5 for i in range(4) for j in range(4)):
            raise RuntimeError(f'{name}: world transform changed during evaluation')
    objects = list(replacements.values())
    original_counts = {'meshObjects': len(objects), 'triangles': sum(_triangles(o) for o in objects),
                       'drawCallsEstimate': sum(len({p.material_index for p in o.data.polygons}) for o in objects)}
    batches = defaultdict(list)
    for ob in objects:
        section = ob.get('atelier_section')
        key = _small_static(ob, section, atlas_names.get(ob.name), max_merge_triangles, unbatchable_materials)
        if key and ob.name not in preserved:
            batches[key].append(ob)
    source_names = {ob.name: [ob.name] for ob in objects}
    for (section, atlas, material, _), group in batches.items():
        chunk, count = [], 0
        def flush(chunk):
            if len(chunk) < 2:
                return
            names = [o.name for o in chunk]
            anchor = chunk[0]
            _select(chunk)
            if bpy.ops.object.join() != {'FINISHED'}:
                raise RuntimeError(f'Cannot merge {names}')
            anchor.name = f'STATIC_{section}_{material}'
            anchor['atelier_batched_count'] = len(names)
            for name in names:
                source_names.pop(name)
                atlas_names.pop(name, None)
            source_names[anchor.name] = names
            if atlas:
                atlas_names[anchor.name] = atlas
        for ob in group:
            triangles = _triangles(ob)
            if count + triangles > max_batch_triangles:
                flush(chunk)
                chunk, count = [], 0
            chunk.append(ob)
            count += triangles
        flush(chunk)

    plans, atlas_manifest = [], []
    for key, size in definitions.items():
        col = bpy.data.collections.new(f'__ATELIER_ATLAS_{key}')
        scene.collection.children.link(col)
        objects = [bpy.data.objects[n] for n, owner in sorted(atlas_names.items()) if owner == key]
        for ob in objects:
            col.objects.link(ob)
        _project_and_pack(objects, size, margin, mip_safety)
        uv_metrics = validate_atlas_uv1(objects, size, margin, mip_safety)
        plans.append({'id': key, 'size': size, 'collections': [col.name]})
        atlas_manifest.append({'id': key, 'size': size, 'objects': [o.name for o in objects],
            'uvValidation': uv_metrics, 'gpuRGBA16FBytes': size*size*8, 'gpuRGBA16FBytesWithMipsEstimate': round(size*size*8*4/3)})
    final = [bpy.data.objects[n] for n in source_names]
    images = {n.image for o in final for m in o.data.materials
              for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image}
    stats = {'meshObjects': len(final), 'triangles': sum(_triangles(o) for o in final),
             'drawCallsEstimate': sum(len({p.material_index for p in o.data.polygons}) for o in final),
             'pbrSourceImages': [{'name': im.name, 'dimensions': list(im.size),
                                  'rgba8MipBytesEstimate': round(math.prod(im.size)*4*4/3)}
                                 for im in sorted(images, key=lambda im: im.name)]}
    if stats['triangles'] != original_counts['triangles']:
        raise RuntimeError('Batching changed the evaluated triangle count')
    export = sorted({o.name for o in final + others})
    manifest = {'schema': 1, 'sourceObjectsByNode': source_names, 'glbSelection': export,
                'atlases': atlas_manifest, 'margin': margin, 'mipSafety': mip_safety,
                'evaluatedBeforeBatching': original_counts, 'prepared': stats,
                'shaderPortabilityReview': material_review}
    return manifest, plans


def write_prepared_bundle(output_dir, manifest, bake_atlases, *, samples=48,
                          tone_mapping_exposure=1, bake=True):
    """Export exactly the prepared selection; output directory must not exist."""
    output = Path(output_dir).resolve()
    output.mkdir(parents=True, exist_ok=False)
    if bake:
        bake_director_lightmaps(output, bake_atlases, samples=samples, margin=manifest['margin'],
                                tone_mapping_exposure=tone_mapping_exposure)
    _select([bpy.data.objects[n] for n in manifest['glbSelection']])
    if bpy.ops.export_scene.gltf(filepath=str(output/'studio.glb'), export_format='GLB', use_selection=True,
                                  export_texcoords=True, export_materials='EXPORT', export_extras=True,
                                  export_cameras=True, export_lights=False, export_animations=False) != {'FINISHED'}:
        raise RuntimeError('glTF export failed')
    (output/'export-preparation.json').write_text(json.dumps(manifest, indent=2)+'\n')
    return output/'studio.glb'
