#!/usr/bin/env python3
"""Compare the actual foreshortened LCD visible in a real browser screenshot with supplied C.C.
   Compare image structure, not identical RGB: physical LCD, AgX and glazing affect tones.
   python3.13 studio/director/check-art.py .project/evidence/qa-director 1440 390"""
from pathlib import Path
import subprocess as sp,sys,json,shutil,math
from statistics import mean
folder=Path(sys.argv[1]); widths=sys.argv[2:] or ['1440','390']
mag=shutil.which('magick') or '/opt/homebrew/bin/magick'; w,h=96,144
def raw(args):return sp.check_output([mag,*map(str,args),'-colorspace','sRGB','-alpha','remove','-depth','8','rgb:-'])
def evidence(data):return list(zip(data[::3],data[1::3],data[2::3]))
source=evidence(raw(['public/assets/manga-office/academy-original.png','-filter','Lanczos','-resize',f'{w}x{h}!']))
def pearson(a,b):
 x,y=mean(a),mean(b);den=sum((v-x)**2 for v in a)*sum((v-y)**2 for v in b)
 return None if den==0 else round(sum((u-x)*(v-y) for u,v in zip(a,b))/math.sqrt(den),5)
def sig(a,b):
 ids=[y*w+x for y in range(5,h-5) for x in range(5,w-5)]
 yc=lambda v:.2126*v[0]+.7152*v[1]+.0722*v[2]
 return {'Y':pearson([yc(a[i]) for i in ids],[yc(b[i]) for i in ids]),'RGB':[pearson([a[i][k] for i in ids],[b[i][k] for i in ids]) for k in range(3)]}
for width in widths:
 info=json.loads((folder/(width+'-artquad.json')).read_text());q=info['quad'];dst=[(0,0),(w-1,0),(w-1,h-1),(0,h-1)]
 pairs=' '.join(f"{pt['x']},{pt['y']} {v[0]},{v[1]}" for pt,v in zip(q,dst))
 img=evidence(raw([folder/(width+'-color.png'),'-filter','Lanczos','-virtual-pixel','edge','-define',f'distort:viewport={w}x{h}+0+0','-distort','Perspective',pairs,'+repage']))
 if len(img)!=w*h:raise SystemExit(('wrong output',len(img)))
 flipH=[source[y*w+w-1-x] for y in range(h) for x in range(w)];flipV=[source[(h-1-y)*w+x] for y in range(h) for x in range(w)]
 result={ 'upright':sig(source,img),'flippedH':sig(flipH,img),'flippedV':sig(flipV,img),'viewport':width,'notes':'Берём реальный четырёхугольник LCD и исходное пользовательское изображение; высокая корреляция относительно контрольных отражений подтверждает ориентацию/геометрию, но не права и не художественную ценность.'}
 (folder/(width+'-art-match.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2));print(width,result['upright'],result['flippedH']['Y'],result['flippedV']['Y'])
 if result['upright']['Y'] is None or result['upright']['Y']<.75 or result['upright']['Y']-max(result['flippedH']['Y'] or -1,result['flippedV']['Y'] or -1)<.06:raise SystemExit('actual LCD not confidently upright; inspect the original screenshot; do not lower threshold blindly')
