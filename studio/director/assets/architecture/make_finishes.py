"""Generate original seamless project finishes; no downloaded photos or textures."""
from pathlib import Path
import struct
import zlib
import numpy as np

N=512
Y,X=np.mgrid[0:N,0:N]
OUT=Path(__file__).resolve().parent

def field(rng,cx,cy):
    g=rng.normal(size=(cy,cx))
    px=X*(cx/N); py=Y*(cy/N)
    x=px.astype(int);y=py.astype(int)
    dx=px-x;dy=py-y
    dx=dx*dx*(3-2*dx);dy=dy*dy*(3-2*dy)
    return ((1-dx)*(1-dy)*g[y,x]+dx*(1-dy)*g[y,(x+1)%cx]+
            (1-dx)*dy*g[(y+1)%cy,x]+dx*dy*g[(y+1)%cy,(x+1)%cx])

def chunk(tag,b):
    return struct.pack('!I',len(b))+tag+b+struct.pack('!I',zlib.crc32(tag+b)&0xffffffff)

def png(path,im):
    c=2 if im.ndim==3 else 0
    im=np.uint8(np.clip(im,0,255))
    raw=b''.join(b'\x00'+row.tobytes() for row in im)
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!IIBBBBB',N,N,8,c,0,0,0))+
                     chunk(b'IDAT',zlib.compress(raw,8))+chunk(b'IEND',b''))

def material(name,color,rough,k,seed):
    rng=np.random.default_rng(seed)
    cloud=field(rng,5,4); swirls=field(rng,18,17)
    mineral=field(rng,54,49)
    grain=rng.normal(size=(N,N))
    rubbing=field(rng,25,7)
    pits=np.zeros((N,N))
    for _ in range(260 if name!='floor' else 125):
        cx,cy=rng.integers(0,N,size=2)
        r=rng.uniform(.65,2.1)
        yy=(np.arange(cy-6,cy+7)%N)[:,None];xx=(np.arange(cx-6,cx+7)%N)[None,:]
        dx=(np.arange(-6,7)[None,:]/r)**2
        dy=(np.arange(-6,7)[:,None]/(r*rng.uniform(.72,1.31)))**2
        pits[yy,xx]+=rng.uniform(-1,-.28)*np.exp(-(dx+dy)*1.48)
    tone=k*(cloud*4.3+swirls*3.1+mineral*2.7+grain*.95+rubbing*2.0+pits*24.0)
    if name=="coarse":
        tone+=field(rng,44,2)*1.8
    elif name=="repair":
        tone+=field(rng,14,2)*1.5
    elif name=="floor":
        tone+=field(rng,7,18)*1.6
    channels=np.stack([tone*factor+level for factor,level in zip((1.0,.95,.87),color)],axis=-1)
    h=k*(cloud*.12+swirls*.20+mineral*.19+grain*.023+pits*.62)
    sx=(np.roll(h,1,1)-np.roll(h,-1,1))*.70
    sy=(np.roll(h,-1,0)-np.roll(h,1,0))*.70
    v=np.stack((sx,sy,np.ones_like(h)),axis=-1)
    v/=np.linalg.norm(v,axis=-1,keepdims=True)
    png(OUT/f"{name}-color.png",channels)
    png(OUT/f"{name}-normal.png",(v+1)*127.5)
    png(OUT/f"{name}-rough.png",rough-4.1*mineral+6.9*swirls+5.0*cloud-pits*12)

if __name__=="__main__":
    material('coarse',(132,124,111),188,1.10,113)
    material('skim',(151,146,136),177,.71,171)
    material('repair',(142,135,125),182,.80,221)
    material('floor',(86,84,78),158,.77,327)
    # Cold-rolled finish: long weak sanding strokes, not visible decorated bands.
    rand=np.random.default_rng(907)
    grain=field(rand,173,9)
    foil=field(rand,13,16)
    h=grain*.018+foil*.008
    du=(np.roll(h,1,1)-np.roll(h,-1,1))*.42
    dv=(np.roll(h,-1,0)-np.roll(h,1,0))*.42
    vectors=np.stack((du,dv,np.ones_like(h)),axis=-1)
    vectors/=np.linalg.norm(vectors,axis=-1,keepdims=True)
    steel=grain*1.7+foil*.9
    png(OUT/'steel-color.png',np.stack([steel+base for base in (87,91,92)],axis=-1))
    png(OUT/'steel-normal.png',(vectors+1)*127.5)
    png(OUT/'steel-rough.png',91+grain*5.2+foil*3.1)
