"""G5 desk dressing: same animator's Cut 07 at the monitor, on paper and in the peripherals.
Owns only props/new monitor aperture. Workplace stage and authored pen-display stay intact.
"""
from pathlib import Path
import math
import bpy
import numpy as np
from mathutils import Vector
from atelier_common import mat,geo_mesh,image_mat,cube,cylinder
from furniture import _Part

D=Path(__file__).parent/'assets'/'desk-story'
TOP=.775

def active_monitor():
    ob=bpy.data.objects.get('MONITOR_thin_standby_LCD')
    if not ob: return None
    bpy.context.view_layer.update()
    w,h=.508,.294
    W=ob.matrix_world.copy()
    p=Vector((0,.002,-.00165))
    corners=[W@(p+Vector((w*x,h*y,0))) for x,y in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]]
    m=mat('PROP | calibrated Cut 07 workstation LCD','10171a',.51)
    ns=m.node_tree; p=ns.nodes.get('Principled BSDF')
    p.inputs['IOR'].default_value=1.46;p.inputs['Specular IOR Level'].default_value=.06
    sig=ns.nodes.new('ShaderNodeTexImage');sig.image=bpy.data.images.load(str(D/'evening-draft-edit.png'),check_existing=True)
    sig.label='Original Cut 07 • monitor review, not a second drawing screen'
    ns.links.new(sig.outputs['Color'],p.inputs['Emission Color']);p.inputs['Emission Strength'].default_value=.70
    q=geo_mesh('PROP_monitor_workprint_panel',corners,[(0,1,2,3)],m,[[(0,0),(1,0),(1,1),(0,1)]])
    q['narrative']='Cut 07 / Evening Draft; timing + animation workspace'
    q['browser_role']='quiet work reference, secondary to pen display'
    return q

def keyset(center=(.815,1.182), yaw=-.025):
    bx,by=center
    p=_Part()
    coal=mat('PROP | charcoal anodized keypad frame','404746',.43,.56)
    zinc=mat('PROP | recessed warm metal keyplate','6b665e',.50,.50)
    graphite=mat('PROP | tactile graphite polymer','494c47',.55)
    indigo=mat('PROP | matte blue-grey keys','5a676a',.66)
    cream=mat('PROP | aged neutral keyboard legends','a7a08a',.62)
    warm=mat('PROP | worn amber playback key','a26740',.64)
    dark=mat('PROP | soft peripheral rubber','303332',.76)
    white=mat('PROP | warm status LED','c7a972',.43,.0,.20)
    p.box((0,0,.005),(.391,.128,.010),dark,.006,.0019)
    p.box((0,0,.012),(.393,.129,.012),coal,.008,.0018)
    p.box((0,.002,.018),(.379,.116,.0026),zinc,.004,.00045)
    for row,y in enumerate((.042,.022,.002,-.018,-.042)):
        # low-profile compact work keyboard; physically wider modifiers and spacebar
        widths=([1]*14 if row<2 else [1.35]+[1]*11+[1.65] if row<4 else [1,1,1,5,1,1,1,1,1])
        x=-.177
        for i,k in enumerate(widths):
            w=.0245*k
            c=(x+w*.5,y,.023+(4-row)*.00019)
            m=warm if row==4 and i==5 else indigo if i>=11 or row==4 and i!=3 else graphite
            p.box(c,(w-.0035,.017,.0078),m,.0028,.00065,steps=1)
            if i%2==row%2 or row==4:
                p.box((c[0]+.0007,y+.0004,c[2]+.00405),(.0038 if k<4 else .030,.0008,.00019),cream,.0003,.00008,steps=1)
            x+=w
    p.box((.173,.059,.0197),(.010,.0019,.00045),white,.00075,.0001,steps=1)
    # A few specular polish lines where the right hand rests, not repeated across every key.
    polish=mat('PROP | wrist-polished anodised edge','5c5b52',.41,.63)
    for x,w,y in [(.102,.022,-.061),(.135,.011,-.0604),(.046,.018,-.0618)]:
        p.box((x,y,.01796),(w,.00020,.00009),polish,.00009,.000026,steps=1)

    ob=p.make('PROP_low_profile_edit_keyboard',(bx,by,TOP),(0,0,yaw))
    ob['narrative']='Small right-side physical keyboard, amber playback key; unobstructed space before tablet'

def mouse(center=(1.157,1.217),yaw=-.21):
    p=_Part()
    body=mat('PROP | grey sculpted navigation mouse','4c5452',.46,.13)
    button=mat('PROP | smoked graphite click shells','575b58',.57)
    rubber=mat('PROP | mouse contact patch and wheel','292e2d',.73)
    copper=mat('PROP | wheel worn stipple highlights','5e5c4d',.62)
    p.mold((0,0,0),[(.059,.104,.021,.001),(.066,.113,.025,.004),(.066,.112,.025,.013),
                    (.057,.104,.022,.026),(.044,.075,.016,.034),(.023,.026,.008,.037)], [rubber,body,body,button,button,button],4)
    for x in (-.016,.016):
        p.box((x,.036,.027),(.023,.047,.0054),button,.008,.0016)
    p.spindle((-.006,.034,.030),(.006,.034,.030),.011,rubber,20,.0012)
    for i in range(8):
        a=i*math.pi/4
        p.spindle((-.004,.034+.0107*math.sin(a),.030+.0107*math.cos(a)),
                  (.004,.034+.0107*math.sin(a),.030+.0107*math.cos(a)),.00055,copper,6)
    ob=p.make('PROP_sculpted_production_mouse',(*center,TOP),(0,0,yaw))
    ob['narrative']='One navigation mouse, adjacent to physical compact edit keyboard'

