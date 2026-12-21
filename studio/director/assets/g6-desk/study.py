"""Run non-destructively against the packed G5 Blender master. Render+export a single variant."""
import bpy,sys,math
from pathlib import Path
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from g6_desk import build
from atelier_common import orient
out=Path(sys.argv[-2]).resolve();variant=sys.argv[-1];out.mkdir(parents=True,exist_ok=True)
new=build(variant) if variant in ('a','b') else []
contacts=__import__('os').environ.get('G6_CONTACTS_LAYOUT')=='1'
if contacts:
    from contacts_layout import apply
    apply()
if new:
    bpy.ops.object.select_all(action='DESELECT')
    for o in new:o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out/'overlay.glb'),export_format='GLB',use_selection=True,
                              export_extras=True,export_yup=True,export_apply=True)
s=bpy.context.scene
s.render.engine='CYCLES';s.cycles.samples=16;s.cycles.use_denoising=True
s.cycles.use_adaptive_sampling=True;s.cycles.adaptive_threshold=.09
s.render.threads_mode='FIXED';s.render.threads=4
s.render.resolution_x=1152;s.render.resolution_y=720;s.render.resolution_percentage=100
s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB'
views=[('left',(-1.14,.59,1.24),(-1.221,1.092,.780),61),
       ('right',(1.102,.745,1.255),(.965,1.253,.804),55)]
if contacts: views=[('contacts',(.56,.60,1.22),(.64,.952,.785),53)]
for mode,loc,target,hfov in views:
    c=bpy.data.cameras.new('STUDY_'+mode);c.lens=18/math.tan(math.radians(hfov)/2)
    cam=bpy.data.objects.new('STUDY_'+mode,c);s.collection.objects.link(cam);cam.location=loc
    orient(cam,target);s.camera=cam;s.render.filepath=str(out/(mode+'.png'))
    bpy.ops.render.render(write_still=True)
