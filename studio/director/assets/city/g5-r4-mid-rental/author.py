"""One real architectural module for the camera-facing central tenement. No other site assets opened."""
import bpy,sys,math,random,os
from pathlib import Path
from mathutils import Vector
D=Path(__file__).parent
ROOT=Path.cwd()
sys.path.insert(0,str(ROOT/'studio/director'))
from city import StaticBatches,texture
from atelier_common import mat,rgb
BASE=ROOT/'studio/director/assets/city'
OLD=D.parent
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
C=bpy.data.collections.new("CITY_Ext_G5_rental_author")
S.collection.children.link(C)
b=StaticBatches()
def m(name,h,r=.72,e=.49,metal=0):
 return mat('City Central '+name,h,r,metal,e)
def ar(name,f,normal=None,e=.67,rough=.72,scale=.35,col='ffffff'):
 M=m(name,col,rough,e)
 nt=M.node_tree;q=nt.nodes.get("Principled BSDF")
 x=nt.nodes.new("ShaderNodeTexImage");x.image=bpy.data.images.load(str(f),check_existing=True)
 nt.links.new(x.outputs['Color'],q.inputs['Base Color'])
 nt.links.new(x.outputs['Color'],q.inputs['Emission Color'])
 if normal:
  n=nt.nodes.new("ShaderNodeTexImage");n.image=bpy.data.images.load(str(normal),check_existing=True);n.image.colorspace_settings.name="Non-Color"
  nm=nt.nodes.new("ShaderNodeNormalMap");nm.inputs['Strength'].default_value=scale
  nt.links.new(n.outputs['Color'],nm.inputs['Color']);nt.links.new(nm.outputs['Normal'],q.inputs['Normal'])
 return M
plaster=ar("scored warm grey mineral render",D/'central-plaster.jpg',BASE/'concrete-tile-nor-gl-1k.jpg',.57,.79,.23)
ceramic=ar("weathered Setagaya blue ceramic returns",BASE/'ceramic-g5-dark.jpg',BASE/'ceramic-normal.png',.55,.61,.27)
plinth=ar("cool grey slate rain base",D/'central-plinth.jpg',BASE/'concrete-tile-nor-gl-1k.jpg',.57,.73,.28)
rest=m("light repaired grey joint mortar","77858c",.83,.56)
oxid=m("thin steel with oxidized graphite","455663",.59,.48,.26)
black=m("steel black shutter gaskets","223141",.76,.46)
glassFrame=m("muted grey anodised window alloy","6d838d",.38,.55,.19)
trim=m("window edge subtinted powder coat","4f5c65",.54,.48,.20)
gutter=m("rain patina zinc","586975",.52,.46,.25)
seal=m("sill stain shadows","374755",.69,.55)
top=m("powder-grey parapet covers","69818c",.56,.54,.33)
darkRoof=m("rough low cool roof sheet","434c59",.89,.52)
off=m("faded warming white grille","879395",.81,.49)
coolChair=m("blue-grey linen armchair","596e79",.85,.54)
walnut=m("dark aged amber wood","6e5346",.81,.41)
folio=m("notebook faded ochre paper","a28d6b",.73,.54)
wash=m("crinkled cooler linen","6a828d",.81,.59)
washShade=m("inner blue pile cloth","466271",.93,.54)
flax=m("flax curtain in weak tungsten","a68568",.89,.71)
flaxShade=m("faint shadow in plain curtain","8f705c",.86,.64)
pot=m("old grey green glazed pot","465f5c",.52,.49)
plant=[m("small planted leaf "+str(i),v,.84,.40) for i,v in enumerate(['4a6558','586857','66725b'])]
lightA=m("banker's paper pendant","d5a77e",.75,1.10)
lightB=m("aged monitor glow","7fa2ae",.54,.93)
lightC=m("pale spill from single indirect strip","d0b18d",.81,.93)
Room=[ar("recessed real room wall "+stem,BASE/(stem+'-room-g5.jpg'),e=.89 if stem!='putty' else .94,rough=.86) for stem in ('putty','fluoro','tungsten')]
Reflection=[ar("real split glass reflection "+str(i),D/('central-glass-'+str(i)+'.jpg'),e=.67,rough=.23+i*.06) for i in range(3)]
x0,y0=-.72,15.95
yaw=.11;c,s=math.cos(yaw),math.sin(yaw)
def pt(x,y,z):
 return (x0+c*x-s*y,y0+s*x+c*y,z)
