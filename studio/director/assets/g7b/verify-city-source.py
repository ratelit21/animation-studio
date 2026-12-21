import bpy
prefixes=('CITY_G7B_G7B_CC0_danchi_solid','CITY_G7B_G7B_CC0_house_east')
s=bpy.context.scene
objects=list(s.objects)
assert len(objects)==178
assert all(o.type=='MESH' and o.name.startswith(prefixes) for o in objects)
images={n.image for o in objects for m in o.data.materials if m and m.use_nodes for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and n.image}
assert images and all(i.packed_file for i in images)
print('Verified',len(objects),'selected meshes and',len(images),'packed referenced textures')
