"""Registration Window | physical interior shell, metres. Authored mesh, no camera or lights."""
from pathlib import Path
from math import cos, sin, tau, pi
import bpy
from atelier_common import mat, pbr, cube, geo_mesh, cylinder, bevelled

ASSETS = Path(__file__).resolve().parent / "assets" / "architecture"

def box(name, a, b, m, radius=0.003, uvshift=(0., 0.)):
    obj = cube("AR_" + name, tuple((lo+hi)*.5 for lo,hi in zip(a,b)),
               tuple(hi-lo for lo,hi in zip(a,b)), m, radius)
    # Continuous metre-based planar projection, with intentional offset per finish.
    uv = obj.data.uv_layers[0]
    for poly in obj.data.polygons:
        n = poly.normal
        for li in poly.loop_indices:
            x,y,z = obj.data.vertices[obj.data.loops[li].vertex_index].co + obj.location
            u,v = (y,z) if abs(n.x)>.5 else (x,z) if abs(n.y)>.5 else (x,y)
            uv.data[li].uv = (u+uvshift[0], v+uvshift[1])
    return obj

def assembly(name, parent):
    cl = bpy.data.collections.new(name)
    parent.children.link(cl)
    return cl

def into(cl, callback):
    before=set(bpy.data.objects)
    callback()
    for obj in set(bpy.data.objects)-before:
        cl.objects.link(obj)
        for group in tuple(obj.users_collection):
            if group!=cl:
                group.objects.unlink(obj)

def glass(name, color, rough, alpha):
    m=mat(name, color,rough,.04)
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Alpha'].default_value=alpha
    bs.inputs['IOR'].default_value=1.48
    bs.inputs['Coat Weight'].default_value=.31
    bs.inputs['Coat Roughness'].default_value=rough*.75
    m.surface_render_method='BLENDED'
    return m

def panels(coarse, skim, high, floor, cork, alu, oxide, rubber):
    # Vertical join depth: real 2–3 mm gaps, darker backing underneath; no drawn grid.
    # Near left return and distant left walls use the same material family at different epochs.
    box("left_solid_substrate",(-1.85,-2.16,-.02),(-1.686,2.4,2.60),coarse)
    box("right_solid_substrate",(1.686,-2.16,-.02),(1.85,2.4,2.60),coarse)
    for side in (-1, 1):
        xa,xb=(-1.70,-1.680) if side<0 else (1.680,1.70)
        for i,(y0,y1) in enumerate(((-2.16,-.798),(-.794,.408),(.411,1.618),(1.621,2.22))):
            for j,(z0,z1) in enumerate(((.048,1.151),(1.153,2.454))):
                m = (skim,coarse,skim,high)[(i+j+(1 if side>0 else 0))%4]
                box(f"{'left' if side<0 else 'right'}_board_{i}_{j}",(xa,y0,z0),(xb,y1,z1),
                    m,.0015,((i+side)*.37,j*.41))
    box("entry_blind_wall",(-1.84,-2.32,-.02),(1.84,-2.15,2.55),skim,.008,(.62,.21))
    # Back wall built around a real hole. Deep plaster lining and cold frame are not decals.
    box("window_parapet",(-1.69,2.22,0),(1.69,2.43,1.28),skim,.01)
    box("window_lintel",(-1.69,2.22,2.18),(1.69,2.43,2.46),coarse,.008,(1.06,.14))
    box("window_left_bearing",(-1.69,2.22,1.28),(-1.50,2.43,2.18),high,.006,(.29,.82))
    box("window_right_bearing",(1.47,2.22,1.28),(1.69,2.43,2.18),skim,.006,(.65,.39))
    # Splitting the ceiling gives a recessed cast joint, and preserves a physical return above entry.
    box("ceiling_substrate",(-1.85,-2.32,2.493),(1.85,2.44,2.59),coarse)
    for i,(x0,x1) in enumerate(((-1.68,-.592),(-.588,.554),(.558,1.68))):
        box(f"ceiling_board_{i}",(x0,-2.16,2.46),(x1,2.43,2.50),(coarse,high,coarse)[i],
            .001,(i*.32,i*.20))
    # Resin-finished platform with sparse under-foot seams, not shiny contract-office laminate.
    box("floor_slab",(-1.85,-2.29,-.178),(1.85,2.43,-.007),coarse)
    for i,(y0,y1) in enumerate(((-2.16,-.795),(-.79,.511),(.513,1.82),(1.822,2.41))):
        box(f"floor_trowel_lift_{i}",(-1.69,y0,-.013),(1.69,y1,0),floor,.001,(.31*i,.61*i))
    for side in (-1,1):
        lo,hi=(-1.680,-1.666) if side<0 else (1.666,1.680)
        box(f"base_shadow_{side}",(lo,-2.14,.005),(hi,2.22,.058),rubber,.001)
        box(f"base_anodized_{side}",(lo-.007,-2.14,.012),(hi-.007,2.22,.051),oxide,.002)
    box("sill_wall_skirt",(-1.67,2.192,.012),(1.67,2.228,.055),oxide,.002)
    # Small cast tie plugs sit in recesses, only in visually justified pairs.
    for i,(x,z) in enumerate(((-1.21,2.368),(-.262,2.364),(.666,2.369),(1.505,2.367))):
        cylinder(f"AR_form_tie_shadow_{i}",(x,2.215,z),(x,2.221,z),.0105,rubber,verts=16)
        cylinder(f"AR_form_tie_plug_{i}",(x,2.214,z),(x,2.216,z),.0072,high,verts=16)
    for side in (-1,1):
        for i,(y,z) in enumerate(((1.46,1.28),(.119,1.266),(1.49,2.32))):
            cylinder(f"AR_lateral_tieplug_{side}_{i}",(side*1.678,y,z),(side*1.681,y,z),
                     .007,coarse,verts=16)

