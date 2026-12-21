#!/usr/bin/env python3
"""Finalize the already-gated HDR bundle without editing source Blender/GLB.
Run refine_lightmaps.py with --base <export> --tag g5 before OIDN; then
Blender --background --threads 4 --python refine_lightmaps.oidn.py -- <scratch> <g5 chart directory>
and this script: <gltf export> <chart> <scratch> <probe> <fresh output>.
"""
import argparse,json,hashlib,shutil
from pathlib import Path
import numpy as np
from scipy import ndimage
import refine_lightmaps as f

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('export',type=Path);p.add_argument('charts',type=Path);p.add_argument('oidn',type=Path)
p.add_argument('probe',type=Path);p.add_argument('out',type=Path)
p.add_argument('--compact',type=Path)
a=p.parse_args()
p1=json.loads((a.export/'export-preparation.json').read_text())
p2=json.loads((a.export/'lightmap-manifest.json').read_text())
r=json.loads((a.probe/'rig.json').read_text())
assert p1["inputSha256"]==r["acceptedMaster"],"export/probe source mismatch"
g,b=f.glb_info(a.export/'studio.glb')
assert "GFX_display" in (n.get("name") for n in g["nodes"])
a.out.mkdir(parents=True,exist_ok=False)
shutil.copyfile(a.export/'studio.glb',a.out/'studio.glb')
shutil.copyfile(a.export/'export-preparation.json',a.out/'export-preparation.json')
shutil.copyfile(a.probe/r['env'],a.out/r['env'])
shutil.copyfile(a.probe/'rig.json',a.out/'rig.json')
provenance={}
for atlas in p2['atlases']:
 key,name=atlas['id'],atlas['file']
 raw=f.rgb_exr(a.export/name);den=f.rgb_exr(a.oidn/f'{key}-oidn-full.exr')
 masks=np.load(a.charts/f'{key}-charts.npz')
 assert den.shape==raw.shape and raw.shape[0]==atlas['size']
 labels,owner=masks['labels'],masks['owner'];refined=np.zeros_like(den)
 fallback=f.rgb_exr(a.charts/name)
 chart_count=0;good=0;residue=[];fallback_count=0
 for i,area in enumerate(ndimage.find_objects(owner),1):
    if not area:continue
    promote=owner[area]==i
    core=(labels[area]==i)&(raw[area].max(axis=2)>.00001)
    if not core.any():continue
    src=raw[area][core];out=den[area][core]
    scale=np.clip((src.mean(axis=0)+1e-8)/(out.mean(axis=0)+1e-8),.9,1.10)
    w=f.W
    a1=src.mean(axis=0)@w;a2=(out*scale).mean(axis=0)@w
    shift=abs(float(a1-a2))/(float(a1)+1e-5)
    if shift>.18:
       # Tiny or disconnected charts can be interpreted as noise by OIDN.
       # Retain the chart-local robust result (with its own safe padding).
       refined[area][promote]=fallback[area][promote]
       a2=fallback[area][core].mean(axis=0)@w
       shift=abs(float(a1-a2))/(float(a1)+1e-5)
       fallback_count+=1
    else:
       refined[area][promote]=den[area][promote]*scale
    residue.append(shift)
    good+=int(core.sum());chart_count+=1
 assert good>0 and np.isfinite(refined).all()
 f.write_exr(a.out/name,refined)
 provenance[key]={'charts':chart_count,'fallbackCharts':fallback_count,'sourcePixels':good,'maxMeanYRelativeMovement':max(residue),'medianMeanYRelativeMovement':float(np.median(residue))}
(a.out/'lightmap-manifest.json').write_text(json.dumps({**p2,'refinement':'HDR OIDN, separate UV1 charts, 12px local padding, bounded chart energy retention'},indent=2)+'\n')
if a.compact:
 g2,b2=f.glb_info(a.compact)
 assert all(g[k]==g2[k] for k in g.keys()-{'images','bufferViews','buffers'}),"mobile authoring semantics drifted"
 shutil.copyfile(a.compact,a.out/'studio-compact.glb')
else:
 # Valid verification bundle; no claim that same bytes constitutes mobile optimization.
 shutil.copyfile(a.out/'studio.glb',a.out/'studio-compact.glb')
(a.out/'bundle-proof.json').write_text(json.dumps({'master':r['acceptedMaster'],'irradiance':provenance,'mobileDistinct':bool(a.compact),'assets':{i.name:{'bytes':i.stat().st_size,'sha256':hashlib.sha256(i.read_bytes()).hexdigest()} for i in a.out.iterdir()}},indent=2)+'\n')