def B(M,x,y,z,w,d,h):
 if min(w,d,h)>1e-5:b.box("03R_rentals",M,pt(x,y,z),(w,d,h),yaw)
def P(M,vs,uv=None):
 b.poly("03R_rentals",M,[pt(*v) for v in vs],[(0,1,2,3)],uv)
def R(M,a,d,r=.013,n=7):
 b.rod("03R_rentals",M,pt(*a),pt(*d),r,n)
def bevelstrip(M,x0,x1,y0,y1,z,th):
 # In profile: steel pitches 0.09 m away from the parapet and ends in a
 # real downturned drip lip, no pasted border or fake glow.
 pp=[(y0,z-th),(y0,z),(y1,z+.083),(y1,z+.083-th*.78),(y1-.057,z-th)]
 p=[pt(x,yy,zz) for x in (x0,x1) for yy,zz in pp]
 vv=[(4,3,2,1,0),(5,6,7,8,9)]+[(i,(i+1)%5,(i+1)%5+5,i+5) for i in range(5)]
 b.poly("03R_rentals",M,p,vv)
def vertical(M,x,y,z,h,w=.038):
 B(M,x,y,z,w,.049,h)
def hor(M,x,y,z,w,h=.032):
 B(M,x,y,z,w,.056,h)
def pane(M,xl,xr,y,zl,zr,shift=.0):
 P(M,[(xl,y,zl),(xr,y,zl),(xr,y,zr),(xl,y,zr)],[(0,0),(1,0),(1,1),(0,1)])
def glassbay(xl,xr,z0,z1,depth,k,inhabited=None,large=False):
 w=xr-xl;xc=(xl+xr)*.5;h=z1-z0;zc=(z0+z1)/2
 # Continuous sill and a physically stepped multi-layer jamb. Returns are
 # deeper than the glass frame; they are not rendered as flush decals.
 for a in (xl,xr):
  B(seal,a,(depth+.04)*.5,zc,.043,depth+.07,h)
  B(trim,a,depth-.017,zc,.047,.094,h-.042)
  vertical(glassFrame,a+(.048 if a==xl else -.048),depth-.058,zc,h-.073,w=.035)
 B(oxid,xc,depth*.34,z1-.035,w+.042,depth+.136,.080)
 B(rest,xc,depth*.26,z0+.014,w+.10,depth+.18,.084)
 B(seal,xc,-.073,z0-.046,w+.069,.042,.034)
 hor(glassFrame,xc,depth-.060,z0+.064,w-.083,.029)
 hor(glassFrame,xc,depth-.060,z1-.064,w-.083,.029)
 split=xl+w*(.43+.115*(k%3))
 vertical(glassFrame,split,depth-.083,zc,h-.124,w=.042 if large else .031)
 hor(trim,xc,depth-.044,z0+h*(.07 if large else .25),w-.10,.021)
 handle=split+.062
 B(oxid,handle,depth-.104,zc-.07,.014,.032,.136)
 if inhabited is None:
  for i,(l,r) in enumerate([(xl+.064,split-.019),(split+.022,xr-.068)]):
   pane(Reflection[(k+i)%3],l,r,depth+.022+i*.008,z0+.072,z1-.068)
  return
 rear=depth+( .89 if large else .60)
 pane(Room[inhabited],xl+.020,xr-.026,rear,z0+.02,z1-.045)
 B(seal,xc,(depth+rear)*.5,z0+.039,w-.065,rear-depth,.073)
 B(walnut,xc,(depth+rear)*.5,z0+.084,w-.084,rear-depth-.05,.018)
 for a in (xl,xr):
  B(flaxShade if inhabited!=1 else washShade,a+(.027 if a==xl else -.027),(depth+rear)*.5,zc,.047,rear-depth,h-.11)
 # Cover some glass, not a row of luminous rectangles. Each apartment has
 # a different visible lived-in action, and a real light at depth.
 if inhabited==0:
  for i in range(10):
   u=i/9; xx=xl+.095+.37*w*u
   B(flax if i%2 else flaxShade,xx,depth+.129+.028*(i%3),zc+.041,w*.054,.073,h-.17)
  R(oxid,(xc+.23,rear-.16,z1-.052),(xc+.23,rear-.16,z1-.383),.009,7)
  R(lightA,(xc+.23,rear-.16,z1-.44),(xc+.23,rear-.16,z1-.383),.105,9)
  B(walnut,xc+.18,rear-.18,z0+.30,.51,.28,.046)
  for q in (-.18,.18):B(oxid,xc+.18+q,rear-.18,z0+.18,.029,.035,.23)
  B(folio,xc+.25,rear-.245,z0+.335,.28,.091,.022)
 if inhabited==1:
  for i in range(7):
   zz=z1-.13-i*.037
   B(washShade if i%2 else wash,xc+.14,depth+.095,zz,.52*w,.054,.023)
  B(walnut,xc+.09,rear-.25,z0+.29,.57,.23,.041)
  B(trim,xc+.01,rear-.224,z0+.373,.31,.09,.028)
  B(oxid,xc+.01,rear-.208,z0+.496,.34,.044,.225)
  B(lightB,xc+.01,rear-.234,z0+.496,.30,.015,.19)
  B(coolChair,xc-.16,rear-.45,z0+.217,.34,.19,.092)
  B(washShade,xc-.19,rear-.57,z0+.34,.314,.085,.326)
  # Thin private side pane visibly reflects a colder sky.
  pane(Reflection[1],xl+.060,xl+w*.24,depth+.012,z0+.072,z1-.070)
 if inhabited==2:
  for i in range(6):
   u=i/5; xx=xr-.10-.25*w*u
   B(flax if i%2 else flaxShade,xx,depth+.129+.028*(i%3),zc+.04,w*.061,.065,h-.14)
  B(walnut,xc-.19,rear-.125,z0+.443,.62,.208,.037)
  for i in range(5):
   col=[pot,flaxShade,folio,oxid,rest][i]
   B(col,xc-.36+i*.077,rear-.129,z0+.543+(i%2)*.034,.052,.129,.19+(i%2)*.056)
  B(oxid,xc+.038,rear-.31,z1-.267,.31,.084,.093)
  B(lightC,xc+.038,rear-.36,z1-.29,.245,.031,.040)
