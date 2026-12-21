"""Reproducible, hand-directed texture work for the camera-facing urban layer."""
from pathlib import Path
from PIL import Image,ImageFilter,ImageEnhance
import math,random
A=Path(__file__).parent
def tint(src,out,gains,bias):
 im=Image.open(A/src).convert("RGB")
 cs=im.split()
 Image.merge("RGB",tuple(ch.point(lambda v,g=g,b=b:round(v*g+b)) for ch,g,b in zip(cs,gains,bias))).save(A/out,quality=91,subsampling=0,optimize=True)
tint("ceramic-color.png","ceramic-g5-dark.jpg",(.74,.82,.87),(2,3,7))
tint("concrete-tile-diff-1k.jpg","concrete-tile-g5-dark.jpg",(.34,.40,.48),(7,8,12))
def smooth(x):
 x=min(1.,max(0.,x))
 return x*x*(3-2*x)
im=Image.open(A/"tokyo-distant.jpg").convert("RGB")
w,h=im.size
extend=round(w*29/74);overlap=43
r=im.crop((288,0,288+extend+overlap,h))
r=ImageEnhance.Contrast(r).enhance(.88)
r=ImageEnhance.Brightness(r).enhance(.95)
tail=Image.new("RGB",(w+extend,h));tail.paste(im,(0,0))
for i in range(extend+overlap):
 edge=r.crop((i,0,i+1,h));u=w-overlap+i
 if i<overlap:edge=Image.blend(im.crop((u,0,u+1,h)),edge,smooth(i/(overlap-1)))
 tail.paste(edge,(u,0))
tail.save(A/"tokyo-distant-g5.jpg",quality=94,subsampling=0)
# Subtle practical lamp in an apartment; warm walls are not implausibly
# uniform luminous cards. Folds and furniture continue to be real 3D.
for stem,lows,highs,dx in (("tungsten",(69,53,43),(176,139,92),.27),("putty",(63,53,45),(153,127,99),.71),("fluoro",(40,52,66),(117,145,157),.49)):
 out=Image.new("RGB",(192,160));rng=random.Random(926)
 for y in range(160):
  Y=y/159
  for x in range(192):
   X=x/191
   source=.78*math.exp(-(((X-dx)*.95)**2+(((Y-.23 if stem=="fluoro" else Y-.35)*.66)**2))/.15)
   f=.09+source+.07*(1-Y)-.15*max(0,abs(2*X-1)-.68)-.10*Y*Y
   f=min(.99,max(.02,f))
   n=rng.uniform(-1.3,1.3)+.8*math.sin(48*X+5*Y)
   out.putpixel((x,y),tuple(round(v+(v2-v)*f+n) for v,v2 in zip(lows,highs)))
 out.save(A/(stem+"-room-g5.jpg"),quality=89,subsampling=0)
