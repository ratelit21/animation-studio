"""Original compact Solo Night shell, Blender Python API, no library room geometry.
Read the exact box schedule used by Three's fallback; write only solo-shell.glb.
Run: Blender --background --factory-startup --threads 4 --python scripts/manga-office/solo-shell.py
"""
import argparse
import datetime
import json
import sys
from pathlib import Path
import bpy

ROOT = Path(__file__).resolve().parents[2]
p = argparse.ArgumentParser()
p.add_argument('--out', type=Path, default=ROOT/'public/assets/manga-office/solo-shell.glb')
args = p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
layout = json.loads((ROOT/'src/manga-layout.json').read_text())
manifest = json.loads((ROOT/'public/assets/manga-office/office-manifest.json').read_text())
# Factory-startup objects only; this script never opens or changes another .blend.
for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)

def linear(v):
    return v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4

def material(name, color, roughness, metal=0, family=None, repeat=(1, 1)):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    rgb = tuple(linear(int(color[i:i+2],16)/255) for i in (0,2,4))
    bs.inputs['Base Color'].default_value = (*rgb,1)
    bs.inputs['Roughness'].default_value = roughness
    bs.inputs['Metallic'].default_value = metal
    if family:
        maps = manifest['materials'][family]
        for channel, socket in [('color','Base Color'),('roughness','Roughness'),('normal','Normal')]:
            if channel not in maps:
                continue
            file = ROOT/'public/assets/manga-office'/maps[channel]
            if not file.is_file():
                raise FileNotFoundError(file)
            tex = m.node_tree.nodes.new('ShaderNodeTexImage')
            tex.image = bpy.data.images.load(str(file), check_existing=True)
            if channel != 'color':
                tex.image.colorspace_settings.name = 'Non-Color'
            uv = m.node_tree.nodes.new('ShaderNodeTexCoord')
            mapping = m.node_tree.nodes.new('ShaderNodeMapping')
            mapping.inputs['Scale'].default_value = (*repeat,1)
            m.node_tree.links.new(uv.outputs['UV'],mapping.inputs['Vector'])
            m.node_tree.links.new(mapping.outputs['Vector'],tex.inputs['Vector'])
            if channel == 'normal':
                normal = m.node_tree.nodes.new('ShaderNodeNormalMap')
                normal.inputs['Strength'].default_value = .2 if family == 'oak' else .45
                m.node_tree.links.new(tex.outputs['Color'],normal.inputs['Color'])
                m.node_tree.links.new(normal.outputs['Normal'],bs.inputs['Normal'])
            elif channel == 'color':
                # glTF-compatible material tint remains an explicit baseColorFactor.
                multiply = m.node_tree.nodes.new('ShaderNodeMixRGB')
                multiply.blend_type = 'MULTIPLY'
                multiply.inputs[0].default_value = 1
                multiply.inputs[2].default_value = (*rgb,1)
                m.node_tree.links.new(tex.outputs['Color'],multiply.inputs[1])
                m.node_tree.links.new(multiply.outputs[0],bs.inputs[socket])
            else:
                m.node_tree.links.new(tex.outputs['Color'],bs.inputs[socket])
    m.diffuse_color = (*rgb,1)
    return m

materials = {
    'oak': material('Solo / dark oak', '78604a', .79, family='oak'),
    'woodWall': material('Solo / warm timber side', '4d3e31', .92, family='oak'),
    'ceiling': material('Solo / matte brown ceiling', '49392c', .98, family='oak'),
    'wall': material('Solo / dark mineral plaster', '55564f', .97),
    'floor': material('Solo / mineral floor', 'ffffff', .90, family='concrete', repeat=(2.9,3.1)),
    'black': material('Solo / graphite frames', '202424', .52, .38),
}
root = bpy.data.objects.new('SoloCompactShell', None)
bpy.context.collection.objects.link(root)
root['soloShellRevision'] = layout['shellRevision']
root['createdUTC'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
root['authoring'] = 'Original architecture / Blender Python API / scripts/manga-office/solo-shell.py'
root['layout'] = json.dumps({k:layout[k] for k in ['size','window','door','shell']},separators=(',',':'))

for piece in layout['shell']:
    x,y,z = piece['position']
    sx,sy,sz = piece['size']
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x,-z,y))
    obj = bpy.context.object
    obj.name = piece['name']
    obj.dimensions = (sx,sz,sy)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    obj.parent = root
    obj.data.materials.append(materials[piece['material']])
    obj['authoredSizeYUp'] = piece['size']
    obj['authoredPositionYUp'] = piece['position']
    uv = obj.data.uv_layers.active or obj.data.uv_layers.new(name='MetricUV')
    grain_vertical = bool(manifest['materials'].get('oak',{}).get('color'))
    for face in obj.data.polygons:
        axis = max(range(3),key=lambda i:abs(face.normal[i]))
        for li in face.loop_indices:
            co = obj.data.vertices[obj.data.loops[li].vertex_index].co
            # Local Blender XYZ = Three X,-Z,Y.
            along, across = (co.x,-co.y) if axis == 2 else ((co.x,co.z) if axis == 1 else (-co.y,co.z))
            if piece['material'] == 'floor':
                u,v = co.x/sx+.5,-co.y/sz+.5
            elif piece['material'] in ('oak','woodWall','ceiling'):
                u,v = (across/.65,along/1.8) if grain_vertical else (along/1.8,across/.65)
            else:
                u,v = along,across
            uv.data[li].uv = (u,v)
    bevel = obj.modifiers.new('Physical edge radii','BEVEL')
    bevel.width = min(piece['bevel'],min(piece['size'])*.22)
    bevel.segments = 2
    normals = obj.modifiers.new('Weighted corner normals','WEIGHTED_NORMAL')
    normals.keep_sharp = True

args.out.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(args.out),export_format='GLB',export_yup=True,export_apply=True,export_extras=True,export_cameras=False,export_lights=False,export_animations=False)
assert args.out.is_file() and args.out.stat().st_size > 1000
print(json.dumps({'file':str(args.out),'createdUTC':root['createdUTC'],'pieces':len(layout['shell']),'sizeMetres':layout['size'],'window':layout['window'],'bytes':args.out.stat().st_size}))
