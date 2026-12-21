"""Original seeded micro-fibre maps for a 499x200 mm pressed wool pad (no third-party image)."""
from PIL import Image,ImageDraw,ImageFilter
import numpy as np
from pathlib import Path
w,h=896,360
rng=np.random.default_rng(907)
im=Image.fromarray(np.uint8(np.clip(rng.normal(125,12,(h,w)),0,255)))
d=ImageDraw.Draw(im)
for _ in range(43000):
    x,y=rng.integers(0,(w,h));ang=rng.uniform(0,6.283);l=rng.uniform(.8,5.6)
    d.line((x,y,x+np.cos(ang)*l,y+np.sin(ang)*l),fill=int(rng.uniform(65,190)),width=1)
surface=np.asarray(im.filter(ImageFilter.GaussianBlur(.42)),dtype=float)
k=surface-125; fx=np.roll(surface,-1,1)-np.roll(surface,1,1); fy=np.roll(surface,-1,0)-np.roll(surface,1,0)
def save(arr,name):
    x=np.uint8(np.clip(arr,0,255))
    Image.fromarray(x).save(Path(__file__).with_name(name),optimize=True)
save(np.stack([v+k*.22 for v in (96,103,99)],axis=-1),'wool.png')
save(222-k*.25,'wool-rough.png')
save(np.stack([127-fx*.27,127+fy*.27,255-k*.025],axis=-1),'wool-normal.png')
