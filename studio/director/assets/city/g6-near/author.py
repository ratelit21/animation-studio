"""Near facade study: camera visible aperture at x -4.74..-.94 / z 1.22..3.50.
The architecture has one fixed RC structure. A = tiled rental, B = cast facade with rail glass, small polished follow-up C.
Node names identify batches. Blender coordinates in metres, all dimensions authored."""
import bpy,sys,math,random,json
from pathlib import Path
from mathutils import Vector, Matrix
D=Path(__file__).parent
director=next(p/'studio/director' for p in D.parents if (p/'studio/director/city.py').is_file())
sys.path.insert(0,str(director))
from city import StaticBatches
variant=sys.argv[-1].upper(); assert variant in ('A','B','C')
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for mat in list(bpy.data.materials): bpy.data.materials.remove(mat)
scene=bpy.context.scene
group=bpy.data.collections.new('G6 near | RC rental');scene.collection.children.link(group)
G='06_near_'+variant
def col(h):
 return tuple((v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4) for v in (int(h[i:i+2],16)/255 for i in (0,2,4)))+(1,)
def material(n,hex,r=.67,e=.36,metal=0,alpha=1):
 a=bpy.data.materials.new('G6 '+n);a.use_nodes=True;p=a.node_tree.nodes.get('Principled BSDF');c=col(hex)
 for k,v in {'Base Color':c,'Roughness':r,'Metallic':metal,'Emission Color':c,'Emission Strength':e,'Alpha':alpha}.items():p.inputs[k].default_value=v
 if alpha<1:a.surface_render_method='BLENDED'
 a.diffuse_color=c[:3]+(alpha,)
 return a
def texmat(n,stem,shade,rough,emit,scale,normal=.24):
 m=material(n,shade,rough,emit);p=m.node_tree.nodes.get('Principled BSDF');nt=m.node_tree
 def tx(lab,abbr,raw=False):
  f=D/'materials'/f'{stem}_{abbr}_1k.jpg';node=nt.nodes.new('ShaderNodeTexImage');node.label=lab
  node.image=bpy.data.images.load(str(f),check_existing=False)
  if raw:node.image.colorspace_settings.name='Non-Color'
  return node
 c=tx('Photo-PBR diffuse','diff')
 if shade!='ffffff':
  # Produce the night-graded albedo as a packed image, so glTF can read the simple Principled links.
  im=c.image; pix=list(im.pixels[:]); mul=col(shade)
  for channel in range(3):pix[channel::4]=[x*mul[channel]**.45 for x in pix[channel::4]]
  im.pixels[:]=pix; im.filepath_raw=str(D/f'grade-{variant}-{stem}.jpg');im.file_format='JPEG';im.save();c.image=bpy.data.images.load(im.filepath_raw)
 nt.links.new(c.outputs['Color'],p.inputs['Base Color']);nt.links.new(c.outputs['Color'],p.inputs['Emission Color'])
 no=nt.nodes.new('ShaderNodeNormalMap');no.inputs['Strength'].default_value=normal
 nt.links.new(tx('Photo-PBR normal','nor_gl',True).outputs['Color'],no.inputs['Color']);nt.links.new(no.outputs['Normal'],p.inputs['Normal'])
 nt.links.new(tx('Photo-PBR roughness','rough',True).outputs['Color'],p.inputs['Roughness'])
 m['uvscale']=scale
 return m
tile=texmat('photographic fired stoneware' if variant=='A' else 'photographic pale render',
            'rectangular_facade_tiles_02' if variant=='A' else 'plastered_wall_02',
            '667589' if variant=='A' else '606877',.70,.47 if variant=='A' else .45,.83 if variant=='A' else .86)
