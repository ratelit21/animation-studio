"""One GLB overlay for controlled G5 browser comparison; never overwrites source."""
from pathlib import Path
import json,struct,sys,ast
base,addon,dst = map(Path,sys.argv[1:])
# Derive exact same allowlist as Blender source without importing bpy.
tree=ast.parse((Path(__file__).parent.parent.parent/'g6_desk.py').read_text())
exact=next(ast.literal_eval(s.value.args[0]) for s in tree.body if isinstance(s,ast.Assign) and s.targets[0].id=='REPLACE_EXACT')
pref=next(ast.literal_eval(s.value) for s in tree.body if isinstance(s,ast.Assign) and s.targets[0].id=='REPLACE_PREFIX')
def replace(name):
    name=name.split('.')[0]
    return name in exact or name.startswith(pref)
def read(p):
    b=p.read_bytes();n=struct.unpack_from('<I',b,12)[0];return json.loads(b[20:20+n]),b[28+n:]
g,source=read(base); j,extra=read(addon)
align=lambda size: (-size)%4
buf=source+b'\0'*align(len(source))+extra+b'\0'*align(len(extra))
orig={k:len(g.setdefault(k,[])) for k in ('bufferViews','accessors','images','samplers','textures','materials','meshes','nodes')}
s=g['scenes'][g.get('scene',0)]['nodes']
merged={'STATIC_props_PROP | painted green pencil case.001'}
gone=[i for i in s if replace(g['nodes'][i].get('name','')) or g['nodes'][i].get('name','') in merged]
assert gone and all((g['nodes'][i]['name'].startswith('PROP_') or g['nodes'][i]['name'] in merged) and 'children' not in g['nodes'][i] for i in gone)
kept=[i for i in s if i not in gone]
manifest=json.loads(base.with_name('lightmap-manifest.json').read_text())
assert not ({g['nodes'][i]['name'] for i in gone}&{o for a in manifest['atlases'] for o in a['objects']})
for v in j['bufferViews']:
    assert v['buffer']==0;v['byteOffset']=v.get('byteOffset',0)+len(source)+align(len(source))
for v in j['accessors']:
    assert 'sparse' not in v;v['bufferView']+=orig['bufferViews']
for v in j.get('images',[]):v['bufferView']+=orig['bufferViews']
for t in j.get('textures',[]):
    assert 'extensions' not in t
    t['source']+=orig['images']
    if 'sampler' in t:t['sampler']+=orig['samplers']
def matwalk(obj):
    if isinstance(obj,dict):
        for k,v in obj.items():
            if k.endswith('Texture') and isinstance(v,dict) and 'index' in v:v['index']+=orig['textures']
            else:matwalk(v)
    elif isinstance(obj,list):
        for v in obj:matwalk(v)
for m in j['materials']:matwalk(m)
for m in j['meshes']:
    for p in m['primitives']:
        assert 'extensions' not in p
        for k in p['attributes']:p['attributes'][k]+=orig['accessors']
        if 'indices' in p:p['indices']+=orig['accessors']
        if 'material' in p:p['material']+=orig['materials']
for n in j['nodes']:
    assert n['name'].startswith('G6_desk_') and 'mesh' in n and 'camera' not in n
    n['mesh']+=orig['meshes']
    if 'children' in n:n['children']=[k+orig['nodes'] for k in n['children']]
for k in orig:g[k].extend(j.get(k,[]))
g['scenes'][g.get('scene',0)]['nodes']=kept+[i+orig['nodes'] for i in j['scenes'][j.get('scene',0)]['nodes']]
g['buffers'][0]['byteLength']=len(buf)
for e in j.get('extensionsUsed',[]):
    if e not in g.setdefault('extensionsUsed',[]):g['extensionsUsed'].append(e)
assert not j.get('extensionsRequired')
b=json.dumps(g,separators=(',',':'),ensure_ascii=False).encode();b+=b' '*align(len(b))
with dst.open('xb') as f:f.write(struct.pack('<5I',0x46546c67,2,len(b)+len(buf)+28,len(b),0x4e4f534a)+b+struct.pack('<2I',len(buf),0x004e4942)+buf)
print('Overlay:',len(extra),'bytes / removed scene nodes:',len(gone),' / added:',len(j['nodes']))
