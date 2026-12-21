import bpy
import struct,json,copy
from pathlib import Path
import sys
D=Path(sys.argv[sys.argv.index('--')+1]).resolve();D.mkdir(parents=True,exist_ok=True)
S=bpy.context.scene
close=sorted([o for o in S.objects if o.type=='MESH' and o.name.startswith('CITY_G7B_G7B_CC0_danchi_solid')],key=lambda o:o.name)
mid=[o for o in S.objects if o.type=='MESH' and o.name.startswith('CITY_G7B_G7B_CC0_house_east')]
assert len(close)>100 and len(mid)==1
def choose(obs):
 bpy.ops.object.select_all(action='DESELECT')
 for o in obs:o.select_set(True)
 bpy.context.view_layer.objects.active=obs[0]
def join(obs,name):
 choose(obs)
 if len(obs)>1:bpy.ops.object.join()
 o=bpy.context.object;o.name=name;o['atelier_section']='city'
 return o
def restore(m,which):
 if not m or not m.use_nodes:return
 nt=m.node_tree;ns=nt.nodes;L=nt.links;p=next(n for n in ns if n.type=='BSDF_PRINCIPLED');base=p.inputs['Base Color']
 if base.is_linked and base.links[0].from_node.type=='MIX_RGB':
  branch=base.links[0].from_node.inputs[1]
  if branch.is_linked:L.new(branch.links[0].from_socket,base)
  else:
   default=branch.default_value[:]
   for l in list(base.links):L.remove(l)
   base.default_value=default
 m.name=('Closest/' if which=='near' else 'Neighbour/')+m.name
for obs,label in [(close,'near'),(mid,'mid')]:
 for m in {x for o in obs for x in o.data.materials if x}:
  restore(m,label)
images={n.image for o in close+mid for m in o.data.materials if m and m.use_nodes for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and n.image}
for im in images:
 size=max(im.size)
 if size>768:
  dimensions=tuple(max(1,round(v*768/size)) for v in im.size)
  im.scale(*dimensions)
groupl=[o for o in close if o.name.endswith("_Glass")]

near=join([o for o in close if not o.name.endswith('_Glass')],'CITY_G7B_danchi_body_roof_balconies')
glass=join(groupl,'CITY_G7B_danchi_existing_glazing') if groupl else None
other=join(mid,'CITY_G7B_courtyard_neighbour')
choose([near,other]+([glass] if glass else []))
bpy.ops.export_scene.gltf(filepath=str(D/'geometry-direct.glb'),export_format='GLB',use_selection=True,export_extras=True,export_materials='EXPORT',export_image_format='JPEG',export_jpeg_quality=85,export_lights=False)
raw=(D/'geometry-direct.glb').read_bytes();n=struct.unpack_from('<I',raw,12)[0];j=json.loads(raw[20:20+n])
for m in j['materials']:
 if 'glass' in m['name'].lower():continue
 pbr=m['pbrMetallicRoughness'];f=pbr.get('baseColorFactor',[1,1,1,1]);mid=m['name'].startswith('Neighbour/')
 t=pbr.get('baseColorTexture')
 if t:
  m['emissiveTexture']=copy.deepcopy(t)
  v=(.12,.16,.22) if mid else (.16,.21,.28)
  m['emissiveFactor']=[x*y for x,y in zip(f,v)]
 else:
  v=(.08,.12,.17) if mid else (.13,.18,.24)
  m['emissiveFactor']=[x*y for x,y in zip(f,v)]
 pbr['baseColorFactor']=[f[0]*.63,f[1]*.70,f[2]*.79,f[3]]
data=raw[20+n:];s=json.dumps(j,separators=(',',':'),ensure_ascii=False).encode();s+=b' '*(-len(s)%4)
(D/'city-only.glb').write_bytes(struct.pack('<5I',0x46546c67,2,len(s)+len(data)+20,len(s),0x4e4f534a)+s+data)
print('direct original layered UV',[(o.name,len(o.data.uv_layers),len(o.data.materials)) for o in (near,glass,other)])
print('direct texture views',[(x.get('name'),j['bufferViews'][x['bufferView']]['byteLength']) for x in j['images']])
