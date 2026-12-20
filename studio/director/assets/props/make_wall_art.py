"""Generate original editorial sheets and original technical pencil drawing for B."""
from PIL import Image,ImageDraw,ImageFont,ImageEnhance,ImageOps
from pathlib import Path
import math
P=Path(__file__).parent
A=Image.open(P.parent/'production-art'/'evening-draft-cut07.jpg').convert('RGB')
O='#302820'; W='#f5e5c7'; RED='#9c4a39'; GRAY='#645748'
def font(n,mono=False):
    return ImageFont.truetype('/System/Library/Fonts/'+('Menlo.ttc' if mono else 'Helvetica.ttc'),n)
def text(d,xy,s,n=30,fill=O,mono=False):
    d.text(xy,s,fill=fill,font=font(n,mono))
def fit(im,rect): return ImageOps.fit(im,(rect[2]-rect[0],rect[3]-rect[1]),Image.Resampling.LANCZOS)
def plate(name,title,label,frames,vertical=False):
    sz=(1000,1270) if vertical else (1200,820)
    im=Image.new('RGB',sz,W);d=ImageDraw.Draw(im);w,h=sz
    d.rectangle((15,15,w-16,h-16),outline='#a68c6e',width=2)
    d.rectangle((46,47,114,118),fill=RED);text(d,(59,68),'07',30,W,True)
    text(d,(143,49),title,53);text(d,(147,111),label,24,RED,True)
    for (box,dest) in frames:
        p=fit(A.crop(box),dest); p=ImageEnhance.Contrast(p).enhance(1.11)
        im.paste(p,dest[:2]);d.rectangle(dest,outline=O,width=3)
    d.line((48,h-66,w-48,h-66),fill='#ac8d70',width=2)
    text(d,(48,h-52),'EVENING DRAFT  /  WORKING PROOF',23,GRAY,True)
    im.save(P/(name+'.jpg'),quality=92,optimize=True)
plate('wall_sequence','Lighting continuity','01 / SHOT BEFORE THE DRAFT',[
    ((8,48,498,498),(47,171,1152,740))])
plate('wall_expression','Character key','06 / RECOVERY',[
    ((1050,522,1524,992),(45,175,955,1181))], True)
plate('wall_motion','Action lock','04 → 05  /  FOLLOW-THROUGH',[
    ((9,523,499,990),(47,180,589,740)),((510,523,1004,990),(610,180,1152,740))])
# Horizontal construction sheet, drawn at large scale to resolve even in the entry/mid.
im=Image.new('RGB',(1400,600), '#e7d7b6')
d=ImageDraw.Draw(im)
text(d,(54,31),'TABLE OBJECTS / CUT 07',39);text(d,(55,88),'PRODUCTION DRAWING     •     LANDMARKS / PROFILES',20,GRAY,True)
d.line((50,132,1348,132),fill=GRAY,width=2)
def line(pts, stroke=4, c=O): d.line(pts,fill=c,width=stroke,joint='curve')
def ellipse(r,st=4,c=O):d.ellipse(r,outline=c,width=st)
def note(x,y,name):
    text(d,(x,y),name,19,RED,True)
# fountain pen: visible silhouette separated into cut and nib with draft guide marks
line([(113,409),(123,235),(145,191),(162,234),(168,408),(157,458),(145,478),(135,466),(113,409)],5)
line([(123,236),(160,236)]);line([(114,390),(168,389)]);line([(137,389),(144,460),(152,397)],3)
line([(112,296),(173,296)],2,RED);line([(72,244),(72,405)],2,GRAY)
for y in (237,295,390,409):line([(63,y),(81,y)],2,GRAY)
note(98,492,'01 / NIB')
# scissors illustrated using two ovals and articulated overlapping profiles
ellipse((282,174,372,278),7);ellipse((298,187,361,260),3,GRAY)
ellipse((378,200,478,286),7);ellipse((391,211,462,273),3,GRAY)
line([(351,271),(363,301),(450,436),(447,464),(422,458),(345,338),(329,272)],5)
line([(399,280),(391,306),(284,446),(259,467),(262,442),(351,305),(378,262)],5)
ellipse((350,285,371,306),3,RED);line([(275,461),(470,463)],2,GRAY)
note(289,492,'02 / SHEARS')
# graphite cylinders + brush pressure test
for x,w in [(572,27),(626,26),(684,24)]:
    line([(x,424),(x,238),(x+w/2,192),(x+w,238),(x+w,424),(x,424)],4)
    line([(x,240),(x+w,240),(x+w,382),(x,382)],2,GRAY)
for a in range(13):
    d.arc((740+a*2,220+a*4,904+a*2,450-a*4),50,177,fill=GRAY,width=3)
note(561,492,'03 / GRAPHITE')
# binder clip, three-quarter
line([(1012,379),(1121,364),(1224,398),(1127,419),(1012,379),(1031,439),(1123,473),(1224,439),(1224,398)],5)
line([(1127,419),(1123,473)],4);line([(1050,385),(1056,357),(1053,301),(1074,268),(1100,276),(1113,302),(1098,337),(1083,391)],5)
line([(1136,390),(1157,347),(1173,327),(1195,328),(1198,352),(1175,396)],4)
line([(1020,428),(1054,444),(1093,458)],2,GRAY)
note(1015,492,'04 / BINDER CLIP')
for x in (420,700,980):
    d.rounded_rectangle((x-25,545,x+25,566),radius=8,outline=GRAY,width=3)
im.save(P/'construction.jpg',quality=93,optimize=True)
for j,(bg,fg,title,code) in enumerate((
 ('#414847','#d4c7a6','LAYOUT NOTES','01'),('#674542','#ead6a6','JOURNAL OF MOTION','02'),('#86714e','#f2dcbc','THE NIGHT CUT','07'))):
    im=Image.new('RGB',(1040,130),bg); d=ImageDraw.Draw(im)
    d.rectangle((18,17,1024,113),outline=fg,width=2)
    d.rectangle((31,30,119,99),fill=fg);text(d,(43,47),code,40,bg,True)
    text(d,(145,35),title,47,fg)
    d.line((804,46,984,46),fill=fg,width=2);d.line((804,72,984,72),fill=fg,width=2)
    im.save(P/f'book_spine_{j}.jpg',quality=93,optimize=True)