def window(alu, oxide, rubber, stone, bright, glazing):
    x0,x1,z0,z1=-1.50,1.47,1.28,2.18
    box("sill_concrete_cut",(-1.534,2.158,1.250),(1.504,2.453,1.301),stone,.006,(.51,1.1))
    box("sill_undercut_nose",(-1.527,2.148,1.287),(1.497,2.288,1.300),alu,.002)
    for x,label in ((x0,"left"),(x1-.048,"right")):
        box(f"window_{label}_main_jamb",(x,2.258,z0),(x+.048,2.406,z1),oxide,.0025)
        box(f"window_{label}_facing",(x+.005,2.247,z0+.022),(x+.043,2.271,z1-.023),alu,.0017)
    for z,label in ((1.302,"bottom"),(2.139,"head")):
        t=.038 if label=="head" else .042
        box(f"window_{label}_receiver",(x0+.025,2.273,z),(x1-.024,2.407,z+t),oxide,.002)
        box(f"window_{label}_cap",(x0+.04,2.248,z+.01),(x1-.04,2.283,z+t-.005),alu,.002)
    for n,x in enumerate((-.535,.487)):
        box(f"mullion_core_{n}",(x-.016,2.275,1.326),(x+.016,2.382,2.151),oxide,.002)
        box(f"mullion_gasket_{n}",(x-.019,2.271,1.341),(x+.019,2.279,2.138),rubber,.001)
        box(f"mullion_facing_{n}",(x-.012,2.257,1.326),(x+.012,2.283,2.153),alu,.002)
        box(f"mullion_pinstripe_{n}",(x-.011,2.253,1.353),(x-.008,2.259,2.131),bright,.0007)
    for k,(lo,hi) in enumerate(((-1.455,-.552),(-.518,.469),(.504,1.425))):
        for x in (lo,hi-.009):
            box(f"window_glass_side_seal_{k}_{x:.3f}",(x,2.315,1.339),(x+.009,2.329,2.142),rubber,.001)
        for n,z in enumerate((1.336,2.133)):
            box(f"window_glass_end_seal_{k}_{n}",(lo,2.314,z),(hi,2.332,z+.010),rubber,.001)
        obj = geo_mesh(f"AR_window_glass_{k}",[(lo,2.324,1.34),(hi,2.324,1.34),
             (hi,2.324,2.14),(lo,2.324,2.14)],[(0,1,2,3)],glazing,
             [[(0.,0.),(hi-lo,0.),(hi-lo,.80),(0.,.80)]])
        obj["architecture_glazing"]=True
    # Small joined metal sections: strike plate and condensate holes without high-contrast detailing.
    box("latch_base",(-.557,2.239,1.526),(-.517,2.253,1.580),alu,.004)
    box("latch_handle",(-.558,2.228,1.562),(-.461,2.242,1.577),bright,.004)
    for i,x in enumerate((-.961,-.376,.267,1.044)):
        box(f"sill_weeper_{i}",(x-.014,2.285,1.331),(x+.014,2.295,1.334),rubber,.001)

