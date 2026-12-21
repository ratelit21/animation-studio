"""Generate original, deterministic exposure-sheet stills and printed props (no borrowed UI)."""
from pathlib import Path
import math, subprocess
P=Path(__file__).parent
MAGICK='/opt/homebrew/bin/magick'
DARK='#252b30'; DIM='#7b8791'; PAPER='#d1c8b3'; WARM='#efac72'; COOL='#8ba29c'
def draw(width,height,body,name):
 s=f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">{body}</svg>'
 (P/(name+'.svg')).write_text(s)
 subprocess.run([MAGICK,'-font','/System/Library/Fonts/Supplemental/Arial.ttf',str(P/(name+'.svg')),'-strip',str(P/(name+'.png'))],check=True)
def R(x,y,w,h,fill,rx=0):return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}"/>'
def T(x,y,s,size=16,color=PAPER,b=False):return f'<text x="{x}" y="{y}" fill="{color}" font-family="Arial" font-weight="{700 if b else 400}" font-size="{size}">{s}</text>'
def L(x1,y1,x2,y2,c=DIM,w=1):return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{c}" stroke-width="{w}"/>'
def path(d,c,w=2,f='none',alpha=1):return f'<path d="{d}" fill="{f}" stroke="{c}" stroke-width="{w}" opacity="{alpha}"/>'
def actor(k):
 # Three redrawn silhouettes with weight on different feet; not a translated sprite.
 # Tram passenger chases the loose proof, catches it low, then reads it while seated.
 skin='#d0a47d'; hair='#3f3430'; coat='#594843'; low='#a36954'; paper='#ddbd84'; dark='#342b2a'
 fig=[
  ("M183 087 Q176 068 184 051 Q201 37 220 49 L229 63 L226 82 L214 92 L213 106 L193 110 L194 92Z",
   "M183 79 Q176 75 178 60 Q179 42 204 44 Q221 44 227 58 L208 57 Q204 70 191 76 L196 94 L184 93Z",
   "M192 103 Q202 97 215 103 L233 119 L233 159 L255 184 L244 200 L201 188 L160 182 L168 149 L174 123Z",
   "M209 110 Q221 107 230 117 L249 137 L278 121 L287 130 L251 150 Q239 157 226 145 L214 138Z",
   "M174 122 Q183 120 186 134 L177 160 L151 174 L145 165 L164 152Z",
   "M175 178 L198 184 L177 218 L151 244 L129 246 L127 239 L147 232 L162 202Z M210 181 L235 188 L240 210 L263 239 L283 241 L287 249 L252 249 L223 223Z",
   "M282 116 L303 109 L316 130 L290 138Z",'M203 77 q7 -7 13 -4 M202 85 l9 -1 M181 141 q5 24 11 34 M217 141 l19 33 M181 175 l28 5'),
  ("M235 122 Q226 112 231 94 Q236 80 254 81 Q272 80 278 97 L282 108 L273 118 L256 125 L249 139 L232 135Z",
   "M231 106 Q225 104 227 93 Q231 76 253 77 Q270 77 277 91 L255 94 L245 108 L246 124 L237 126Z",
   "M244 127 Q225 111 210 119 Q184 116 171 133 L153 159 L135 187 L162 201 L211 190 L229 163 L252 143Z",
   "M240 129 Q254 123 265 133 L272 165 L299 188 L293 202 L259 182 L253 161 L235 147Z",
   "M198 124 Q184 118 174 133 L162 161 L141 176 L147 184 L176 173 L197 147Z",
   "M156 186 L181 197 L164 223 L143 246 L119 247 L119 239 L137 232 L146 207Z M201 183 L225 188 L248 211 L231 233 L212 246 L193 241 L205 233 L226 213 L192 209Z",
   "M285 193 L316 184 L326 209 L296 219Z",'M261 103 l10 -3 M260 113 l10 -2 M181 149 q15 16 21 29 M224 149 l-8 22 M255 166 l12 13'),
  ("M218 111 Q210 96 217 81 Q227 66 242 69 L256 82 L256 99 L248 114 L231 120 L229 134 L213 131Z",
   "M213 105 Q206 100 211 84 Q216 68 235 67 Q249 67 255 83 L236 82 L225 98 L227 117 L219 122Z",
   "M227 126 Q216 118 205 125 L189 147 L183 179 L167 197 L194 215 L243 211 L246 184 L248 151Z",
   "M226 130 Q238 131 246 143 L255 163 L281 148 L287 159 L254 176 L232 158 L221 149Z",
   "M205 132 Q198 128 193 141 L198 169 L218 172 L248 159 L243 149 L213 157 L211 142Z",
   "M195 198 L242 196 L277 212 L271 228 L256 247 L233 248 L232 239 L249 234 L250 224 L212 222Z M189 202 L215 211 L218 230 L209 246 L191 246 L189 239 L201 235 L197 230 L181 227Z",
   "M241 140 L268 116 L291 135 L263 161Z",'M237 95 l12 0 M240 106 l9 -2 M206 171 q7 18 18 29 M232 176 l9 14 M256 136 l11 -9')
 ][min(k,2)]
 face,h,body,arm,arm2,legs,fly,fine=fig
 out=path(legs,dark,2,'#3f3c3a')+path(arm2,dark,2,'#5f4b46')+path(body,dark,3,coat)
 out+=path(arm,dark,2,low)+path(face,dark,2,skin)+path(h,dark,2,hair)
 out+=path(fly,'#73593c',1.8,paper)+path(fine,'#c38d74',1.7)
 out+=path(("M189 102 L196 120 L205 117 L212 104","M233 128 L224 137 L235 146 L242 135","M218 125 L217 139 L228 147 L231 131")[k],'#dfae7f',1.6,'#a16a54')
 return out
