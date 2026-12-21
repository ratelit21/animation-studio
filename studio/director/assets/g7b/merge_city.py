#!/usr/bin/env python3
"""Fail-closed city root replacement; reuse audited G6 graph/ref and BIN semantics."""
import argparse,copy,hashlib,json,sys
from pathlib import Path
if not __debug__:raise RuntimeError('Assertions required')
HERE=Path(__file__).resolve().parent
REPO=HERE.parents[3]
sys.path.insert(0,str(REPO/'.project/evidence/g6/perf'))
from audit_glb import audit,decode,KNOWN
from prune_g6_city import GROUPS,ROOT,pack,refs
sha=lambda v:hashlib.sha256(v).hexdigest()
PIN={'6aa6943ff56ca72ae3e93f1c9a6b79ee780ed239d06a10ebc04bb8485d8fa874','d25e6ec390bf6d5c1ba021ed7059705fde846e9b20f1c0091379fa4e5d46a199'}
TABLES=tuple(g for g in GROUPS if g not in ('scenes','cameras'))
FAR='CITY_05_air_G5 remote graded photographic atmosphere'
REQUIRED={'GFX_display','HIT_tablet','PROP_program_printed_face','PROP_contacts_printed_face'}
def city(n):return n['name'].startswith('CITY_') and n.get('extras',{}).get('atelier_section')=='city'
def validate(d,b,module=False):
 assert set(d)<=ROOT and len(d['scenes'])==1 and d.get('scene',0)==0
 used=set(d.get('extensionsUsed',()))
 assert set(d.get('extensionsRequired',()))<=used<=KNOWN
 assert len(d['buffers'])==1 and set(d['buffers'][0])<={'byteLength','name'}
 assert 0<=len(b)-d['buffers'][0]['byteLength']<=3
 def walk(x):
  if isinstance(x,list):
   for y in x:walk(y)
  elif isinstance(x,dict):
   assert set(x.get('extensions',{}))<=used
   for k,v in x.items():
    if k!='extras':walk(v)
 walk(d)
 for k in GROUPS:
  for x in d.get(k,[]):
   for o,n,h in refs(k,x):
    i=o[n];assert type(i) is int and 0<=i<len(d.get(h,[])),(k,h,i)
 for v in d['bufferViews']:
  o=v.get('byteOffset',0);assert v.get('buffer')==0 and 0<=o<=len(b)-v['byteLength']
 if module:
  assert not d.get('cameras') and all('children' not in n and 'camera' not in n and 'mesh' in n and city(n) for n in d['nodes'])
  assert sorted(d['scenes'][0]['nodes'])==list(range(len(d['nodes'])))
  assert all(x.get('mimeType') in ('image/png','image/jpeg') for x in d.get('images',[]))
  for p in (p for m in d['meshes'] for p in m['primitives']):
   assert p.get('mode',4)==4 and 'material' in p and {'POSITION','NORMAL','TEXCOORD_0'}<=p['attributes'].keys(),p
def active(d):
 used={g:set() for g in GROUPS}
 def add(g,i):
  if i not in used[g]:
   used[g].add(i)
   for o,k,h in refs(g,d[g][i]):add(h,o[k])
 add('scenes',0)
 for i in range(len(d.get('cameras',[]))):add('cameras',i)
 names=[d['nodes'][i]['name'] for i in used['nodes']]
 assert len(set(names))==len(names) and all(names),'Ambiguous active names'
 roots=d['scenes'][0]['nodes'];assert len(set(roots))==len(roots)
 return roots,used
def signatures(d,b):
 cache={}; visiting=set()
 def f(k,i):
  if (k,i) in cache:return cache[k,i]
  assert (k,i) not in visiting,'Cyclic graph'
  visiting.add((k,i))
  x=copy.deepcopy(d[k][i])
  for o,key,h in refs(k,x):o[key]=f(h,o[key])
  if k in ('images','accessors') and 'bufferView' in x:
   v=d['bufferViews'][x['bufferView']];off=v.get('byteOffset',0);n=v['byteLength']
   x['bufferView']={'length':n,'sha256':sha(b[off:off+n]),'stride':v.get('byteStride'),'target':v.get('target')}
  visiting.remove((k,i))
  cache[k,i]=sha(json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False).encode())
  return cache[k,i]
 root,seen=active(d)
 return ({d['nodes'][i]['name']:f('nodes',i) for i in root},
         {d['nodes'][i]['name']:f('nodes',i) for i in seen['nodes']},
         [f('cameras',i) for i in range(len(d.get('cameras',[])))])
