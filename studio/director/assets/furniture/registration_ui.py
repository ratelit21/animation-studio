"""Author an original pen-display idle UI. No external imagery or character art."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
W,H = 1440,810
im=Image.new("RGB",(W,H),"#30322f")
d=ImageDraw.Draw(im)
font_path="/System/Library/Fonts/Menlo.ttc"
def txt(x,y,s,sz=18,c="#d2cfc0"):
    d.text((x,y),s,font=ImageFont.truetype(font_path,sz),fill=c)
def rect(x,y,x2,y2,c):
    d.rectangle((x,y,x2,y2),fill=c)
def line(a,b,c,width=1):d.line([a,b],fill=c,width=width)
rect(0,0,W,48,"#272a28")
rect(0,47,W,48,"#5a584d")
txt(23,13,"ATELIER  /  REGISTRATION",21)
txt(464,14,"SCENE 04     CUT 012     FRAME 001",17,"#aba59a")
txt(1119,14,"LINE WORKSPACE    42%",16,"#b8b4a1")
rect(12,60,78,649,"#323431")
for idx,(icon,desc) in enumerate([("✚","REG"),("✎","INK"),("□","SEL"),("↺","UND")]):
    y=80+74*idx
    if idx==0: rect(19,y-5,71,y+52,"#666453")
    txt(30,y,icon,25)
    txt(28,y+30,desc,13,"#b7b2a1")
rect(88,60,1178,649,"#696859")
d.rectangle((105,66,1165,643),fill="#8d8a7b",outline="#726e61")
d.rectangle((122,75,1148,631),fill="#a8a699",outline="#b5b19d")
# Peg-based registration and crop marks; these are guides, not artwork.
for x in range(142,1140,39):
    tick=11 if (x-142)%195==0 else 4
    line((x,76),(x,76+tick),"#716c5f",2)
for y in range(95,628,29):
    tick=10 if (y-95)%145==0 else 4
    line((123,y),(123+tick,y),"#716c5f",2)
x0,y0,x1,y1=452,87,797,605
d.rectangle((x0,y0,x1,y1),fill="#aaa89d",outline="#878578",width=2)
d.rectangle((x0+22,y0+22,x1-22,y1-22),outline="#939084",width=2)
for xx,sgx in [(x0,1),(x1,-1)]:
    for yy,sgy in [(y0,1),(y1,-1)]:
        line((xx,yy),(xx+sgx*35,yy),"#524b43",5)
        line((xx,yy),(xx,yy+sgy*35),"#524b43",5)
cx,cy=(x0+x1)//2,(y0+y1)//2
line((cx-17,cy),(cx+17,cy),"#69665b",4)
line((cx,cy-17),(cx,cy+17),"#69665b",4)
d.ellipse((cx-4,cy-4,cx+4,cy+4),fill="#a95852")
for x in (cx-105,cx,cx+105):
    d.rounded_rectangle((x-11,614,x+11,624),radius=4,outline="#8f4844",width=3)
    line((x,608),(x,630),"#8f4844",2)
# Secondary hand-punched guide off the active portrait, not a loaded frame.
for xx, yy in [(172,116),(1088,116),(1088,578)]:
    line((xx-12,yy),(xx+12,yy),"#985a53",3)
    line((xx,yy-12),(xx,yy+12),"#985a53",3)
txt(157,565,"A.12 • 001",16,"#827969")
txt(157,589,"REG. FIELD   2:3",14,"#8e8470")
# Layer chips and a quiet palette, no ready-made art.
rect(1192,60,1429,649,"#303230")
txt(1208,77,"LAYERS",16)
for i,(name,tag) in enumerate([("Ink pass","01"),("Color pass","02"),("Guide","R")]):
    y=117+i*40
    rect(1202,y-2,1420,y+29,"#6b6857" if i==0 else "#4b4b40")
    txt(1213,y+4,tag,16,"#c9b993" if i==0 else "#a5a18e")
    txt(1250,y+3,name,16)
line((1205,264),(1414,264),"#575546")
txt(1208,285,"INK / WARM",16)
for i,col in enumerate(["#4e4b40","#81675a","#b69c76","#d2c2a0","#dcd4b7"]):
    rect(1208+i*41,320,1236+i*41,348,col)
rect(0,660,W,810,"#30312b")
line((0,660),(W,660),"#77705c",2)
txt(21,670,"EXPOSURE / FRAME",16,"#c0b9a2")
for i in range(24):
    x=165+i*52
    edge="#665f50" if i%4==0 else "#4b493c"
    line((x,702),(x,778),edge)
    if i%2==0: txt(x+6,704,"%02d"%(i+1),14,"#aaa18c")
rect(165,733,217,758,"#88704c")
rect(217,733,373,758,"#544f3f")
line((169,697),(169,782),"#ba9b69",2)
txt(22,775,"DRAW   /   WAITING",15,"#a69b83")
im.save(Path(__file__).with_name("registration_idle.png"),optimize=True)