def scene(x,y,w,h,direction=0,light=True,guides=True):
 # Same frame geography across keys: seat, window, grab rail, three authored figure poses.
 o=f'<g transform="translate({x},{y}) scale({w/480},{h/270})">'
 o+=R(0,0,480,270,'#7a8a86' if light else '#536461')
 o+=R(0,157,480,113,'#919082')+path('M0 204 H480 M120 270 L184 175 M312 270 L277 175','#777467',1.6)
 o+=R(35,21,405,132,'#90a19b',8)+R(45,28,384,116,'#a8b2a6',5)
 o+=path('M45 109 L108 79 L156 94 L206 60 L262 99 L331 65 L429 89 V143 H45Z','#6e7c77',1,'#87958c')
 o+=path('M48 124 L174 108 L426 101 M49 135 L184 122 L428 115','#616f6b',2)
 o+=R(36,146,404,13,'#615f56')+path('M117 25 V151 M372 25 V151 M27 21 H451 M30 235 H464','#686b62',4)
 o+=path('M0 183 H112 V198 H183 V229 H101 V244 H0Z','#564c3e',1.5,'#786553')
 o+=path('M18 194 H102 M30 223 H166','#b19a79',2)
 o+=path('M354 177 H449 V193 H480 V231 H349Z','#575549',2,'#706c59')
 o+=path('M439 12 V237 M448 20 V234','#ccc2a1',3)
 o+=actor(direction)
 if guides:
  o+=path('M88 51 h-14 v12 M399 51 h14 v12 M86 221 h-14 v-12 M399 221 h14 v-12','#e2c197',1.9)
  o+=path('M84 243 Q210 250 331 239 M324 236 L336 239 327 244','#d58e76',1.6)
 return o+'</g>'
