import hashlib,json,subprocess
from pathlib import Path
from PIL import Image
import shutil
from concurrent.futures import ThreadPoolExecutor
q=[]
for name in ('rectangular_facade_tiles_02','plastered_wall_02'):
 catalog=Path(name+'.json')
 if not catalog.exists():subprocess.run(['curl','-fsSL','https://api.polyhaven.com/files/'+name,'-o',str(catalog)],check=True)
 d=json.loads(catalog.read_text())
 for k in ('Diffuse','nor_gl','Rough'):
  v=d[k]['1k']['jpg']; q.append((Path('materials')/v['url'].split('/')[-1],v))
catalog=Path('exterior_aircon_unit.json')
if not catalog.exists():subprocess.run(['curl','-fsSL','https://api.polyhaven.com/files/exterior_aircon_unit','-o',str(catalog)],check=True)
d=json.loads(catalog.read_text())['gltf']['1k']['gltf']
q += [(Path('polyhaven')/k,v) for k,v in d['include'].items()]
q.append((Path('polyhaven')/'exterior_aircon_unit.gltf',d))
def run(job):
 p,v=job;p.parent.mkdir(parents=True,exist_ok=True)
 if not p.exists():subprocess.run(['curl','-fsSL','--retry','3','--max-time','25',v['url'],'-o',str(p)],check=True)
 b=p.read_bytes()
 if len(b)!=v['size'] or hashlib.md5(b).hexdigest()!=v['md5']:raise ValueError(p)
 print(p,len(b),v['md5'])
with ThreadPoolExecutor(5) as pool:list(pool.map(run,q))

source=Path('polyhaven');lite=Path('polyhaven-lite');(lite/'textures').mkdir(parents=True,exist_ok=True)
for p in source.iterdir():
 if p.is_file():shutil.copy(p,lite/p.name)
for f in (source/'textures').glob('*.jpg'):
 im=Image.open(f);im.thumbnail((512,512));im.save(lite/'textures'/f.name,quality=84,optimize=True)
