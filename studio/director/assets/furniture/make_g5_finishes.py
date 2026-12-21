"""Author original G5 product textures at working-camera resolutions (no downloaded layers)."""
from pathlib import Path
import zlib,struct
import numpy as np
ROOT=Path(__file__).resolve().parent
def png(name,x):
    payload=np.uint8(np.clip(x,0,255)); h,w=payload.shape[:2]
    def c(k,b):return struct.pack('!I',len(b))+k+b+struct.pack('!I',zlib.crc32(k+b)&0xffffffff)
    bitmode=2 if payload.ndim==3 else 0
    data=b''.join(b'\x00'+row.tobytes() for row in payload)
    (ROOT/name).write_bytes(b'\x89PNG\r\n\x1a\n'+c(b'IHDR',struct.pack('!IIBBBBB',w,h,8,bitmode,0,0,0))+c(b'IDAT',zlib.compress(data,8))+c(b'IEND',b''))
def dims(w,h): return np.meshgrid(np.arange(w,dtype=np.float32)/w,np.arange(h,dtype=np.float32)/h)
def field(rng,u,v,n,m):
    tab=rng.normal(size=(m,n)).astype(np.float32)
    a=np.mod(u,1)*n;b=np.mod(v,1)*m
    i=np.int32(a)%n;j=np.int32(b)%m
    fx=a%1;fy=b%1;fx*=fx*(3-2*fx);fy*=fy*(3-2*fy)
    return (1-fy)*((1-fx)*tab[j,i]+fx*tab[j,(i+1)%n])+fy*((1-fx)*tab[(j+1)%m,i]+fx*tab[(j+1)%m,(i+1)%n])
def rgb(tone,values,weights=(1.,.96,.89)):
    return np.stack([level+weight*tone for level,weight in zip(values,weights)],-1)
def normal(name,h,amount=1.):
    dx=(np.roll(h,1,1)-np.roll(h,-1,1))*amount
    dy=(np.roll(h,-1,0)-np.roll(h,1,0))*amount
    n=np.stack((dx,dy,np.ones_like(h)),axis=-1);n/=np.linalg.norm(n,axis=2,keepdims=True)
    png(name,(n+1)*127.5)

rng=np.random.default_rng(311413)
u,v=dims(1536,768)
warp=.014*field(rng,u,v,3,7)+.004*field(rng,u,v,7,17)
wide=field(rng,u,v+warp,3,18)
pore=field(rng,u,v+warp,35,142)
fibres=field(rng,u,v+.50*warp,10,296)
fine=rng.normal(size=u.shape).astype(np.float32)
irregular=field(rng,u,v,6,9)
sweep=np.zeros_like(u)
scrape=np.zeros_like(u)
# Lightly burnished forearm and tool paths in the front third; no repeated stamped scratches.
for x0,y0,wx,wy,k in ((.53,.81,.19,.087,.8),(.20,.69,.15,.11,.44),(.76,.67,.035,.15,.34)):
    sweep+=k*np.exp(-((u-x0)/wx)**2-((v-y0)/wy)**2)*(1+irregular*.14)
for _ in range(24):
    cx,cy=rng.uniform(.10,.90),rng.uniform(.55,.95)
    dx=u-cx;dy=v-cy; a=rng.uniform(-.28,.32);q=rng.uniform(.01,.038)
    long=dx*np.cos(a)+dy*np.sin(a);short=dy*np.cos(a)-dx*np.sin(a)
    scrape+=rng.uniform(.10,.45)*np.exp(-(long/q)**4-(short/rng.uniform(.00065,.0016))**2)
tone=wide*5.1+pore*2.7+fibres*4.9+fine*1.1 + irregular*1.7-sweep*5.5+scrape*15
png('g5-birch-color.png',rgb(tone,(197,173,140)))
png('g5-birch-rough.png',147+wide*7.0+pore*4.6-fibres*2.7-sweep*27+scrape*38)
normal('g5-birch-normal.png',.045*pore+.040*fibres+.018*fine-.11*scrape,.94)

u,v=dims(768,128)
light=field(rng,u,v,91,9)+.43*field(rng,u,v,190,20)
ribbons=field(rng,u,v,16,6)
tone=light*7+ribbons*7+np.square(np.sin(v*np.pi*2))*3
png('g5-ply-long.png',rgb(tone,(173,136,102)))
png('g5-ply-cross.png',rgb(tone*.84,(135,98,72)))
png('g5-ply-rough.png',161+light*7+ribbons*8)
normal('g5-ply-normal.png',.095*light+.046*ribbons,.70)

u,v=dims(512,512)
stipple=field(rng,u,v,182,178)
spray=field(rng,u,v,42,39)
speck=field(rng,u,v,13,11)
touch=field(rng,u,v,5,7)
color=stipple*1.35+spray*1.05+speck*.8
png('g5-tablet-color.png',rgb(color,(44,47,51)))
# Material's tested shader RGB multiplier is linear. Pre-author exact equivalent
# base textures for Blender and glTF, not sRGB multiplications or GLB-only edits.
from_srgb=np.clip(np.uint8(np.clip(rgb(color,(44,47,51)),0,255)).astype(np.float32)/255,0,1)
linear=np.where(from_srgb<=.04045,from_srgb/12.92,((from_srgb+.055)/1.055)**2.4)
for kind, tint in [('face',(.47,.56,.67)),('body',(.63,.69,.78))]:
    v=linear*np.asarray(tint,dtype=np.float32)
    result=np.where(v<=.0031308,12.92*v,1.055*(v**(1/2.4))-.055)
    png(f'g5-graphite-{kind}-color.png',np.rint(result*255))

png('g5-tablet-rough.png',134+stipple*9+spray*7+touch*10)
normal('g5-tablet-normal.png',stipple*.031+spray*.021,.78)

u,v=dims(512,256)
brush=field(rng,u,v,181,9)
soft=field(rng,u,v,14,7)
grain=rng.normal(size=u.shape).astype(np.float32)
for name,col,r in [('window',(101,108,113),100),('alloy',(163,160,148),89),('oxide',(53,58,65),127)]:
    tone=brush*2.25+soft*2.1+grain*.58
    png('g5-'+name+'-color.png',rgb(tone,col))
    png('g5-'+name+'-rough.png',r+brush*6.4+soft*5.2)
normal('g5-metal-normal.png',.035*brush+.014*grain,.76)
