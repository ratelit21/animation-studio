"""Compare exact high-sample layout + two denoise candidates; no scene changes."""
import json,sys
from pathlib import Path
import numpy as np
from scipy import ndimage
import refine_lightmaps as f

base=f.BASE;stage=f.STAGE;proof=f.PROOF
orig=json.loads((base/'lightmap-manifest.json').read_text())
refined=json.loads((stage/'spp128'/'lightmap-manifest.json').read_text())
assert [a['objects'] for a in orig['atlases']]==[a['objects'] for a in refined['atlases']]
bl=json.loads((stage/'spp128'/'uv1-blender.json').read_text())
g,b=f.glb_info(base/'studio.glb')
named={n.get('name'):n for n in g['nodes']}
oidn=stage/'oidn48';oidn.mkdir(exist_ok=True)
report={}
for atlas in orig['atlases']:
    key,res=atlas['id'],atlas['size']
    name=atlas['file']
    fields={
      'raw48':f.rgb_exr(base/name),
      'chart48':f.rgb_exr(stage/'uv48'/name),
      'raw128':f.rgb_exr(stage/'spp128'/name),
    }
    # Blender compositor output uses linear float; OpenCV reads exact HDR values.
    frames=np.load(stage/'uv48'/f'{key}-charts.npz')
    labels,owner=frames['labels'],frames['owner']
    d=f.rgb_exr(stage/'oidn-scratch'/f'{key}-oidn-full.exr')
    od=np.zeros_like(d)
    assert d.shape==fields['raw48'].shape
    for i,area in enumerate(ndimage.find_objects(owner),1):
        if not area: continue
        own=owner[area]==i
        core=(labels[area]==i) & (fields['raw48'][area].max(axis=2)>.00001)
        if not core.any(): continue
        raw=fields['raw48'][area][core];v=d[area][core]
        scale=np.clip((raw.mean(axis=0)+1e-8)/(v.mean(axis=0)+1e-8),.9,1.10)
        od[area][own]=d[area][own]*scale
    f.write_exr(oidn/name,od)
    fields['oidn48']=od
    item={'exactUV1MaskPixelDiff':{name:0 for name in atlas['objects']}}
    for name in atlas['objects']:
        uv,ps=zip(*f.primitives(g,b,named[name]))
        actual=f.mask_of(np.concatenate(uv),res)
        other=f.mask_of(np.array(bl[key][name]),res)
        item['exactUV1MaskPixelDiff'][name]=int(np.bitwise_xor(actual,other).sum())
        assert not item['exactUV1MaskPixelDiff'][name],(key,name,item)
        focus=(('AR_window_parapet','AR_window_lintel','AR_left_board_2_1') if key=='shell' else ('DESK_ply_17',))
        if name not in focus: continue
        uv=np.concatenate(uv);pp=np.concatenate(ps)
        axis=1 if key=='top' else (0 if name.startswith('AR_left_board') else 2)
        loc=pp[:,:,axis];front=np.all(np.abs(loc-loc.max())<.0010,axis=1)
        mask=f.largest(f.mask_of(uv[front],res))
        xs,ys=f.crop_aabb(mask)
        sample=ndimage.binary_erosion(mask,iterations=6)
        yy,xx=np.indices(mask.shape)
        if key=='shell':
            center=((ys.start+ys.stop)//2,(xs.start+xs.stop)//2)
            sample &= (np.abs(xx-center[0])<max(8,(ys.stop-ys.start)*.31)) & (np.abs(yy-center[1])<max(8,(xs.stop-xs.start)*.34))
        item[name]={k:f.norm_details(v,sample) for k,v in fields.items()}
        candidates=list(fields)
        thumbs=[f.crop_preview(fields[k][xs,ys]) for k in candidates]
        w,h=thumbs[0].size
        # Rotate a thin chart only in this label/contact sheet, never in the atlas.
        if h>2*w:
            thumbs=[t.transpose(f.Image.Transpose.ROTATE_90) for t in thumbs];w,h=thumbs[0].size
        card=f.Image.new('RGB',(max(332,w),4*(h+20)),'#262626')
        draw=f.ImageDraw.Draw(card)
        for k,t in enumerate(thumbs):
            draw.text((6,k*(h+20)+3),f'{name}   {candidates[k]}',fill='white')
            card.paste(t,(0,k*(h+20)+19))
        card.save(proof/f'witness-{name}.png')
    if key=='top':
        n=named['DESK_ply_17']
        item['rightEaselFoot']={}
        for k,v in fields.items():
            item['rightEaselFoot'][k]=f.projected_foot(g,b,n,None,fields['raw48'],v)['clean']
    report[key]=item
(oidn/'lightmap-manifest.json').write_text(json.dumps({**orig,'refinement':'HDR OIDN with 12px chart border and per-chart DC correction'},indent=2))
(proof/'compare-raw-48-128-and-filters.json').write_text(json.dumps(report,indent=2))
for k,atlas in report.items():
    print(k,{name:{path:round(vals['highpassMADRel'],4) for path,vals in stats.items() if isinstance(vals,dict) and vals.get('highpassMADRel')} for name,stats in atlas.items()})
print('easel',report['top']['rightEaselFoot'])
