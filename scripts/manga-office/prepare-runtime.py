"""Refresh only explicitly named local exterior and generated material maps."""
import json, shutil
from pathlib import Path
from textures import build, ROOT
build()
out=ROOT/'public/assets/manga-office'
basis=out/'basis';basis.mkdir(parents=True,exist_ok=True)
for name in ['basis_transcoder.js','basis_transcoder.wasm']:
    shutil.copy2(ROOT/'node_modules/three/examples/jsm/libs/basis'/name,basis/name)
shutil.copy2(ROOT/'node_modules/three/LICENSE',basis/'THREE-LICENSE.txt')
manifest=out/'office-manifest.json'
data=json.loads(manifest.read_text()) if manifest.exists() else {'schema':1,'shell':None,'chair':None,'lamp':None,'plant':None}
source=Path('/tmp/atelier-manga-office/incoming/town-dusk.webp')
if source.exists():shutil.copy2(source,out/'town-dusk.webp')
if (out/'town-dusk.webp').exists():
    data['city']=data.get('city') or {'file':'town-dusk.webp','source':'user supplied exterior only'}
    prepared=Path('/tmp/atelier-manga-office/prepared')
    if (prepared/'town-dusk.webp').exists() and (prepared/'office-manifest.json').exists():
        import hashlib
        if hashlib.sha256((prepared/'town-dusk.webp').read_bytes()).digest()==hashlib.sha256((out/'town-dusk.webp').read_bytes()).digest():
            info=json.loads((prepared/'office-manifest.json').read_text()).get('city')
            if info and info.get('source'):data['city']={**info,'file':'town-dusk.webp'}
data.setdefault('materials',{})
for family,prefix,asset in [('concrete','floor','smooth_concrete_floor'),('oak','oak','oak_veneer_01')]:
    maps={}
    for key,suffix in [('color','base'),('roughness','rough'),('normal','normal')]:
        file=Path('/tmp/atelier-manga-office/incoming')/f'{prefix}-{suffix}.jpg'
        if file.exists():
            target=out/'pbr'/file.name;shutil.copy2(file,target);maps[key]='pbr/'+file.name
    if maps:data['materials'][family]={**maps,'license':'CC0','source':'https://polyhaven.com/a/'+asset}
layout=json.loads((ROOT/'src/manga-layout.json').read_text())
for name,spec in layout['slots'].items():
    incoming=Path('/tmp/atelier-manga-office/incoming')
    file=incoming/f'{name}.glb';license_file=incoming/f'{name}.license.json'
    if not (file.exists() and license_file.exists()):continue
    if data.get(name,{} ) and data[name].get('normalized'):continue
    meta=json.loads(license_file.read_text())
    if meta.get('license')!='CC0' or not meta.get('source'):raise ValueError(f'{name}: CC0/source missing')
    target=out/f'{name}-source.glb';shutil.copy2(file,target)
    data[name]={'file':target.name,'license':meta['license'],'source':meta['source'],'height':spec['height'],'normalized':False}
manifest.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
print(manifest)
