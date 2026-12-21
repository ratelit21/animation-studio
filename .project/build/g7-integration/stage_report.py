#!/usr/bin/env python3
"""Read-only report over an approved staged G7 replacement, paired by profile."""
import json,sys,hashlib
from pathlib import Path
from merge_city import decode,validate,signatures,active,city

sha=lambda b:hashlib.sha256(b).hexdigest()
stage=Path(sys.argv[1]); base=Path('public/assets/registration-window')
proofs=Path(sys.argv[2])
files=['studio.glb','studio-compact.glb']
def stats(d,indices):
 counts={'roots':0,'primitives':0,'triangles':0,'alphaBlendPrimitives':0}
 for i in indices:
  n=d['nodes'][i];counts['roots']+=1
  if 'mesh' not in n:continue
  for p in d['meshes'][n['mesh']]['primitives']:
   counts['primitives']+=1
   assert p.get('mode',4)==4
   ia=p.get('indices',p['attributes']['POSITION'])
   assert d['accessors'][ia]['count']%3==0
   counts['triangles']+=d['accessors'][ia]['count']//3
   m=d['materials'][p['material']] if 'material' in p else {}
   counts['alphaBlendPrimitives']+=int(m.get('alphaMode')=='BLEND')
 return counts
out=[]
for file in files:
 a=(base/file).read_bytes();b=(stage/file).read_bytes()
 d,ab=decode(a);e,bb=decode(b)
 validate(d,ab);validate(e,bb)
 pr=json.loads((proofs/(file+'.json')).read_text())
 t=pr.get('approvedCityTransform')
 if t:
  from merge_city import FAR
  assert t=={'name':FAR,'translationBefore':None,'translationAfter':[24,0,0],'inverseNormalizedPayloadIdentical':True}
  ns=[n for n in e['nodes'] if n['name']==FAR]
  assert len(ns)==1 and ns[0].pop('translation')==[24,0,0]
 assert (pr['baseSha256'],pr['outputSha256'])==(sha(a),sha(b))
 ar,an,ac=signatures(d,ab);br,bn,bc=signatures(e,bb)
 rem=set(pr['removedRoots']);add=set(pr['addedRoots'])
 root_before={d['nodes'][i]['name']:i for i in active(d)[0]}
 root_after={e['nodes'][i]['name']:i for i in active(e)[0]}
 assert set(root_before)-rem==set(root_after)-add
 assert all(br[x]==ar[x] for x in set(root_before)-rem)
 stat_a=stats(d,[root_before[n] for n in rem]); stat_b=stats(e,[root_after[n] for n in add])
 noncity=sum(not city(d['nodes'][i]) for i in root_before.values())
 out.append({'file':file,'bytesBefore':len(a),'bytesAfter':len(b),'byteDelta':len(b)-len(a),
  'shaBefore':sha(a),'shaAfter':sha(b),'moduleSha256':pr['moduleSha256'],
  'unchangedNonCityRoots':noncity,'unchangedCameras':len(ac),'unchangedLightmapRecipients':len(pr['lightmapReceivers']),
  'changedOnlyApprovedCityRoots':True,'approvedCityTransform':t,'exactRemainingAppearancePayload':True,
  'removedStatically':stat_a,'addedStatically':stat_b,
  'primitiveDelta':stat_b['primitives']-stat_a['primitives'],'triangleDelta':stat_b['triangles']-stat_a['triangles'],
  'note':'Static primitive counts are geometry estimates only; browser visibility and actual draw calls measured separately.'})
print(json.dumps(out,indent=2,ensure_ascii=False))