render=material('protection course','647583',.91,.41); dark=material('slab soffit','283744',.93,.44)
warmSoffit=material('bounced light on slab','616060',.91,.55)
drip=material('gasket and rainfall joint','293746',.82,.38); joint=material('weathered seals','47515a',.77,.44)
steel=material('charcoal bronze powder coat','414b54',.55,.61,.27); metal=material('anodized frame edge','78828a',.38,.49,.43)
cap=material('powder coat catchlight','616a72',.57,.47,.3); pipe=material('grey exterior PVC','718285',.62,.49)
wire=material('UV black insulated flex','35414b',.64,.38)
railPanel=material('balcony translucent wired screen','485e69',.44,.47,.12,.87) if variant!='A' else material('low slate privacy panel','445768',.67,.43)
glass=material('split partly reflective glazing','405e79',.22,.47,.16,.29)
glassOff=material('closed cold reflected glazing','304a64',.24,.57,.13)
glassSoft=material('obscured bathroom glazing','57666f',.36,.51,.04)
wall=material('plaster receiving warm bounce','8b7765',.93,.74); warmer=material('paper wall in table lamp bounce','a48c73',.91,.68)
dimwall=material('blue stair plaster','657586',.90,.57); roomshadow=material('room side shadow','655447',.94,.53)
linen=material('folded muslin','c9b196',.95,.69); linenDark=material('shadow folds','78685a',.88,.5)
indigo=material('blue grey blackout drape','4d5a60',.94,.5); drape=material('warm natural gauze','b29b81',.91,.68)
wood=material('smoked ash furniture','604c3e',.77,.53); vase=material('matte stoneware planter','6e5f54',.84,.52)
green=material('rubber plant leaves','444e38',.53,.61); leafEdge=material('rubber plant new leaves','656b45',.57,.59)
paper=material('paper table lamp shade','ecca94',.6,2.1); hot=material('lamp paper edge and diffusion','f2cd96',.71,2.8)
warmBulb=material('landing utility lens','aebac2',.62,1.05); cloth=material('quiet laundry oat linen','93918b',.93,.52)
b=StaticBatches(); P=lambda x,y,z:(x,y,z)
def box(m,x,y,z,w,d,h,yaw=0):b.box(G,m,P(x,y,z),(w,d,h),yaw)
def rod(m,a,c,r=.013,n=8):b.rod(G,m,a,c,r,n)
def rect(m,x0,x1,y,z0,z1):
 b.poly(G,m,[(x0,y,z0),(x1,y,z0),(x1,y,z1),(x0,y,z1)],[(0,1,2,3)])
def chain(m,coords,r=.014,n=8):
 for a,c in zip(coords,coords[1:]):rod(m,a,c,r,n)
def curtain(m,x0,x1,y,z0,z1,folds,s=.037):
 vv=[]
 for k in range(folds*5+1):
  t=k/(folds*5); x=x0+(x1-x0)*t; yf=y+s*math.cos(t*math.tau*folds)
  vv.extend([(x,yf,z0+.025*math.sin(4*t)+.014*math.cos(t*math.tau*folds)),(x,y+.75*(yf-y),z1)])
 ff=[(i,i+2,i+3,i+1) for i in range(0,len(vv)-2,2)]
 b.poly(G,m,vv,ff)
def leaf(m,base,tip,width):
 a,c=Vector(base),Vector(tip);d=c-a;t=d.cross(Vector((0,0,1))).normalized()*width
 center=a+.55*d; up=Vector((0,0,width*.40))
 pts=[tuple(a),tuple(center-t),tuple(c),tuple(center+t),tuple(center+up)]
 b.poly(G,m,pts,[(0,1,4),(1,2,4),(2,3,4),(3,0,4),(4,1,0),(4,2,1),(4,3,2),(4,0,3)])
def shade(m,x,y,z):
 points=[]
 for h,r in [(0,.143),(.024,.146),(.066,.14),(.112,.111),(.136,.072),(.155,.036)]:
  for i in range(24):
   a=i*math.tau/24; points.append((x+r*math.cos(a),y+r*math.sin(a),z+h))
 faces=[(k*24+i,k*24+(i+1)%24,(k+1)*24+(i+1)%24,(k+1)*24+i) for k in range(5) for i in range(24)]
 b.poly(G,m,points,faces)
