"""Capture the accepted physical set, not a decorative stock HDR. Run via Blender -b MASTER --python ... -- --out NEW_DIR --accepted-sha256 HASH. No writes to source."""
import argparse,sys,bpy,math,json,hashlib
from pathlib import Path
from mathutils import Vector
p=argparse.ArgumentParser()
p.add_argument('--out',required=True);p.add_argument('--accepted-sha256',required=True);p.add_argument('--samples',type=int,default=32)
a=p.parse_args(sys.argv[sys.argv.index('--')+1:])
src=Path(bpy.data.filepath); original=hashlib.sha256(src.read_bytes()).hexdigest()
if original!=a.accepted_sha256:raise ValueError('Not the accepted master')
out=Path(a.out).resolve();out.mkdir(parents=True,exist_ok=False)
s=bpy.context.scene
views={}; emitters=[]; anchors={}
for ob in s.objects:
 if ob.name.startswith('CAM_') and ob.type=='CAMERA':
  views[ob.name[4:]]={'eye':list(ob.matrix_world.translation),'target':list(ob['target']),'hfov':float(ob['hfov'])}
 if ob.type=='LIGHT' and ob.data.type=='AREA':
  fwd=ob.matrix_world.to_quaternion()@Vector((0,0,-1));pos=ob.matrix_world.translation
  emitters.append({'name':ob.name,'eye':list(pos),'target':list(pos+fwd),'rgbLinear':list(ob.data.color),'watts':ob.data.energy,'width':ob.data.size,'height':ob.data.size_y if ob.data.shape in ('RECTANGLE','ELLIPSE') else ob.data.size})
 if ob.name in ('HIT_program','HIT_contacts','HIT_tablet','GFX_display','LAMP_emit'):
  anchors[ob.name]={'origin':list(ob.matrix_world.translation),'matrixBlenderRows':[list(row) for row in ob.matrix_world]}
data={'schema':1,'coordinates':'Blender XYZ metres / Three (x,z,-y), RGB linear unless noted','views':views,'lights':emitters,'anchors':anchors,'env':'studio-reflection.exr','envPosition':[0,.66,1.22],'hdrEncoding':'scene-linear OpenEXR RGB half; real full-sphere Cycles, +X at equirectangular center','acceptedMaster':original,'exposure':1,'worldColorSrgb':'879fbe','worldStrength':.21}
cam=bpy.data.cameras.new('Local radiance probe');cam.type='PANO';cam.panorama_type='EQUIRECTANGULAR';cam.clip_start=.015;cam.clip_end=160;co=bpy.data.objects.new('Local radiance probe',cam);s.collection.objects.link(co);co.location=data['envPosition'];co.rotation_euler=Vector((1,0,0)).to_track_quat('-Z','Y').to_euler()
s.camera=co;s.render.engine='CYCLES';s.cycles.samples=a.samples;s.cycles.use_denoising=True;s.cycles.adaptive_threshold=.055
s.render.resolution_x=768;s.render.resolution_y=384;s.render.resolution_percentage=100;s.render.image_settings.file_format='OPEN_EXR';s.render.image_settings.color_mode='RGB';s.render.image_settings.color_depth='16';s.render.image_settings.exr_codec='ZIP';s.render.film_transparent=False;s.render.filepath=str(out/data['env'])
bpy.ops.render.render(write_still=True)
(out/'rig.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
if hashlib.sha256(src.read_bytes()).hexdigest()!=original:raise RuntimeError('Source master changed')
print('Accepted studio probe:',out,original,views.keys(),len(emitters),flush=True)
