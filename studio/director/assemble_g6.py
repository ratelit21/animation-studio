"""Build the approved local G6 world with authored city/props and existing metric studio setup.

Run headlessly from the G6 repo. Always use a new output directory; G5, live previews,
stored renders, rig identity and input .blend files are never mutated.
"""
import argparse, hashlib, importlib, json, math, os, sys, time
from pathlib import Path
import bpy
from mathutils import Vector

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
import atelier_common as A
ROOT=A.ROOT
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--out',required=True,type=Path)
p.add_argument('--near',required=True,type=Path)
p.add_argument('--samples',type=int,default=32)
p.add_argument('--w',type=int,default=1440)
p.add_argument('--h',type=int,default=900)
p.add_argument('--views',default='entry,mid,desk,tablet')
p.add_argument('--props',choices=('a','b'),default='b')
a=p.parse_args(sys.argv[sys.argv.index('--')+1:])
out=a.out.resolve()
assert bpy.app.background and not out.exists() and out.parent.is_dir()
assert out.is_relative_to((ROOT/'.project/build').resolve())
assert a.samples>=8 and min(a.w,a.h)>=256
near=a.near.resolve(strict=True)
middle=(HERE/'assets/city/g5-r4-mid-rental/module-located.glb').resolve(strict=True)
asset_dir=HERE/'assets/city/g5-r3-polish'
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
originals={str(x):sha(x) for x in (near,middle)}
out.mkdir(exist_ok=False)
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
S.render.engine='CYCLES'
S.cycles.samples=a.samples
S.cycles.use_denoising=True
S.cycles.max_bounces=6
S.cycles.diffuse_bounces=4
S.cycles.glossy_bounces=3
S.cycles.transparent_max_bounces=8
S.cycles.transmission_bounces=4
S.cycles.use_adaptive_sampling=True
S.cycles.adaptive_threshold=.055
S.cycles.device='CPU'
S.render.threads_mode='FIXED'
S.render.threads=6
if os.environ.get('ATELIER_METAL')=='1':
 try:
    addon=bpy.context.preferences.addons['cycles'].preferences
    addon.compute_device_type='METAL'
    addon.get_devices()
    for dev in addon.devices: dev.use=(dev.type=='METAL')
    if any(d.use for d in addon.devices): S.cycles.device='GPU'
 except Exception as e: print('Cycles CPU fallback:',e,flush=True)
S.render.resolution_x=a.w
S.render.resolution_y=a.h
S.render.resolution_percentage=100
S.render.image_settings.file_format='PNG'
S.render.image_settings.color_mode='RGB'
S.render.image_settings.color_depth='8'
S.render.film_transparent=False
S.view_settings.view_transform='AgX'
S.view_settings.look='None'
S.view_settings.exposure=0
bpy.context.preferences.filepaths.save_version=0
w=bpy.data.worlds.new('Tokyo 22:40 • cloud-reflected sky')
S.world=w
w.use_nodes=True
bg=w.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(*A.rgb('879fbe'),1)
bg.inputs[1].default_value=.21

sections={}
def new_section(name):
 col=bpy.data.collections.new('STUDIO_'+name.upper())
 S.collection.children.link(col)
 bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection.children[col.name]
 return col
def new_objects(key,col,fn):
 before=set(bpy.data.objects)
 fn()
 written=sorted(set(bpy.data.objects)-before,key=lambda ob:ob.name)
 for ob in written:
    ob['atelier_section']=key
    if ob.name not in col.objects: col.objects.link(ob)
 return written

for n in ('architecture','city','furniture','props'):
 c=new_section(n)
 sections[n]=len(new_objects(n,c,importlib.import_module(n).build))
 if n=='props':
    import g6_desk,contacts_layout
    sections['desk_g6']=len(new_objects(n,c,lambda: g6_desk.build(a.props)))
    sections['contacts_g6']=len(contacts_layout.apply())
 if n=='city':
    def replace_one(prefix, module):
       old=[ob for ob in c.objects if ob.name.startswith(prefix)]
       assert len(old)>=12 and all(ob.get('atelier_section')=='city' and not ob.children for ob in old), (prefix,len(old))
       for ob in old: bpy.data.objects.remove(ob,do_unlink=True)
       added=new_objects('city',c,lambda: bpy.ops.import_scene.gltf(filepath=str(module)))
       assert added and all(ob.type=='MESH' and ob.name.startswith('CITY_') for ob in added), [(o.name,o.type) for o in added]
       return {'removed':len(old),'replaced':len(added),'source':str(module),'sha256':sha(module)}
    sections['near_g6']=replace_one('CITY_01_near_tiled_left_',near)
    sections['mid_g5_r5']=replace_one('CITY_03_mid_rentals_G5',middle)
    for old,new in {'facade-mid-g5.jpg':'facade-PBR3.jpg','tokyo-distant-g5.jpg':'photo-airlight.jpg',**{f'glaze-select-{i}.jpg':f'sash-PBR-{i}.jpg' for i in range(3)}}.items():
       matched=[im for im in bpy.data.images if Path(im.filepath).name==old]
       assert matched,old
       for im in matched: im.filepath=str(asset_dir/new);im.reload()
    right=[m for m in bpy.data.materials if m.name.startswith('City G5 right weathered plaster')]
    assert len(right)==1
    rn=right[0].node_tree
    rough=rn.nodes.new('ShaderNodeTexImage');rough.image=bpy.data.images.load(str(asset_dir/'facade-orm3.png'))
    rough.image.colorspace_settings.name='Non-Color'
    sep=rn.nodes.new('ShaderNodeSeparateColor')
    sh=next(n for n in rn.nodes if n.type=='BSDF_PRINCIPLED')
    norm=next(n for n in rn.nodes if n.type=='NORMAL_MAP')
    norm.inputs['Strength'].default_value=.49
    rn.links.new(rough.outputs['Color'],sep.inputs['Color'])
    rn.links.new(sep.outputs['Green'],sh.inputs['Roughness'])
    rn.links.new(sep.outputs['Blue'],sh.inputs['Metallic'])
bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection
def area(name,loc,at,power,size,size_y,color):
 data=bpy.data.lights.new(name,'AREA')
 data.energy=power
 data.shape='RECTANGLE'
 data.size=size
 data.size_y=size_y
 data.color=A.rgb(color)
 ob=bpy.data.objects.new(name,data)
 S.collection.objects.link(ob)
 ob.location=loc
 A.orient(ob,at)
 return ob
area('KEY_fluorescent_panel',(-.45,1.2152,1.6355),(-.38,1.01,.70),42,.94,.18,'ffce90')
area('SKY_window_glow',(-.12,2.38,1.73),(-.06,.22,1.04),27,2.51,.68,'a3c7f7')
area('BOUNCE_entry_soft',(.02,-1.50,2.17),(.13,1.09,.92),13,1.65,1.07,'f7e5cd')
area('BOUNCE_side_offwhite',(-1.48,.55,2.09),(.60,.78,.85),6,1.10,.65,'ffd4ad')
area('RIM_cool_sliding_glass',(1.13,-.94,1.83),(.48,-.247,1.31),14,.25,.72,'a4c4e5')
# Same physical Blender authoring cameras as the G5 matched before views;
# the browser separately applies confirmed C, D and E crop/pose choices.
CAM={'entry':((-.35,-1.43,1.42),(-.10,1.30,1.19),62),
     'mid':((-.115,-.105,1.46),(-.34,1.14,1.01),76),
     'desk':((.065,.205,1.445),(-.09,1.18,.98),82),
     'tablet':((-.13,.45,1.66),(-.13,1.24,1.024),59)}
for n,(loc,to,fov) in CAM.items():
 cam=bpy.data.cameras.new(n)
 cam.sensor_fit='HORIZONTAL';cam.sensor_width=36.;cam.lens=18/math.tan(math.radians(fov)/2)
 cam.clip_start=.025;cam.clip_end=160
 ob=bpy.data.objects.new('CAM_'+n,cam)
 S.collection.objects.link(ob);ob.location=loc;A.orient(ob,to);ob['target']=list(to);ob['hfov']=fov
bpy.context.view_layer.update()
required=('HIT_program','HIT_contacts','HIT_tablet','GFX_display','PROP_program_printed_face','PROP_contacts_printed_face','LAMP_emit','G6_desk_edit_keyboard')
for name in required: assert name in bpy.data.objects,name
anchors={n:list(bpy.data.objects[n].matrix_world.translation) for n in required}
assert len([l for l in S.objects if l.type=='LIGHT'])==5
assert abs(anchors['HIT_contacts'][0]-.81)> .20 and abs(anchors['HIT_contacts'][2]-.787)<1e-5
assert abs(anchors['HIT_program'][0]-.02)<1e-5
S.camera=bpy.data.objects['CAM_entry']
bpy.ops.file.pack_all()
master=out/'director-master-g6.blend'
bpy.ops.wm.save_as_mainfile(filepath=str(master),compress=True)
for nm in [v for v in a.views.split(',') if v]:
 if nm not in CAM: raise ValueError(nm)
 S.camera=bpy.data.objects['CAM_'+nm]
 S.render.filepath=str(out/('native-'+nm+'.png'))
 started=time.monotonic();bpy.ops.render.render(write_still=True)
 print('G6 native',nm,round(time.monotonic()-started,2),flush=True)
assert all(sha(Path(key))==value for key,value in originals.items())
(out/'creative-source.json').write_text(json.dumps({'sha256':sha(master),'sections':sections,'cameras':CAM,'anchors':anchors,'externalAuthorModules':originals,'sameFiveAnalyticLights':True},ensure_ascii=False,indent=2)+'\n')
