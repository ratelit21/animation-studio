"""One selective tone match on the new right photographic GI atlas only."""
from PIL import Image
from pathlib import Path
import sys
p=Path(sys.argv[1]).resolve()
im=Image.open(p/'city-R2-Right-GI.jpg').convert('RGB')
def fit(rgb):
 r,g,b=rgb; y=.2126*r+.7152*g+.0722*b
 # Keep amber window practicals, shadow detail and sky catch; shoulder near white structure only.
 s=max(0,min(1,(y-63)/88)); f=s*s*(3-2*s); warm=max(0,min(1,(r-b-5)/44))
 k=1-.31*f*(1-.79*warm)
 return (round(r*k),round(g*k),min(255,round(b*k+3*f*(1-warm))))
im.putdata([fit(q) for q in im.getdata()])
im.save(p/'city-R2-Right-GI-balanced.jpg',quality=94,subsampling=0,optimize=True)
