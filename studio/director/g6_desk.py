"""G6 desk study, supplemental authoring only. Does not own cameras, lighting, or HIT/GFX."""
from pathlib import Path
import math
import bpy
import numpy as np
from mathutils import Vector
from atelier_common import mat, geo_mesh, image_mat, pbr
from furniture import _Part

D=Path(__file__).parent/'assets'/'desk-story'
TOP=.775
REPLACE_EXACT = frozenset({
    'PROP_low_profile_edit_keyboard','PROP_sculpted_production_mouse',
    'PROP_bench_registration_bar','PROP_penal_base','PROP_penal_lid_offset',
    'PROP_ink_tone_contact_station','PROP_timing_note_fold_01','PROP_note_tape_end','PROP_note_tape_fold',
    'PROP_ink_bottle_dark_glass','PROP_ink_bottle_cap',
})
REPLACE_PREFIX = ('PROP_penal_folded_','PROP_hex_pencil_','PROP_pencil_sharpened_cedar_',
                  'PROP_pencil_graphite_','PROP_partial_cup_ring_')

def replaced(name):
    name=name.split('.')[0]
    return name in REPLACE_EXACT or name.startswith(REPLACE_PREFIX)

def keyboard():
    # 65% work keyboard: reference Keychron K3/Huano low profile dimensions, not source geometry.
    p=_Part()
    frame=mat('G6 | Keyboard smoked satin aluminium','393e3d',.43,.44)
    gaskets=mat('G6 | Keyboard charcoal gasket and switch apertures','242627',.72)
    a=mat('G6 | Keyboard pebble warm-grey PBT','7e7c77',.57)
    b=mat('G6 | Keyboard modifier desaturated basalt PBT','575e60',.62)
    accent=mat('G6 | Keyboard escape auburn PBT','915745',.55)
    off=mat('G6 | Keyboard condensed double shot legends','292e2d',.59)
    soft=mat('G6 | Keyboard modifier warm white legends','b6b2a7',.60)
    p.box((0,0,.0054),(.329,.113,.0098),gaskets,.0042,.0014)
    p.box((0,0,.0110),(.330,.114,.008),frame,.0042,.0016)
    p.box((0,0,.0150),(.321,.104,.0016),gaskets,.0032,.00052)
    # Front to rear lean of 2.45 degrees. Lower zenith than adjacent pen-display.
    rows=[
      [('Esc',1),('1',1),('2',1),('3',1),('4',1),('5',1),('6',1),('7',1),('8',1),('9',1),('0',1),('-',1),('+',1),('Back',2),('Del',1)],
      [('Tab',1.5),*[(x,1) for x in 'QWERTYUIOP[]'],('\\',1.5),('Home',1)],
      [('Ctrl',1.75),*[(x,1) for x in "ASDFGHJKL;'" ],('Enter',2.25),('PgUp',1)],
      [('Shift',2.25),*[(x,1) for x in 'ZXCVBNM,./'],('Shift',1.75),('▲',1),('PgDn',1)],
      [('Fn',1.25),('Alt',1.25),('Cmd',1.25),('',6.25),('Cmd',1.25),('Fn',1.25),('◀',1),('▼',1),('▶',1)],
    ]
    text_items=[]
    for j,row in enumerate(rows):
        y=.038-j*.0193
        z=.0196+y*.042
        x=-.1536
        for label,unit in row:
            width=.0192*unit;c=x+width/2;x+=width
            key=accent if label=='Esc' else (b if unit not in (1,6.25) or len(label)>1 or label in '▲◀▼▶' and label else a)
            w=width-.0019; d=.0174
            profile=[(w-.0016,d-.0014,.0020,z-.0035),(w,d,.0022,z-.0020),
                     (w-.0016,d-.0017,.00165,z+.0028),(w-.0032,d-.0034,.00135,z+.0039)]
            p.mold((c,y,0),profile,key,2)
            if label:
                text_items.append((label,c-w/2+.0025,y-.00045,z+.00394, off if key==a else soft,.0044 if len(label)>1 else .0051))
            if label in ('F','J'):
                p.box((c,y-.004,z+.0041),(.0032,.00050,.00022),key,.00020,.00008,steps=1)
    o=p.make('G6_desk_edit_keyboard',(.854,1.176,TOP+.0038),(0,0,-.045))
    o['support']='4 low rubber feet / matte edit blotter';o['narrative']='small 65 percent edit keyboard, no second story screen'
    # Actual glyphs, batched into one mesh; no rectangular stand-in legends.
    vertices=[]; polys=[]; mi=[]
    deps=bpy.context.evaluated_depsgraph_get()
    for txt,x,y,z,material,size in text_items:
        f=bpy.data.curves.new('G6 transient glyph','FONT');f.body=txt;f.size=size;f.resolution_u=3
        ob=bpy.data.objects.new('G6 transient glyph',f);bpy.context.collection.objects.link(ob)
        bpy.context.view_layer.update()
        v=ob.evaluated_get(deps).to_mesh()
        k=len(vertices)
        vertices.extend((q.co.x+x,q.co.y+y,z) for q in v.vertices)
        polys.extend(tuple(int(i)+k for i in q.vertices) for q in v.polygons)
        mi.extend([int(material==soft)]*len(v.polygons))
        ob.evaluated_get(deps).to_mesh_clear();bpy.data.objects.remove(ob,do_unlink=True);bpy.data.curves.remove(f)
    q=geo_mesh('G6_desk_double_shot_legends',vertices,polys,off)
    q.data.materials.append(soft)
    for face,m in zip(q.data.polygons,mi):face.material_index=m
    q.location=o.location;q.rotation_euler=o.rotation_euler

