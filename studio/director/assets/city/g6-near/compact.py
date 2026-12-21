"""Lossy on new baked image only; no geometry/alpha texture rewriting. Keep v1 asset IDs."""
from io import BytesIO
from pathlib import Path
import struct,json,sys
from PIL import Image
p=Path(sys.argv[1]);out=Path(sys.argv[2]); raw=p.read_bytes()
n=struct.unpack_from('<I',raw,12)[0];j=json.loads(raw[20:20+n]);b=raw[n+28:]; d=bytearray()
views={}
for i in j['images']:
 if 'day-for-night' not in i['name']: continue
 assert i['mimeType']=='image/jpeg';views[i['bufferView']]=1024
assert len(views)==1
for k,v in enumerate(j['bufferViews']):
 start=v.get('byteOffset',0);data=b[start:start+v['byteLength']]
 if k in views:
  with Image.open(BytesIO(data)) as im:
   im.thumbnail((views[k],views[k]),Image.Resampling.LANCZOS)
   res=BytesIO();im.save(res,'JPEG',quality=92,optimize=True,subsampling=0);data=res.getvalue()
 while len(d)%4:d.append(0)
 v['byteOffset']=len(d);v['byteLength']=len(data);d.extend(data)
while len(d)%4:d.append(0)
j['buffers'][0]['byteLength']=len(d)
text=json.dumps(j,separators=(',',':'),ensure_ascii=False).encode()
text=text.ljust(len(text)+(-len(text))%4,b' ')
out.write_bytes(struct.pack('<5I',0x46546c67,2,len(text)+len(d)+28,len(text),0x4e4f534a)+text+struct.pack('<2I',len(d),0x004e4942)+d)
print(f'{p.name} {len(raw)} -> {len(d)+len(text)+28} bytes, only near facade atlas downscaled')
