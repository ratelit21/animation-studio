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

def build_legacy():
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

# G5: camera-directed city block, not a population-wide city generator.
# Scene dimensions are metres, building hierarchy is actual depth, not a display card.
def build():
    import os
    pick=os.environ.get("ATELIER_CITY_VARIANT","a").lower()
    if pick=="legacy": return build_legacy()
    if pick not in ("a","b"): raise ValueError(f"Unknown G5 city variant: {pick}")
    return build_g5(pick)

def build_g5(variant):
    import random
    city=bpy.data.collections.new("CITY_Ext_Near_Mid_Far")
    bpy.context.scene.collection.children.link(city)
    b=StaticBatches()
    def M(n,h,rough=.7,metal=0,e=.35): return mat("City G5 "+n,h,rough,metal,e)
    def textured(n,h,c,norm,roughmap=None,rough=.79,e=.39,normal_power=.27):
        m=M(n,h,rough,e=e)
        texture(m,c,norm,e,True)
        nt=m.node_tree;p=nt.nodes.get("Principled BSDF")
        base=next(q for q in nt.nodes if q.type=="TEX_IMAGE" and q.image.filepath.endswith(c))
        normnode=next(q for q in nt.nodes if q.type=="NORMAL_MAP")
        normnode.inputs["Strength"].default_value=normal_power
        if roughmap:
            n=nt.nodes.new("ShaderNodeTexImage");n.image=bpy.data.images.load(str(ASSETS/roughmap),check_existing=True);n.image.colorspace_settings.name="Non-Color"
            nt.links.new(n.outputs["Color"],p.inputs["Roughness"])
        return m
    ceramic=textured("weathered Setagaya glazed tile","ffffff","ceramic-g5-dark.jpg","ceramic-normal.png",rough=.55,e=.49)
    concrete=textured("cast modular cool facade","ffffff","concrete-tile-g5-dark.jpg","concrete-tile-nor-gl-1k.jpg","concrete-tile-rough-1k.jpg",e=.42)
    cream=M("aged ivory aggregate","465563",e=.61); clay=M("washed grey brown brick","544f56",e=.49)
    haze=[M("airlight envelope low","445970",e=.7),M("airlight envelope slate","435269",e=.63),M("airlight envelope steel","40566d",e=.68)]
    old=M("aluminium anodized edge","667a8b",.48,.2,.37)
    seam=M("cavity toll","253345",.85,e=.42); dark=M("blue shadow in polished recess","223744",.39,.12,.43)
    glass=[M("dark reflected glass "+str(i),c,r,.09,.55) for i,(c,r) in enumerate([("273b52",.18),("32485d",.34),("344352",.23),("304152",.30),("3b5270",.24)])]
    slit=[M("screened celestial reflection "+str(i),c,.28,.16,.51) for i,c in enumerate(["4b6074","5b7483","3f5266"])]
    shadow=M("curtain shadow","665759",.9,e=.47); curtain=M("curtain open grey flax","936f5a",.78,e=.57)
    blueblind=M("cool curtain muslin","596675",.8,e=.46); warm=[M("inhabited pocket "+str(i),c,.73,e=v) for i,(c,v) in enumerate([("c09b76",.73),("a88a79",.55),("8094a6",.72),("bb9c78",.42),("d5bd8c",.69)])]
    roomTone=[texture(M(stem+" room bounced colour","ffffff",.84,e=1.0),stem+"-room-g5.jpg",glow=1.0)
              for stem in ("tungsten","putty","fluoro")]
    ivory=M("light through antique rice paper","e7c493",.64,e=1.38); pale=M("opaque eggshell aircon","748087",.72,e=.49)
    metal=M("powder charcoal rail","324755",.59,.48,.37); slate=M("ribbed roof tar under cobalt sky","3b4e60",.84,e=.46)
    water=M("stained gutter lead","5b6673",.54,.22,.38); tension=M("station tube blue white","89aaca",.52,.04,.82)
    red=M("roof beacon warm cinnabar","d77666",.55,e=.79)
    flashing=M("seamed weathered zinc flashing","647282",.62,.12,.48)
    green=M("boxwood near potted foliage","354a45",.92,e=.35); mauve=M("thin brick-brown shaded side","424a58",.9,e=.53)
    def layer(g,cy,cx,yaw):
        c,s=math.cos(yaw),math.sin(yaw)
        def P(x,y,z):return (cx+c*x-s*y,cy+s*x+c*y,z)
        def box(m,x,y,z,w,d,h):
            if min(w,d,h)>1e-5:b.box(g,m,P(x,y,z),(w,d,h),yaw)
        def rod(m,a,d,r=.012,n=6):b.rod(g,m,P(*a),P(*d),r,n)
        def rail(m,a,d,w,h):b.rail(g,m,P(*a),P(*d),w,h)
        def plane(m,vs,uv=None):b.poly(g,m,[P(*v) for v in vs],[(0,1,2,3)],uv)
        return box,rod,rail,plane
    from pathlib import Path
    def facade_image(n,stem,glow=1.0,rough=.63):
        return texture(M(n,"ffffff",rough,.07,glow),stem+".jpg",glow=glow)
    glaze=[facade_image("reflective split sash "+str(i),"glaze-select-"+str(i),.87,.25+i*.045) for i in range(3)]
    unlit_back=facade_image("one unlit upper apartment ambient back","fluoro-room-g5",.54,.87)
    linen_dim=M("soft folded cool woven screen","455a67",.83,e=.45)
    ceramic_patch=texture(M("right weathered plaster","ffffff",.78,e=.57),"facade-mid-g5.jpg","concrete-tile-nor-gl-1k.jpg",.57)
    edge_shadow=M("weathered galvanized balcony ledge","5a6c76",.58,.18,.43)
    joint_shadow=M("weathered drip-line and frame channel","33485a",.64,.15,.46)
    awning=M("smoky polycarbonate night awning","536678",.36,.06,.52)
    glass_bar=M("anodized graphite in oblique sash","616d76",.45,.20,.42)
    roof_tone=M("satin rolled zinc with sky fill","546679",.62,.21,.56)
    roofs=M("stained weathered plaster upper return","526272",.8,e=.49)
    prickle=M("small sodium airside practical","caa379",.65,e=.82)
    def projection(g,bx,by,bz,seed):
        B,R,_,_=layer(g,by,bx,0)
        rng=random.Random(seed)
        for k in range(6):
            a=k*math.tau/6; x=.27*math.sin(a);y=.27*math.cos(a)
            R(metal,(0,0,bz),(x,y,bz+.39),.006,5); R(water,(x,y,bz+.39),(x,y,bz+1.50),.013,6)
            if k%2==0:B(red,x,y,bz+1.53,.036,.034,.037)
        B(slate,0,0,bz+.06,.84,.83,.11)
    def edifice(g,cx,cy,w,d,z,n,step,yaw,kind,seed):
        B,R,L,P=layer(g,cy,cx,yaw);rng=random.Random(seed);front=0
        # Physical openings in facades: the opaque masses start behind the
        # window reveals, never under an 'unlit decals' front face.
        back=1.01 if kind in ("walkup","tenement") else .73
        light_index={}
        for f in range(n):
            for i in range(1,6):
                if rng.random() < (.30 if w>=5 else .22): light_index[f,i]=rng.randrange(len(warm))
        if n>3:light_index[min(2,n-2),2]=0
        if kind=="walkup": light_index[n-2,3]=4;light_index[n-1,4]=0
        if kind=="stack": light_index[n-1,2]=3;light_index[n-1,4]=2
        if kind=="stack" and variant=="a":
            light_index[n-1,1]=0
            light_index[n-2,3]=2
            light_index[n-2,4]=4
        if g=="04_airlight_east" and variant=="a":
            light_index[n-1,2]=3
            light_index[n-1,4]=2
            light_index[n-2,3]=0
        if kind=="tenement": light_index[n-1,2]=2;light_index[n-1,4]=3
        face={"walkup":ceramic,"stack":concrete,"office":clay,"tenement":cream,"annex":haze[seed%3]}[kind]
        B(face,0,(back+d)*.5,z+n*step*.5,w,d-back,n*step)
        for ss in (-1,1):
            B(mauve,ss*(w*.5-.087),back*.5,z+n*step*.5,.174,back+.13,n*step)
        roof=z+n*step
        settle=kind!="annex"
        hero=kind=="stack" and variant=="a"
        upper_annex=g=="04_airlight_east" and variant=="a"
        if hero:
            face=ceramic_patch
        if upper_annex:
            face=roofs
        sizes={"walkup":[.25,.25,.285,.215],"stack":[.21,.275,.26,.255],"office":[.235,.255,.255,.255],"tenement":[.275,.237,.248,.24],"annex":[.27,.23,.245,.255]}[kind]
        for f in range(n):
            fl=z+f*step
            if kind=="office":
                bandH=.25;  sill=.42; openingH=step-.93
            elif kind in ("walkup","tenement"):
                bandH=.27; sill=.38; openingH=step-.73
            else:
                bandH=.22;sill=.29;openingH=step-.73
            zo=fl+sill+openingH*.5
            B(face,0,.13,fl+sill*.5,w,.39,sill)
            B(face,0,.14,fl+step-((step-openingH-sill)*.5),w,.36,step-openingH-sill)
            B(seam,0,-.076,fl+.012,w+.055,.07,.040)
            baystart=-w*.5; left=baystart+(.13 if kind=="office" else .18)
            for i,portion in enumerate(sizes,1):
                bw=portion*w
                bx=baystart+bw*.51
                baystart+=bw
                frameH=openingH-.056
                span=bw*(.81 if kind!="office" else .88)
                bt=bx-span*.5;en=bx+span*.5
                pier=(bt-left)
                B(face,left+pier*.5,.31,zo,pier,.73,openingH+.002)
                left=en
                # Vary bay role by building: corner slot, winter garden, laundry
                # balustrade, workshop glazing, or stair core.
                blank=(kind=="annex" and (i+f+seed)%7==0) or (kind=="stack" and i==1 and f==0)
                balc=(kind in ("walkup","tenement","stack") and
                      ((kind=="walkup" and (i!=4 or f%2==1)) or (kind=="tenement" and i in (2,4)) or (kind=="stack" and ((f+i)%3!=0 and i>1))))
                if blank:
                    B(face,bx,.08,zo,span,.22,openingH); continue
                yFrame=(.52 if balc else .30)+(f%3)*.035+(.04 if i==1 else 0)
                lights=light_index.get((f,i))
                if kind=="stack" and i==1 and ((f+seed)%3!=0):lights=2
                if kind=="office" and i in (2,3) and f in (2,4):lights=2 if f==4 else 4
                sash=max(.021,span*.033);th=max(.024,frameH*.027)
                # Four reveal planes and real geometry; mid LOD uses fewer
                # internal silhouettes, not coplanar dark rectangles.
                B(seam,bt+.027,(yFrame+.015)*.5,zo,.054,yFrame+.045,openingH)
                B(seam,en-.027,(yFrame+.015)*.5,zo,.054,yFrame+.045,openingH)
                B(dark,bx,yFrame*.50,zo+openingH*.5-.021,span,yFrame+.05,.047)
                B(old if not settle else face,bx,yFrame*.33,zo-openingH*.5+.022,span+.066,yFrame+.10,.058)
                for side in (-1,1):
                    B(old,bx+side*(span*.5-.052),yFrame-.026,zo,sash,.086,frameH)
                    B(old,bx,yFrame-.018,zo+side*(frameH*.5-.015),span-.071,.079,th)
                double=(i+f+seed)%5!=1 or kind=="office"
                if double:B(old,bx+((i%3)-1)*span*.09,yFrame-.05,zo,sash*.77,.066,frameH-.04)
                if lights is None:
                    gm=glass[(f+i+seed)%len(glass)]
                    if (hero and f>=n-2) or (upper_annex and f>=n-2):
                        # Reflected sky/roof geometry of adjacent buildings in
                        # split sashes: use authored graded reflected radiance,
                        # never carry the distant photo onto the middle plane.
                        xf=bt+.048;xr=en-.048
                        xk=bx+((i%3)-1)*span*.09
                        unfurnished_detail=hero and f==n-1 and i==3
                        for q,(xl,xr) in enumerate(((xf,xk-.016),(xk+.016,xr))):
                            yy=yFrame+.061+q*.015;hh=frameH*.472
                            if xr<=xl: continue
                            if unfurnished_detail and q==1:
                                # Keep the left pane reflecting the city. Through
                                # the second pane see cool spill on the real rear
                                # wall and a fold of linen, not another light.
                                yy=yFrame+.28
                                P(unlit_back,[(xl,yy,zo-hh),(xr,yy,zo-hh),(xr,yy,zo+hh),(xl,yy,zo+hh)],[(0,0),(1,0),(1,1),(0,1)])
                                for k in range(5):
                                    cxn=xr-(xr-xl)*(.08+.059*k)
                                    B(linen_dim if k%2 else blueblind,cxn,yFrame+.136+(k%2)*.019,zo+(k%3)*.008,(xr-xl)*.081,.039,frameH*.905)
                                B(glass_bar,xl+(xr-xl)*.29,yFrame+.16,zo-hh+.075,(xr-xl)*.38,.078,.073)
                            else:
                                P(glaze[(i+f+q)%3],[(xl,yy,zo-hh),(xr,yy,zo-hh),(xr,yy,zo+hh),(xl,yy,zo+hh)],[(0,0),(1,0),(1,1),(0,1)])
                        B(glass_bar,xk,yFrame-.038,zo,.027,.059,frameH-.038)
                        B(glass_bar,bx,yFrame-.016,zo-frameH*.28,span-.080,.043,.018)
                        if (i+f)%3==0:
                            # One tilted vent leaf; catches grazing luminance.
                            P(awning,[(bt+.072,yFrame-.016,zo+.08),(en-.072,yFrame-.016,zo+.08),(en-.072,yFrame+.04,zo+frameH*.41),(bt+.072,yFrame+.04,zo+frameH*.41)])
                    else:
                        B(gm,bx,yFrame+.09,zo,span-.11,.048,frameH-.083)
                    # Tilted triangular reflections inside individual panes,
                    # subdued enough not to make all windows emissive rectangles.
                    if (i+2*f+seed)%4==0:
                        xl=bt+.078;xr=bx-.022;y=yFrame+.059
                        if xr-xl>.1:
                            b.poly(g,slit[(i+f)%3],[((math.cos(yaw)*a-math.sin(yaw)*y)+cx,(math.sin(yaw)*a+math.cos(yaw)*y)+cy,c) for a,c in ((xl,zo-.45*frameH),(xr,zo-.28*frameH),(xr,zo-.21*frameH),(xl,zo-.40*frameH))],[(0,1,2,3)])
                else:
                    roomDepth=.36 if settle else .15
                    yy=yFrame+roomDepth
                    P(roomTone[2 if lights==2 else lights%2],
                      [(bt+.038,yy,zo-frameH*.50),(en-.038,yy,zo-frameH*.50),
                       (en-.038,yy,zo+frameH*.50),(bt+.038,yy,zo+frameH*.50)],
                      [(0,0),(1,0),(1,1),(0,1)])
                    B(mauve,bx,yFrame+roomDepth*.58,zo-frameH*.5+.067,span-.14,roomDepth*.75,.089)
                    B(warm[(lights+3)%5],bx,yFrame+roomDepth*.61,zo+frameH*.5-.032,span-.15,roomDepth*.71,.043)
                    folds=4+(i%3) if cy<18 else 3
                    side=1 if (i+f)%2 else -1
                    for k in range(folds):
                        B(blueblind if lights==2 else (curtain if k%2 else shadow),bx+side*span*(.39-.052*k),yFrame+.16+.025*(k%2),zo+.044,span*.063,.040,frameH-.10)
                    if settle and seed%2 and (f+i)%3!=0:
                        bsz=min(.19,span*.19)
                        R(metal,(bx-side*.12,yFrame+.27,zo+frameH*.27),(bx-side*.12,yFrame+.27,zo+frameH*.48),.007,5)
                        R(ivory,(bx-side*.12,yFrame+.27,zo+frameH*.20),(bx-side*.12,yFrame+.27,zo+frameH*.265),bsz,8)
                        B(mauve,bx-side*.11,yFrame+.24,zo-frameH*.31,span*.32,.16,.18)
                    if kind=="office":
                        B(tension if lights==2 else ivory,bx,yFrame+.24,zo+frameH*.36,span*.56,.048,.045)
                    if (i+2*f)%4==0:
                        for k in range(3):B(shadow,bx-(k-1)*span*.091,yFrame+.145,zo+.11+k*.084,span*.66,.035,.038)
                if hero and (f>=n-2):
                    # Working wall equipment and rain details along the actual
                    # two occupied layers. Translation and normals are real.
                    if i==3 or (i==1 and f==n-2):
                        wx=bx+span*.43;zv=zo+frameH*.24
                        B(joint_shadow,wx,-.012,zv,.120,.057,.206)
                        B(edge_shadow,wx,-.063,zv+.077,.153,.132,.025)
                        for t in range(5): B(edge_shadow,wx,-.046,zv-.067+t*.036,.091,.022,.010)
                        R(joint_shadow,(wx,-.039,zv-.102),(wx+.076,-.049,zv-.183),.010,5)
                    if i in (1,4) and f==n-1:
                        B(edge_shadow,bx,-.098,zo+frameH*.493,span+.16,.215,.055)
                        P(awning,[(bt-.08,-.22,zo+frameH*.494),(en+.08,-.22,zo+frameH*.494),(en+.08,.047,zo+frameH*.543),(bt-.08,.047,zo+frameH*.543)])
                        for v in (.23,.70):
                            xx=bt+span*v
                            R(joint_shadow,(xx,-.18,zo+frameH*.506),(xx,.062,zo+frameH*.57),.009,5)
                    if f==n-1 and i==1:
                        B(prickle,bx-span*.34,.10,zo+frameH*.373,.103,.071,.032)
                if balc:
                    bd=(.44 if kind=="stack" else .66)+(.16 if (i+2*f)%4==0 else .03)
                    B(face,bx,-bd*.47,fl+sill-.04,span+.18,bd,.145 if (i+f)%2 else .21)
                    B(seam,bx,-bd+.054,fl+sill-.093,span+.18,.042,.083)
                    if hero and f>=n-2 and i%2==0:
                        # Some apartments feature different balcony screens and
                        # slat spacing, not the same door repeated over a blank wall.
                        g0=fl+sill+.32
                        for xx in range(9):B(edge_shadow if xx in (0,8) else joint_shadow,bx+span*(xx/8-.5),-bd+.095,g0,.023,.024,.424)
                        B(glass_bar,bx,-bd+.089,g0+.223,span+.093,.057,.029)
                        B(edge_shadow,bx,-bd+.114,g0-.20,span+.090,.044,.032)
                    elif (i+f+seed)%4==0:
                        B(slate,bx,-bd+.095,fl+sill+.292,span+.135,.074,.54)
                    else:
                        B(metal,bx,-bd+.080,fl+sill+.64,span+.123,.044,.035)
                        B(metal,bx,-bd+.080,fl+sill+.162,span+.117,.042,.028)
                        for j in range(5 if cy>18 else 8):
                            xp=bx+span*(j/(4 if cy>18 else 7)-.5)
                            B(metal,xp,-bd+.089,fl+sill+.387,.018,.025,.507)
                        for ss in (-1,1):
                            B(metal,bx+ss*span*.49,-bd*.53,fl+sill+.622,.025,bd*.76,.032)
                    if cy<30 and ((i+f*2+seed)%5==0):
                        ax=bx+span*.27;az=fl+sill+.16
                        B(metal,ax,-.27,az-.127,.37,.31,.06)
                        B(pale,ax,-.27,az,.33,.23,.220)
                        R(seam,(ax-.032,-.395,az),(ax-.032,-.413,az),.076,8)
                        R(old,(ax-.032,-.415,az),(ax-.032,-.425,az),.026,7)
                        for jj in range(3):
                            B(old,ax-.032,-.423,az+(jj-1)*.040,.132,.011,.008)
                        R(water,(ax+.14,-.27,az-.095),(ax+.045,.18,az-.16),.015,6)
                    if cy<17 and (f+i)%3==0:
                        px=bx-span*.34;pz=fl+sill+.132
                        R(mauve,(px,-bd+.20,pz-.067),(px,-bd+.20,pz+.069),.085,8)
                        for j in range(4):
                            R(green,(px,-bd+.20,pz),(px+math.cos(j*2.39)*.10,-bd+.19+math.sin(j*2.39)*.09,pz+.13+(j%3)*.042),.028,5)
            B(face,left+(w*.5-left)*.5,.27,zo,w*.5-left,.72,openingH)
            # The three-quarter window view sees the rental end wall. Its
            # warm bathrooms/stair windows are independently staged, not the
            # front window geometry copied as a sticker along a blank slab.
            if kind in ("walkup","stack","tenement") and settle:
                faceSide=1 if cx<0 else -1
                ex=w*.5*faceSide
                for k,yy in enumerate((d*.39,d*.74)):
                    if k==1 and (f+seed)%3==0: continue
                    sideW=(.47 if cy<16 else .62)+.07*(k%2);sideH=step*(.29 if k==0 else .44)
                    zz=fl+step*(.63 if k==0 else .57)
                    B(seam,ex+faceSide*.012,yy,zz,.049,sideW+.095,sideH+.089)
                    B(warm[(f+k+seed)%5] if (f+k+seed)%4==0 else glass[(f+k+seed)%5],ex+faceSide*.043,yy,zz,.019,sideW,sideH)
                    B(old,ex+faceSide*.060,yy,zz,.031,.023,sideH)
                    for ss in (-1,1):
                        B(old,ex+faceSide*.067,yy+ss*sideW*.5,zz,.028,.027,sideH)
                        B(old,ex+faceSide*.067,yy,zz+ss*sideH*.5,.030,sideW,.026)
                    B(face,ex+faceSide*.103,yy,zz-sideH*.52,.24,sideW+.12,.047)
                for k in range(2):
                    B(face,ex+faceSide*.066,d*(.29+k*.46),fl+.036,.132,d*.22,.068)
            if kind in ("tenement","walkup") and f%2==0:
                for side in (-1,1):
                    B(concrete,bx+side*w*.40,d*.52,fl+.01,.10,d*.86,.11)
        # Roof silhouettes: stepped penthouses, divider screens, ladders,
        # ducts and crowned ventilators, physically visible on lower blocks.
        B(slate,0,d*.52,roof+.047,w+.06,d+.10,.115)
        for side in (-1,1):B(face,side*(w*.5-.05),d*.48,roof+.216,.10,d,.41)
        if kind=="stack":
            # Low occupied roof behind a stepped protective lip, not a deep
            # opaque fasciaboard. Sheltered grille strip adds tonal depth.
            if hero:
                # The concrete apron is cut back in separate maintenance
                # bays; a darker continuous bottom holds the structure.
                B(ceramic_patch,0,.034,roof+.089,w,.14,.141)
                for k,split in enumerate((-.365,-.111,.165,.381)):
                    width=(.23,.26,.23,.17)[k]*w; xx=w*split
                    B(roofs,xx,.084,roof+.167,width,.151,.105 if k%2 else .137)
                    B(roof_tone,xx,.048,roof+.225-(k%2)*.016,width+.032,.163,.025)
                    for joint in (-1,1):
                        B(joint_shadow,xx+joint*(width*.5-.023),-.009,roof+.134,.016,.027,.105)
                B(awning,w*.11,.421,roof+.25,w*.31,.144,.171)
                B(edge_shadow,w*.11,.372,roof+.335,w*.34,.176,.045)
                for strip in (-.185,-.10,.105,.156):
                    x=w*strip
                    R(joint_shadow,(x,-.057,roof+.07),(x,.105,roof+.325),.017,6)
            else:
                B(face,0,.050,roof+.125,w,.13,.228)
                B(flashing,0,.048,roof+.238,w+.062,.171,.035)
            for x in (-w*.44,-w*.16,w*.15,w*.45):
                B(slate,x,-.023,roof+.123,.019,.022,.220)
                B(metal,x,.051,roof+.319,.030,.055,.166)
            L(metal,(-w*.447,.051,roof+.390),(w*.447,.051,roof+.390),.028,.026)
            for j in range(7):
                B(water,w*.24,.279,roof+.123+j*.033,w*.29,.037,.014)
            for u in (-.39,-.06,.35):
                B(flashing,w*u,-.09,roof+.018,w*.11,.07,.040)
        else:
            B(face,0,.055,roof+.241,w,.13,.45)
            B(old,0,.057,roof+.46,w+.041,.16,.042)
        B(face,-w*.16,d*.55,roof+.40,w*.32,d*.42,.80 if kind!="office" else .61)
        B(slate,-w*.16,d*.55,roof+.82,w*.36,d*.49,.14)
        B(edge_shadow if hero else pale,w*.23,d*.33,roof+.23,w*.17,d*.17,.46)
        if hero or upper_annex:
            # Fitted rooftop service gear at two Y distances to give genuine
            # parallax with the aperture and with the distant city.
            B(roofs,w*.33,d*.61,roof+.34,w*.212,d*.298,.68)
            B(roof_tone,w*.33,d*.61,roof+.676,w*.231,d*.33,.050)
            for k in range(7):
                B(joint_shadow,w*.33,d*.443,roof+.155+.064*k,w*.154,.023,.022)
            for x in (-w*.23,w*.255):
                R(edge_shadow,(x,d*.29,roof+.16),(x,d*.29,roof+.46),.055,8)
                R(roof_tone,(x,d*.29,roof+.46),(x,d*.29,roof+.49),.071,8)
            B(prickle,-w*.025,d*.45,roof+.505,.058,.068,.033)
            if upper_annex:
                B(haze[1],-w*.31,d*.47,roof+.36,w*.18,d*.24,.52)
                for u in (-.33,-.28):
                    R(roof_tone,(w*u,d*.39,roof+.14),(w*u,d*.39,roof+.616),.015,6)
        for k in range(3):B(seam,w*.23,d*.244,roof+.16+k*.061,w*.132,.018,.023)
        rt=w*.27;rz=roof+.16
        R(water,(rt,d*.61,rz),(rt,d*.61,rz+.67),.11,9)
        R(slate,(rt,d*.61,rz+.67),(rt,d*.61,rz+.74),.14,9)
        if seed%3==0:
            R(metal,(0,d*.37,roof+.16),(0,d*.37,roof+1.33),.018,6)
            R(old,(-.32,d*.37,roof+1.12),(.32,d*.37,roof+1.18),.013,6)
        for side in (-1,1):
            xx=side*(w*.50-.114)
            R(water,(xx,-.17,z-.12),(xx,-.17,roof-.21),.034 if cy<17 else .025,7)
            R(water,(xx,-.17,roof-.21),(xx,.015,roof-.05),.033 if cy<17 else .024,7)
            for f in range(1,n):B(old,xx,-.146,z+f*step-.18,.092,.057,.032)
        if kind=="office":
            stairX=w*.5+.22
            for f in range(1,n):
                zh=z+f*step+.10
                B(metal,stairX,d*.24,zh,.55,.72,.065)
                B(metal,stairX+.25,d*.24,zh+.44,.025,.70,.034)
                lo=(stairX,d*.63,zh-step+.13);hi=(stairX,d*.33,zh)
                L(metal,lo,hi,.123,.082)
                R(old,(stairX+.19,d*.66,zh-step+.45),(stairX+.19,d*.33,zh+.44),.017,6)
    if variant=="a":
        # A: a physiologically plausible residential prospect after rain.
        # The near tiled block is left and downhill; offset rental houses
        # step down toward viaduct, exposing a continuous true skyline.
        edifice("01_near_tiled_left",-3.98,7.55,6.04,2.1,-5.20,4,2.17,.08,"walkup",120)
        edifice("03_mid_rentals",-.72,15.95,5.0,2.36,-6.69,5,1.87,.11,"tenement",45)
        edifice("03_mid_apartment_right",5.86,22.55,5.89,3.8,-7.95,5,2.05,-.13,"stack",9)
        edifice("04_airlight_riser",-5.9,37.5,6.6,4.2,-4.8,5,1.91,.27,"annex",21)
        edifice("04_airlight_south",3.9,45.55,6.6,3.9,-4.0,5,1.93,-.20,"annex",82)
        edifice("04_airlight_east",13.1,49.60,6.2,3.1,-8.25,7,1.99,.23,"annex",43)
    else:
        # B: mixed city; ochre left block turns into the lane, a lit
        # commercial pencil and offset setback apartment widen the gap.
        edifice("01_near_tiled_left",-4.34,7.39,5.38,2.10,-5.57,4,2.17,.02,"walkup",53)
        edifice("03_mid_pencil_workshops",.61,18.75,3.34,4.0,-6.15,5,1.96,.21,"office",97)
        edifice("03_mid_apartment_right",6.27,22.25,5.49,3.6,-7.55,5,1.95,-.22,"stack",59)
        edifice("03_mid_laneway",4.45,13.50,2.08,2.6,-7.42,4,2.02,.16,"tenement",27)
        edifice("04_airlight_riser",-5.4,39.95,5.74,4.0,-4.1,5,1.93,.19,"annex",3)
        edifice("04_airlight_eastland",11.92,44.10,6.81,4.1,-6.15,6,1.99,-.20,"annex",28)
        edifice("04_airlight_south",3.69,51.25,5.20,3.3,-4.2,6,2.05,.17,"annex",81)
    # Low track and return rail behind the visible front plane of houses.
    # Light transport is conveyed by small fixtures, not a luminous stripe.
    track=layer("02_rail",13.12,-4.2,.35);B,R,L,P=track
    B(slate,8.0,0,-.43,29,2.33,.40)
    for t in (-1.10,1.10):
        B(seam,8,t,-.16,29,.10,.36);B(metal,8,t,-.11,29,.054,.058)
        for i in range(19):
            x=-6.1+i*1.6
            B(metal,x,t,-.19,.041,.045,.340)
    for t in (-.43,.57):
        for s in (-.23,.23):B(old,8,t+s,-.185,29,.037,.046)
    for i in range(6):
        x=-5+i*4.85;B(seam,x,0,-1.7,.45,.53,2.54)
        B(metal,x,-.92,.17,.061,.071,1.45)
        R(water,(x,-.93,.82),(x,1.19,.88),.020,6)
        B(tension,x,.49,.79,.112,.060,.036)
    for t in (-.42,.51):
        R(metal,(-5.09,t,.84),(21.83,t,.84),.014,5)
    # Distant photo is CC0 and the only flat image carrier. Extend sensor footprint
    # without stretching interior geometry: source v2 image has a neutral end tail.
    a=ASSETS/"tokyo-distant-g5.jpg"
    sky=texture(M("remote graded photographic atmosphere","ffffff",1,e=1.28),a.name if a.exists() else "tokyo-distant.jpg",glow=1.28)
    b.poly("05_air",sky,[(-48,72,-9),(55 if a.exists() else 26,72,-9),(55 if a.exists() else 26,72,22),(-48,72,22)],[(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)])
    if variant=="b":projection("04_roof_ariel",-4.85,43.5,5.63,4)
    b.flush(city)
    return city
