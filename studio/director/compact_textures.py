"""Stage a GLB image-only compaction. No dependency changes, no production replacement."""
import argparse
import copy
import hashlib
import json
import math
from pathlib import Path
import struct
import subprocess
import tempfile

TARGET = {
    **{f'{stem}_{suffix}_2k': (512, role)
       for stem in ('stationery_supplies','binder_notebook')
       for suffix,role in [('nor_gl','normal'),('diff','albedo'),('arm','data')]},
    'birch_sanded': (1536, 'albedo'),
    'birch_fibre': (768, 'normal'),
}


def command(tool, *args, data=None):
    return subprocess.run([tool,*map(str,args)],input=data,stdout=subprocess.PIPE,check=True).stdout


def load(raw):
    assert struct.unpack_from('<4sII',raw) == (b'glTF',2,len(raw))
    j, tag = struct.unpack_from('<I4s',raw,12)
    assert tag == b'JSON'
    n, tag = struct.unpack_from('<I4s',raw,20+j)
    assert tag == b'BIN\x00' and 28+j+n == len(raw)
    return json.loads(raw[20:20+j]),raw[28+j:]


def blob(binary,bv):
    assert bv['buffer']==0
    start=bv.get('byteOffset',0)
    return binary[start:start+bv['byteLength']]


def use(doc):
    by_image = {}
    def scan(value, material, prefix=''):
        if not isinstance(value,dict):
            return
        for key,v in value.items():
            name=f'{prefix}/{key}'
            if isinstance(v,dict) and key.endswith('Texture') and 'index' in v:
                tex=doc['textures'][v['index']]
                by_image.setdefault(tex['source'],[]).append((name,material.get('alphaMode','OPAQUE'),material['name']))
            elif isinstance(v,dict):
                scan(v,material,name)
    for m in doc['materials']:
        scan(m,m)
    return by_image


def dims(tool, data):
    w,h,opaque=command(tool,'identify','-format','%w %h %[opaque]','-',data=data).decode().split()
    return int(w),int(h),opaque.lower()=='true'


