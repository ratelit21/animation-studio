"""One urban-depth candidate, rerenders only two mid-distance buildings from R1.
Cycles diffuse transfer, photo-PBR mineral detail, closed and inhabited glazing
and physical reflections. All inputs are read-only; outputs stay beside this file."""
from pathlib import Path
import bpy,math,sys
from mathutils import Vector
here=Path(__file__).resolve().parent
A=here.parent
old=here
D=Path(sys.argv[sys.argv.index('--')+1]).resolve()
D.mkdir(parents=True,exist_ok=True)
P=('CITY_03R_rentals_','CITY_03_mid_apartment_right_')
targets=[o for o in bpy.data.objects if o.type=='MESH' and o.name.startswith(P)]
assert len(targets)>60
# Isolated rendering only. Drop unrelated runtime objects from this scratch copy.
for o in list(bpy.data.objects):
 if o not in targets:bpy.data.objects.remove(o,do_unlink=True)
bpy.context.view_layer.update()
for o in targets:
 w=o.matrix_world.copy();o.parent=None;o.matrix_world=w
 o.hide_set(False);o.hide_render=False
sc=bpy.context.scene
sc.render.engine='CYCLES';sc.cycles.samples=36;sc.cycles.max_bounces=5
sc.render.bake.margin=5;sc.render.bake.use_clear=True
sc.view_settings.view_transform='AgX';sc.view_settings.look='None';sc.view_settings.exposure=0
world=sc.world
if not world:world=bpy.data.worlds.new('R2 mid isolated world');sc.world=world
world.use_nodes=True;nt=world.node_tree;nt.nodes.clear();out=nt.nodes.new('ShaderNodeOutputWorld')
bg=nt.nodes.new('ShaderNodeBackground');bg.inputs['Color'].default_value=(.165,.222,.33,1);bg.inputs['Strength'].default_value=.67;nt.links.new(bg.outputs['Background'],out.inputs['Surface'])
def light(name,xyz,rgb,w,size,target):
 d=bpy.data.lights.new(name,'AREA');d.color=rgb;d.energy=w;d.shape='DISK';d.size=size
 o=bpy.data.objects.new(name,d);sc.collection.objects.link(o);o.location=xyz
 o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
light('Cool cloud break',(-.6,11.0,12.2),(.64,.77,1.0),1530,10.6,(2.0,20.0,1.4))
light('Mid apartment sky reflection facing left',(-6.3,17.4,6.6),(.62,.72,1.0),230,7.8,(.1,17.0,2.1))
light('Warm sodium bounce from service yard',(1.66,11.8,-1.23),(1.0,.73,.43),91,4.2,(-.2,16.0,.85))
light('Right cooling row, reflection from opposing building',(4.92,16.2,2.8),(.74,.82,1.0),105,4.1,(6.4,23.2,1.2))
light('Right frontage warm sign reflection',(10.2,19.5,-1.5),(1,.73,.48),126,4.6,(6.5,23.6,.5))
def photo(m,p,wall,path,normal=None):
 nt=m.node_tree;uv=nt.nodes.new('ShaderNodeUVMap');uv.uv_map=wall
 # Blender GLB imported UV itself, then explicitly point source maps to that coordinate layer.
 def make(filepath,raw=False):
  n=nt.nodes.new('ShaderNodeTexImage');n.image=bpy.data.images.load(str(filepath),check_existing=True)
  if raw:n.image.colorspace_settings.name='Non-Color'
  nt.links.new(uv.outputs['UV'],n.inputs['Vector']);return n
 n=make(path);nt.links.new(n.outputs['Color'],p.inputs['Base Color'])
 if normal:
  x=make(normal,True);nm=nt.nodes.new('ShaderNodeNormalMap');nm.uv_map=wall
  nm.inputs['Strength'].default_value=.27
  nt.links.new(x.outputs['Color'],nm.inputs['Color']);nt.links.new(nm.outputs['Normal'],p.inputs['Normal'])
