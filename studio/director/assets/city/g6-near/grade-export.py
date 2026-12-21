from pathlib import Path
import bpy
root=Path(__file__).parent
m=bpy.data.materials['G6 Cycles baked window court']
t=next(n for n in m.node_tree.nodes if n.type=='TEX_IMAGE')
t.image=bpy.data.images.load(str(root/'near-D-Cycles-day-for-night.jpg'))
t.image.pack()
bpy.ops.object.select_all(action='DESELECT')
for ob in bpy.data.objects:
 if ob.type=='MESH' and ob.name.startswith('CITY_06_near'):ob.select_set(True)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'facade-D-Cycles.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(root/'facade-D-Cycles.glb'),export_format='GLB',use_selection=True,export_extras=True,export_yup=True,export_materials='EXPORT',export_image_format='AUTO',export_lights=False)