def resize(tool, image, old, size, role, slots):
    w,h,opaque=old
    ratio=size/max(w,h)
    dest=(max(1,round(w*ratio)),max(1,round(h*ratio)))
    scale=[f'{dest[0]}x{dest[1]}!']
    if role=='normal':
        assert opaque and all(path.endswith('/normalTexture') for path,_,_ in slots),slots
        pixels=bytearray(command(tool,'-','-alpha','off','-set','colorspace','RGB',
                                  '-filter','Triangle','-resize',*scale,'-depth','8','rgb:-',data=image))
        assert len(pixels)==math.prod(dest)*3
        for i in range(0,len(pixels),3):
            x,y,z=(pixels[i+k]/127.5-1 for k in range(3))
            inv=1/max(math.sqrt(x*x+y*y+z*z),1e-8)
            vals=(x*inv,y*inv,z*inv)
            pixels[i:i+3]=bytes(min(255,max(0,round((v+1)*127.5))) for v in vals)
        out=command(tool,'-size',f'{dest[0]}x{dest[1]}','-depth','8','rgb:-','-strip','PNG24:-',data=pixels)
        return out,'image/png',dest
    if role=='data':
        assert all(path.endswith(('/metallicRoughnessTexture','/occlusionTexture')) for path,_,_ in slots),slots
        out=command(tool,'-','-set','colorspace','RGB','-filter','Triangle','-resize',*scale,
                    '-strip','PNG24:-',data=image) if opaque else command(tool,'-','-set','colorspace','RGB',
                    '-filter','Triangle','-resize',*scale,'-strip','PNG32:-',data=image)
        return out,'image/png',dest
    assert role=='albedo'
    is_base=bool(slots) and all(path.endswith('/baseColorTexture') for path,_,_ in slots)
    jpeg=opaque and is_base and all(alpha=='OPAQUE' for _,alpha,_ in slots)
    fmt=['-sampling-factor','4:4:4','-quality','90','jpg:-'] if jpeg else ['PNG32:-']
    out=command(tool,'-','-colorspace','RGB','-filter','Lanczos','-resize',*scale,
                '-colorspace','sRGB','-strip',*fmt,data=image)
    return out,('image/jpeg' if jpeg else 'image/png'),dest


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--magick',default='magick')
    parser.add_argument('--profile',choices=('director','g5'),default='director',
                        help='g5 protects all new hero and paper materials; only inherited stationery/maps shrink')
    a=parser.parse_args()
    target=TARGET if a.profile=='director' else {k:v for k,v in TARGET.items() if not k.startswith('birch_')}
    raw=a.source.read_bytes()
    source,binary=load(raw)
    doc=copy.deepcopy(source)
    slots=use(doc)
    image_bv={}
    rows=[]
    for i,image in enumerate(doc['images']):
        bv=image['bufferView']
        assert bv not in image_bv
        before=blob(binary,doc['bufferViews'][bv])
        w,h,opaque=old=dims(a.magick,before)
        name=image['name']
        if name in target:
            out,mime,d=resize(a.magick,before,old,*target[name],slots.get(i,[]))
            assert dims(a.magick,out)[:2]==d
            image['mimeType']=mime
        else:
            out,d=before,(w,h)
        image_bv[bv]=out
        rows.append({'name':name,'dimensions':[w,h],'stagedDimensions':d,'inputBytes':len(before),
                     'stagedBytes':len(out),'slotUses':slots.get(i,[]),'kind':target.get(name,(0,'unchanged'))[1]})
    assert set(target)=={r['name'] for r in rows if r['kind']!='unchanged'}
    payload=bytearray()
    for i,bv in enumerate(doc['bufferViews']):
        out=image_bv[i] if i in image_bv else blob(binary,source['bufferViews'][i])
        payload.extend(b'\x00'*((-len(payload))%4))
        bv['byteOffset']=len(payload)
        bv['byteLength']=len(out)
        payload.extend(out)
    payload.extend(b'\x00'*((-len(payload))%4))
    doc['buffers'][0]['byteLength']=len(payload)
    head=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
    head+=b' '*((-len(head))%4)
    packed=(struct.pack('<4sII',b'glTF',2,28+len(head)+len(payload))+
            struct.pack('<I4s',len(head),b'JSON')+head+
            struct.pack('<I4s',len(payload),b'BIN\x00')+payload)
    final,fb=load(packed)
    assert set(source)==set(final)
    for key in source.keys()-{'images','bufferViews','buffers'}:
        assert source[key]==final[key],key
    for i,v in enumerate(source['bufferViews']):
        if i not in image_bv:
            assert blob(binary,v)==blob(fb,final['bufferViews'][i]),i
    for i,image in enumerate(source['images']):
        if image['name'] not in target:
            assert blob(binary,source['bufferViews'][image['bufferView']])==blob(fb,final['bufferViews'][image['bufferView']])
    def mip(key):
        return round(sum(math.prod(r[key])*4*4/3 for r in rows))
    report={'sourceSha256':hashlib.sha256(raw).hexdigest(),'stagedSha256':hashlib.sha256(packed).hexdigest(),
            'sourceGlbBytes':len(raw),'stagedGlbBytes':len(packed),'sourcePbrRgba8MipBytes':mip('dimensions'),
            'stagedPbrRgba8MipBytes':mip('stagedDimensions'),'images':rows,
            'nonImageBinaryAndSceneSemanticsIdentical':True,'visualStatus':'Unverified; G4 paired browser A/B required'}
    a.output.mkdir(parents=True,exist_ok=False)
    (a.output/'studio.glb').write_bytes(packed)
    (a.output/'performance.json').write_text(json.dumps(report,indent=2)+'\n')

if __name__=='__main__':
    main()