def plant(x,y,z,k):
 rod(vase,(x,y,z),(x,y,z+.21*k),.12*k,12)
 for i in range(11):
  a=i*2.39; d=(.14+.035*(i%3))*k;tz=z+(.34+.037*i)*k
  base=(x+.45*d*math.cos(a),y+.45*d*math.sin(a),z+(.30+.033*i)*k)
  tip=(x+1.55*d*math.cos(a),y+1.55*d*math.sin(a),tz)
  rod(green,(x,y,z+.16*k),base,.006*k,6);leaf(leafEdge if i%4==0 else green,base,tip,.059*k)
def room(x0,x1,z,kind):
 c=(x0+x1)/2;w=x1-x0
 if kind=='warm':
  box(warmer,c,1.96,z+1.07,w,.075,2.10);box(wall,c,2.47,z+1.11,w,.11,2.16)
  box(wood,c,1.49,z+.08,w,1.35,.116)
  for x in [x0+.067,x1-.056]:box(roomshadow,x,1.45,z+1.08,.085,1.52,2.14)
  x=c+.26; y=1.30
  box(wood,x,y,z+.55,.60,.37,.075)
  for dx in [-.23,.23]:box(wood,x+dx,y-.10,z+.31,.029,.045,.51)
  rod(wood,(x,y,z+.58),(x,y,z+.87),.013,10)
  rod(paper,(x,y,z+.84),(x,y,z+1.10),.135,24)
  rod(hot,(x,y,z+.832),(x,y,z+.854),.133,24)
  plant(c-.31,1.35,z+.14,.9)
  if variant=='C':
   shade(warmer,c-.10,1.35,z+1.67)
   rod(hot,(c-.10,1.35,z+1.666),(c-.10,1.35,z+1.678),.135,24)
   rod(wood,(c-.10,1.35,z+1.82),(c-.10,1.35,z+2.16),.009,8)
   box(wood,c+.31,1.915,z+1.31,.24,.028,.32)
   box(linen,c+.31,1.899,z+1.31,.204,.004,.279)
   box(wood,c+.31,1.894,z+1.30,.103,.004,.188)
   for xx in [c-.31,c-.246]:box(wood,xx,1.90,z+1.43,.014,.025,.42)
  for j in range(4):box([dimwall,roomshadow,green,linenDark][j],x-.19+j*.03,y,z+.603,.017,.19,.09+j*.027,.06*j)
  curtain(drape,x0+.015,x0+.30,.91,z+.16,z+2.10,5);curtain(linen,x1-.20,x1-.027,.95,z+.3,z+2.085,4)
 elif kind=='stair':
  box(dimwall,c,1.64,z+1.11,w,.11,2.19)
  for j in range(9):box(dark,x0+.11+j*(w-.2)/9,1.15,z+.14+j*.113,.15,.37,.24)
  rod(metal,(x0+.05,1.13,z+.84),(x1-.04,1.13,z+1.86),.018,10)
  box(warmBulb,c,1.57,z+1.99,.23,.053,.08)
 elif kind=='dim':
  box(dimwall,c,1.92,z+1.07,w,.10,2.1)
  curtain(indigo,x0+.028,x1-.026,1.06,z+.29,z+2.06,12,.052)
 else:
  box(dark,c,1.54,z+1.07,w,.10,2.10)
def opening(x0,x1,z,kind,balcony):
 c=(x0+x1)/2;w=x1-x0; top=z+2.15
 box(dark,c,.39,z+.14,w,.62,.22);box(dark,c,.42,top,w,.54,.16)
 for x in [x0+.033,x1-.033]:box(dark,x,.41,z+1.10,.066,.57,1.90)
 y=.78 if balcony else .31; hs=1.78; center=z+1.16
 rect(glass if kind in ('warm','dim','stair') else (glassSoft if kind=='bath' else glassOff),x0+.038,x1-.037,y,center-hs/2,center+hs/2)
 for x in [x0+.041,x1-.041,c+.11]:box(metal,x,y-.016,center,.032,.069,hs)
 for h in [center-hs/2,center+hs/2]:box(metal,c,y-.018,h,w-.055,.093,.028)
 if kind=='stair':
  for h in [z+.89,z+1.63]:box(steel,c,y-.022,h,w-.059,.055,.022)
 if kind=='bath':
  for h in [z+.49,z+1.26]:box(steel,c,y-.021,h,w-.05,.068,.018)
 room(x0,x1,z,kind)
