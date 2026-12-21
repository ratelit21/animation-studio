#!/usr/bin/env python3
"""Stage two pinned G6 profiles via explicit exact per-root CLI arguments."""
import hashlib,json,subprocess,sys
from pathlib import Path
from merge_city import PIN,FAR,active,city,decode,validate
BUILD=Path(__file__).resolve().parent
REPO=BUILD.parents[2]
EVIDENCE=REPO/'.project/evidence/g7/integration'
pfx=(('CITY_06_near',5),('CITY_R2_',2),('CITY_04_airlight',86),('CITY_02_rail',6))
def names_from(g):
 roots,_=active(g); selected=[]
 for prefix,n in pfx:
  here=[g['nodes'][i]['name'] for i in roots if g['nodes'][i]['name'].startswith(prefix)]
  assert len(here)==n,(prefix,len(here),n)
  selected+=here
 all_city=[g['nodes'][i]['name'] for i in roots if city(g['nodes'][i])]
 assert set(all_city)-set(selected)=={FAR}
 assert len(selected)==len(set(selected))==99
 return selected
module=Path(sys.argv[1]).resolve(); sha=sys.argv[2]; shift=int(sys.argv[3])
assert shift in (0,24)
assert hashlib.sha256(module.read_bytes()).hexdigest()==sha
name=sys.argv[4] if len(sys.argv)>4 else ('selected' if shift==24 else 'selected-no-shift')
assert name in ('selected','selected-no-shift','selected-r2-unextended','selected-r3-unextended')
stage=BUILD/name; proof=EVIDENCE/name
assert not stage.exists() and not proof.exists()
orig=REPO/'public/assets/registration-window'
allow=None
for f in ('studio.glb','studio-compact.glb'):
 raw=(orig/f).read_bytes();assert hashlib.sha256(raw).hexdigest() in PIN
 g,gb=decode(raw);validate(g,gb)
 cand=names_from(g)
 if allow is None:allow=cand
 assert allow==cand
proof.mkdir(parents=True)
(proof/'source-signed-explicit-allowlist.json').write_text(json.dumps(allow,indent=2,ensure_ascii=False)+'\n')
for f in ('studio.glb','studio-compact.glb'):
 with (proof/(f+'.json')).open('wb') as out:
  subprocess.run([sys.executable,str(BUILD/'merge_city.py'),str(orig/f),str(module),str(stage/f),
   '--module-sha256',sha,'--move-far-x',str(shift),*[a for n in allow for a in ('--remove-root',n)]],stdout=out,check=True)
with (proof/'stage-diff.json').open('wb') as out:
 subprocess.run([sys.executable,str(BUILD/'stage_report.py'),str(stage),str(proof)],cwd=REPO,stdout=out,check=True)
print((proof/'stage-diff.json').read_text())
