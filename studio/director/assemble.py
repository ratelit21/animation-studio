"""Authoring assembly for the director cut. Standalone: Blender --background --factory-startup --python studio/director/assemble.py -- --draft. Never opens a window."""
import sys,os,math,time,json,argparse,traceback
from pathlib import Path
import bpy
from mathutils import Vector
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
import atelier_common as A
ROOT=A.ROOT; E=ROOT/'.project/evidence/g2'; OUT=ROOT/'.project/build'
p=argparse.ArgumentParser();p.add_argument('--draft',action='store_true');p.add_argument('--full',action='store_true');p.add_argument('--only',default='architecture,city,furniture,props');p.add_argument('--views',default='entry,mid,desk,tablet');p.add_argument('--suffix',default='');p.add_argument('--size',type=int);p.add_argument('--samples',type=int);p.add_argument('--no-save',action='store_true');p.add_argument('--from-blend',action='store_true');p.add_argument('--profile',action='store_true')
args=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
E.mkdir(parents=True,exist_ok=True);OUT.mkdir(parents=True,exist_ok=True)
if not args.from_blend: bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
S.render.engine='CYCLES';S.cycles.samples=args.samples or (12 if args.draft else 48)
S.cycles.use_denoising=True;S.cycles.max_bounces=6;S.cycles.diffuse_bounces=4;S.cycles.glossy_bounces=3;S.cycles.transparent_max_bounces=8;S.cycles.transmission_bounces=4;S.cycles.use_adaptive_sampling=True
S.cycles.adaptive_threshold=.10 if args.draft else .04
S.cycles.device='CPU'; S.render.threads_mode='FIXED'; S.render.threads=6
# Metal can be selected explicitly for high sampling; the first headless build needs to compile kernels.
if os.environ.get('ATELIER_METAL')=='1':
 try:
    addon=bpy.context.preferences.addons['cycles'].preferences;addon.compute_device_type='METAL';addon.get_devices()
    for d in addon.devices: d.use=(d.type=='METAL')
    if any(d.use for d in addon.devices): S.cycles.device='GPU'
 except Exception as x: print('Cycles CPU fallback:',x)
S.render.resolution_x=args.size or (960 if args.draft else 1440);S.render.resolution_y=round(S.render.resolution_x*9/16);S.render.resolution_percentage=100
S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGB';S.render.film_transparent=False;S.render.resolution_percentage=100
S.view_settings.view_transform='AgX';S.view_settings.look='None';S.view_settings.exposure=0;S.render.image_settings.color_depth='8'
bpy.context.preferences.filepaths.save_version=0
CAM={'entry':((-.35,-1.43,1.42),(-.10,1.30,1.19),62),
     'mid':((-.115,-.105,1.46),(-.34,1.14,1.01),76),
     'desk':((.065,.205,1.445),(-.09,1.18,.98),82),
     'tablet':((-.13,.45,1.66),(-.13,1.24,1.024),59)}
def area(name,loc,at,power,size,size_y,color):
 data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='RECTANGLE';data.size=size;data.size_y=size_y;data.color=A.rgb(color)
 ob=bpy.data.objects.new(name,data);S.collection.objects.link(ob);ob.location=loc;A.orient(ob,at);return ob
def camera(name,loc,to,fov):
 d=bpy.data.cameras.new(name);d.sensor_fit='HORIZONTAL';d.sensor_width=36.;d.lens=18/math.tan(math.radians(fov)/2);d.clip_start=.025;d.clip_end=160
 ob=bpy.data.objects.new('CAM_'+name,d);S.collection.objects.link(ob);ob.location=loc;A.orient(ob,to)
 ob['target']=list(to);ob['hfov']=fov;return ob
def top_collection(name):
 col=bpy.data.collections.new(name);S.collection.children.link(col);vl=bpy.context.view_layer;vl.active_layer_collection=vl.layer_collection.children[name];return col
if not args.from_blend:
 w=bpy.data.worlds.new('Tokyo 22:40 • cloud-reflected sky');S.world=w;w.use_nodes=True;bg=w.node_tree.nodes.get('Background');bg.inputs[0].default_value=(*A.rgb('879fbe'),1);bg.inputs[1].default_value=.21
 mods=[k for k in args.only.split(',') if k]
 import importlib
 sections={}
 for key in mods:
    t=time.monotonic();print('ATELIER MODULE BEGIN',key,flush=True)
    col=top_collection('STUDIO_'+key.upper());before=set(bpy.data.objects);mod=importlib.import_module(key);mod.build();new=set(bpy.data.objects)-before
    for ob in sorted(new,key=lambda ob: ob.name):
       ob['atelier_section']=key
       if ob.name not in col.objects: col.objects.link(ob)
    sections[key]=len(new);print('ATELIER MODULE END',key,len(new),round(time.monotonic()-t,2),flush=True)
 bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection
 # Core photography. Actual visible diffuser in furniture; emitter sits immediately below (no through-shade shadows).
 area('KEY_fluorescent_panel',(-.45,1.2152,1.6355),(-.38,1.01,.70),42,.94,.18,'ffce90')
 area('SKY_window_glow',(-.12,2.38,1.73),(-.06,.22,1.04),27,2.51,.68,'a3c7f7')
 area('BOUNCE_entry_soft',(.02,-1.50,2.17),(.13,1.09,.92),13,1.65,1.07,'f7e5cd')
 area('BOUNCE_side_offwhite',(-1.48,.55,2.09),(.60,.78,.85),6,1.10,.65,'ffd4ad')
 area('RIM_cool_sliding_glass',(1.13,-.94,1.83),(.48,-.247,1.31),14,.25,.72,'a4c4e5')
 for name,(loc,to,fov) in CAM.items(): camera(name,loc,to,fov)
 S.camera=bpy.data.objects['CAM_entry'];bpy.context.view_layer.update()
 (E/'assembly.json').write_text(json.dumps({'modules':sections,'cameras':CAM,'exposure':S.view_settings.exposure,'renderEngine':S.render.engine},indent=2))
 if not args.no_save:
    # Preserve authored originals and relative texture sources intact; a final self-contained master will pack images after review.
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'director-master.blend'),compress=True)
for nm in [x for x in args.views.split(',') if x]:
 if nm not in CAM: raise ValueError(nm)
 S.camera=bpy.data.objects['CAM_'+nm];S.render.filepath=str(E/(nm+args.suffix+'.png'))
 t=time.monotonic();bpy.ops.render.render(write_still=True);print('ATELIER RENDER',nm,S.render.filepath,round(time.monotonic()-t,2),flush=True)