def main():
 p=argparse.ArgumentParser(description=__doc__)
 for t in ('base','module','output'):p.add_argument(t,type=Path)
 p.add_argument('--module-sha256',required=True)
 p.add_argument('--remove-root',action='append',required=True)
 p.add_argument('--control',action='store_true')
 p.add_argument('--move-far-x',type=int,choices=[0,24])
 a=p.parse_args()
 assert a.output.resolve().is_relative_to(HERE),'Non-public staging only'
 raw=a.base.read_bytes();delta=a.module.read_bytes()
 assert sha(raw) in PIN,'G7 locked baseline hash mismatch'
 assert sha(delta)==a.module_sha256,'Module hash mismatch'
 old,ob=decode(raw);add,ab=decode(delta)
 validate(old,ob);validate(add,ab,module=True)
 roots,u=active(old); extra,_=active(add)
 names=a.remove_root
 oldmap={old['nodes'][i]['name']:i for i in roots}
 assert len(set(names))==len(names)
 assert all(n in oldmap and city(old['nodes'][oldmap[n]]) and 'children' not in old['nodes'][oldmap[n]] for n in names),'Remove only exact active flat city roots'
 removed={oldmap[n] for n in names}
 remaining={old['nodes'][i]['name'] for i in u['nodes']-removed}
 assert not any(n['name'] in remaining for n in add['nodes']),'Replacement name collision'
 d=copy.deepcopy(old)
 if a.move_far_x:
  assert not a.control and FAR in oldmap and FAR not in names and oldmap[FAR] in roots
  basefar=old['nodes'][oldmap[FAR]]
  assert city(basefar) and 'mesh' in basefar and not ({'matrix','translation','children'}&set(basefar)), 'Unexpected baseline far plane'
  assert sum(n['name']==FAR for n in old['nodes'])==1
 offsets={k:len(d.get(k,[])) for k in (*TABLES,'bufferViews')}
 b=bytearray(ob);b.extend(b'\0'*(-len(b)%4));offset=len(b);b.extend(ab);b.extend(b'\0'*(-len(b)%4))
 for k in (*TABLES,'bufferViews'):
  if add.get(k):d.setdefault(k,[])
  for x in copy.deepcopy(add.get(k,[])):
   if k=='bufferViews':x['byteOffset']=x.get('byteOffset',0)+offset
   else:
    for o,key,h in refs(k,x):o[key]+=offsets[h]
    if k in ('images','accessors') and 'bufferView' in x:x['bufferView']+=offsets['bufferViews']
   d[k].append(x)
 newroots=[i+offsets['nodes'] for i in extra];newnames=[add['nodes'][i]['name'] for i in extra]
 assert len(set(newnames))==len(newnames)
 if set(names)==set(newnames):
  ordered=dict(zip(newnames,newroots))
  d['scenes'][0]['nodes']=[ordered[old['nodes'][i]['name']] if i in removed else i for i in roots]
 else:d['scenes'][0]['nodes']=[i for i in roots if i not in removed]+newroots
 for k in ('extensionsUsed','extensionsRequired'):
  for e in add.get(k,[]):
   if e not in d.setdefault(k,[]):d[k].append(e)
 d['buffers'][0]['byteLength']=len(b)
 assert bytes(b[:len(ob)])==ob and all(old[k]==d[k][:len(old[k])] for k in (*TABLES,'bufferViews') if k in old)
 if a.move_far_x:d['nodes'][oldmap[FAR]]['translation']=[a.move_far_x,0,0]
 _,u=active(d)
 assert set(range(len(d['nodes'])))-u['nodes']==removed,'Unapproved dead node'
 inverse={g:sorted(u[g]) for g in GROUPS}
 mapping={g:{x:i for i,x in enumerate(v)} for g,v in inverse.items()}
 for g,ids in inverse.items():
  if g not in d:continue
  d[g]=[d[g][i] for i in ids]
  for x in d[g]:
   for o,k,h in refs(g,x):o[k]=mapping[h][o[k]]
 staged=pack(d,bytes(b))
 result,proof=audit(staged)
 final,fb=decode(result);validate(final,fb)
 rb,nb,cb=signatures(old,ob);ra,na,ca=signatures(add,ab)
 if a.move_far_x:
  nodes=[n for n in final['nodes'] if n['name']==FAR]
  assert len(nodes)==1 and nodes[0].pop('translation')==[a.move_far_x,0,0]
  assert 'matrix' not in nodes[0]
 rf,nf,cf=signatures(final,fb)
 assert set(rf)==(set(rb)-set(names))|set(newnames)
 assert all(rf.get(k)==v for k,v in rb.items() if k not in names)
 assert all(rf.get(k)==v for k,v in ra.items())
 stable={k:v for k,v in nb.items() if k not in names}
 assert all(nf.get(k)==v for k,v in stable.items()),'Retained payload changed'
 manifest=json.loads((a.base.parent/'lightmap-manifest.json').read_text())
 receivers=[n for u in manifest['atlases'] for n in u['objects']]
 assert len(receivers)==11 and (set(receivers)|REQUIRED)<=stable.keys()
 assert len(cb)==4 and cb==cf and len([n for n in stable if n.startswith('CAM_')])==4
 if a.control:assert list(rb.items())==list(rf.items()),'Control graph or root order changed'
 a.output.parent.mkdir(parents=True,exist_ok=True)
 with a.output.open('xb') as f:f.write(result)
 print(json.dumps({'baseSha256':sha(raw),'moduleSha256':sha(delta),'outputSha256':sha(result),
  'baseBytes':len(raw),'moduleBytes':len(delta),'outputBytes':len(result),'removedRoots':names,'addedRoots':newnames,
  'controlAllOrderedRootSignaturesIdentical':bool(a.control),'verifiedRetainedNodeCount':len(stable),
  'verifiedRetainedNonCityRootCount':sum(not city(old['nodes'][i]) for i in roots),
  'cameraDigests':cf,'lightmapReceivers':{k:stable[k] for k in receivers},
  'physicalBindings':{k:stable[k] for k in sorted(REQUIRED)},'verifiedExactViewPayloads':True,
  'approvedCityTransform':{'name':FAR,'translationBefore':None,'translationAfter':[a.move_far_x,0,0],'inverseNormalizedPayloadIdentical':True} if a.move_far_x else None,
  'removedUnreachableAndDeduplicatedBytes':len(staged)-len(result),
  'retainedRoots':{k:v for k,v in rb.items() if k not in names}},ensure_ascii=False,indent=2))
if __name__=='__main__':main()
