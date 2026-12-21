import bpy,math,sys
from pathlib import Path
from mathutils import Vector
s=bpy.context.scene;c=bpy.data.objects['CAM_entry'];s.camera=c;s.render.resolution_x=720;s.render.resolution_y=405;s.render.resolution_percentage=100;s.render.threads_mode='FIXED';s.render.threads=4;s.cycles.samples=6;s.cycles.use_denoising=True
out=Path(bpy.data.filepath).parent.parent/'evidence/g2'
# A camera scout, never a post-render crop; no persistent master mutation.
for nm,eye,aim,hf in [
 ('wide',(.89,-2.04,1.40),(.10,1.16,1.17),62),
 ('craft',(.72,-2.08,1.34),(.03,1.24,1.16),59),
 ('flute',(.96,-2.08,1.37),(.11,1.18,1.15),63.5)]:
 c.location=eye;c.rotation_euler=(Vector(aim)-c.location).to_track_quat('-Z','Y').to_euler();c.data.lens=18/math.tan(math.radians(hf)/2)
 s.render.filepath=str(out/('scout-'+nm+'.png'));bpy.ops.render.render(write_still=True)
