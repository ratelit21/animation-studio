"""Isolated CITY-only comparison in the exact accepted Director Cut photography."""
from pathlib import Path
import bpy,sys,os,time,json
p=Path(__file__).resolve()
R=p.parents[4]
sys.path.insert(0,str(R/"studio/director"))
import city
E=R/".project/evidence/g5/city"
# Previous master is loaded read-only in this isolated command. Do not write it.
def orig_drop():
 for o in list(bpy.data.objects):
  if o.name.startswith("CITY_") or o.get("atelier_section")=="city":
   bpy.data.objects.remove(o,do_unlink=True)
 for c in list(bpy.data.collections):
  if c.name.startswith("CITY_Ext"):
   bpy.data.collections.remove(c)
sc=bpy.context.scene
sc.render.resolution_x=1152;sc.render.resolution_y=648;sc.render.resolution_percentage=100
sc.cycles.samples=10;sc.cycles.use_denoising=True;sc.cycles.adaptive_threshold=.10
sc.render.threads_mode="FIXED";sc.render.threads=3
views=["entry","desk"]
variants=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else ["a","b"]
rr=[]
for variant in variants:
 orig_drop(); os.environ["ATELIER_CITY_VARIANT"]=variant
 coll=city.build()
 count=sum(len(o.data.polygons) for o in coll.objects if o.type=="MESH")
 for view in views:
  sc.camera=bpy.data.objects["CAM_"+view];bpy.context.view_layer.update()
  sc.render.filepath=str(E/f"{variant}-{view}-{os.environ.get('G5_CITY_TAKE','g5')}.png")
  st=time.monotonic();bpy.ops.render.render(write_still=True)
  rr.append({"variant":variant,"view":view,"polys":count,"seconds":round(time.monotonic()-st,3)})
print("G5_RENDERED",json.dumps(rr))
(E/("render-metrics-"+os.environ.get("G5_CITY_TAKE","g5")+".json")).write_text(json.dumps(rr,indent=2))