def fluting(name,x0,x1,y,z0,z1,m):
    """Single optical corrugation, not stripes attached to a box. Smooth rounded longitudinal ribs."""
    count=30*10
    vs=[]
    for i in range(count+1):
        x=x0+(x1-x0)*i/count
        yp=y-.0035*cos(i/10*tau)-.0007*cos(i/10*tau*2)
        vs.extend(((x,yp,z0),(x,yp,z1)))
    fs=[(2*i,2*i+2,2*i+3,2*i+1) for i in range(count)]
    uvs=[[(vs[j][0]-x0,vs[j][2]-z0) for j in face] for face in fs]
    ob=geo_mesh("AR_"+name,vs,fs,m,uvs)
    ob['architecture_glazing']=True
    for p in ob.data.polygons:p.use_smooth=True
    return ob

def threshold(skim,alu,oxide,bright,rubber,fluted_mat):
    """L3 entry framing. The moving stile is entirely right of x=.234."""
    y=-.25
    left=-1.12
    right=.234
    shift=right-1.053
    P=lambda x:x+shift
    # The rail head and flush recessed sill tie both jambs into the structure.
    box("portal_left_partition",(-1.68,y-.077,0),(left-.039,y+.077,2.455),skim,.005,(.92,.1))
    box("portal_lintel_spandrel",(left-.040,y-.077,2.327),(1.680,y+.077,2.455),skim,.005,(.55,.47))
    # Fixed wall return behind the closed portion of the sliding leaf. Concealed end
    # pocket and anchored jamb flank the leaf rather than having its own frame float.
    tail=P(1.639)
    box("portal_right_fixed_return",(tail+.006,y+.022,0),(1.68,y+.134,2.455),skim,.005,(.82,.33))
    box("portal_right_return_reveal",(tail+.004,y+.016,.021),(tail+.024,y+.117,2.308),oxide,.002)
    box("portal_right_pocket_lining",(tail-.019,y+.006,.019),(1.671,y+.022,2.289),rubber,.001)
    for x,t,n in ((left-.042,.042,"left"),(1.626,.047,"right")):
        box(f"portal_outer_{n}",(x,y-.077,.008),(x+t,y+.077,2.33),oxide,.004)
        box(f"portal_exposed_strip_{n}",(x+.005,y-.081,.024),(x+t-.004,y-.070,2.32),alu,.002)
    box("portal_stop_on_return",(tail+.008,y-.041,.020),(tail+.028,y+.017,2.290),oxide,.002)
    box("portal_return_shadowjoint",(tail+.031,y-.014,.022),(tail+.036,y+.024,2.286),rubber,.001)
    for z,t,n in ((.001,.013,"threshold"),(2.294,.037,"head")):
        box(f"portal_{n}_rail",(left-.038,y-.070,z),(1.675,y+.067,z+t),oxide,.003)
        for q,yo in enumerate((-.052,-.026,.018,.036,.060)):
            box(f"portal_{n}_guide_{q}",(left-.015,y+yo,z+t-.001),(1.665,y+yo+.005,z+t+.002),
                bright if q in (0,4) else alu,.0011)
        for i,x in enumerate((left-.010,-.664,.152,.713,1.281,1.651)):
            cylinder(f"AR_portal_{n}_rail_fixing_{i}",(x,y-.057,z+t),(x,y-.057,z+t+.0009),.0035,alu,verts=12)
    for x,n in ((P(1.053),"near"),(P(1.610),"far")):
        box(f"slider_{n}_core",(x,y-.045,.017),(x+.043,y+.014,2.288),oxide,.004)
        box(f"slider_{n}_brushed_face",(x+.003,y-.051,.023),(x+.039,y-.035,2.282),oxide,.0018)
        # 6 mm brushed silver return catches the grazing architectural reflection.
        box(f"slider_{n}_light_return",(x+.003,y-.055,.051),(x+.010,y-.046,2.255),bright,.0016)
        box(f"slider_{n}_inside_lip",(x+.036,y-.045,.041),(x+.042,y-.021,2.258),alu,.0017)
    for z,t,n in ((.018,.039,"foot"),(2.248,.041,"top")):
        box(f"slider_{n}_section",(P(1.059),y-.045,z),(P(1.648),y+.016,z+t),oxide,.003)
        box(f"slider_{n}_cover",(P(1.073),y-.051,z+.003),(P(1.637),y-.034,z+t-.003),alu,.0017)
    for x in (P(1.091),P(1.604)):
        box(f"fluted_set_gasket_{x}",(x,y-.032,.053),(x+.011,y+.003,2.248),rubber,.001)
    fluting("slider_cold_fluted_glass",P(1.096),P(1.616),y-.016,.052,2.251,fluted_mat)
    # Physically recessed pull with a top/bottom closure and visible silver machined returns.
    box("slider_pull_spine",(P(1.056),y-.060,.789),(P(1.099),y-.046,1.063),oxide,.003)
    for x,n in ((P(1.053),"outer"),(P(1.093),"inner")):
        box(f"slider_pull_{n}_bead",(x,y-.069,.796),(x+.007,y-.057,1.052),alu,.002)
    for z,n in ((.787,"bottom"),(1.053,"top")):
        box(f"slider_pull_{n}_bead",(P(1.053),y-.069,z),(P(1.100),y-.057,z+.009),alu,.002)
    for z in (.817,1.025):
        cylinder(f"AR_pull_screw_{z}",(P(1.076),y-.060,z),(P(1.076),y-.063,z),.003,bright,verts=12)

