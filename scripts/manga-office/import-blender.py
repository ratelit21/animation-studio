"""Install the curator's authored architecture; preserve independently supplied prop slots."""
import argparse,json,struct,shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
p=argparse.ArgumentParser();p.add_argument('directory',type=Path);args=p.parse_args()
source=args.directory/'office-shell.glb';data=source.read_bytes()
assert data[:4]==b'glTF','not GLB'
length=struct.unpack_from('<I',data,12)[0];gltf=json.loads(data[20:20+length])
names=[n.get('name','') for n in gltf.get('nodes',[])]
assert 'Floor / continuous cast concrete' in names and 'Back mullion' in names,'wrong shell'
assert not any('classroom' in name.lower() for name in names),'unexpected template geometry'
out=ROOT/'public/assets/manga-office';target=out/'office-shell.glb'
if source.resolve()!=target.resolve():shutil.copy2(source,target)
manifest=out/'office-manifest.json';j=json.loads(manifest.read_text());j['shell']={'file':target.name,'license':'original','source':'scripts/manga-office/office_scene.py'}
manifest.write_text(json.dumps(j,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'shell':str(target),'meshes':len(gltf.get('meshes',[])),'manifest':str(manifest)}))
