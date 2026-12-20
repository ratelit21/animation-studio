"""Registration Window: authored building fabric, cut-back balcony and elevated railway.
X right/Y deeper/Z up in meters. Every visible external floor has physical depth.
No workroom or room illumination is created by build()."""
import bpy
import math
from collections import defaultdict
from pathlib import Path
from mathutils import Vector
from atelier_common import mat, rgb

ASSETS = Path(__file__).parent / "assets" / "city"
FACES=((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7))

class StaticBatches:
    def __init__(self): self.parts={}
    def poly(self, group, material, points, faces, mode=None):
        verts,polys,uvs=self.parts.setdefault((group,material),([],[],[]))
        start=len(verts)
        verts.extend(points)
        for f in faces:
            pts=[points[i] for i in f]
            uvs.append(mode if mode is not None and len(mode)==len(f) else self.project(pts))
            polys.append(tuple(i+start for i in f))
    @staticmethod
    def project(pts):
        n=(Vector(pts[1])-Vector(pts[0])).cross(Vector(pts[2])-Vector(pts[0]))
        axis=max(range(3),key=lambda k:abs(n[k]))
        return [(p[1],p[2]) if axis==0 else (p[0],p[2]) if axis==1 else (p[0],p[1]) for p in pts]
    def box(self,g,m,center,size,yaw=0):
        x,y,z=[s*.5 for s in size]; c,s=math.cos(yaw),math.sin(yaw)
        vx=[(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
        px,py,pz=center
        self.poly(g,m,[(px+c*a-s*b,py+s*a+c*b,pz+d) for a,b,d in vx],FACES)
    def rod(self,g,m,a,b,r=.012,n=8):
        A,B=Vector(a),Vector(b); axis=(B-A).normalized()
        t=axis.cross(Vector((0,0,1)) if abs(axis.z)<.9 else Vector((1,0,0))).normalized()
        u=axis.cross(t)
        vs=[tuple(p+r*(math.cos(k*math.tau/n)*t+math.sin(k*math.tau/n)*u)) for p in (A,B) for k in range(n)]
        faces=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]
        faces.extend((k,(k+1)%n,(k+1)%n+n,k+n) for k in range(n))
        self.poly(g,m,vs,faces)
    def rail(self,g,m,a,b,width,h):
        ax,ay,az=a;bx,by,bz=b
        self.box(g,m,((ax+bx)/2,(ay+by)/2,(az+bz)/2),(math.hypot(ax-bx,ay-by),width,h),math.atan2(by-ay,bx-ax))
    def flush(self,parent):
        for (g,m),(verts,faces,uvs) in self.parts.items():
            name="CITY_"+g+"_"+m.name.removeprefix("City ")
            mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
            uv=mesh.uv_layers.new(name="UVMap")
            for p in mesh.polygons:
                for k,li in enumerate(p.loop_indices): uv.data[li].uv=uvs[p.index][k]
            mesh.materials.append(m)
            ob=bpy.data.objects.new(name,mesh);parent.objects.link(ob)
            ob['city_layer']=g

def texture(m,color,norm=None,glow=0,emit_from_tex=True):
    nt=m.node_tree;p=nt.nodes.get("Principled BSDF")
    def add(name,nc):
        n=nt.nodes.new("ShaderNodeTexImage");n.image=bpy.data.images.load(str(ASSETS/name),check_existing=True)
        if nc: n.image.colorspace_settings.name="Non-Color"
        return n
    base=add(color,False)
    nt.links.new(base.outputs['Color'],p.inputs['Base Color'])
    if glow:
        p.inputs['Emission Strength'].default_value=glow
        if emit_from_tex: nt.links.new(base.outputs['Color'],p.inputs['Emission Color'])
    if norm:
        n=nt.nodes.new('ShaderNodeNormalMap');n.inputs["Strength"].default_value=.38
        nt.links.new(add(norm,True).outputs["Color"],n.inputs["Color"])
        nt.links.new(n.outputs['Normal'],p.inputs['Normal'])
    return m

def build():
    city=bpy.data.collections.new("CITY_Ext_Near_Mid_Far")
    # Keep separate from interior collection so the room light/bake pass can filter CITY_.
    bpy.context.scene.collection.children.link(city)
    def M(n,h,rough=.7,metal=0,e=0): return mat("City "+n,h,rough,metal,e)
    tile=texture(M("Glazed ceramic","647585",.47),"ceramic-color.png","ceramic-normal.png",.31)
    tile_shadow=texture(M("Ceramic return","384956",.57),"ceramic-color.png","ceramic-normal.png",.18)
    slab=M("Weathered grouted concrete","516171",.83,e=.34)
    darkslab=M("Recesses","263745",.8,e=.29)
    iron=M("Charcoal painted steel","253846",.52,.35,.37)
    pipe=M("Weathered PVC","596c76",.63,e=.28)
    aluminum=M("Anodized sash","74828a",.42,.35,.32)
    seal=M("Rubber bead","202631",.62,e=.29)
    off=M("Dark blue glass","233846",.24,.15,.46)
    sheen=M("Glass blue veil","314757",.28,.13,.42)
    paint=M("Off-white AC casing","879092",.74,e=.28)
    linen=M("Old warm blinds","aa9177",.83,e=.45)
    ivory=M("Lit apartment chalk plaster","c2a983",.88,e=.48)
    roomwood=M("Apartment dark meranti sill","6d5746",.80,e=.33)
    incandescent=M("Incandescent parchment paper shade","f0c099",.74,e=1.6)
    coolglass=M("Mid floor stairwell blue glass","7499a8",.54,e=.83)
    apartmentpendant=M("Apartment grey green enamel","70766e",.47,.15,.29)
    underglow=M("Rail undercroft salt frost","85abc3",.57,.14,.53)
    mild=M("Far apartment apricot","b79a83",.7,e=.64)
    curtain=M("Warm grey screen linen","7d7063",.72,e=.42)
    dimwarm=M("Dim warm living room","756352",.63,e=.43)
    warm=M("Apartment amber light","e6b07a",.62,e=1.05)
    leaf=M("Potted foliage silhouetted","294044",.94,e=.26)
    cold=M("Street lamp pearl","8caab9",.42,e=1.1)
    warm_mid=M("Mid distance old warm floors","a18c72",.61,e=.60)
    b=StaticBatches()
    box=b.box;rod=b.rod
    # The right-hand edge of the near building is visible through the studio window.
    g="01_near"
    X0,X1,Y=-7.55,-.92,5.05
    bays=[(-6.43,1.36),(-4.33,1.45),(-2.31,1.03),(-1.40,.76)]
    for level in range(-2,3):
        base=-1.42+2.42*level
        box(g,slab,((X0+X1)/2,Y+.49,base+.02),(X1-X0,1.24,.21))
        box(g,tile_shadow,(X1-.04,Y+.38,base+1.21),(.13,.76,2.42))
        box(g,tile,((X0+X1)/2,Y+.06,base+.37),(X1-X0,.22,.71))
        box(g,tile,((X0+X1)/2,Y+.06,base+2.13),(X1-X0,.22,.56))
        box(g,darkslab,((X0+X1)/2,Y+.055,base+.59),(X1-X0,.26,.055))
        last=X0
        for i,(x,w) in enumerate(bays):
            left,right=x-w/2,x+w/2
            box(g,tile,((last+left)/2,Y+.065,base+1.32),(left-last,.27,1.21))
            last=right
            zz=base+1.29
            light=level==1 and i==2
            apartment=level==1 and i==3
            if not (light or apartment):
                box(g,darkslab,(x,Y+.405,zz),(w,.18,1.47))
            else:
                box(g,ivory if light else dimwarm,(x,Y+.91,zz),(w,.12,1.19))
                for ss in (-1,1):
                    box(g,roomwood,(x+ss*(w/2-.012),Y+.58,zz),(.058,.54,1.19))
                box(g,roomwood,(x,Y+.598,zz-.54),(w,.61,.094))
                box(g,roomwood,(x,Y+.60,zz+.54),(w,.61,.072))
            for s in (-1,1):
                box(g,slab,(x+s*(w/2-.022),Y+.20,zz),(.047,.39,1.23))
                box(g,aluminum,(x+s*(w/2-.055),Y+.30,zz),(.029,.075,1.12))
            for z in (zz-.555,zz+.555):
                box(g,aluminum,(x,Y+.283,z),(w-.088,.09,.028))
            box(g,slab,(x,Y-.026,zz-.617),(w+.11,.40,.064))
            box(g,darkslab,(x,Y-.003,zz+.631),(w+.12,.30,.089))
            if not (light or apartment):
                box(g,(sheen if (i+level)%4==2 else off),(x,Y+.32,zz),(w-.14,.035,1.076))
            box(g,seal,(x+.025,Y+.274,zz),(.022,.038,1.07))
            box(g,aluminum,(x+.042,Y+.253,zz-.11),(.008,.025,.13))
            if light:
                # Partially rolled blinds and a real recessed lamp/furniture group.
                for j in range(9):
                    z=zz+.13+j*.044
                    box(g,linen,(x-.13,Y+.387,z),(w*.60,.034,.021))
                lampx=x+.20
                rod(g,roomwood,(lampx,Y+.74,zz-.50),(lampx,Y+.74,zz+.04),.011,8)
                rod(g,incandescent,(lampx,Y+.74,zz+.035),(lampx,Y+.74,zz+.20),.091,12)
                box(g,roomwood,(x+.10,Y+.69,zz-.37),(.44,.28,.036))
                box(g,roomwood,(x-.19,Y+.69,zz-.22),(.26,.26,.29))
            elif apartment:
                for j in range(7):
                    xx=x+w*.04+j*w*.054
                    depth=.025+.024*(j%3)
                    box(g,curtain,(xx,Y+.41+(j%3)*.017,zz+.05),(w*.049,depth,.905))
                pendantx=x-w*.28
                rod(g,roomwood,(pendantx,Y+.62,zz+.21),(pendantx,Y+.62,zz+.52),.009,8)
                rod(g,apartmentpendant,(pendantx,Y+.62,zz+.16),(pendantx,Y+.62,zz+.21),.085,12)
                rod(g,warm,(pendantx,Y+.62,zz+.145),(pendantx,Y+.62,zz+.164),.072,12)
                box(g,aluminum,(x,Y+.244,zz+.46),(w*.91,.038,.025))
                box(g,iron,(x-w*.25,Y+.235,zz-.37),(.224,.035,.28))
            elif i==3 or (i+level)%3==0:
                for j in range(1,8):
                    box(g,iron,(x-w*.44+j*w*.112,Y+.262,zz+.20),(.013,.039,.71))
            if i in (0,1,2):
                bx=x-.03; bw=w+.21; zbase=base+.66
                box(g,slab,(bx,Y-.28,zbase-.067),(bw,.72,.125))
                box(g,darkslab,(bx,Y-.632,zbase-.095),(bw,.047,.110))
                for side in (-1,1):
                    box(g,iron,(bx+side*(bw/2-.05),Y-.31,zbase+.44),(.033,.69,.038))
                for h in (.06,.41,.485):
                    box(g,iron,(bx,Y-.62,zbase+h),(bw,.033,.031 if h<.48 else .045))
                for j in range(13):
                    q=bx-bw/2+.033+j*(bw-.066)/12
                    box(g,iron,(q,Y-.62,zbase+.243),(.018,.021,.491))
                if i==2 and level==1:
                    # Small AC case has bracket, coil aperture, fan hub and horizontal guard.
                    ac=x+.22; z=zbase+.18
                    box(g,paint,(ac,Y-.385,z),(.39,.19,.29))
                    for s in (-1,1):
                        box(g,iron,(ac+s*.11,Y-.40,z-.17),(.024,.23,.057))
                    for j in range(9): box(g,seal,(ac,Y-.487,z-.104+j*.027),(.26,.012,.008))
                    rod(g,pipe,(ac-.053,Y-.492,z),(ac-.053,Y-.504,z),.059,12)
                    rod(g,seal,(ac-.053,Y-.503,z),(ac-.053,Y-.509,z),.045,12)
                    rod(g,pipe,(ac-.053,Y-.509,z),(ac-.053,Y-.519,z),.019,8)
                if i==1 and level==1:
                    vx=x+.48; vz=zbase+.11
                    rod(g,darkslab,(vx,Y-.50,vz-.07),(vx,Y-.50,vz+.09),.068,10)
                    for jj in range(7):
                        a=jj*2.39
                        rod(g,leaf,(vx,Y-.50,vz+.05),(vx+.05*math.cos(a),Y-.50+.04*math.sin(a),vz+.14+(jj%3)*.035),.012,5)
        box(g,tile,((X1+last)/2,Y+.061,base+1.32),(X1-last,.28,1.21))
    # Paired stacks, visible bends and couplings, fixed to the tiled wall.
    for x,r,z0 in ((-1.83,.040,-5.7),(-1.68,.026,-5.4),(-3.78,.051,-5.5)):
        py=Y-.17
        path=[(x,py,z0),(x,py,2.18),(x,py,2.33),(x-.11,py-.029,2.46),(x-.12,py-.04,2.64),(x-.12,py-.04,5.88)]
        for a,c in zip(path,path[1:]): rod(g,pipe,a,c,r,12)
        for z in (.12,.81,1.84,2.13,3.10,4.52):
            dx=.12 if z>2.6 else 0
            rod(g,aluminum,(x-dx,py-(.04 if dx else 0),z-.025),(x-dx,py-(.04 if dx else 0),z+.025),r+.011,12)
            box(g,iron,(x-dx,Y-.055,z),(.071,.23,.033))
    # Narrow black panel / rain gutter catches a line of light on the edge.
    box(g,iron,(X1-.055,Y-.017,1.83),(.061,.208,7.40))
    box(g,slab,(X1-.02,Y+.60,.73),(.16,1.40,.17))

    # Shallow yaw makes ceramic tile grout recede and lets the side return disappear.
    yaw_near=-.14; cc,ss=math.cos(yaw_near),math.sin(yaw_near)
    for (layer,material),(vertices,_,_) in b.parts.items():
        if layer==g:
            vertices[:]=[(cc*(x-X1)-ss*(y-Y)+X1,ss*(x-X1)+cc*(y-Y)+Y,z) for x,y,z in vertices]

    # Railway: own structural depth, sound barrier/walkway, sloped steel guard,
    # wiring over converging tracks, direct line of sight below the deck on right.
    g="02_viaduct"
    girder=M("Riveted inky viaduct steel","253d52",.68,.22,.35)
    seam=M("Riveted girder flanges","3b5669",.62,.24,.35)
    origin=(-4.4,11.38); d=Vector((.895,.446,0)).normalized(); n=Vector((-d.y,d.x,0))
    yaw=math.atan2(d.y,d.x)
    def P(s,t,z): return (origin[0]+s*d.x+t*n.x,origin[1]+s*d.y+t*n.y,z+.64+s*.019)
    def B(m,s,t,z,x,y,h): box(g,m,P(s,t,z),(x,y,h),yaw)
    for s in range(-9,33,3):
        B(slab,s,0,.49,2.97,3.28,.29)
        B(girder,s,-1.36,.205,2.95,.18,.43)
        B(seam,s,-1.37,.41,2.95,.29,.064)
        B(seam,s,-1.37,-.01,2.95,.29,.051)
        for u in (-1.32,-.61,.12,.87):
            B(seam,s+u,-1.476,.197,.082,.065,.37)
            for k in (-.11,0.,.11):
                rod(g,iron,P(s+u,-1.522,.197+k),P(s+u,-1.536,.197+k),.022,6)
        B(darkslab,s,.74,.27,2.95,.27,.25)
        B(iron,s,-1.65,.646,2.97,.146,.1)
        B(slab,s,-1.55,.724,2.96,.21,.08)
        if s in (3, 9, 15):
            B(underglow,s+.8,-1.47,-.021,.76,.14,.029)
            B(seam,s+.8,-1.487,-.087,.80,.036,.10)
        for t in (-1.61,1.59):
            B(iron,s,t,1.094,2.96,.043,.033)
            B(iron,s,t,.904,2.96,.032,.024)
            for u in (-1.41,-.94,-.47,0,.47,.94,1.41):
                B(iron,s+u,t,.893,.027,.026,.418)
        for t in (-.63,.65):
            for tt in (t-.31,t+.31):
                B(aluminum,s,tt,.681,2.99,.049,.043)
            for u in (-1.25,-.75,-.25,.25,.75,1.25):
                B(iron,s+u,t,.647,.14,.83,.052)
        if s%6==0:
            B(slab,s,.03,-1.24,.84,1.27,2.88)
            B(slab,s,.03,.19,1.49,2.78,.29)
            B(iron,s,-1.24,1.54,.103,.08,1.8)
            B(iron,s,0,2.28,.075,2.57,.087)
            rod(g,iron,P(s,-1.24,2.02),P(s,0,2.28),.018,6)
            rod(g,iron,P(s,-1.24,1.62),P(s,-.69,1.81),.018,6)
            B(cold,s,-.67,1.807,.17,.074,.050)
        for t in (-.62,.65): rod(g,iron,P(s-1.5,t,2.218),P(s+1.5,t,2.218),.013,5)
    # A couple of low scale-cues, service openings under the span, not a row of neon.
    for s,t in ((4,1.4),(7,1.6),(10,1.56)):
        B(darkslab,s,t,-.50,1.00,.16,.71)
        B(warm_mid,s+.15,t-.083,-.38,.26,.016,.30)

    # Real block hierarchy on a descending low skyline. Dim facade gradients
    # and contiguous inhabited floors rather than a random pixel scatter.
    g="03_middle"
    palette=[M("Muted mid concrete","455463",e=.42),M("Muted blue cladding","475b6d",e=.43),
             M("Slate balcony return","263c51",e=.41)]
    def tower(cx,cy,w,d,lo,hi,phase,far=False):
        group="04_far" if far else "03_middle"
        da=M("Far muted envelope","404e65",e=.52) if far else palette[phase%2]
        trims=M("Far concrete trim","4b5e74",e=.53) if far else slab
        gg=palette[2] if not far else M("Far recess tint","263754",e=.56)
        gg2=M("Far dark curtain glass","2d425e",e=.53) if far else off
        night=M("Far isolated inhabited bays","8ca7bb",e=.77) if far else cold
        fy=cy-d*.5
        box(group,da,(cx,cy,(hi+lo)/2),(w,d,hi-lo))
        box(group,trims,(cx,cy,hi+.057),(w+.16,d+.13,.116))
        box(group,da,(cx+w*.08,cy+d*.18,hi+.38),(w*.42,d*.44,.65))
        box(group,trims,(cx+w*.08,cy+d*.18,hi+.73),(w*.44,d*.46,.055))
        count=max(2,round(w/(1.22 if far else .86))); step=w/count
        floor=1.33 if far else .91; floors=max(2,int((hi-lo-.30)/floor))
        for lev in range(floors):
            z=lo+.27+lev*floor
            box(group,trims,(cx,fy-.082,z-.18),(w+.046,.162,.09 if far else .114))
            for col in range(count):
                x=cx-w*.5+step*(col+.5)
                lit=(lev,col) in (((phase+2)%floors,(phase+1)%count),((phase+3)%floors,(phase+1)%count),
                                   ((phase+3)%floors,(phase+2)%count))
                m=night if lit and phase%3==0 else mild if lit and ((lev+col+phase)%3==0) else warm_mid if lit else gg2
                if phase==3 and far and col in (1,2) and lev in (floors-3,floors-4):
                    m=mild if (col+lev)%2==0 else night
                if phase==2 and not far and lev in (floors-2,floors-3) and col==count-2:
                    m=coolglass
                box(group,gg,(x,fy-.036,z+.125),(step*.76,.086,floor*.62))
                box(group,m,(x,fy-.084,z+.125),(step*.60,.018,floor*.47))
                if far and m!=gg2:
                    box(group,gg,(x+.049,fy-.097,z+.125),(.035,.025,floor*.49))
                if not far:
                    box(group,trims,(x,fy-.126,z-.17),(step*.76,.14,.043))
                    box(group,iron,(x+.06,fy-.105,z+.12),(.018,.029,.42))
                    if (col+phase)%4==0:
                        box(group,paint,(x-step*.24,fy-.188,z-.08),(.20,.13,.13))
        for side in (-1,1):
            box(group,trims,(cx+side*(w*.5-.13),fy-.052,(hi+lo)/2),(.18,.13,hi-lo))
        if far:
            for i in range(3):
                trackx=cx+w*(.23+.055*i)
                box(group,gg,(trackx,fy-.082,(hi+lo)/2),(.07,.12,hi-lo-.20))
            box(group,gg,(cx+w*.32,fy-.111,hi-.42),(.76,.11,.61))
            for edge in (-1,1):
                for f in range(1,floors):
                    z=lo+.26+f*floor
                    box(group,trims,(cx+edge*w*.35,fy-.145,z-.20),(w*.20,.28,.05))
        if not far:
            rod(group,iron,(cx,cy+.11,hi+.7),(cx,cy+.11,hi+1.28),.022,7)
            for s in (-1,1):
                rod(group,iron,(cx,cy+.11,hi+1.11),(cx+s*.26,cy+.11,hi+1.11),.014,6)
    tower(-3.59,18.3,3.35,2.30,-4.4,2.54,0)
    tower(3.84,20.0,3.25,2.8,-4.5,1.84,2)
    tower(8.85,23.5,3.15,3.8,-5.0,2.95,5)
    tower(-4.44,37.5,3.35,3.9,-4.9,7.40,4,True)
    tower(3.43,42.4,3.7,3.25,-5.0,8.90,3,True)
    tower(7.5,45.1,4.4,4.2,-4.5,7.72,1,True)
    tower(12.4,47.3,3.8,4.3,-4.3,5.93,2,True)
    tower(17.2,50.,5.6,5.0,-5.8,7.65,7,True)
    # The far photographic matte is behind physical Near/Mid/Far extrusions.
    # This is not tied to the studio window: it has its own physically remote plane.
    sky=texture(M("Remote photographic night atmosphere","364762",1),"tokyo-distant.jpg",glow=1.28)
    b.poly("05_air",sky,[(-48,72,-9),(26,72,-9),(26,72,22),(-48,72,22)],[(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)])
    # White PVC drain conduit and utility plate are small, non-identical material changes.
    around=M("Streaked tin mounting plate","778e95",.45,.42,.31)
    conduit=M("Old dark vinyl cable","36454d",.62,.12,.43)
    q="01_near"
    # Coordinates intentionally transformed with nearby panel using its existing yaw.
    def Q(x,y,z):
        return (cc*(x-X1)-ss*(y-Y)+X1,ss*(x-X1)+cc*(y-Y)+Y,z)
    box(q,around,Q(-1.88,Y-.151,1.23),(.110,.025,.166),yaw_near)
    box(q,pipe,Q(-1.88,Y-.172,1.230),(.077,.021,.129),yaw_near)
    for aa,bb in zip([(-1.88,Y-.18,1.28),(-1.88,Y-.18,1.37),(-1.99,Y-.182,1.42)],
                     [(-1.88,Y-.18,1.37),(-1.99,Y-.182,1.42),(-2.20,Y-.179,1.42)]):
        rod(q,conduit,Q(*aa),Q(*bb),.009,7)
    for x,z in [(-2.79,1.06),(-2.54,1.08),(-.98,2.78)]:
        box(q,around,Q(x,Y-.098,z),(.042,.019,.016),yaw_near)
    b.flush(city)
    if bpy.context.scene.render.engine=="CYCLES" and bpy.context.scene.get("city_use_linked_area", False):
        targets=bpy.data.collections.new("CITY_Ext_Receiving")
        for ob in list(city.objects):
            if ob.get("city_layer") in ("01_near","02_viaduct","03_middle"):
                targets.objects.link(ob)
        key=bpy.data.lights.new("CITY exterior blue reflection", "AREA")
        key.energy=29
        key.color=(.52,.68,1.0)
        key.shape="DISK"
        key.size=3.0
        source=bpy.data.objects.new("CITY exterior blue reflection",key)
        source.location=(-2.42,3.74,4.35)
        source.rotation_euler=(Vector((-1.4,5.2,1.4))-source.location).to_track_quat("-Z","Y").to_euler()
        city.objects.link(source)
        source.light_linking.receiver_collection=targets
        source["city_render_only"]=True
    return city