def windowplant(x,y,z,seed):
 R(pot,(x,y,z+.04),(x,y,z+.23),.088,9);R(black,(x,y,z+.223),(x,y,z+.26),.080,9)
 t=random.Random(seed)
 for i in range(10):
  a=i*2.39;r=.090+t.random()*.12;h=.19+t.random()*.21
  R(plant[i%3],(x,y,z+.20),(x+r*.62*math.cos(a),y+r*.50*math.sin(a),z+h),.015,5)
  P(plant[i%3],[(x+r*.40*math.cos(a),y+r*.30*math.sin(a),z+h*.89),(x+r*1.12*math.cos(a),y+r*.60*math.sin(a),z+h*.97),
               (x+r*.52*math.cos(a),y+r*.95*math.sin(a),z+h*.79),(x+r*.25*math.cos(a),y+r*.57*math.sin(a),z+h*.83)])
def balcony(xl,xr,front,z,right=True):
 w=xr-xl;xc=(xl+xr)/2
 B(plinth,xc,front*.51,z-.091,w+.16,abs(front)+.15,.188)
 B(oxid,xc,front-.016,z-.090,w+.158,.043,.129)
 B(top,xc,front-.021,z-.034,w+.155,.055,.032)
 if right:
  # Lower guard panels in three compositions; top remains open rather
  # than another solid blue rectangle. Right side keeps a drying screen.
  B(ceramic,xl+w*.27,front+.066,z+.190,w*.52,.085,.355)
  B(oxid,xr-w*.185,front+.039,z+.183,w*.33,.064,.339)
  for j in range(7):B(gutter,xr-w*.341+j*w*.047,front-.002,z+.183,.017,.024,.319)
 else:
  B(seal,xc,front+.04,z+.108,w-.08,.058,.176)
 for j in range(9 if right else 5):
  x=xl+.041+j*(w-.083)/(8 if right else 4)
  vertical(oxid,x,front+.022,z+.47,.462,w=.023 if 0<j<8 else .039)
 hor(oxid,xc,front+.025,z+.699,w+.05,.043)
 hor(oxid,xc,front+.032,z+.432,w-.063,.026)
 for x in (xl+.018,xr-.018):R(gutter,(x,front+.03,z+.704),(x,.042,z+.704),.021,7)

