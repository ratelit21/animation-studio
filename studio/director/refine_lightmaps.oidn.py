"""Run Blender's HDR compositor OIDN on extended charts. Never writes originals."""
import bpy,sys
from pathlib import Path
out=Path(sys.argv[sys.argv.index('--')+1]).resolve()
source=Path(sys.argv[sys.argv.index('--')+2]).resolve()
out.mkdir(parents=True,exist_ok=False)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
cam=bpy.data.objects.new('Empty input camera',bpy.data.cameras.new('Empty input camera'));sc.collection.objects.link(cam);sc.camera=cam
sc.render.engine='CYCLES';sc.cycles.samples=1
sc.render.resolution_x=sc.render.resolution_y=1024
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='OPEN_EXR';sc.render.image_settings.color_mode='RGB';sc.render.image_settings.color_depth='32'
sc.use_nodes=True
ns=sc.node_tree.nodes;ns.clear()
file_in=ns.new('CompositorNodeImage')
dn=ns.new('CompositorNodeDenoise');dn.use_hdr=True;dn.prefilter='ACCURATE'
if hasattr(dn,'quality'): dn.quality='HIGH'
end=ns.new('CompositorNodeComposite')
sc.node_tree.links.new(file_in.outputs['Image'],dn.inputs['Image'])
sc.node_tree.links.new(dn.outputs['Image'],end.inputs['Image'])
for name in ('shell','top'):
    file_in.image=bpy.data.images.load(str(source/f'{name}-padded.exr'),check_existing=False)
    sc.render.filepath=str(out/f'{name}-oidn-full.exr')
    bpy.ops.render.render(write_still=True)
print('OIDN_COMPLETE',out,flush=True)
