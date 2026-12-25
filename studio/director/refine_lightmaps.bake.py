"""Higher-sample same-atlas bake for current G3, without saving a .blend or exporting a GLB."""
from pathlib import Path
import bpy, hashlib, json, shutil, sys
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
PROJECT=HERE.parents[1]
sys.path.insert(0,str(HERE))
from prepare_export import prepare_director_export
from light_transfer import bake_director_lightmaps

base=PROJECT/'public/assets/registration-window'
stage=PROJECT/'.project/build/lighting-refine'
source=PROJECT/'studio/director/assets/archive/director-master.blend'
expected=json.loads((base/'export-preparation.json').read_text())
baseline=json.loads((base/'lightmap-manifest.json').read_text())
out=stage/'spp128'
out.mkdir(parents=True,exist_ok=False)
copy=out/'director-master-copy.blend'
shutil.copy2(source,copy)
assert hashlib.sha256(copy.read_bytes()).hexdigest()==expected['inputSha256']
bpy.ops.wm.open_mainfile(filepath=str(copy))
# Relative image paths resolve exactly as on the original project master.
# The clone is two directory levels deeper; rebase without touching disk asset paths.
if copy.parent!=source.parent:
    for image in bpy.data.images:
        if image.source=='FILE' and not image.packed_file and image.filepath.startswith('//'):
            image.filepath=str((source.parent/image.filepath[2:]).resolve())
            image.reload()
scene=bpy.context.scene
report, atlases=prepare_director_export(expected['exactReceiverPlan'],margin=expected['margin'],mip_safety=expected['mipSafety'])
assert report['atlases']==expected['atlases'],(report['atlases'],expected['atlases'])
# Triangle positions in TEXCOORD_1 space, order-independent proof versus the original GLB.
coord={}
for a in report['atlases']:
    coord[a['id']]={}
    for name in a['objects']:
        ob=bpy.data.objects[name];m=ob.data;m.calc_loop_triangles()
        uv=m.uv_layers['Lightmap']
        coord[a['id']][name]=[[(float(uv.data[l].uv.x),float(1-uv.data[l].uv.y)) for l in t.loops] for t in m.loop_triangles]
(out/'uv1-blender.json').write_text(json.dumps(coord))
(out/'preparation.json').write_text(json.dumps(report,indent=2))
bake_director_lightmaps(out, atlases, samples=128, margin=expected['margin'],
                        tone_mapping_exposure=baseline['toneMappingExposure'])