def balcony(a,c,z,kind):
 w=c-a; x=(a+c)*.5
 box(dark,x,.162,z-.103,w+.026,1.266,.203)
 box(render,x,-.463,z-.061,w+.026,.041,.19)
 box(drip,x,-.477,z-.138,w+.02,.019,.016)
 box(warmSoffit if kind=='warm' else dark,x,.174,z-.195,w+.01,1.26,.029)
 box(steel,x,-.433,z+.84,w,.043,.044)
 box(steel,x,-.431,z+.117,w-.06,.03,.044)
 for j in range(5):box(metal,a+.031+(w-.062)*j/4,-.426,z+.465,.030,.049,.79)
 if variant=='A':
  for j in range(4):
   x0=a+.056+(w-.112)*j/4;x1=a+.037+(w-.074)*(j+1)/4
   rect(railPanel,x0,x1,-.402,z+.168,z+.614)
 else:rect(railPanel,a+.043,c-.044,-.404,z+.146,z+.768)
 for xx in (a+.052,c-.051):
  box(joint,xx,.18,z+.39,.049,1.18,.79)
  box(cap,xx,.168,z+.81,.075,1.17,.028)
def unit_face(z,f):
 for a,c in [(-3.13,-2.62),(-1.59,-1.03),(-5.84,-5.45),(-4.37,-4.20),(-7.02,-6.84)]:
  box(tile,(a+c)*.5,.105,z+1.09,c-a,.25,2.23)
 # field lies behind structural reveal around lateral windows
 for x0,x1,balc,kind in [(-6.84,-5.84,False,'bath'),(-5.45,-4.37,True,'off'),(-4.20,-3.13,True,'dim' if f==2 else 'off'),(-2.62,-1.59,True,'warm' if f==2 else 'off')]:
  if balc:balcony(x0,x1,z,kind)
  opening(x0,x1,z,kind,balc)
 # little stair window in the thick east core (not a twin apartment).
 if f>0:
  box(dark,-1.302,-.024,z+1.477,.338,.028,.985);rect(glassOff,-1.465,-1.142,-.05,z+1.017,z+1.935)
  if variant=='C':
   for zz in [z+1.05,z+1.28,z+1.51,z+1.74,z+1.937]:box(steel,-1.302,-.064,zz,.314,.016,.018)
   box(cap,-1.466,-.053,z+1.487,.017,.024,.95)
  box(metal,-1.302,-.057,z+1.423,.32,.028,.023)
  box(drip,-1.302,-.080,z+1.00,.38,.074,.028)
 for y in [2.26,3.0]:box(tile,-1.043,y,z+1.07,.08,1.45,2.17)
 box(dark,-3.99,2.82,z+.01,6.0,2.34,.235)
 box(tile,-4.03,.15,z+2.165,5.99,.36,.15)
 box(drip,-4.04,-.035,z+2.188,6.00,.036,.014)
for f in range(4):unit_face(-3.56+f*2.235,f)
box(tile,-4.04,.13,5.421,6.02,.29,.26);box(drip,-4.04,.119,5.563,6.08,.35,.035)
# Vertical service runs make the building legible as inhabited, not a row of generic boxes.
for x in [-1.17,-2.91,-4.28,-6.54]:
 pts=[(x,-.087,-3.35),(x,-.087,1.63),(x-.055,-.125,1.77),(x-.055,-.125,5.54)]
 chain(pipe,pts,.025,12)
 for z in [1.32,2.13,3.04,3.9,4.78]:
  xx=x if z<1.63 else x-.055; yy=-.087 if z<1.63 else -.125
  rod(metal,(xx,yy,z-.019),(xx,yy,z+.019),.031,12)
  box(joint,xx,yy+.056,z,.057,.091,.022)