# Building mass, frame and corner. Right façade gets a visible end return
# with downpipe and an asymmetrical setback. At these camera scales the
# variety is designed floor-by-floor, not a repetitive procedural window row.
B(plaster,0,1.97,-1.7,5.06,1.25,8.52)
B(plinth,-2.36,.74,-1.68,.22,1.92,8.62)
B(ceramic,2.38,.94,-1.62,.24,2.12,8.55)
B(plaster,2.46,1.06,2.6,.19,1.81,.72)
B(plinth,0,.98,-4.88,5.14,2.1,.37)
# The visible top storey .87–2.42m has a genuinely different composition
# from the structural floor below. Two occupied apartments, wet service bay.
for floor,z0 in enumerate((-4.64,-2.82,-.990,.845)):
 main=floor==3
 door0=z0+.30;door1=z0+(1.54 if main else 1.48)
 if main:
  B(plinth,0,-.013,z0+.131,5.07,.42,.29)
  B(plaster,0,.138,door1+.155,5.06,.53,.31)
  B(plaster,-1.99,.148,(door0+door1)/2,.89,.53,door1-door0+.03)
  B(ceramic,-.67,.132,(door0+door1)/2,.18,.63,door1-door0+.05)
  B(plaster,.675,.140,(door0+door1)/2,.20,.63,door1-door0+.06)
  B(ceramic,2.21,.213,(door0+door1)/2,.42,.60,door1-door0+.064)
  # Independent glazed winter room on the left; a picture of working late
  # in the centre and a grainy, warmer shelving scene through right loggia.
  glassbay(-1.54,-.769,door0+.102,door1-.095,.44,0,None)
  glassbay(-.58,.565,door0,door1-.008,.55,2,1,True)
  glassbay(.79,2.01,door0+.007,door1-.080,.82,4,0,True)
  # A separate narrow wet-room curtain above the actual top of side pipe,
  # held in the corner surface rather than a made-up new glowing window.
  pane(Reflection[0],2.103,2.30,.560,door0+.63,door0+1.00)
  vertical(trim,2.103,.497,door0+.815,.389,w=.028)
  vertical(glassFrame,2.300,.497,door0+.815,.389,w=.027)
  hor(glassFrame,2.199,.487,door0+1.003,.207,.027)
  hor(trim,2.199,.487,door0+.624,.208,.034)
  balcony(-1.58,-.755,-.405,door0-.022,False)
  balcony(.747,2.059,-.593,door0-.030,True)
  windowplant(1.88,-.335,door0,57)
  windowplant(-1.342,-.228,door0+.081,15)
  # A real roll-down balcony screen, partly deployed for privacy.
  xc=1.84;R(oxid,(xc-.18,-.265,door1+.05),(xc+.18,-.265,door1+.05),.036,8)
  for n in range(8):B(seal if n%2 else washShade,xc,-.239,door1-.02-n*.029,.292,.039,.020)
  B(oxid,xc,-.259,door1-.254,.334,.036,.027)
 else:
  B(plinth,0,0,z0+.116,5.09,.38,.236)
  B(plaster,0,.114,door1+.165,5.06,.40,.34)
  for x,w in [(-2.39,.31),(-1.11,.178),(.31,.17),(1.59,.25),(2.38,.29)]:
   B(plaster,x,.14,(door1+door0)*.5,w,.46,door1-door0+.05)
  for t,(a,e) in enumerate([(-2.20,-1.23),(-1.028,.208),(.408,1.44),(1.714,2.22)]):
   glassbay(a,e,door0+.058,door1-.031,.40+((floor+t)%3)*.10,t,2 if (floor+t)%6==2 else None)
   if (floor+t+1)%4!=0 and t!=3:balcony(a+.012,e-.012,(-.369 if t==0 else -.478),door0-.045,t%2==0)
  if floor in (1,2):windowplant(1.24,-.26,door0-.02,floor+81)
 B(oxid,.055,.021,z0+.028,5.11,.102,.049)
 B(seal,-.066,-.057,z0-.018,4.87,.063,.029)