def vent(alu,oxide,rubber,bright):
    x,y,z=.977,2.215,2.322
    # Louver blades are actually angled; the dark inset is 15 mm behind the face.
    box("hvac_shadowbox",(x-.220,y+.005,z-.073),(x+.220,y+.025,z+.075),rubber,.004)
    for dx in (-.225,.215):
        box(f"hvac_jamb_{dx}",(x+dx,y-.022,z-.080),(x+dx+.012,y+.020,z+.080),alu,.002)
    for dz in (-.08,.068):
        box(f"hvac_lip_{dz}",(x-.221,y-.022,z+dz),(x+.221,y+.019,z+dz+.012),alu,.002)
    for i in range(7):
        zi=z-.054+i*.018
        obj=cube(f"AR_hvac_louver_{i}",(x,y-.009,zi),(.427,.034,.007),oxide,.001)
        obj.rotation_euler.x=-.44
    for dx in (-.211,.211):
        cylinder(f"AR_hvac_corner_screw_{dx}",(x+dx,y-.023,z+.061),(x+dx,y-.025,z+.061),.0032,
                 bright,verts=12)

def conduit(alu,oxide,rubber):
    # Fine surface hardware stripped of unnecessary power duplicates. Decors own electrical outlets.
    for i,(a,b) in enumerate((((-1.602,2.177,2.215),(1.529,2.177,2.215)),
                              ((-1.614,2.177,2.220),(-1.614,2.177,2.409)),
                              ((1.541,2.177,2.219),(1.541,2.177,2.369)))):
        cylinder(f"AR_hvac_conduit_{i}",a,b,.011,alu,verts=20)
    # Form around the corner elbows with actual bent tube sections.
    for i,side in enumerate((-1,1)):
        cx=-1.601 if side<0 else 1.528
        z=2.220
        pts=[(cx+side*.013*sin(t*pi/16),2.177,z-.013*cos(t*pi/16)) for t in range(9)]
        for j in range(len(pts)-1):
            cylinder(f"AR_conduit_elbow_{i}_{j}",pts[j],pts[j+1],.011,alu,verts=12)
    for i,x in enumerate((-1.301,-.441,.381,1.321)):
        box(f"pipe_saddle_back_{i}",(x-.015,2.182,2.196),(x+.015,2.218,2.235),oxide,.002)
        cylinder(f"AR_pipe_saddle_clasp_{i}",(x-.013,2.177,2.215),(x+.013,2.177,2.215),.015,oxide,verts=16)
    box("old_lintel_anchor_plate",(.310,2.209,2.271),(.415,2.225,2.454),oxide,.003)
    for j,(x,z) in enumerate(((.324,2.298),(.401,2.298),(.324,2.428),(.401,2.428))):
        cylinder(f"AR_anchor_{j}",(x,2.201,z),(x,2.210,z),.006,alu,verts=12)