def screen():
 s=R(0,0,1536,910,'#282e33')+R(0,0,1536,90,'#30363b')+R(38,25,38,38,WARM,5)+path('M46 52 L57 32 68 52 M50 46 H64','#272a2a',3)
 s+=T(98,49,'CUT 07    /    EVENING DRAFT',23,PAPER,True)+T(890,49,'EXPOSURE / DRAWING',19,DIM)+T(1320,49,'F 007 / 024',22,WARM,True)
 s+=R(36,105,1015,524,'#353d42',3)+T(60,139,'CAM A   /   ROUGH COMPOSITE',18,COOL,True)
 s+=scene(133,158,813,443,1)+T(63,615,'Layout + CELS   •   07: reach for proof',19,DIM)+T(818,615,'1:1.777',16,COOL)
 s+=R(1073,105,427,524,'#343c42',3)+T(1100,141,'DRAWING STACK',18,WARM,True)
 for j,(nm,mark) in enumerate([('04    COMP   /   GRAIN','56%'),('03    CELS   /   GESTURE','100%'),('02    RAIL   /   HOLD','100%'),('01    BG     /   CARRIAGE','100%')]):
  y=171+j*50;s+=R(1089,y,394,38,'#4e6461' if j==1 else '#3f474d',2)+T(1106,y+25,nm,17,PAPER)+T(1416,y+25,mark,16,COOL)
 s+=T(1097,435,'* Hold 07–08   •   2f',20,WARM,True)+T(1097,468,'Weight on the front foot',17,DIM)
 s+=scene(1103,491,172,111,0,True,False)+scene(1300,491,172,111,2,True,False)
 s+=R(36,651,1464,218,'#343b41',3)+T(58,687,'EXPOSURE SHEET / 24 FPS',19,COOL,True)
 for j in range(20):
  x=180+j*65;s+=L(x,701,x,858,'#566069')
  s+=T(x+13,723,str(j+1).zfill(2),15,DIM)
 for j,layer in enumerate(('Gesture','Proof','BG plate')):
  y=735+j*42;s+=T(58,y+25,layer,18,PAPER);s+=L(180,y,1480,y,'#566069')
  for k in range(j+1,19,3 if j==0 else 5):
   s+=R(182+k*65,y+7,83 if j==0 else 139,23,[WARM,'#6e8689','#899586'][j],3)
 s+=L(572,696,572,850,WARM,2)+R(0,877,1536,33,'#252b30')+T(44,898,'FRAME 007    /    ONIONSKIN ACTIVE',15,DIM)
 draw(1536,910,s,'evening-draft-edit')
def sheet():
 ink='#382e27'; accent='#985842'; warm='#cdb18a'
 s=R(0,0,1032,700,'#b5946d')+R(22,20,988,659,warm,3)
 s+=R(40,38,952,58,'#6a5441',2)+T(54,80,'CUT 07    /    EVENING DRAFT',39,'#eed5a8',True)
 s+=T(788,79,'08 / HOLD',27,'#edc99b',True)
 for j in range(3):
  x=47+j*316;y=131
  s+=R(x-5,y-5,299,174,ink,1)+scene(x,y,289,164,j,True,False)
  s+=T(x,y+200,('01  STEP','07  REACH','14  READ')[j],30,ink,True)
  s+=L(x,y+214,x+289,y+214,ink,3)
 s+=T(52,431,'WEIGHT TO THE FRONT FOOT',36,ink,True)
 s+=path('M81 473 Q262 486 382 471 M86 486 Q255 482 352 489 M319 548 C473 513 619 519 738 539 M696 553 L738 539 L715 523','#58453a',5)
 s+=path('M167 373 Q204 336 252 337 Q301 339 323 362 Q316 390 253 395 Q191 397 167 373 M367 534 Q426 587 502 588',accent,5)
 for j in range(5):s+=L(52,563+j*15,986,563+j*15,'#af916f',2)
 s+=T(55,646,'07: HOLD THE REACH   /   2 FRAMES',29,accent,True)
 draw(1032,700,s,'annotated-dailies')