def print_hardware(plane):
    ink=image_mat('PROP | original practical exposure notes',D/'timing-note.png',rough=.79)
    plane('PROP_timing_note_fold_01',(-.732,1.170,.7785),.170,.107,ink,.105,curl=.005)
    tape=mat('PROP | faded low tack cloth tape','ab9366',.81)
    paper=mat('PROP | oxidised stock on unfinished tape end','c3aa82',.77)
    cube('PROP_note_tape_end',(-.791,1.219,.7800),(.025,.013,.0007),tape,.00032,rot=(0,0,.271))
    cube('PROP_note_tape_fold',(-.800,1.217,.7810),(.008,.012,.0012),paper,.00035,rot=(0,0,.234))
    metal=mat('PROP | metal registration pegs satin','827970',.39,.72)
    black=mat('PROP | cold steel photo clips','454d4a',.44,.50)
    b=_Part()
    b.box((0,0,.0036),(.228,.016,.0065),metal,.0016,.00055)
    for x in (-.087,0,.087):
        b.box((x,0,.0095),(.008,.010,.009),metal,.0022,.00072)
    for x in (-.097,.097):
        b.spindle((x,-.004,.006),(x,-.004,.0072),.0015,black,8)
    q=b.make('PROP_bench_registration_bar',(-.738,.999,TOP),(0,0,-.16))
    q['narrative']='Physical three-peg strip beside macro exposure proof'

def near_edge_proof(plane):
    # A small off-axis proof, held by a silver wire clip. Deliberately clear of both school sheets.
    ink=image_mat('PROP | Cut 07 pencilled registration test',D/'registration-slip.png',rough=.79)
    backing=mat('PROP | blotter offcut between proof slips','9c8b73',.82)
    wire=mat('PROP | dull nickel clip polished at bends','978c7a',.43,.66)
    plane('PROP_registration_slip_back',(.455,.851,.7776),.195,.132,backing,-.295,curl=.0068)
    plane('PROP_registration_slip_front',(.445,.857,.7806),.193,.118,ink,-.36,curl=.008)
    # Continuous open wire, not a row of cylinder primitives; so the overlapping corner is visibly held.
    p=_Part()
    cx,cy=.404,.896
    q=[(cx+.011,cy+.013,.784),(cx+.021,cy+.013,.7848),(cx+.023,cy+.021,.7858),
       (cx+.016,cy+.027,.7870),(cx-.006,cy+.018,.7872),(cx-.012,cy+.014,.7863),
       (cx-.013,cy+.007,.7848),(cx-.006,cy+.003,.7840),(cx+.012,cy+.011,.7846)]
    p.rail(q,(.00061,.00061),(0,0,1),wire,n=8,fillet=True)
    p.make('PROP_registration_slip_single_clip')
    ob=bpy.data.objects['PROP_registration_slip_front']
    ob['narrative']='A proof with three different window registrations and the animator’s pencil correction'

def pencil_rest():
    p=_Part()
    body=mat('PROP | felted oak ink nib rest','97794f',.68)
    old=mat('PROP | burnished pencil wood','9d7151',.58)
    metal=mat('PROP | brushed ferrule over drawing pencil','757877',.42,.65)
    felt=mat('PROP | stained grey contact felt','645d52',.83)
    graphite=mat('PROP | sharpened graphite','342d29',.55)
    dark=mat('PROP | red-black wax lacquer','783d32',.53)
    p.box((0,0,.005),(.115,.049,.010),body,.003,.0014)
    p.box((0,0,.0112),(.102,.039,.0046),felt,.0028,.0006)
    for i in range(2):
        y=-.006+i*.017;xx=.004*i
        p.spindle((-.059+xx,y,.018),(.063+xx,y+.007,.018),.0032,dark if i==0 else old,6,.00018)
        p.spindle((-.071+xx,y-.001,.018),(-.059+xx,y,.018),.00065,old,6,0,end=.0032)
        p.spindle((-.074+xx,y-.0012,.018),(-.071+xx,y-.001,.018),.00025,graphite,8,0,end=.00065)
        p.spindle((.054+xx,y+.006,.018),(.062+xx,y+.007,.018),.00325,metal,12)
    p.make('PROP_ink_tone_contact_station',(-.858,1.310,TOP),(0,0,-.18))

def build(plane):
    active_monitor()
    keyset()
    mouse()
    print_hardware(plane)
    near_edge_proof(plane)
    pencil_rest()
