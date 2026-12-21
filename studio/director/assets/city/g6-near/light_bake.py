"""Production-like GI variant: static Cycles diffuse/emit transfer only on near building.
Original base materials and mesh stay in facade-B.blend. Keep glazing and condenser real meshes."""
import bpy,sys,math
from pathlib import Path
from mathutils import Vector
D=Path(__file__).parent
V=sys.argv[-1].upper();assert V in ('B','C')
scene=bpy.context.scene
scene.render.engine='CYCLES'; scene.cycles.samples=40;scene.cycles.max_bounces=5
scene.render.bake.margin=5;scene.render.bake.use_clear=True
scene.view_settings.view_transform='AgX'; scene.view_settings.look='None';scene.view_settings.exposure=0
world=scene.world
world.use_nodes=True; bg=world.node_tree.nodes.get('Background')
bg.inputs['Color'].default_value=(.119,.175,.260,1);bg.inputs['Strength'].default_value=.63 if V=='C' else .44
def lamp(name,xyz,rgb,w,size,target):
 d=bpy.data.lights.new(name,'AREA');d.color=rgb;d.energy=w;d.shape='DISK';d.size=size
 o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=xyz
 o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def P(x,y,z):
 return (.10+math.cos(.085)*x-math.sin(.085)*y,7.88+math.sin(.085)*x+math.cos(.085)*y,z)
lamp('NIGHT skyline cool area',(-5.3,1.7,6.1),(.48,.65,1),480,7.0,(-2.9,8.0,2.4))
lamp('NIGHT sodium spill lower street',(2.4,6.1,1.0),(.93,.68,.43),22,2.0,(-1.6,7.7,2.4))
lamp('APT overhead indirect lighting',P(-2.12,1.19,3.027),(1,.72,.43),35,.94,P(-2.1,1.4,1.3))
lamp('APT lamp unit warm bounce',P(-1.84,1.25,1.99),(1,.65,.31),5.2,.26,P(-2.12,1.88,1.86))
lamp('APT lamp pool on balcony inside face',P(-2.10,.64,2.74),(1,.74,.51),10,.62,P(-2.02,.08,1.71))
if V=='C':lamp('APT suspended warm pendant',P(-2.20,1.35,2.644),(1,.67,.40),9,.27,P(-2.13,1.87,1.92))
lamp('Behind nearby balcony dark blue reflected',P(-3.71,.89,2.98),(.53,.69,1),9.2,1.12,P(-3.41,.84,1.45))
for m in bpy.data.materials:
 if not m.use_nodes:continue
 p=next((x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'),None)
 if p and not ('shade' in m.name or 'paper edge' in m.name or 'utility lens' in m.name):
  p.inputs['Emission Strength'].default_value=0.
 if p and 'PVC' in m.name:
  p.inputs['Base Color'].default_value=(.10,.122,.139,1.)
 if p and 'inside' not in m.name and 'powder coat catchlight' in m.name:
  p.inputs['Base Color'].default_value=(.07,.095,.105,1.)
 if p and 'photographic pale render' in m.name:
  # texture already artist graded; reduce mirror on rough concrete to keep airlight monochrome.
  p.inputs['Specular IOR Level'].default_value=.24
 if p and 'chalk' in m.name:p.inputs['Roughness'].default_value=.95
mesh=[o for o in bpy.data.objects if o.type=='MESH' and o.name.startswith('CITY_06_near')]
keep=[o for o in mesh if any(k in o.name for k in ('reflective glazing','translucent wired screen','closed cold reflected glazing','PolyHaven_condenser'))]
for o in mesh:
 if o in keep:
  o.hide_render=True
  for m in o.data.materials:
   p=m.node_tree.nodes.get('Principled BSDF')
   if not p:continue
   if 'PolyHaven' in o.name:p.inputs['Emission Strength'].default_value=.28
   if ('glazing' in o.name or 'screen' in o.name):p.inputs['Emission Strength'].default_value=.18
bpy.ops.object.select_all(action='DESELECT')
to_bake=[o for o in mesh if o not in keep]
for o in to_bake:o.select_set(True)
bpy.context.view_layer.objects.active=to_bake[0];bpy.ops.object.join()
ob=bpy.context.object;ob.name='CITY_06_near_B_Cycles_diffuse';ob['atelier_section']='city'
# Merge preexisting overlays visually only through actual shading, retaining visible mesh depth.
ob.data.uv_layers.new(name='NightBake',do_init=False); ob.data.uv_layers.active_index=len(ob.data.uv_layers)-1
ob.data.uv_layers[0].active_render=True
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(67),island_margin=.005,area_weight=.18,correct_aspect=False)
bpy.ops.object.mode_set(mode='OBJECT')
img=bpy.data.images.new('G6 combined Cycles exterior',2048,2048,alpha=False,float_buffer=False)
for m in set(ob.data.materials):
 nt=m.node_tree;p=nt.nodes.get('Principled BSDF'); tx=nt.nodes.new('ShaderNodeTexImage');tx.image=img
 nt.nodes.active=tx
 # Smart projection is bake target. Explicitly protect the photo-PBR source UV.
 uv=nt.nodes.new('ShaderNodeUVMap');uv.uv_map=ob.data.uv_layers[0].name
 for nd in list(nt.nodes):
  if nd.type=='TEX_IMAGE' and nd!=tx and 'Vector' in nd.inputs and not nd.inputs['Vector'].is_linked:nt.links.new(uv.outputs['UV'],nd.inputs['Vector'])
scene.cycles.bake_type='COMBINED';scene.render.bake.use_pass_direct=True;scene.render.bake.use_pass_indirect=True
scene.render.bake.use_pass_diffuse=True;scene.render.bake.use_pass_glossy=False
scene.render.bake.use_pass_transmission=False;scene.render.bake.use_pass_emit=True
bpy.ops.object.bake(type='COMBINED',uv_layer='NightBake')
img.file_format='JPEG';img.filepath_raw=str(D/f'near-{V}-Cycles-day-for-night.jpg');img.save()
gl=bpy.data.materials.new('G6 Cycles baked window court');gl.use_nodes=True
p=gl.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.01,.013,.016,1);p.inputs['Roughness'].default_value=.88
p.inputs['Specular IOR Level'].default_value=.16
tx=gl.node_tree.nodes.new('ShaderNodeTexImage');tx.image=bpy.data.images.load(img.filepath_raw)
gl.node_tree.links.new(tx.outputs['Color'],p.inputs['Emission Color']);p.inputs['Emission Strength'].default_value=1
for f in ob.data.polygons:f.material_index=0
ob.data.materials.clear();ob.data.materials.append(gl)
ob.data.uv_layers.remove(ob.data.uv_layers[0]);ob.data.uv_layers[0].active_render=True
for o in keep:o.hide_render=False;o.select_set(True)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(D/f'facade-{V}-Cycles.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(D/f'facade-{V}-Cycles.glb'),export_format='GLB',use_selection=True,export_extras=True,export_yup=True,export_materials='EXPORT',export_image_format='AUTO',export_lights=False)
