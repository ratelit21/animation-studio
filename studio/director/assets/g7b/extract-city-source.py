"""Blender-only: export the approved two exterior models and their packed materials."""
import bpy, sys
from pathlib import Path
out=Path(sys.argv[sys.argv.index('--')+1]).resolve()
s=bpy.context.scene
prefixes=('CITY_G7B_G7B_CC0_danchi_solid','CITY_G7B_G7B_CC0_house_east')
keep={o for o in s.objects if o.type=='MESH' and o.name.startswith(prefixes)}
assert len(keep)==178, len(keep)
for o in keep:
 if o.parent not in keep:
  matrix=o.matrix_world.copy()
  o.parent=None
  o.matrix_world=matrix
for o in list(bpy.data.objects):
 if o not in keep:bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.outliner.orphans_purge(do_local_ids=True,do_linked_ids=True,do_recursive=True)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
