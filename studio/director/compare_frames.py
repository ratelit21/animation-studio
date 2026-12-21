#!/usr/bin/env python3
"""Compare same-camera *images*, not a substitute for human art review.
Usage: compare_frames.py blender.png browser.png --out .project/evidence/g3/entry-metrics.json
Input must be UI-free and have equal aspect ratios. Differences include tone mapping/post.
"""
import argparse,json,math,subprocess,shutil,statistics
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('master');p.add_argument('browser');p.add_argument('--out');p.add_argument('--thumb',type=int,default=240);a=p.parse_args()
mag=shutil.which('magick') or '/opt/homebrew/bin/magick'
def size(path):return [int(s) for s in subprocess.check_output([mag,'identify','-format','%w %h',path],text=True).split()]
aa,bb=size(a.master),size(a.browser)
if abs(aa[0]/aa[1]-bb[0]/bb[1])>.015:raise SystemExit('Not same-aspect/registered: no comparison')
w=a.thumb;h=round(w*aa[1]/aa[0])
def values(path):
 raw=subprocess.check_output([mag,path,'-colorspace','sRGB','-alpha','remove','-resize',f'{w}x{h}!','-depth','8','rgb:-'])
 if len(raw)!=w*h*3:raise ValueError(len(raw))
 return raw
x,y=map(values,(a.master,a.browser))
def m(data,ix):return [round(statistics.fmean(data[i+c] for i in ix),3) for c in range(3)]
def lum(rgb):return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]
def per(u,v):
 ix=list(u);aa,bb=m(x,ix),m(y,ix)
 return {'master_srgb':aa,'browser_srgb':bb,'delta_luma_display':round((lum(bb)-lum(aa))/255,4),'mae_srgb':round(statistics.fmean(abs(x[i+c]-y[i+c]) for i in ix for c in range(3))/255,4)}
tiles=[]
for row in range(3):
 for col in range(4):
  ids=(3*(yy*w+xx) for yy in range(row*h//3,(row+1)*h//3) for xx in range(col*w//4,(col+1)*w//4))
  tiles.append({'row':row,'col':col,**per(ids,None)})
result={'master':Path(a.master).name,'browser':Path(a.browser).name,'sizes':[aa,bb],'comparison_size':[w,h],'global':per(range(0,len(x),3),None),'tiles':tiles,'notes':'sRGB proxy/regions at same pose. Not perceptual truth, art grade, or performance.'}
if a.out:Path(a.out).write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result['global']))
