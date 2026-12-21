"""Rebuild and verify both byte-identical tested profiles; never modifies public/."""
import hashlib, json, shutil, subprocess, sys, tempfile
from pathlib import Path
from merge_city import FAR, active, city, decode, REPO, HERE
BASE='e7917596539c6fa5a8a273f2f23635d0a8792263'
MODULE='e1c6e9202b3528a6793461db4f6df0b062de11224fc58d9ffe4cf06fde40e009'
EXPECTED={
 'studio.glb':'392dc641e7b771941b139ea01f75578e3dbced541c1fca837aad616985f1941d',
 'studio-compact.glb':'b0dbbb2f57e60d76451a4460787baf1c8bb87d52439e8182e808baa866cc56c5',
}
out=Path(sys.argv[1]).resolve(); public=REPO/'public'
assert not out.is_relative_to(public), 'Choose non-public output'
assert not out.exists(), 'Choose a new output directory'
module=HERE/'city-only-photo-direct.glb'
assert hashlib.sha256(module.read_bytes()).hexdigest()==MODULE
prefix='public/assets/registration-window/'
with tempfile.TemporaryDirectory(prefix='.staging-',dir=HERE) as tmp:
 t=Path(tmp); b=t/'baseline'; b.mkdir()
 for name in ('lightmap-manifest.json',*EXPECTED):
  with (b/name).open('xb') as f:
   subprocess.run(['git','show',BASE+':'+prefix+name],cwd=REPO,stdout=f,check=True)
 for name,expected in EXPECTED.items():
  g,_=decode((b/name).read_bytes()); roots,_=active(g)
  names=sorted(g['nodes'][i]['name'] for i in roots if city(g['nodes'][i]) and g['nodes'][i]['name']!=FAR)
  assert len(names)==6 and all(n.startswith('CITY_G7_') for n in names)
  result=subprocess.check_output([sys.executable,str(HERE/'merge_city.py'),str(b/name),str(module),str(t/name),'--module-sha256',MODULE,*[v for n in names for v in ('--remove-root',n)]],text=True)
  assert json.loads(result)['outputSha256']==expected
  assert hashlib.sha256((t/name).read_bytes()).hexdigest()==expected
  (t/(name+'.json')).write_text(result)
  print(expected,name)
 out.mkdir(parents=True)
 for name in EXPECTED:
  for f in (name,name+'.json'):shutil.copyfile(t/f,out/f)
