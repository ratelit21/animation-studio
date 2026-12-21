"""Embed the checked CC0 facade crop into four UV2 wall materials."""
import json, struct, sys
from pathlib import Path
src, jpg, dest=map(Path,sys.argv[1:])
blob=src.read_bytes()
total, n, typ=struct.unpack_from('<3I',blob,8)
assert typ==0x4e4f534a and total==len(blob)
g=json.loads(blob[20:20+n])
bs, bt=struct.unpack_from('<2I',blob,20+n)
assert bt==0x004e4942
body=blob[28+n:]
assert len(body)==bs==g['buffers'][0]['byteLength'] and bs%4==0
photo=jpg.read_bytes()
view=len(g['bufferViews']); image=len(g['images']); texture=len(g['textures'])
g['bufferViews'].append(dict(buffer=0,byteOffset=bs,byteLength=len(photo)))
g['images'].append(dict(bufferView=view,mimeType='image/jpeg',name='Chiryu Danchi CC0 exterior'))
g['textures'].append(dict(source=image,sampler=0))
keys=('entrance-service','unit','end-left','end-right')
selected=[m for m in g['materials'] if any(m['name'].startswith('Closest/G7B MAT_TMA_T_bay-'+k+'_wall ') for k in keys)]
assert len(selected)==4
for m in selected:
 pbr=m['pbrMetallicRoughness']
 pbr['baseColorTexture']=dict(index=texture,texCoord=2)
 pbr['baseColorFactor']=[.40,.46,.54,1]
 m['emissiveTexture']=dict(index=texture,texCoord=2)
 m['emissiveFactor']=[.122,.16,.205]
body+=photo+b'\0'*(-len(photo)%4)
g['buffers'][0]['byteLength']=len(body)
s=json.dumps(g,separators=(',',':'),ensure_ascii=False).encode()
s+=b' '*(-len(s)%4)
dest.write_bytes(struct.pack('<5I',0x46546c67,2,len(s)+len(body)+28,len(s),0x4e4f534a)+s+struct.pack('<2I',len(body),bt)+body)
