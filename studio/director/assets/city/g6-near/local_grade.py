"""Finite dark-tone lift only on ambient-colour pixels of the new near-building atlas.
The texture has opaque diffuse GI only, not the room/world or the photograph.
This is smooth per-pixel local optics, no full-window overlay and no bloom."""
from PIL import Image
from pathlib import Path
import math
P=Path(__file__).parent
im=Image.open(P/'near-C-Cycles-day-for-night.jpg').convert('RGB')
def fit(p):
 r,g,b=p;y=.22*r+.65*g+.13*b
 cold=max(0,min(1,(b-r+4)/22))
 curve=max(0,1-((y-55)/105)**2)*cold
 r2=r+curve*(16+5*max(0,(b-r)/40))
 g2=g+curve*18
 b2=b+curve*13
 return tuple(max(0,min(255,round(t))) for t in (r2,g2,b2))
im.putdata([fit(v) for v in im.getdata()])
im.save(P/'near-D-Cycles-day-for-night.jpg',quality=95,optimize=True,subsampling=0)
