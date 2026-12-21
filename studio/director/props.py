"""Registration Window / original authored paper, real props and set dressing."""
import bpy, math, random
from mathutils import Vector, Matrix
from pathlib import Path
from atelier_common import mat,cube,cylinder,tube,marker,geo_mesh,image_mat,pbr
D=Path(__file__).parent/'assets'/'props'
ROOT=Path(__file__).resolve().parents[2]

def plane(name, origin, w, h, m, yaw=0, wall=None, curl=.001):
    x,y,z=origin; A=math.cos(yaw); B=math.sin(yaw)
    verts=[]; faces=[]; uv=[]; N=6
    for j in range(N+1):
        for i in range(N+1):
            u,v=i/N,j/N; a,b=(u-.5)*w,(v-.5)*h
            f=(max(0,(u+v-1.42)*1.6)**2 - .18*math.sin(math.pi*v))*curl
            if wall=='left': verts.append((x+f,y+a,z+b))
            elif wall=='back': verts.append((x+a,y-f,z+b))
            else: verts.append((x+a*A-b*B,y+a*B+b*A,z+f))
    for j in range(N):
        for i in range(N):
            k=j*(N+1)+i; faces.append((k,k+1,k+N+2,k+N+1))
            uv.append(((i/N,j/N),((i+1)/N,j/N),((i+1)/N,(j+1)/N),(i/N,(j+1)/N)))
    ob=geo_mesh(name,verts,faces,m,uv); mod=ob.modifiers.new('Paper caliper','SOLIDIFY');mod.thickness=.00030
    return ob

def load_kit(key,res,where,width,yaw,name):
    f=ROOT/'.project'/'candidates'/key/f'{key}_{res}.gltf'
    if not f.exists(): raise FileNotFoundError(f'Missing official CC0 research source: {f}')
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=str(f))
    batch=set(bpy.data.objects)-before
    mesh=[o for o in batch if o.type=='MESH']
    if not mesh: raise ValueError(f'No meshes from {key}')
    pts=[o.matrix_world@Vector(c) for o in mesh for c in o.bound_box]
    mins=[min(v[i] for v in pts) for i in range(3)]; maxs=[max(v[i] for v in pts) for i in range(3)]
    mid=Vector(((mins[0]+maxs[0])/2,(mins[1]+maxs[1])/2,mins[2]))
    pivot=marker(name,(0,0,0))
    for o in batch:
        if o.parent not in batch:
            mw=o.matrix_world.copy();o.parent=pivot;o.matrix_world=mw;o.location-=mid
        for im in set(n.image for slot in o.material_slots for n in (slot.material.node_tree.nodes if slot.material and slot.material.use_nodes else []) if n.type=='TEX_IMAGE' and n.image):
            if not im.packed_file: im.pack()
    pivot.scale=(width/max(maxs[0]-mins[0],maxs[1]-mins[1]),)*3
    pivot.rotation_euler.z=yaw;pivot.location=where
    pivot['source']='https://polyhaven.com/a/'+key; pivot['license']='CC0 1.0'
    return pivot

def dress_stationery(kit):
    """Replace the source model's vertically exploded presentation with physical placement."""
    bpy.context.view_layer.update()
    may_move={
      'eraser':(-1.369,1.476,.775,0,.37),
      'pen_blue':(-1.267,1.342,.775,0,.17),
      'pen_fancy':(-1.193,1.375,.775,0,-.17),
      'pen_red':(-1.191,1.562,.775,0,-.37),
      'pencil_new_a':(-1.185,1.473,.787,-1.44,.55),
      'pencil_new_b':(-1.207,1.451,.786,-1.50,-.27),
      'pencil_old':(-1.202,1.480,.787,-1.36,2.4),
      'pencil_used':(-1.338,1.402,.775,0,-.16),
    }
    for ob in kit.children_recursive:
        suffix=ob.name.removeprefix('stationery_supplies_').split('.')[0]
        if suffix not in may_move or ob.type!='MESH': continue
        x,y,z,lean,yaw=may_move[suffix]
        old=ob.matrix_world.copy()
        cloud=[old@v.co for v in ob.data.vertices]
        middle=Vector(tuple((min(p[i] for p in cloud)+max(p[i] for p in cloud))*.5 for i in range(3)))
        r=Matrix.Rotation(yaw,4,'Z') @ Matrix.Rotation(lean,4,'Y')
        rel=[r@(p-middle) for p in cloud]
        low=min(rel,key=lambda p:p.z)
        # For pencils in the cup, x/y specify their actual concealed endpoints.
        dest=Vector((x-(low.x if lean else 0),y-(low.y if lean else 0),z-low.z))
        ob.matrix_world=Matrix.Translation(dest)@r@Matrix.Translation(-middle)@old
        ob['support']='cup floor' if lean else 'desk'
        bpy.context.view_layer.update()

