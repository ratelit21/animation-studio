"""Non-destructive proof: replace the old props only in memory, keep approved baseline intact."""
import sys
from pathlib import Path
import math
import bpy
from mathutils import Vector
root=Path(__file__).resolve().parents[4]
sys.path.insert(0,str(root/'studio/director'))
import props
s=bpy.context.scene
c=bpy.data.collections['STUDIO_PROPS']
old=list(c.all_objects)
for o in old:
    if bpy.data.objects.get(o.name):bpy.data.objects.remove(o,do_unlink=True)
bpy.context.view_layer.active_layer_collection=bpy.context.view_layer.layer_collection.children['STUDIO_PROPS']
props.build()
bpy.context.view_layer.update()
for name in ['PROP_monitor_workprint_panel','MONITOR_thin_standby_LCD','PROP_low_profile_edit_keyboard','PROP_sculpted_production_mouse','HIT_program','HIT_contacts']:
 o=bpy.data.objects.get(name);assert o is not None,name
 print('PROP_QA',name,o.type,tuple(round(x,4) for x in o.location),len(o.data.polygons) if o.type=='MESH' else 0)
out=root/'.project/evidence/g5/props'
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
suffix=next((x for x in args if x.startswith('r')), 'r1')
views=next((x.split('=',1)[1].split(',') for x in args if x.startswith('views=')), ['desk','entry','monitor-keyboard','paper-ceramic'])
s.cycles.samples=next((int(x.split('=',1)[1]) for x in args if x.startswith('samples=')),36)

s.render.threads_mode='FIXED';s.render.threads=3
s.render.resolution_percentage=100
s.render.image_settings.file_format='PNG'
cam=bpy.data.objects['CAM_desk']
for label,size, loc,target,hfov in [('desk',1280,None,None,None),('entry',960,None,None,None),
       ('monitor-keyboard',1200,(.37,.68,1.43),(.91,1.49,1.04),56),
       ('paper-ceramic',1200,(.006,.55,1.25),(.03,1.237,.822),67),('books-wear',1000,(.66,.97,1.22),(1.095,1.48,.849),55),('cut-proof',960,(.28,.51,1.22),(.451,.855,.786),38),('cup-glaze',960,(.875,1.058,1.14),(.50,1.405,.807),35)]:
    if label not in views:continue
    if label=='entry':s.camera=bpy.data.objects['CAM_entry']
    else:
        s.camera=cam
        if loc is not None:
            cam.location=loc
            cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler()
            cam.data.lens=18/math.tan(math.radians(hfov)/2)
    s.render.resolution_x=size;s.render.resolution_y=round(size*9/16)
    s.render.filepath=str(out/(label+'-'+suffix+'.png'))
    bpy.ops.render.render(write_still=True)