if variant=='C':
 for x in [-1.57,-1.03,-2.61,-3.11,-4.18,-4.37]:
  rod(joint,(x,-.021,.98),(x,-.021,3.18),.004,6)
 for z in [1.12,3.349]:
  for a,c in [(-3.12,-2.625),(-1.585,-1.035)]:box(joint,(a+c)/2,-.024,z,c-a,.009,.012)
for z in [1.006,3.24]:
 chain(wire,[(-1.49,-.048,z+.79),(-1.57,.062,z+.55),(-1.61,.14,z+.44),(-1.69,.19,z+.34),(-1.76,.212,z+.26)],.012)
# Authentic signs of routine: balcony plant and laundry on the shaded central unit.
plant(-3.75,.066,1.01,1.1);plant(-2.05,.006,1.02,.65)
rod(metal,(-4.12,.154,2.39),(-3.20,.154,2.39),.015,10)
curtain(cloth,-4.00,-3.62,.165,1.88,2.398,5,.021)
curtain(linenDark,-3.60,-3.36,.162,1.96,2.396,4,.018)
for x in [-3.96,-3.65,-3.56,-3.40]:box(joint,x,.153,2.401,.011,.036,.046)
# A few glass reflections are intentionally actual material/specular, no baked fake bright beams.
for (g,m),(verts,faces,uvs) in b.parts.items():
 fac=m.get('uvscale',1.0);uvs[:]=[[(u*fac,v*fac) for u,v in pair] for pair in uvs]
b.flush(group)
yaw=.085; loc=Vector((.10,7.88,0))
for ob in group.objects:
 ob.data.transform(Matrix.Translation(loc) @ Matrix.Rotation(yaw,4,'Z'));ob['atelier_section']='city'
# Import the original, checksum-authenticated Poly Haven asset; one visible condenser.
loaded=set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=str(D/'polyhaven-lite/exterior_aircon_unit.gltf'))
ac=[o for o in bpy.data.objects if o not in loaded and o.type=='MESH']
bpy.context.view_layer.update()
for o in list(ac):
 if "rusted" in o.name: ac.remove(o);bpy.data.objects.remove(o,do_unlink=True)
pts=[o.matrix_world@Vector(v) for o in ac for v in o.bound_box]
print('AC_GROUND',[(min(p[i] for p in pts),max(p[i] for p in pts)) for i in range(3)],[(o.name,list(o.location)) for o in ac])
center=Vector(((min(p[0] for p in pts)+max(p[0] for p in pts))/2,(min(p[1] for p in pts)+max(p[1] for p in pts))/2,min(p[2] for p in pts)))
scale=.56/(max(p[0] for p in pts)-min(p[0] for p in pts))
Mx=Matrix.Translation(loc)@Matrix.Rotation(yaw,4,'Z')@Matrix.Translation(Vector((-1.935,.25,1.025)))@Matrix.Scale(scale,4)@Matrix.Translation(-center)
for o in ac:
 w=o.matrix_world.copy();o.parent=None;o.matrix_world=Mx@w;o.name=f'CITY_{G}_PolyHaven_condenser_'+o.name;o['atelier_section']='city'
 for cc in list(o.users_collection):cc.objects.unlink(o)
 group.objects.link(o)
 for m in o.data.materials:
  if m and m.use_nodes:
   p=next((x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'),None)
   if p:
    if p.inputs['Base Color'].is_linked:m.node_tree.links.new(p.inputs['Base Color'].links[0].from_socket,p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value=.28
# Module includes no city lighting; only changes materials on exterior. View references use physical asset and lights separately.
bpy.ops.object.select_all(action='DESELECT')
for ob in group.objects:ob.select_set(True)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(D/f'facade-{variant}.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(D/f'facade-{variant}.glb'),export_format='GLB',use_selection=True,export_extras=True,export_yup=True,export_materials='EXPORT',export_image_format='AUTO',export_lights=False)
