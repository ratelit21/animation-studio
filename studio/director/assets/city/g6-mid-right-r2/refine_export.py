from pathlib import Path
import bpy,sys
p=Path(sys.argv[sys.argv.index('--')+1]).resolve()
ob=bpy.data.objects['CITY_R2_Right'];m=ob.data.materials[0]
tx=next(n for n in m.node_tree.nodes if n.type=='TEX_IMAGE')
tx.image=bpy.data.images.load(str(p/'city-R2-Right-GI-balanced.jpg'));tx.image.pack()
bpy.ops.object.select_all(action='DESELECT')
for ob in bpy.data.objects:
 if ob.type=='MESH' and ob.name.startswith('CITY_R2_'):ob.select_set(True)
bpy.ops.wm.save_as_mainfile(filepath=str(p/'mid-right-R2-artwork.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(p/'mid-right-R2-artwork.glb'),export_format='GLB',use_selection=True,export_extras=True,export_yup=True,export_materials='EXPORT',export_image_format='AUTO',export_lights=False)