def cup(loc):
    x,y,z=loc
    glaze=D.parent/'desk-story'
    m=pbr('PROP | satin ash glaze with throwing lines',glaze/'cup-glaze.png',
        glaze/'cup-normal.png',glaze/'cup-rough.png',normal_strength=.58)
    foot=mat('PROP | bare stoneware biscuit','948477',.73);tea=mat('PROP | leftover tea','472a1f',.17)
    lip=mat('PROP | trace of iron on rolled lip','807568',.38)
    rings=[(.002,.000),(.027,.000),(.032,.002),(.032,.005),(.029,.008),(.032,.010),(.035,.018),(.039,.042),(.042,.069),(.043,.079),(.042,.082),(.039,.082),(.037,.079),(.037,.069),(.034,.044),(.029,.019),(.024,.014),(.002,.014)]
    N=64; vs=[]; fs=[]; uv=[]
    for rad,h in rings:
        for i in range(N):
            a=2*math.pi*i/N; r=rad*(1+.012*math.sin(a*3)+.008*math.cos(7*a))
            vs.append((x+math.cos(a)*r,y+math.sin(a)*r,z+h+.00045*math.sin(5*a)*h/.082))
    for j in range(len(rings)-1):
        for i in range(N):
            a=j*N+i;b=j*N+(i+1)%N;fs.append((a,b,b+N,a+N));uv.append(((i/N,j/17),((i+1)/N,j/17),((i+1)/N,(j+1)/17),(i/N,(j+1)/17)))
    ob=geo_mesh('PROP_ceramic_cup_wall_and_rolled_lip',vs,fs,m,uv)
    ob.data.materials.append(foot);ob.data.materials.append(lip)
    for p in ob.data.polygons:p.use_smooth=True;p.material_index=1 if p.index//N<4 else 2 if p.index//N in (9,10) else 0
    tube('PROP_hand_pulled_handle',[(x+.035,y,z+.064),(x+.062,y+.004,z+.072),(x+.076,y+.006,z+.055),(x+.064,y+.007,z+.029),(x+.032,y+.004,z+.021)],.0059,m,res=4)
    cylinder('PROP_shallow_tea_dregs',(x,y,z+.015),(x,y,z+.018),.027,tea,56,.0005)
    ring=mat('PROP | faint tea stain on desktop','ad8a67',.67)
    for q,start,stop in [(0,.17,2.1),(1,2.38,4.0),(2,4.28,5.75)]:
        tube('PROP_partial_cup_ring_'+str(q),[(x+.111+.043*math.cos(t),y-.045+.041*math.sin(t),.77533) for t in [start+(stop-start)*i/10 for i in range(11)]],.00032,ring,res=1)
    return ob

def rails():
    steel=mat('PROP | brushed rail nickel','9a9585',.42,.78)
    spring=mat('PROP | clip blackened steel','454543',.45,.62)
    for x,z,yo,yf in [(-1.65,1.67,.66,1.95),(-1.65,1.252,.81,1.58)]:
        cylinder('PROP_study_clip_rail',(x,yo,z),(x,yf,z),.0069,steel,20,.001)
        for y in (yo+.023,yf-.028): cylinder('PROP_study_clip_spacer',(-1.68,y,z),(x,y,z),.012,steel)
    # Large framed selections of one film, not unrelated generic wall charts.
    for fname,y,z,w,h in [('wall_sequence',.984,1.478,.526,.358),
                          ('wall_expression',1.604,1.451,.318,.402),
                          ('wall_motion',1.197,1.058,.469,.32)]:
        plane('PROP_pinned_'+fname,(-1.647,y,z),w,h,image_mat('PROP | printed '+fname,D/(fname+'.jpg'),rough=.73),wall='left',curl=.008)
        for sign in (-1,1):
            yy=y+sign*w*.29; zz=z+h/2
            cube('PROP_binder_clip_jaw',(-1.642,yy,zz),(.014,.019,.016),spring,.002)
            for s in (-1,1):
                tube('PROP_clip_wire_handle',[(-1.638,yy+s*.006,zz),(-1.624,yy+s*.008,zz+.015),(-1.628,yy,zz+.026)],.00085,steel)
    # Bring the construction proof leftward so the tablet does not hide it.
    wall_y=2.202
    plane('PROP_construction_sheet_below_window',(-1.162,wall_y,1.101),.597,.256,
          image_mat('PROP | pencil object construction',D/'construction.jpg',rough=.74),wall='back',curl=.006)
    bar=mat('PROP | aluminium registration bar','9a9585',.41,.7)
    cube('PROP_registration_pegbar',(-1.162,wall_y-.009,.971),(.521,.017,.021),bar,.003)
    for x in (-1.293,-1.162,-1.031):
        cube('PROP_registration_boss',(x,wall_y-.020,.981),(.011,.005,.009),bar,.0018)
    for x in (-1.353,-.969):cube('PROP_construction_sheet_retainer',(x,wall_y-.004,1.219),(.017,.013,.024),spring,.002)
    return spring,steel