def program():
 ink='#403129';warm='#c2a277';dark='#664b3b'; label='#e8cc9e'
 s=R(0,0,1320,900,'#9b7955')+R(37,34,1246,832,warm,5)+R(64,61,1192,778,'#ccb088',6)
 s+=R(75,73,125,751,dark)+R(234,84,986,212,'#826249',2)
 s+=T(262,232,'ЛИНИЯ',112,label,True)+T(810,201,'АТЕЛЬЕ',48,label,True)
 s+=T(262,446,'ПРОГРАММА ШКОЛЫ',77,ink,True)+L(262,480,1193,480,ink,7)
 for i,label2 in enumerate(('01  РИСУНОК И ЖЕСТ','02  РАСКАДРОВКА','03  КЛЮЧЕВЫЕ ПОЗЫ')):
  s+=T(262,566+i*88,label2,47,ink,True)
 for i in range(5):s+=L(1120+i*15,698,1120+i*15,780,dark,4)
 draw(1320,900,s,'program-edition')
def notes():
 s=R(0,0,640,420,'#c3ab80')+R(0,0,640,47,'#9b845f')+T(27,32,'A.12    /    EXPOSURE NOTES',23,'#3c403b',True)
 for j in range(8):s+=L(25,92+36*j,610,92+36*j,'#a1936f')
 s+=T(30,81,'Frame 07   /   background timing',22,'#363d37',True)+T(58,156,'2s hold; soften the interior window reflection',19,'#565b50')
 s+=T(58,226,'Leaf on its own cel',21,'#565b50')+T(66,301,'Print + pencil pass before dailies',20,'#565b50')
 s+=path('M23 132 l14 16 l23 -23 M23 205 l14 15 l24 -26 M331 232 q103 16 226 -10','#91513d',3)
 draw(640,420,s,'timing-note')
def fieldguide():
 s=R(0,0,500,680,'#354949')+R(16,16,468,648,'#46615c',2)
 s+=T(43,75,'TECHNIQUE   /   03',21,'#bbad88',True)+L(43,102,455,102,'#ae966f',2)
 s+=T(43,175,'THE SLOW',55,'#ddcba4',True)+T(43,229,'FRAME',55,'#ddcba4',True)
 for j in range(13):
  x=55+j*31; y=365+math.sin(j*.68)*52
  s+=R(x-10,y-19,23,42,['#697c6a','#829887','#a18e66','#b88663'][j%4],1)
  s+=L(x-7,470,x-7,y+24,'#748273',1)
 s+=path('M52 468 Q147 312 226 371 Q317 457 451 300','#d8b381',3)
 s+=T(45,537,'LAYOUT  /  CELS  /  TIMING',19,'#dbbd8c',True)
 s+=T(45,611,'ATELIER FIELD NOTES',19,'#a9b5a2')+T(372,611,'VOL. 01',17,'#cfb283')
 draw(500,680,s,'field-guide')
def registration_slip():
 s=R(0,0,632,388,'#cab994')+R(17,19,602,344,'#d7c7a6',3)
 s+=L(52,68,580,68,'#987456',2)+T(49,54,'07    /    ALIGNMENT PROOF',23,'#4d524a',True)+T(499,54,'F-009',21,'#946250',True)
 for j in range(3):
  x=55+j*178
  s+=R(x,104,161,115,'#bea982',2)+R(x+2,106,157,111,'#d7c7a6')
  s+=path(f'M{x+7} 207 L{x+145} 173 M{x+28} 201 L{x+41} 131 L{x+124} 131 L{x+141} 181','#716f62',3)
  s+=path(f'M{x+51} 161 q18 -21 38 -2 q-18 17 -38 2 M{x+73} 126 v59 M{x+48} 153 h56','#8a614f',2)
  s+=T(x+6,244,('A / 07','B / 08','C / 09')[j],16,'#616659')
 s+=path('M488 227 Q561 215 584 244 Q565 272 499 270 Q449 266 458 248 Q471 238 488 227 M562 270 L571 305','#925840',3)
 s+=path('M134 282 Q187 284 219 274 M129 291 L253 285 M298 282 L359 277','#77736b',2,alpha=.66)
 s+=T(55,330,'WARM PASS   •   move back 2 px',19,'#785643')
 draw(632,388,s,'registration-slip')
if __name__=='__main__':screen();sheet();notes();fieldguide();registration_slip();program()
