#!/usr/bin/env python3
"""Compare equal crops from two real browser instants. No renderer/private phase used."""
from pathlib import Path
import sys, statistics, subprocess, shutil, json
d=Path(sys.argv[1]);mag=shutil.which("magick") or "/opt/homebrew/bin/magick"
def pix(f):return subprocess.check_output([mag,str(f),"-alpha","off","-colorspace","sRGB","-depth","8","rgb:-"])
for width in sys.argv[2:] or ['1440','390']:
 r={}
 for kind in ['motion','still']:
  aa=pix(d/(width+'-'+kind+'-a.png'));bb=pix(d/(width+'-'+kind+'-b.png'));assert len(aa)==len(bb) and len(aa)%3==0
  diff=[max(abs(aa[j+k]-bb[j+k]) for k in range(3)) for j in range(0,len(aa),3)]
  r[kind]={"pixels":len(diff),"countDelta3":sum(int(v>=3) for v in diff),"countDelta9":sum(int(v>=9) for v in diff),"max":max(diff),"meanMax":round(statistics.mean(diff),4)}
 passed=r['motion']['countDelta3']>r['still']['countDelta3']+12 and r['still']['meanMax']<.01
 r["passed"]=passed;(d/(width+'-motion-check.json')).write_text(json.dumps(r,indent=2));print(width,r)
 if not passed:raise SystemExit("Lens-motion not evidenced: inspect actual frame pairs.")
