"""Readonly-in/isolated-out fixture: exact physical contact page, anchor and bound batch submesh."""
import json,struct,sys,math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from contacts_layout import DX,DY,PX,PY,PROOF
src,dst=map(Path,sys.argv[1:])
raw=src.read_bytes();jl=struct.unpack_from('<I',raw,12)[0]
g=json.loads(raw[20:20+jl]); buf=bytearray(raw[28+jl:])
nd={n['name']:n for n in g['nodes']}
hit=nd['HIT_contacts']
assert hit['translation']==[0.8100000023841858,0.7870000004768372,-0.9399999976158142]
hit['translation'][0]+=DX;hit['translation'][2]-=DY
face=nd['PROP_contacts_printed_face']
assert not any(k in face for k in ('rotation','scale','translation','matrix'))
face['translation']=[DX,0,-DY]
for name in PROOF:
    o=nd[name]
    assert not any(k in o for k in ('rotation','scale','translation','matrix'))
    o['translation']=[PX,0,-PY]
batch=nd['STATIC_props_PROP | plain buff pages.001']
assert not any(k in batch for k in ('scale','matrix'))
ss=batch['rotation'][1];cc=batch['rotation'][3]; c=cc*cc-ss*ss;s=2*ss*cc
x,y,z=batch['translation']
attr=g['meshes'][batch['mesh']]['primitives'][0]['attributes']
i=attr['POSITION']; assert sum(p['attributes']['POSITION']==i for m in g['meshes'] for p in m['primitives'])==1
a=g['accessors'][i];v=g['bufferViews'][a['bufferView']]
assert a['componentType']==5126 and a['type']=='VEC3' and v.get('byteStride',12)==12
start=v.get('byteOffset',0)+a.get('byteOffset',0)
move=0; vv=[]; ids=set()
for j in range(a['count']):
    j0=start+j*12;l,r,t=struct.unpack_from('<3f',buf,j0)
    X,Y,Z=x+c*l+s*t, y+r, z-s*l+c*t
    if .724<X<.896 and .774<Y<.787 and -1.001<Z<-.879:
        l+=c*DX+s*DY;t+=s*DX-c*DY
        struct.pack_into('<3f',buf,j0,l,r,t);move+=1;ids.add(j)
    vv.append((l,r,t))
print("Contact source support batch vertices selected:",move,"of",a["count"])
assert move==372
ind=g['accessors'][g['meshes'][batch['mesh']]['primitives'][0]['indices']]
v=g['bufferViews'][ind['bufferView']]
f={5123:'H',5125:'I'}[ind['componentType']]
ii=struct.unpack_from('<'+f*ind['count'],buf,v.get('byteOffset',0)+ind.get('byteOffset',0))
assert all(sum(int(k in ids) for k in ii[j:j+3]) in (0,3) for j in range(0,len(ii),3))
art=next(q for q in g['images'] if q.get('name')=='contacts')
tex=Path(__file__).with_name('contact-print.jpg').read_bytes()
buf+=b'\0'*((-len(buf))%4)
art['bufferView']=len(g['bufferViews'])
g['bufferViews'].append({'buffer':0,'byteOffset':len(buf),'byteLength':len(tex)})
buf+=tex+b'\0'*((-len(tex))%4)
g['buffers'][0]['byteLength']=len(buf)
a['min']=[min(s[k] for s in vv) for k in range(3)]
a['max']=[max(s[k] for s in vv) for k in range(3)]
b=json.dumps(g,separators=(',',':'),ensure_ascii=False).encode();b+=b' '*((-len(b))%4)
with dst.open('xb') as f:f.write(struct.pack('<5I',0x46546c67,2,len(b)+len(buf)+28,len(b),0x4e4f534a)+b+struct.pack('<2I',len(buf),0x004e4942)+buf)
print('Contact bound edges moved vertices',move)
