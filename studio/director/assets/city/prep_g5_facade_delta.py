from pathlib import Path
from PIL import Image,ImageFilter
import math,random
a=Path(__file__).parent
base=Image.open(a/"concrete-tile-diff-1k.jpg").convert("RGB")
ch=base.split()
# Mix grouted CC0 concrete with neutral blue-grey weathering; no generic
# saturation boost and no colour information from the distant city photo.
out=Image.merge("RGB",tuple(q.point(lambda x,a=a,b=b:round(a*x+b)) for q,a,b in zip(ch,(.245,.298,.355),(29,34,41))))
out.save(a/"facade-mid-g5.jpg",quality=92,optimize=True)
for i in range(3):
 rng=random.Random(i*141+642);w,h=112,148
 out=Image.new("RGB",(w,h))
 for y in range(h):
  Y=y/(h-1.)
  for x in range(w):
   X=x/(w-1.)
   # Oblique cloud-band is softer than the neighbouring reflected
   # sloped eave. One or two localized highlights suggest nightside lights.
   b=.46*math.exp(-((Y-(.23+.085*i+(.17 if i%2 else -.13)*X))/.36)**2)
   ridge=.62+.07*math.sin(3.95*X+1.3*i)+.055*math.floor(X*5)/5
   skyline=1/(1+math.exp((Y-ridge)*52))
   divide=math.sin(3.8*X+3.1*Y+i)*.047
   ambient=(.285+b*.55+skyline*.17+divide)*(.88+.12*math.sin(Y*4.3+.32))
   plume=.11*math.exp(-(((X-(.64-.19*i))/.22)**2+((Y-.81)/.12)**2))
   hard=.063*int(.176 < (X+.219*i)%1 < .226 and .74<Y<.776)
   speck=rng.uniform(-1.3,1.3)
   out.putpixel((x,y),tuple(round(v+ambient*s+(plume+hard)*p+speck) for v,s,p in zip((22,34,48),(42,49,56),(115,77,47))))
 out=out.filter(ImageFilter.GaussianBlur(radius=.75))
 out.save(a/f"glaze-select-{i}.jpg",quality=93,subsampling=0)