def drafting_triangle():
    m=mat('PROP | honey amber drafting acrylic','b87c24',.17)
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Transmission Weight'].default_value=.67;p.inputs['IOR'].default_value=1.48
    yaw=-.21; a,b=math.cos(yaw),math.sin(yaw)
    X,Y=-.794,.836
    def xyz(x,y,z):return (X+a*x-b*y,Y+b*x+a*y,z)
    outer=[(-.080,-.044),(.080,-.044),(-.080,.070)]
    inner=[(-.053,-.021),(.019,-.021),(-.053,.029)]
    coords=outer+inner
    vs=[xyz(x,y,z) for z in (.775,.7787) for x,y in coords];fs=[]
    for i in range(3):
        j=(i+1)%3
        fs.extend(((i,j,j+6,i+6),(3+j,3+i,9+i,9+j),(6+i,6+j,9+j,9+i),(j,i,3+i,3+j)))
    o=geo_mesh('PROP_amber_triangle_real_cutout',vs,fs,m)
    mod=o.modifiers.new('Polished edge','BEVEL');mod.width=.00065;mod.segments=3
    ink=mat('PROP | drafting scale enamel','533517',.6)
    for i in range(1,16):
        x=-.08+i*.01
        tube('PROP_triangle_scale', [xyz(x,-.041,.77874), xyz(x,-.035 if i%5==0 else -.038,.77874)],.00025,ink,res=0)

def book_spine(i,loc,l,w,yaw):
    A=math.cos(yaw);B=math.sin(yaw)
    def p(x,y,z):return (loc[0]+x*A-y*B,loc[1]+x*B+y*A,loc[2]+z)
    vs=[p(-l/2,-w/2-.00075,-.009),p(l/2,-w/2-.00075,-.009),
        p(l/2,-w/2-.00075,.009),p(-l/2,-w/2-.00075,.009)]
    geo_mesh('PROP_real_ink_spine_'+str(i),vs,[(0,1,2,3)],image_mat('PROP | spine artwork '+str(i),
        D/(f'book_spine_{i}.jpg'),rough=.73),[[(0,0),(1,0),(1,1),(0,1)]])

