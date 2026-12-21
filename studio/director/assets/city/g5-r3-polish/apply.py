"""Non-destructive city-only GLB transform for the exported R3 full or compact.
Apply the accepted AB3 only. Run after the independent lamp patch using its outputs as INPUTs and clean paths as OUTPUTs.
"""
from pathlib import Path
import argparse,hashlib,copy,json,struct
D=Path(__file__).parent
def sha(x):return hashlib.sha256(x).hexdigest()
def patch(infile,outfile):
 if outfile.exists():raise FileExistsError(outfile)
 b=infile.read_bytes()
 _,_,size,jslen,jstype=struct.unpack_from('<5I',b)
 assert size==len(b) and jstype==0x4e4f534a
 old=json.loads(b[20:20+jslen]);g=copy.deepcopy(old)
 start=20+jslen
 binlen,btype=struct.unpack_from('<2I',b,start)
 assert btype==0x004e4942
 oldbin=b[start+8:start+8+binlen];data=bytearray(oldbin)
 allowed_images=set();allowed_materials=set()
 def append(payload):
  data.extend(b'\0'*((-len(data))%4));i=len(g['bufferViews'])
  g['bufferViews'].append({"buffer":0,"byteOffset":len(data),"byteLength":len(payload)})
  data.extend(payload);return i
 def replace_image(old_name,path):
  i,=[k for k,x in enumerate(g["images"]) if x.get("name")==old_name]
  g["images"][i]["bufferView"]=append(path.read_bytes());allowed_images.add(i)
 replace_image("facade-mid-g5",D/"facade-PBR3.jpg")
 for i in range(3):replace_image(f"glaze-select-{i}",D/f"sash-PBR-{i}.jpg")
 mi,=[i for i,x in enumerate(g["materials"]) if x["name"].startswith("City G5 right weathered plaster.")]
 m=g["materials"][mi];m0=old["materials"][mi];allowed_materials.add(mi)
 assert 'metallicRoughnessTexture' not in m0["pbrMetallicRoughness"], "This facade is already patched or input is not the R3 export."
 view=append((D/"facade-orm3.png").read_bytes());image=len(g["images"]);tex=len(g["textures"])
 g["images"].append({"name":"G5 R3 junction physical roughness","mimeType":"image/png","bufferView":view})
 ctex=g["textures"][m["pbrMetallicRoughness"]["baseColorTexture"]["index"]]
 g["textures"].append({"source":image,**({"sampler":ctex["sampler"]} if "sampler" in ctex else {})})
 m["pbrMetallicRoughness"]["metallicRoughnessTexture"]={"index":tex}
 m["pbrMetallicRoughness"]["roughnessFactor"]=1.0
 m["normalTexture"]["scale"]=.49
 replace_image("tokyo-distant-g5",D/"photo-airlight.jpg")
 for key in old.keys()-{"images","materials","bufferViews","buffers","textures"}:
  assert old[key]==g[key],key
 assert data[:binlen]==oldbin and g["bufferViews"][:len(old["bufferViews"])]==old["bufferViews"]
 assert g["textures"][:len(old["textures"])]==old["textures"]
 assert all(v==g["images"][i] for i,v in enumerate(old["images"]) if i not in allowed_images)
 assert all(v==g["materials"][i] for i,v in enumerate(old["materials"]) if i not in allowed_materials)
 data.extend(b'\0'*((-len(data))%4));g["buffers"][0]["byteLength"]=len(data)
 j=json.dumps(g,separators=(',',':'),ensure_ascii=False).encode("UTF-8")
 j=j.ljust(len(j)+(-len(j))%4,b" ")
 tok=struct.pack("<5I",0x46546c67,2,len(j)+len(data)+28,len(j),0x4e4f534a)+j+struct.pack("<2I",len(data),0x004e4942)+data
 with outfile.open("xb") as f:f.write(tok)
 return {"source":str(infile),"output":str(outfile),"mode":"AB3","inputSHA":sha(b),"outputSHA":sha(tok),
         "bytes":len(tok),"addedBytes":len(tok)-len(b),"unchangedInputBinPrefixSHA":sha(oldbin),
         "images":sorted(old["images"][i].get("name") for i in allowed_images),
         "materials":sorted(old["materials"][i]["name"] for i in allowed_materials)}
if __name__=="__main__":
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument("input",type=Path);p.add_argument("output",type=Path)
 a=p.parse_args()
 print(json.dumps(patch(a.input,a.output),ensure_ascii=False,indent=2))
