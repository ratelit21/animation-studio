"""Non-destructive replacement of the single old CITY_03_mid_rentals ext shell."""
from pathlib import Path
import struct,json,copy,argparse,hashlib
D=Path(__file__).parent
arg=argparse.ArgumentParser()
arg.add_argument("module",type=Path);arg.add_argument("input",type=Path);arg.add_argument("output",type=Path)
ns=arg.parse_args()
assert not ns.output.exists() and ns.output.parent.is_dir()
def parse(p):
 b=p.read_bytes();n=struct.unpack_from("<I",b,12)[0]
 j=json.loads(b[20:n+20]);return b,j,b[n+28:]
old,g0,bin0=parse(ns.input)
addon,j,bin1=parse(ns.module);g=copy.deepcopy(g0)
data=bytearray(bin0);data.extend(b'\0'*((-len(data))%4));offBin=len(data);data.extend(bin1);data.extend(b'\0'*((-len(data))%4))
s=g["scenes"][g.get('scene',0)]["nodes"]
remove=[i for i in s if g["nodes"][i].get("name","").startswith(("CITY_03R_rentals_","CITY_03_mid_apartment_right_"))]
assert 60 <= len(remove) <= 75
assert not any(g["nodes"][i].get("extras",{}).get("atelier_section")!="city" for i in remove)
g["scenes"][g.get('scene',0)]["nodes"]=[i for i in s if i not in set(remove)]
o={k:len(g.get(k,[])) for k in ("bufferViews","accessors","images","samplers","textures","materials","meshes","nodes")}
for key in o:g.setdefault(key,[])
for v in j["bufferViews"]:
 assert v["buffer"]==0
 v["byteOffset"]=v.get("byteOffset",0)+offBin
 g["bufferViews"].append(v)
for a in j["accessors"]:
 a['bufferView']+=o['bufferViews'];assert 'sparse' not in a;g['accessors'].append(a)
for a in j.get("images",[]):
 a['bufferView']+=o['bufferViews'];g['images'].append(a)
g["samplers"].extend(j.get("samplers",[]))
for t in j.get("textures",[]):
 t['source']+=o['images']
 if "sampler" in t:t['sampler']+=o['samplers']
 g['textures'].append(t)
def matwalk(obj):
 if isinstance(obj,dict):
  for k,v in obj.items():
   if k.endswith("Texture") and isinstance(v,dict) and 'index' in v:v['index']+=o["textures"]
   else:matwalk(v)
 if isinstance(obj,list):
  for x in obj:matwalk(x)
for m in j["materials"]:
 matwalk(m);g['materials'].append(m)
for m in j["meshes"]:
 for p in m["primitives"]:
  for k,v in p["attributes"].items():p["attributes"][k]=v+o["accessors"]
  if "indices" in p:p["indices"]+=o["accessors"]
  if "material" in p:p["material"]+=o["materials"]
  assert not p.get('extensions')
 g['meshes'].append(m)
for n in j["nodes"]:
 assert n.get("name","").startswith("CITY_R2_")
 assert 'mesh' in n and 'camera' not in n and "skin" not in n
 n["mesh"]+=o["meshes"]
 if "children" in n:n["children"]=[v+o["nodes"] for v in n["children"]]
 g['nodes'].append(n)
g["scenes"][g.get('scene',0)]["nodes"].extend(i+o['nodes'] for i in j['scenes'][j.get('scene',0)]['nodes'])
g['buffers'][0]['byteLength']=len(data)
for e in j.get('extensionsUsed',[]):
 if e not in g.setdefault('extensionsUsed',[]):g['extensionsUsed'].append(e)
assert not j.get("extensionsRequired") and bytes(data[:len(bin0)])==bin0
assert all(g[k][:o[k]]==g0.get(k,[]) for k in o)
jo=json.dumps(g,separators=(',',':'),ensure_ascii=False).encode();jo=jo.ljust(len(jo)+(-len(jo))%4,b' ')
out=struct.pack("<5I",0x46546c67,2,len(jo)+len(data)+28,len(jo),0x4e4f534a)+jo+struct.pack("<2I",len(data),0x004e4942)+data
with ns.output.open('xb') as f:f.write(out)
print(json.dumps({"inputSHA":hashlib.sha256(old).hexdigest(),"outputSHA":hashlib.sha256(out).hexdigest(),"unchangedBinPrefixSHA":hashlib.sha256(bin0).hexdigest(),
 "removedFromActiveScene":len(remove),"addedCityMeshes":len(j["meshes"]),"addedVertices":sum(x["count"] for x in j['accessors'] if x['type']=='VEC3')//2,"assetBytes":len(addon),"outputBytes":len(out)},indent=2))
