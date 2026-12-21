#!/usr/bin/env python3
"""Stage a bounded, city-only extension of unique PHOTO far plane; never public."""
import argparse,copy,hashlib,json,math,struct
from pathlib import Path
from merge_city import FAR,active,city,decode,pack,signatures,validate,refs
if not __debug__: raise RuntimeError('Assertions required')
HERE=Path(__file__).resolve().parent
sha=lambda v:hashlib.sha256(v).hexdigest()
POS=[(-48.,-9.,-72.),(55.,-9.,-72.),(55.,22.,-72.),(-48.,22.,-72.)]
UV=[(0.,1.),(1.,1.),(1.,0.),(0.,0.)]
def fetch(d,b,ai,dimensions):
 a=d['accessors'][ai]
 v=d['bufferViews'][a['bufferView']]
 assert a['componentType']==5126 and a['count']==4 and a['type']==f'VEC{dimensions}' and not a.get('byteOffset')
 off=v.get('byteOffset',0)
 assert v['byteLength']==4*dimensions*4 and not v.get('byteStride')
 return list(struct.iter_unpack('<'+'f'*dimensions,b[off:off+v['byteLength']]))
def make_accessor(g,payload,old_ai,values,minmax=False):
 a=copy.deepcopy(g['accessors'][old_ai]);v=copy.deepcopy(g['bufferViews'][a['bufferView']])
 payload.extend(b'\0'*(-len(payload)%4));v['byteOffset']=len(payload)
 for row in values:payload.extend(struct.pack('<'+'f'*len(row),*row))
 a['bufferView']=len(g['bufferViews']);g['bufferViews'].append(v)
 if minmax:
  a['min']=[min(c) for c in zip(*values)];a['max']=[max(c) for c in zip(*values)]
 ai=len(g['accessors']);g['accessors'].append(a)
 return ai
