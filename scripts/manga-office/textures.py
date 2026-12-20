"""Original deterministic physical texture maps; no external images or dependencies."""
import math, random, struct, zlib
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/assets/manga-office/pbr'

def png(path, size, data):
    def chunk(tag, b):
        return struct.pack('>I', len(b))+tag+b+struct.pack('>I', zlib.crc32(tag+b)&0xffffffff)
    raw=b''.join(b'\0'+bytes(data[y*size*3:(y+1)*size*3]) for y in range(size))
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>2I5B',size,size,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw,8))+chunk(b'IEND',b''))

def build():
    OUT.mkdir(parents=True,exist_ok=True)
    n=512; rng=random.Random(3107)
    grid=[[rng.random() for _ in range(32)] for _ in range(32)]
    def noise(x,y):
        x=x/16; y=y/16; ix=int(x); iy=int(y); fx=x-ix; fy=y-iy
        fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy)
        return (grid[iy%32][ix%32]*(1-fx)+grid[iy%32][(ix+1)%32]*fx)*(1-fy)+(grid[(iy+1)%32][ix%32]*(1-fx)+grid[(iy+1)%32][(ix+1)%32]*fx)*fy
    height=[]; wood=[]
    for y in range(n):
        for x in range(n):
            v=noise(x,y);micro=rng.random(); pit=-.13 if micro>.992 else 0
            height.append(v*.65+micro*.07+pit)
            fibre=math.sin(y*.62+math.sin(x*.014)*1.6+math.sin(y*.07)*2)
            wood.append(.55+.07*fibre+.08*noise(x,y)+rng.random()*.018)
    maps={k:bytearray() for k in ['concrete-color','concrete-roughness','concrete-normal','oak-color','oak-roughness']}
    for y in range(n):
        for x in range(n):
            i=y*n+x; h=height[i]
            maps['concrete-color'].extend([int(153+h*24),int(154+h*23),int(149+h*21)])
            maps['concrete-roughness'].extend([int(183+h*40)]*3)
            dx=(height[y*n+(x+1)%n]-height[y*n+(x-1)%n])*.65
            dy=(height[((y+1)%n)*n+x]-height[((y-1)%n)*n+x])*.65
            length=math.sqrt(dx*dx+dy*dy+1)
            maps['concrete-normal'].extend([int(127.5-dx/length*127.5),int(127.5-dy/length*127.5),int(127.5+127.5/length)])
            maps['oak-color'].extend([int(wood[i]*235),int(wood[i]*174),int(wood[i]*113)])
            maps['oak-roughness'].extend([int(130+wood[i]*40)]*3)
    for name,data in maps.items(): png(OUT/(name+'.png'),n,data)
    print(OUT)
if __name__=='__main__':build()