shade=[]
for ob in targets:
 for slot in ob.material_slots:
  if not slot.material:continue
  # The actual export uses separate section names, but isolate every material to prevent unexpected background consumers.
  m=slot.material.copy();slot.material=m
  if not m.use_nodes:continue
  p=next((x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'),None)
  if not p:continue
  name=m.name.lower()
  if any(k in name for k in ('pendant','single indirect strip','monitor glow','sodium airside','antique rice paper')):
   p.inputs['Emission Strength'].default_value=max(.58,min(1.7,p.inputs['Emission Strength'].default_value))
  elif any(k in name for k in ('room wall','room bounced','ambient back','inhabited pocket')):
   p.inputs['Emission Strength'].default_value=max(.18,p.inputs['Emission Strength'].default_value*.58)
  elif any(k in name for k in ('curtain','flax','muslin','woven screen','linen','wood')):
   p.inputs['Emission Strength'].default_value=.11
  elif any(k in name for k in ('glaz','reflection','reflective','glass','real split')):
   # Reflective picture is only the existing per-pane texture, never a fake picture over the facade.
   p.inputs['Roughness'].default_value=max(.23,p.inputs['Roughness'].default_value)
   p.inputs['Emission Strength'].default_value=.105 if 'celestial' not in name else .19
   p.inputs['Metallic'].default_value=min(.08,p.inputs['Metallic'].default_value)
  else:p.inputs['Emission Strength'].default_value=0.
  uv=ob.data.uv_layers[0].name if len(ob.data.uv_layers) else ''
  if uv and any(k in name for k in ('right weathered plaster','stained weathered plaster upper','scored warm grey mineral render')):
   photo(m,p,uv,old/'plastered_wall_02_diff_1k.jpg',old/'plastered_wall_02_nor_gl_1k.jpg')
  elif uv and any(k in name for k in ('cast modular cool facade','cool grey slate rain base')):
   photo(m,p,uv,A/'concrete-tile-diff-1k.jpg',A/'concrete-tile-nor-gl-1k.jpg')
  for tx in [n for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and not n.inputs['Vector'].is_linked]:
   if not uv:continue
   n=m.node_tree.nodes.new('ShaderNodeUVMap');n.uv_map=uv;m.node_tree.links.new(n.outputs['UV'],tx.inputs['Vector'])
def merged_group(prefix,label):
 items=[o for o in bpy.data.objects if o.type=="MESH" and o.name.startswith(prefix)]
 for o in list(bpy.context.selected_objects):o.select_set(False)
 for o in items:o.select_set(True)
 bpy.context.view_layer.objects.active=items[0];bpy.ops.object.join();o=bpy.context.object
 o.name='CITY_R2_'+label;o['atelier_section']='city'
 o.data.uv_layers.new(name='CityR2GI',do_init=False);o.data.uv_layers.active_index=len(o.data.uv_layers)-1
 o.data.uv_layers[0].active_render=True
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
 bpy.ops.uv.smart_project(angle_limit=math.radians(67),island_margin=.004,area_weight=.20,correct_aspect=False)
 bpy.ops.object.mode_set(mode='OBJECT');return o
objects=[merged_group(p,l) for p,l in zip(P,('Central','Right'))]
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(D/'mid-right-R2-editable.blend'),compress=True)
for o in objects:
 for sel in list(bpy.context.selected_objects):sel.select_set(False)
 o.select_set(True);bpy.context.view_layer.objects.active=o
 name=o.name.split('_')[-1];size=1536
 img=bpy.data.images.new('R2 global illumination '+name,size,size,alpha=False,float_buffer=False)
 for m in set(o.data.materials):
  if not m or not m.use_nodes:continue
  nt=m.node_tree;tx=nt.nodes.new('ShaderNodeTexImage');tx.image=img; nt.nodes.active=tx
 sc.render.bake.use_pass_direct=True;sc.render.bake.use_pass_indirect=True;sc.render.bake.use_pass_diffuse=True
 sc.render.bake.use_pass_glossy=True;sc.render.bake.use_pass_transmission=False;sc.render.bake.use_pass_emit=True
 bpy.ops.object.bake(type='COMBINED',uv_layer='CityR2GI')
 img.file_format='JPEG';img.filepath_raw=str(D/f'city-R2-{name}-GI.jpg');img.save()
 gl=bpy.data.materials.new('City R2 '+name+' staged daylight-to-night optical transfer')
 gl.use_nodes=True;p=gl.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.005,.009,.014,1)
 p.inputs['Roughness'].default_value=.88;p.inputs['Specular IOR Level'].default_value=.15
 tx=gl.node_tree.nodes.new('ShaderNodeTexImage');tx.image=bpy.data.images.load(img.filepath_raw)
 gl.node_tree.links.new(tx.outputs['Color'],p.inputs['Emission Color']);p.inputs['Emission Strength'].default_value=1
 # Keep all UV source layers until BOTH buildings have baked, so interbuilding bounce carries photo material.
 o['atlasMaterial']=gl.name
for o in objects:
 for f in o.data.polygons:f.material_index=0
 o.data.materials.clear();o.data.materials.append(bpy.data.materials[o['atlasMaterial']])
 uv=o.data.uv_layers['CityR2GI']
 for l in list(o.data.uv_layers):
  if l.name!='CityR2GI':o.data.uv_layers.remove(l)
 o.data.uv_layers.active_index=0;uv.active_render=True
 o.select_set(True)
bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(D/'mid-right-R2-baked.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(D/'mid-right-R2.glb'),export_format='GLB',use_selection=True,export_extras=True,export_yup=True,export_materials='EXPORT',export_image_format='AUTO',export_lights=False)