def mouse():
    # A physical scroll opening and a flush, recessed joint, not click boxes on a dome.
    p=_Part(); graphite=mat('G6 | mouse graphite microtexture','464b49',.58)
    grip=mat('G6 | mouse black elastomer seam','272d2c',.76)
    lip=mat('G6 | mouse clasp edge','565b57',.50,.08)
    p.mold((0,0,0),[(.057,.106,.022,.001),(.064,.112,.025,.004),(.064,.111,.025,.013),
            (.061,.108,.023,.021),(.058,.101,.023,.028),(.048,.084,.018,.034),(.033,.065,.016,.037),
            (.016,.044,.007,.038)], [grip,graphite,grip,graphite,graphite,graphite,graphite,graphite],5)
    p.box((0,.026,.0372),(.013,.025,.0020),grip,.0060,.00060,steps=4)
    p.spindle((-.004,.026,.0372),(.004,.026,.0372),.0092,lip,22,.0007)
    for k in range(12):
        t=k*math.tau/12
        z=.0372+.0090*math.cos(t);y=.026+.0090*math.sin(t)
        if z>.038:p.spindle((-.0034,y,z),(.0034,y,z),.00038,grip,6)
    # A very short centre split above wheel, conforms to the taper.
    p.rail([(0,.010,.03845),(0,.014,.03842),(0,.018,.03839)],(.00040,.00036),(1,0,0),grip,n=6)
    p.rail([(0,.039,.0348),(0,.045,.0310),(0,.049,.0264),(0,.052,.022)],(.00042,.00043),(1,0,0),grip,n=6)
    p.make('G6_desk_sculpted_mouse',(1.111,1.230,TOP+.0038),(0,0,-.19))

def field(plane,variant):
    p=_Part()
    alloy=mat('G6 | night charcoal stamped field tray','574d45',.49,.28)
    jaw=mat('G6 | field clamp blackened spring steel','494b47',.48,.61)
    wire=mat('G6 | brushed stainless spring','a09884',.42,.66)
    stock=mat('G6 | iron grey uncoated field stock','827568',.83)
    graphite=mat('G6 | sharpened soft graphite mine','39332e',.70)
    dyed=mat('G6 | indigo lacquer pencil with facial wear','4c575c',.45)
    cedar=mat('G6 | exposed cedar sharpening','c49e73',.74)
    # A single working pad, not a row of scattered samples. Close to the left-hand jog remote.
    xy=(-1.337,.931) if variant=='a' else (-1.346,.907)
    yaw=-.19 if variant=='a' else .073
    w,d=(.201,.164) if variant=='a' else (.250,.191)
    p.box((0,0,.0036),(w,d,.0072),alloy,.0075,.0012,steps=3)
    p.box((.008,0,.009),(w-.018,d-.017,.0037),stock,.0077,.00060)
    p.box((-.005,d*.42,.015),(.077,.024,.012),jaw,.0042,.0011)
    p.spindle((-.039,d*.401,.017),(.027,d*.401,.017),.0014,wire,12,.00042)
    for x in (-.033,.021):
        p.spindle((x,d*.461,.011),(x,d*.461,.013),.0025,wire,12,.00036)
    p.rail([(-.031,d*.42,.018),(-.035,d*.447,.021),(-.029,d*.463,.029),
           (.021,d*.463,.029),(.031,d*.442,.021),(.028,d*.42,.018)],(.00115,.00115),(0,0,1),wire,n=8,fillet=True)
    p.spindle((-.077,-d*.37,.016),(.049,-d*.31,.016),.0026,dyed,6,.00016)
    p.spindle((.049,-d*.31,.016),(.060,-d*.304,.016),.0026,cedar,6,.00007,end=.00057)
    p.spindle((.060,-d*.304,.016),(.063,-d*.302,.016),.00057,graphite,8,0,end=.00016)
    q=p.make('G6_desk_cut07_field_pad',(*xy,TOP),(0,0,yaw));q['narrative']='Clip holds current timing take beside playback control'
    ink=image_mat('G6 | original CUT07 timing workprint',D/'timing-note.png',rough=.79)
    c,s=math.cos(yaw),math.sin(yaw)
    def loc(x,y,z):return (xy[0]+c*x-s*y,xy[1]+s*x+c*y,z)
    plane('G6_desk_timing_workprint',loc(.006,.004,TOP+.01145),w-.025,d-.031,ink,yaw,curl=.0008)

def blotter(variant):
    p=_Part()
    f=D.parent/'g6-desk'
    felt=pbr('G6 | peripheral felt bound wool',f/'wool.png',f/'wool-normal.png',f/'wool-rough.png',normal_strength=.58)
    edge=mat('G6 | peripheral bound charcoal edge','555d58',.77)
    p.mold((0,0,0),[(.493,.194,.015,0),(.499,.200,.018,.0012),(.498,.199,.017,.0028),
                    (.493,.194,.015,.0038)],[edge,edge,felt,felt],5)
    p.make('G6_desk_edit_felt',(.925,1.203,TOP),(0,0,.018))

def build(variant='a'):
    """Call after built legacy props. Mutates only roots matched by replaced()."""
    if variant not in ('a','b'): raise ValueError(variant)
    from props import plane
    for ob in list(bpy.data.objects):
        if replaced(ob.name):
            assert not ob.name.startswith(('HIT_','GFX_')) and not ob.children
            bpy.data.objects.remove(ob,do_unlink=True)
    before=set(bpy.data.objects)
    blotter(variant);keyboard();mouse();field(plane,variant)
    objects=sorted(set(bpy.data.objects)-before,key=lambda o:o.name)
    for o in objects: o['atelier_section']='props'
    return objects