def build():
    spring,steel=rails()
    kraft=mat('PROP | plain buff pages','d9c9ad',.76)
    edge=mat('PROP | worn charcoal cloth binding','615951',.68)
    green=mat('PROP | painted green pencil case','4f624a',.48,.24)
    black=mat('PROP | insulated matte black cable','262826',.59)
    for name,file,loc,w,h,ang in [
        ('HIT_program','program',(.02,.91,.784),.258,.156,-.113),
        ('HIT_contacts','contacts',(.81,.94,.787),.149,.096,.16)]:
        marker(name,loc,rot=(0,0,ang),hit_width=w,hit_height=h)
        thickness=loc[2]-.775-.00055
        base=(loc[0],loc[1],.775+thickness/2)
        cube('PROP_'+file+'_bound_page_edges',base,(w,h,thickness),kraft,.0012,rot=(0,0,ang))
        file_texture=D.parent/'desk-story'/'program-edition.png' if file=='program' else D/(file+'.jpg')
        plane('PROP_'+file+'_printed_face',loc,w,h,image_mat('PROP | '+file+' artwork',file_texture,rough=.72),ang,curl=.0008)
    # A paper storyboard, separate from the two affordances and lit by the long luminaire.
    storyboard_art=D.parent/'desk-story'/'annotated-dailies.png'
    for i,ang in enumerate((-.16,-.145,-.169)):
        top=i==2
        # The lower rough leaves remain wider; v=1 is the far edge of the tabletop.
        sw=.333 if top else .351
        media=image_mat('PROP | Evening Draft / CUT 07',storyboard_art,rough=.73) if top else kraft
        leaf=plane('PROP_storyboard_leaf_'+str(i),(-.444+i*.005,.930-i*.006,.776+i*.001),sw,.222,
                   media,ang,curl=.009 if top else .003)
        if top: leaf['print_asset']='desk-story/annotated-dailies.png'
    cube('PROP_storyboard_clip',(-.56,1.027,.786),(.035,.016,.012),spring,.0021,rot=(0,0,-.17))
    tube('PROP_storyboard_clip_ear',[(-.573,1.027,.794),(-.577,1.013,.807),(-.548,1.008,.807),(-.548,1.024,.792)],.00125,steel)
    kit=load_kit('stationery_supplies','2k',(-1.29,1.459,.775),.263,.08,'PROP_CC0_stationery')
    dress_stationery(kit)
    load_kit('binder_notebook','2k',(.554,1.63,.775),.294,.10,'PROP_CC0_binder')
    cup((.50,1.405,.775))
    drafting_triangle()
    # Shallow enamel pencil case, lid offset, working tools in and around it.
    x,y=-1.173,.852
    cube('PROP_penal_base',(x,y,.783),(.243,.087,.014),green,.007)
    for yy in (y-.042,y+.042): cube('PROP_penal_folded_side',(x,yy,.798),(.228,.004,.024),green,.0015)
    for xx in (x-.119,x+.119): cube('PROP_penal_folded_end',(xx,y,.798),(.004,.082,.024),green,.0015)
    cube('PROP_penal_lid_offset',(x,.885,.814),(.234,.068,.005),green,.0024,rot=(0,0,.096))
    for i in range(4):
        mm=mat('PROP | pencil lacquer '+str(i),('9b663d','363c42','593d40','91764a')[i],.44)
        yy=.826+i*.006; zz=.798+i*.001
        cylinder('PROP_hex_pencil_'+str(i),(x-.079,yy,zz),(x+.060,yy+.003*(i%2),zz),.0035,mm,6,.00025)
        cylinder('PROP_pencil_sharpened_cedar_'+str(i),(x+.060,yy+.003*(i%2),zz),(x+.072,yy+.003*(i%2),zz),.0034,kraft,6,r2=.00065)
        cylinder('PROP_pencil_graphite_'+str(i),(x+.072,yy+.003*(i%2),zz),(x+.075,yy+.003*(i%2),zz),.00065,black,8,r2=.00015)
    ink_x,ink_y=-1.05,1.42  # Right of the imported stationery; set back behind the keypad.
    cube('PROP_ink_bottle_dark_glass',(ink_x,ink_y,.797),(.060,.050,.044),mat('PROP | ink stained glass','37342d',.29),.006)
    cylinder('PROP_ink_bottle_cap',(ink_x,ink_y,.815),(ink_x,ink_y,.839),.015,black,22,.002)
    # Different page calipers, staggered sizes and a legible original cover.
    for i,(l,w,c) in enumerate(((.168,.215,'475352'),(.155,.197,'77534d'),(.143,.186,'52665d'))):
        loc=(1.295+.006*i,1.578-.014*i,.785+.024*i)
        m=mat('PROP | book cloth '+str(i),c,.72);yaw=.06+i*.036;a=(0,0,yaw)
        cube('PROP_book_page_block',loc,(l-.006,w-.004,.018),kraft,.002,rot=a)
        for z in (-.010,.010):cube('PROP_book_cover',(loc[0],loc[1],loc[2]+z),(l,w,.0032),m,.0014,rot=a)
        book_spine(i,loc,l,w,yaw)
        if i==2:
            plane('PROP_field_guide_debossed_cover',(loc[0],loc[1],loc[2]+.01205),l-.006,w-.007,
                image_mat('PROP | original field guide lithograph',D.parent/'desk-story'/'field-guide.png',rough=.79),yaw,curl=.00004)
            # Tiny deckle and color variation along the exposed side.
            from furniture import _Part
            op=_Part()
            darkleaf=mat('PROP | browned deckle-edge ends','baab91',.74)
            for j in range(1,8):
                op.box((l*.5-.0028,0,-.008+j*.00195),(.00042,w-.009,.00025),
                       darkleaf,.00009,.000041,steps=1)
            op.make('PROP_guide_visible_deckle',loc,a)
    # Cables along the real stand to underside, nothing across the user passage.
    for i,(x,dy) in enumerate(((.95,0),(.90,.024),(-.44,0))):
        tube('PROP_power_loom_'+str(i),[(x,1.66+dy,.822),(x+.026,1.735+dy,.791),(x+.085,1.79+dy,.778),
             (x+.13,1.853+dy,.764),(x+.14,1.862+dy,.710),(x+.106,1.851+dy,.646),
             (x+.11,1.825+dy,.369),(x+.21,1.86+dy,.241)],.0024 if i<2 else .0021,black,res=2)
    cube('PROP_cable_tray_housing',(.956,1.78,.728),(.309,.080,.019),spring,.006)
    for i in range(3):
        cube('PROP_power_adapter',(.851+.068*i,1.78,.746),(.037,.042,.017),black,.002)
    cube('PROP_wall_outlet',(.73,2.205,.39),(.101,.023,.047),mat('PROP | soft grey outlet plastic','aea89a',.6),.003)
    for x in (.71,.75):cube('PROP_power_plug',(x,2.184,.39),(.023,.026,.018),black,.002)

    # Cut 07 is also visible on the real monitor and threaded through a useful desk.
    from desk_story import build as build_desk_story
    build_desk_story(plane)