def build():
    def mineral(name,key,scale,strength):
        return pbr(name,ASSETS/f'{key}-color.png',ASSETS/f'{key}-normal.png',
                   ASSETS/f'{key}-rough.png',scale=scale,normal_strength=strength)
    # CC0 plaster microstructure; no painted broad ‘cloud’ contrast. UV1 remains a separate light layer.
    finish=ASSETS.parent/"furniture"/"g6"
    def plaster(name,key):
        return pbr(name,finish/f"{key}-Diffuse.jpg",finish/"lintel-nor_gl.jpg",
                   finish/"lintel-Rough.png",scale=2.45,normal_strength=.13)
    coarse=plaster("AR Formed mineral · lintel","lintel")
    skim=plaster("AR Trowelled mineral · light panels","skim")
    high=plaster("AR Later repair strip","repair")
    floor=mineral("AR Resin floated floor","floor",.95,.31)
    # Same physically authored industrial-finish atlas family used by the furniture.
    family=ASSETS.parent/"furniture"
    def alloy(label, key, metallic, scale):
        m=pbr(label,family/f"g5-{key}-color.png",family/"g5-metal-normal.png",
              family/f"g5-{key}-rough.png",normal_strength=.29,scale=scale)
        bs=m.node_tree.nodes.get('Principled BSDF')
        bs.inputs['Metallic'].default_value=metallic
        return m
    alu=alloy("AR Anodized warm aluminum · satin", "window", .79, 1.15)
    bright=mat("AR Brushed rail facet","A1A9AB",.25,.84)
    oxide=alloy("AR Dark grey powder-coated alloy","oxide",.47,1.9)
    rubber=mat("AR EPDM and deep joints","27292A",.78,.0)
    glazing=glass("AR Glazing · near-clear alpha", "A2ADBA",.12,.063)
    fluted=glass("AR Glazing · neutral cool satin vertical fluting", "7F97AE",.117,.43)
    portal_steel=mineral("AR Sliding portal dark brushed steel","steel",2.4,.21)
    portal_steel.node_tree.nodes.get('Principled BSDF').inputs['Metallic'].default_value=.69
    par=assembly("AR_Architecture",bpy.context.collection)
    into(assembly("AR_Structure",par),lambda:panels(coarse,skim,high,floor,None,alu,oxide,rubber))
    into(assembly("AR_Window",par),lambda:window(alu,oxide,rubber,high,bright,glazing))
    into(assembly("AR_Threshold",par),lambda:threshold(skim,alu,portal_steel,bright,rubber,fluted))
    into(assembly("AR_BuildingHardware",par),lambda:(vent(alu,oxide,rubber,bright),conduit(alu,oxide,rubber)))
    return par