def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('source',type=Path);p.add_argument('output',type=Path)
 p.add_argument('--input-sha256',required=True)
 p.add_argument('--top-y',type=int,choices=[38,42],default=42)
 p.add_argument('--left-x',type=int,choices=[-48,-75,-80],default=-80)
 x=p.parse_args()
 assert x.output.resolve().is_relative_to(HERE),'Non-public staging only'
 raw=x.source.read_bytes();assert sha(raw)==x.input_sha256,'Stage source SHA mismatch'
 d,b=decode(raw);validate(d,b)
 root,_=active(d); li=[i for i in root if d['nodes'][i]['name']==FAR]
 assert len(li)==1
 ni=li[0]; n=d['nodes'][ni]
 assert city(n) and not ({'matrix','rotation','scale','translation','children'}&set(n)),'Guard only supports untransformed baseline photograph'
 mesh=d['meshes'][n['mesh']]
 assert len(mesh['primitives'])==1
 prim=mesh['primitives'][0]; attr=prim['attributes']
 assert set(attr)=={'POSITION','NORMAL','TEXCOORD_0'}
 assert fetch(d,b,attr['POSITION'],3)==POS
 assert fetch(d,b,attr['TEXCOORD_0'],2)==UV
 assert fetch(d,b,attr['NORMAL'],3)==[(0.,0.,1.)]*4
 assert d['accessors'][prim['indices']]['count']==6
 oldmat=d['materials'][prim['material']]
 mtrefs=list(refs('materials',oldmat))
 assert len(mtrefs)==2 and mtrefs[0][0] is oldmat['emissiveTexture'] and mtrefs[1][0] is oldmat['pbrMetallicRoughness']['baseColorTexture']
 textures0=[o[k] for o,k,h in mtrefs]
 assert len(set(textures0))==2
 textures=[d['textures'][i] for i in textures0]
 assert len({t['source'] for t in textures})==len({t['sampler'] for t in textures})==1
 texdata=d['images'][textures[0]['source']]
 tv=d['bufferViews'][texdata['bufferView']];to=tv.get('byteOffset',0)
 source_photo_sha=sha(b[to:to+tv['byteLength']])
 oldsampler=d['samplers'][textures[0]['sampler']]
 assert not (set(oldsampler)-{'magFilter','minFilter'}),oldsampler
 g=copy.deepcopy(d); payload=bytearray(b)
 points=[(x.left_x if p[0]==-48 else p[0],x.top_y if p[1]==22 else p[1],p[2]) for p in POS]
 uv=[((p[0]+48)/103,(22-p[1])/31) for p in points]
 # The unchanged interval retains the same affine projection, not a rescale.
 def invert(xx,yy):
  u=(xx-points[0][0])/(points[1][0]-points[0][0]);v=(yy-points[1][1])/(points[2][1]-points[1][1])
  return (uv[0][0]+u*(uv[1][0]-uv[0][0]),uv[1][1]+v*(uv[2][1]-uv[1][1]))
 for p,q in zip(POS,UV):assert all(math.isclose(a,c,abs_tol=1e-14) for a,c in zip(invert(*p[:2]),q))
 newmesh=copy.deepcopy(mesh); newprim=newmesh['primitives'][0]
 newprim['attributes']['POSITION']=make_accessor(g,payload,attr['POSITION'],points,True)
 newprim['attributes']['TEXCOORD_0']=make_accessor(g,payload,attr['TEXCOORD_0'],uv)
 sampler=g['samplers'].append(dict(oldsampler,wrapT=33071,**({'wrapS':33071} if x.left_x<-48 else {})))
 idx=len(g['samplers'])-1
 mat=copy.deepcopy(oldmat)
 for obj,key,_ in refs('materials',mat):
  tex=copy.deepcopy(d['textures'][obj[key]]);tex['sampler']=idx
  obj[key]=len(g['textures']);g['textures'].append(tex)
 newprim['material']=len(g['materials']);g['materials'].append(mat)
 # Append resources; no in-place change to original shared array members.
 g['nodes'][ni]['mesh']=len(g['meshes']);g['meshes'].append(newmesh)
 assert bytes(payload[:len(b)])==b
 assert all(g[k][:len(d[k])]==d[k] for k in ('meshes','materials','accessors','bufferViews','textures','samplers','images'))
 payload.extend(b'\0'*(-len(payload)%4));g['buffers'][0]['byteLength']=len(payload)
 content=pack(g,bytes(payload));e,bb=decode(content);validate(e,bb)
 a0,n0,c0=signatures(d,b);a1,n1,c1=signatures(e,bb)
 assert list(a0)==list(a1) and set(n0)==set(n1) and c0==c1
 assert {n for n in a0 if a0[n]!=a1[n]}=={FAR}
 assert {n for n in n0 if n0[n]!=n1[n]}=={FAR}
 assert e['images']==d['images'] and sha(bb[to:to+tv['byteLength']])==source_photo_sha
 assert fetch(e,bb,newprim['attributes']['POSITION'],3)==points
 assert all(abs(a-c)<1e-7 for i,j in zip(fetch(e,bb,newprim['attributes']['TEXCOORD_0'],2),uv) for a,c in zip(i,j))
 manifest=json.loads((HERE.parents[2]/'public/assets/registration-window/lightmap-manifest.json').read_text())
 recipients=[n for u in manifest['atlases'] for n in u['objects']]
 assert len(recipients)==11 and all(n0[r]==n1[r] for r in recipients)
 x.output.parent.mkdir(parents=True,exist_ok=True)
 with x.output.open('xb') as f:f.write(content)
 print(json.dumps({'sourceSha256':sha(raw),'outputSha256':sha(content),
   'retainedPhotographSha256':source_photo_sha,'originalBinaryPrefixIdentical':True,
   'onlyAlteredRoot':FAR,'verifiedOtherRootCount':len(a0)-1,
   'verifiedCameraCount':len(c0),'verifiedLightmapCount':len(recipients),
   'positionBefore':POS,'positionAfter':points,'uvBefore':UV,'uvAfter':uv,
   'exactOriginalAffineUVVerified':True,'clampSampler':e['samplers'][idx],
   'beforeBytes':len(raw),'afterBytes':len(content)},indent=2,ensure_ascii=False))
if __name__=='__main__':main()
