"""Generate seamless hand-thrown glaze base, roughness and normal maps.
No random file IO. Small original atlas is used in both Cycles and Three.
"""
from pathlib import Path
from math import cos,sin,pi,sqrt
import random, struct, zlib
D=Path(__file__).parent
W=512
def write(name,data):
 def c(k,v):return struct.pack('!I',len(v))+k+v+struct.pack('!I',zlib.crc32(k+v)&0xffffffff)
 x=lambda data: b''.join(b'\0'+bytes(data[i*W*3:i*W*3+W*3]) for i in range(W))
 raw=b'\x89PNG\r\n\x1a\n'+c(b'IHDR',struct.pack('!2I5B',W,W,8,2,0,0,0))+c(b'IDAT',zlib.compress(x(data),9))+c(b'IEND',b'')
 (D/name).write_bytes(raw)
r=random.Random(801)
hashmap=[[r.random() for j in range(64)] for i in range(64)]
def noise(u,v,n):
 u*=n;v*=n;j=int(v);i=int(u);a=u-i;b=v-j
 a=a*a*(3-2*a);b=b*b*(3-2*b)
 q=lambda x,y:hashmap[y%n][x%n]
 return (q(i,j)*(1-a)+q(i+1,j)*a)*(1-b)+(q(i,j+1)*(1-a)+q(i+1,j+1)*a)*b
H=[];A=[];R=[]
val=lambda x:max(0,min(255,round(x)))
for y in range(W):
 v=y/W
 for x in range(W):
  u=x/W; a=noise(u,v,8); b=noise(u,v,23); c=noise(u,v,64)
  rings=sin(v*2*pi*39+cos(u*2*pi)*.43+sin(u*2*pi*3)*.10)*.34
  pin=max(0,(c-.86)*4.5)*(b>a)
  A.extend(val(k +9*(a-.5)+6*(b-.5)+4*rings-19*pin) for k in (168,171,160))
  R.extend([val(131+16*(a-.5)+22*(b-.5)+36*pin)]*3)
  H.append(1.7*rings+.80*(b-.5)+.78*(c-.5)-.12*pin)
N=[]
for j in range(W):
 for i in range(W):
  X=(H[j*W+(i-1)%W]-H[j*W+(i+1)%W])*.064
  Y=(H[((j+1)%W)*W+i]-H[((j-1)%W)*W+i])*.064
  k=sqrt(1+X*X+Y*Y)
  N.extend(val((u/k*.5+.5)*255) for u in (X,Y,1))
write('cup-glaze.png',A);write('cup-rough.png',R);write('cup-normal.png',N)
