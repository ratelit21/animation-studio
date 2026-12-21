"""Original editorial and pose graphics for Atelier; rasterize with Pillow."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import math,random
DIR=Path(__file__).parent
INK='#514840'; RED='#9a5444'; BLUE='#717f83'; LINE='#c4b197'; FAINT='#d7c8ad'
W,H=1320,900
def font(n=32, mono=False):
 return ImageFont.truetype('/System/Library/Fonts/'+('Menlo.ttc' if mono else 'Helvetica.ttc'),n)
def paper(color):
 im=Image.new('RGB',(W,H),color); d=ImageDraw.Draw(im); r=random.Random(44)
 for i in range(9200):
  x,y=r.randrange(W),r.randrange(H); base=im.getpixel((x,y)); a=r.choice((-4,-3,-2,2,3))
  d.point((x,y),tuple(max(0,min(255,q+a)) for q in base))
 return im,d
def text(d,xy,s,n=30,fill=INK,mono=False):
 d.text(xy,s,fill=fill,font=font(n,mono))
def path(d,start,segs, color=INK,width=3,fill=None):
 pts=[start]
 for seg in segs:
  if len(seg)==2: pts.append(seg); continue
  a=pts[-1]; u=seg[:2];v=seg[2:4];b=seg[4:6]
  pts.extend(tuple((1-t)**3*a[i]+3*(1-t)**2*t*u[i]+3*(1-t)*t*t*v[i]+t*t*t*b[i] for i in (0,1)) for t in (j/15 for j in range(1,16)))
 if fill: d.polygon(pts,fill=fill)
 d.line(pts,fill=color,width=width,joint='curve')
def cross(d,x,y):
 d.line((x-9,y,x+9,y), fill=LINE,width=2); d.line((x,y-9,x,y+9),fill=LINE,width=2)
def format(d,sub,title):
 text(d,(55,41),'ATELIER  /  MOTION STUDIES',23,RED,True)
 text(d,(54,80),title,53)
 text(d,(54,147),sub,24,BLUE,True)
 d.line((55,196,1265,196),fill=LINE,width=2)
 for x,y in [(35,35),(1285,35),(35,866),(1285,866)]:cross(d,x,y)
def pose(d,ox,oy,s,k, reflective=False,study=False):
 # Three different heel/foot placements and six key silhouettes; head construction, shoulder,
 # forearm, hip, skirt/cuff curves and shoes are inked separately, not stock icons.
 poses=[
 ((0,0),(-5,62),(-7,126),(-27,197),(-26,268),(14,199),(29,268),(-37,107),(-41,142),(30,99),(44,122)),
 ((-6,9),(-10,68),(-15,124),(-47,196),(-51,266),(17,196),(51,264),(-45,99),(-69,118),(29,90),(63,105)),
 ((12,27),(-1,73),(-13,118),(-41,189),(-51,263),(20,186),(67,260),(-43,108),(-71,139),(39,111),(66,140)),
 ((32,39),(11,83),(-15,122),(-51,183),(-57,258),(23,178),(76,260),(-37,124),(-69,150),(45,133),(74,157)),
 ((4,13),(-4,67),(-13,122),(-39,194),(-40,266),(10,191),(34,266),(-37,105),(-58,124),(27,96),(55,117)),
 ((-3,1),(-4,63),(-4,124),(-21,194),(-20,268),(12,195),(22,267),(-30,109),(-33,143),(28,105),(34,142))]
 h,sh,hi,kl,fl,kr,fr,el,wl,er,wr=poses[k]
 def P(x,y):return (ox+x*s*(-1 if reflective else 1),oy+y*s)
 def draw(start,segs,col=INK,width=2.4,fill=None):
  qs=[]
  for t in segs:qs.append(sum((P(t[i],t[i+1]) for i in range(0,len(t),2)),()))
  path(d,P(*start),qs,col,max(1,round(width*s)),fill)
 def limb(a,b,c,upper,lower):
  ax,ay=a;bx,by=b;cx,cy=c
  draw((ax-upper,ay),[(bx-upper*.9,by-8,bx-upper*.82,by,bx-upper*.63,by+7),
                      (cx-lower,cy),(cx+lower,cy),
                      (bx+upper*.74,by+5,bx+upper*.79,by-1,bx+upper*.84,by-7),
                      (ax+upper,ay)],width=2)
 x,y=h; y+=19 if k!=3 else 13; sx,sy=sh; a,b=hi
 if study:
  draw((x-14,y-4),[(sx,sy),(a,b),(kl[0],kl[1]),fl],BLUE,1.3)
  draw((sx-30,sy+9),[(sx+36,sy+6)],RED,1.2)
  draw((a-34,b),[(a+34,b+2)],RED,1.2)
  A=P(x-19,y-22);B=P(x+23,y+26);d.ellipse((min(A[0],B[0]),A[1],max(A[0],B[0]),B[1]),outline=FAINT,width=2)
 # tucked lower limbs and shoes
 limb((a-16,b+35),kl,fl,12,4.7);limb((a+15,b+36),kr,fr,11,4.7)
 for foot,dx in [(fl,-1),(fr,1)]:
  px,py=foot
  draw((px-5,py-4),[(px-9,py+5),(px+dx*13,py+6,px+dx*19,py+6,px+dx*18,py+11),(px-6,py+11),(px-5,py-4)],width=2,fill='#8b807a')
 for ax,side,e,w in [(sx-16,-1,el,wl),(sx+17,1,er,wr)]:
  limb((ax,sy+2),e,w,7,3)
  draw((w[0]-3,w[1]-1),[(w[0]-4,w[1]+4,w[0]+side*3,w[1]+10,w[0]+side*8,w[1]+7),(w[0]+3,w[1]-2)],width=1.5)
 # top, cuff, front fold and skirt
 draw((sx-15,sy),[(sx-23,sy+6),(a-12,b-18,a-15,b-11,a-17,b),(a+15,b+2),(a+11,b-16,sx+15,sy+22,sx+23,sy+9),(sx+10,sy-2)],width=2.5,fill='#d8c9b5')
 draw((a-16,b),[(a-20,b+22,a-32,b+40,a-37,b+51),(a-16,b+61,a+8,b+63,a+38,b+47),(a+24,b+30,a+20,b+14,a+16,b)],width=2.7,fill='#c0b5ac')
 for xx in (-11,0,13):
  draw((a+xx*.41,b+9),[(a+xx,b+26,a+xx*1.35,b+39,a+xx*1.65,b+50)],BLUE,1.7)
 draw((sx-8,sy-1),[(sx-8,sy-11),(x-7,y+24),(x+9,y+22),(sx+9,sy-2)],width=1.8,fill='#e8d7bf')
 # hair, jaw, nose, eyelid and bun; nod on frames 3/4
 draw((x-16,y+17),[(x-28,y+4,x-26,y-25,x-12,y-27),(x+12,y-34,x+25,y-24,x+21,y-7),(x+20,y+7,x+12,y+23,x-3,y+25),(x-16,y+17)],width=2.6,fill='#b4a195')
 draw((x-9,y+6),[(x-7,y-10,x+7,y-13,x+16,y-13),(x+16,y-5,x+15,y-2,x+18,y+3),(x+21,y+9),(x+17,y+10),(x+14,y+16,x+9,y+22,x+2,y+20),(x-5,y+15)],width=2,fill='#ebd9c0')
 draw((x-25,y-10),[(x-36,y-14,x-40,y-3,x-37,y+7),(x-31,y+16,x-24,y+12,x-21,y+6)],width=2.1,fill='#a29188')
 draw((x+10,y+2),[(x+14,y+1),(x+16,y+3)],width=1.2)
 draw((x+11,y+12),[(x+15,y+13)],width=1.1)
 draw((x-20,y-12),[(x-12,y-20,x+4,y-22,x+16,y-19)],BLUE,1.1)
def sheet(style):
 im,d=paper({'storyboard':'#eee0c5','poses':'#e5d7bd','keys':'#e9dcc2','timing':'#e8dcc5'}[style])
 if style in ('storyboard','poses','keys'):
  title={'storyboard':'Sequence 07 / The bow','poses':'Gesture · weight transfer','keys':'Key 04 / Projection'}[style]
  format(d,{'storyboard':'THUMBNAILS   /   6 PANELS','poses':'ROUGH ANIMATION   /   LOCAL CENTRE OF MASS','keys':'CLEAN-UP   /   DO NOT MOVE PEG BAR'}[style],title)
  if style=='storyboard':
   for i in range(6):
    x=56+(i%3)*410; y=229+(i//3)*281
    d.rectangle((x,y,x+382,y+232),outline=INK,width=3)
    d.rectangle((x+17,y+15,x+365,y+216),outline=LINE,width=1)
    for k in range(5): d.line((x+20+k*41,y+179,x+128+k*41,y+229),fill=FAINT,width=1)
    pose(d,x+177,y+49,.59,i,study=False)
    text(d,(x,y+239),['01   HOLD','02   STEP','03   LOWER','04   BOW','05   RISE','06   HOLD'][i],19,RED,True)
  elif style=='poses':
   d.line((60,691,1260,691),fill=LINE,width=2)
   for i,k in enumerate((0,1,3,5)):
    pose(d,165+i*303,304,1.38,k,study=True)
    text(d,(115+i*303,736),('A / REST','B / SHIFT','C / POSE','D / FINISH')[i],22,RED,True)
   text(d,(56,807),'Keep the trailing heel down until frame 11.',22,BLUE)
  else:
   pose(d,594,291,1.63,3,study=True)
   d.line((66,745,1254,745),fill=LINE,width=2)
   for i in range(3):d.ellipse((601+i*45,794,618+i*45,805),outline=INK,width=2)
   text(d,(831,471),'A-04',33,RED,True);text(d,(830,520),'follow the line of action',24,BLUE)
   text(d,(54,806),'SEQ 07   /   24 FPS',26,INK,True)
 else:
  format(d,'EXPOSURE SHEET   /   24 FPS','Timing marks')
  for i in range(19):
   y=232+i*30; d.line((65,y,1255,y),fill=LINE,width=2 if i%4==0 else 1)
   text(d,(76,y+2),f'{i+1:02}',16,INK,True)
  for x in (136,243,430,635,895,1120): d.line((x,232,x,772),fill=LINE,width=2)
  for i,(x,y) in enumerate([(320,264),(454,325),(510,352),(689,472),(756,534),(926,650)]):
   d.ellipse((x-12,y-12,x+12,y+12),outline=RED,width=2)
   text(d,(x-7,y-9),str(i+1),14,RED,True)
  text(d,(68,812),'Hold × 6  /  prepare × 4  /  action × 8',24,BLUE,True)
 im.save(DIR/(style+'.jpg'),quality=92,optimize=True)
for style in ('storyboard','poses','keys','timing'):sheet(style)
im,d=paper('#6a7470');d.rectangle((55,52,1265,845),outline='#a7af9c',width=2)
d.rectangle((105,110,211,772), fill='#8e9c85')
text(d,(264,116),'ATELIER',90,'#ddd7b9')
text(d,(269,240),'ПРОГРАММА ШКОЛЫ',45,'#eee0c5')
d.line((272,339,1184,339), fill='#b9b298',width=2)
for i,l in enumerate(('01  РИСУНОК И ЖЕСТ','02  РАСКАДРОВКА','03  КЛЮЧЕВЫЕ ПОЗЫ')):
 text(d,(273,397+i*83),l,32,'#eee0c5')
text(d,(274,739),'DRAWING   /   ANIMATION',24,'#d7c7a2',True)
im.save(DIR/'program.jpg',quality=92,optimize=True)
im,d=paper('#e9e3ce')
d.rectangle((55,55,1265,845),outline='#919181',width=2);d.rectangle((77,78,97,822),fill=RED)
text(d,(139,142),'ATELIER',61,INK)
text(d,(137,254),'КОНТАКТЫ',71,INK)
d.line((142,390,1172,390),fill=LINE,width=3)
text(d,(141,464),'ШКОЛА РИСУНКА',38,BLUE)
text(d,(141,519),'И АНИМАЦИИ',38,BLUE)
text(d,(141,714),'STUDIO DIRECTORY',24,RED,True)
im.save(DIR/'contacts.jpg',quality=92,optimize=True)
