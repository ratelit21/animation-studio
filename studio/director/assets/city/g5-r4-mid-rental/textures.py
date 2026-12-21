from pathlib import Path
from PIL import Image,ImageFilter
import math
P=Path(__file__).parent
A=Path('studio/director/assets/city')
raw=Image.open(A/'concrete-tile-diff-1k.jpg').convert('RGB')
crop=raw.resize((768,768),Image.Resampling.LANCZOS)
def clamp(x):return min(255,max(0,round(x)))
for name,base,grade in (( "central-plaster",(71,86,92),.40),("central-plinth",(69,81,91),.47)):
 im=Image.new("RGB",crop.size);bl=crop.filter(ImageFilter.GaussianBlur(2.35))
 for y in range(im.height):
  Y=y/im.height
  for x in range(im.width):
   X=x/im.width;a=crop.getpixel((x,y));u=bl.getpixel((x,y))
   d=sum(a)/3-sum(u)/3
   z=(sum(u)/3-130)*grade
   h=1.8*math.sin(11*X+5.9*Y)+1.4*math.cos(9.8*Y-2.1*X)
   im.putpixel((x,y),tuple(clamp(v+z*q+d*.53+h) for v,q in zip(base,(1.08,1.01,.92))))
 im.save(P/(name+".jpg"),quality=93,subsampling=0)
for i in range(3):
 w,h=128,156;im=Image.new("RGB",(w,h))
 for y in range(h):
  Y=y/h
  for x in range(w):
   X=x/w
   eave=.617+.14*X*math.cos(i*1.77)+.035*math.cos(X*9+i*.6)
   med=.58+(.41 if Y<eave else .14)*math.exp(-((Y-(.39+.08*i+.17*X))/.38)**2)
   med-=.09*math.exp(-((Y-eave)/.023)**2)
   film=math.sin(9*X+2.7*Y+i)*.037+math.cos(21*X+14*Y)*.021
   reflected=math.exp(-(((X-(.44+.14*i))/.125)**2+((Y-.74)/.081)**2))*.18
   p=[(30,46,61),(27,43,59),(38,49,61)][i]
   im.putpixel((x,y),tuple(clamp(v+(med+film)*s+reflected*k) for v,s,k in zip(p,(31,32,34),(42,37,29))))
 im.save(P/f"central-glass-{i}.jpg",quality=92,subsampling=0)
