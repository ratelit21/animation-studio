"""Non-destructive proof against integrated G5 master; swaps three image references in memory."""
import math
from pathlib import Path
import bpy
from mathutils import Vector
D=Path(__file__).resolve().parent
OUT=D.parents[3]/'.project/evidence/g5/props'
M=bpy.data.materials
swaps={
 'PROP | calibrated Cut 07 workstation LCD':'evening-draft-edit.png',
 'PROP | Evening Draft / CUT 07':'annotated-dailies.png',
 'PROP | program artwork':'program-edition.png',
}
for src,f in swaps.items():
 n=next(n for n in M[src].node_tree.nodes if n.type=='TEX_IMAGE')
 n.image=bpy.data.images.load(str(D/f),check_existing=False)
 print('G5_PRINT_SWAP',src,n.image.size[:],n.image.filepath,flush=True)
s=bpy.context.scene
s.camera=bpy.data.objects['CAM_desk']
s.cycles.samples=21
s.render.threads_mode='FIXED';s.render.threads=4
s.render.resolution_percentage=100
s.render.resolution_x=1440;s.render.resolution_y=900
s.render.image_settings.file_format='PNG'
s.render.filepath=str(OUT/'integrated-desk-ink-final.png')
bpy.ops.render.render(write_still=True)
cam=s.camera;cam.location=(.467,.596,1.30)
cam.rotation_euler=(Vector((.47,1.260,.86))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=18/math.tan(math.radians(92)/2)
s.render.resolution_x=1100;s.render.resolution_y=675
s.render.filepath=str(OUT/'integrated-desk-overhead-ink-final.png')
bpy.ops.render.render(write_still=True)