# Main coping and roof. The right half steps back from the kerb, opens a
# visible layered roof plane and a narrow inhabited corner silhouette.
bevelstrip(darkRoof,-2.52,2.50,-.405,.767,2.595,.117)
bevelstrip(top,-2.53,-.638,-.377,.08,2.689,.053)
bevelstrip(gutter,-.626,1.307,-.373,.088,2.677,.048)
bevelstrip(top,1.323,2.47,-.32,.133,2.701,.051)
B(oxid,-.03,-.386,2.577,5.00,.065,.040)
for x in (-1.88,-.56,.628,1.72):B(seal,x,-.188,2.546,.045,.30,.084)
B(plaster,-.84,.48,2.813,3.24,.36,.359)
B(ceramic,1.73,.81,2.84,1.29,.223,.384)
B(plaster,-2.18,.94,2.95,.36,.65,.49)
B(darkRoof,.24,1.13,3.034,4.31,1.04,.086)
bevelstrip(gutter,-2.47,2.31,.731,1.14,3.064,.065)
B(plinth,.65,1.19,3.22,1.02,.65,.37)
B(top,.65,1.15,3.408,1.10,.72,.061)
for j in range(7):B(oxid,.65,.846,3.134+j*.031,.845,.026,.015)
R(oxid,(1.70,1.29,3.22),(1.70,1.29,3.74),.017,7)
R(gutter,(1.52,1.29,3.64),(1.88,1.29,3.64),.013,5)
B(off,-1.856,.95,3.18,.370,.39,.273)
for u in range(7):B(seal,-1.856,.747,3.072+u*.026,.295,.018,.009)
# External rain riser and fittings: a measured elbow and a downspout
# attached to the right physical return, one unit with a separate guard.
for side,x,r in ((1,2.316,.040),(-1,-1.761,.024)):
 poly=[(x,-.160,3.016),(x,-.160,2.869),(x+side*.041,-.132,2.76),(x+side*.075,-.01,2.675),(x+side*.075,-.010,-4.6)]
 for a,d in zip(poly,poly[1:]):R(gutter,a,d,r,10)
 for z in (-3.82,-1.75,.278,1.192,2.195,2.554):
  xx=x+side*.075
  R(oxid,(xx,-.010,z-.06),(xx,-.010,z+.06),r+.011,9)
  B(trim,xx,.070,z,.119,.149,.032)
gpu=2.19;B(off,gpu,.222,1.382,.311,.267,.233)
B(oxid,gpu,.197,1.237,.378,.285,.059)
R(seal,(gpu-.035,.087,1.377),(gpu-.035,.069,1.377),.078,12)
R(off,(gpu-.035,.063,1.377),(gpu-.035,.052,1.377),.017,10)
for j in range(5):B(oxid,gpu-.035,.050,1.317+j*.030,.136,.013,.012)
R(gutter,(gpu+.138,.26,1.319),(gpu+.217,.172,1.245),.015,7)
# Real side-wall service terrace partly exposed after the viewport turn.
for i in range(4):
 z=-4.834+i*1.865
 B(plinth,2.48,1.20,z+.213,.18,2.28,.348)
 B(gutter,2.505,1.18,z+.407,.094,2.18,.042)
 for j in (0,1,2):
  y=.48+j*.497;h=(.40,.67,.47)[j];zc=z+1.20
  B(seal,2.57,y,zc,.13,.336,h)
  B(washShade,2.619,y,zc,.014,.301,h-.066)
  B(trim,2.641,y-.112,zc,.026,.041,h-.013)
  B(glassFrame,2.642,y+.12,zc,.027,.039,h-.010)
  B(glassFrame,2.642,y,zc+h*.48,.023,.270,.033)
  B(plaster,2.655,y,zc-h*.47,.11,.364,.038)
b.flush(C)
seen=set()
for ob in C.objects:
 ob["atelier_section"]="city"
 if ob.name in seen: raise RuntimeError("duplicate "+ob.name)
 seen.add(ob.name)
cli=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if len(cli)!=1: raise SystemExit('Pass a fresh .glb pathname after --; the accepted module is not overwritten.')
out=Path(cli[0]).resolve()
if out.suffix.lower() != '.glb' or not out.parent.is_dir():
 raise SystemExit('Pass a fresh .glb pathname in an existing directory')
if out.exists():raise FileExistsError(out)
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB",export_animations=False,export_cameras=False,export_lights=False,export_extras=True)
print("G5 physical central group",len(C.objects),"materials",len(bpy.data.materials),
      "authoring-polys",sum(len(o.data.polygons) for o in C.objects))
