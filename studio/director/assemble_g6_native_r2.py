"""Compose and render a native authoring cross-check for the G6 R2 assembly.

The browser's UV1 atlas refinements and framing are deliberately not inserted
as render layers: this verifies the actual fixtures and city source geometry.
"""
import bpy
import sys
import hashlib
from pathlib import Path

root = Path(__file__).resolve().parents[2]
args = sys.argv[sys.argv.index("--") + 1:]
path = Path(args[0]).resolve()
path.mkdir(parents=True, exist_ok=True)
city = Path(args[1]).resolve() if len(args) > 1 else root / 'studio/director/assets/city/g6-mid-right-r2/mid-right-R2-artwork.glb'
actual = hashlib.sha256(city.read_bytes()).hexdigest()
assert actual in {
 '8f480c9e7c0005510a48ca3bf1b7157b6feb51d0e1ebefc801e799fd66469381', # R2
 'a1b70c061b9a683a65a707de2bf6b6710ce7fdc5c235a07465e9db45482e5491', # R3
}, actual
scene = bpy.context.scene
objects = list(scene.objects)
changed = []
def replace_material(material, name, rgb, roughness, specular):
    result = material.copy()
    result.name = name
    shader = next(n for n in result.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for key in ('Base Color', 'Metallic', 'Roughness', 'Specular IOR Level'):
        for link in list(shader.inputs[key].links):
            result.node_tree.links.remove(link)
    shader.inputs['Base Color'].default_value = (*rgb, 1)
    shader.inputs['Metallic'].default_value = 0
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Specular IOR Level'].default_value = specular
    return result
for name, x, y in (('LAMP_anodized_panel', .705, .48), ('LAMP_full_length_opal', .675, .235)):
    o = bpy.data.objects[name]
    before = tuple(o.dimensions)
    o.scale.x *= x
    o.scale.y *= y
    if name == 'LAMP_anodized_panel':
        applied=[]
        for slot in o.material_slots:
            mat = slot.material
            if 'powder coat' in mat.name:
                slot.material = replace_material(mat, 'G6 R2 carbon-coated optical baffle', (.024,.025,.026), .91, 0)
                applied.append(mat.name)
            elif 'Phosphate gunmetal' in mat.name:
                slot.material = replace_material(mat, 'G6 R2 satin head collar', (.060,.064,.067), .79, .025)
                applied.append(mat.name)
        assert len(applied) == 2, applied
    bpy.context.view_layer.update()
    changed.append((name, before, tuple(o.dimensions)))

prefixes = ('CITY_03R_rentals_', 'CITY_03_mid_apartment_right_')
targets = [o for o in objects if o.type == 'MESH' and o.name.startswith(prefixes)]
assert len(targets) >= 60
for o in targets:
    bpy.data.objects.remove(o, do_unlink=True)
before = set(scene.objects)
bpy.ops.import_scene.gltf(filepath=str(city))
added =[ob for ob in scene.objects if ob not in before]
assert len(added)==2 and all(ob.type=='MESH' and ob.name.startswith('CITY_R2_') for ob in added)
for o in added:
    o.hide_set(False)
    o.hide_render = False
    o['atelier_section'] = 'city'
    for m in o.data.materials:
        for i in [n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE']:
            assert len(i.image.pixels)>0,(i.image.name,i.image.filepath)
assert len([o for o in scene.objects if o.type == 'LIGHT']) == 5
scene.camera = bpy.data.objects['CAM_entry']
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(path/'director-native-r2.blend'),compress=True)
print('G6 R2 real fixture dimensions:', changed, flush=True)
print('G6 R2 physically active city modules:', [o.name for o in added], flush=True)
scene.render.resolution_x=int(args[2]) if len(args)>2 else 960
scene.render.resolution_y=round(scene.render.resolution_x*9/16)
scene.render.resolution_percentage=100
scene.cycles.samples=int(args[3]) if len(args)>3 else 36
for title in (args[4].split(',') if len(args)>4 else ('entry','mid','desk','tablet')):
    scene.camera = bpy.data.objects['CAM_'+title]
    scene.render.filepath=str(path/('native-'+title+'.png'))
    bpy.ops.render.render(write_still=True)
    print('G6 R2 native', title, flush=True)
