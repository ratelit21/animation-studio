"""Author-built office, Blender 4.5+. Run in external headless Blender (CPU, 4 threads).
Coordinates are shared with Three via src/manga-layout.json. No Classroom geometry.
Outputs: office-shell.glb, office-preview.blend, office-manifest.json, renders/*.png.
"""
import argparse, json, math, sys, struct, shutil
from pathlib import Path
import bpy
from mathutils import Vector, Matrix

ROOT=Path(__file__).resolve().parents[2]
LAYOUT=json.loads((ROOT/'src/manga-layout.json').read_text())
M={}; ARCH=[]; MADE=[]; PROP_MANIFEST={}

def xyz(p):return (p[0],-p[2],p[1])
def material(name,color,rough=.7,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
    return m

def texture(m,path,socket,data=False):
    nodes=m.node_tree.nodes;bs=nodes.get('Principled BSDF');t=nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(path),check_existing=True)
    if data:t.image.colorspace_settings.name='Non-Color'
    if socket=='Normal':
        n=nodes.new('ShaderNodeNormalMap');n.inputs['Strength'].default_value=.45
        m.node_tree.links.new(t.outputs['Color'],n.inputs['Color']);m.node_tree.links.new(n.outputs['Normal'],bs.inputs['Normal'])
    else:m.node_tree.links.new(t.outputs['Color'],bs.inputs[socket])

def materials():
    M.update(oak=material('Oak / linear grain',(.5,.32,.16),.55),floor=material('Cast concrete / micro pores',(.6,.61,.58),.87),wall=material('Warm mineral plaster',(.63,.65,.6),.94),black=material('Graphite powdercoat',(.025,.034,.04),.4,.4),metal=material('Brushed aluminium',(.23,.27,.3),.32,.82),cloth=material('Graphite woven seat',(.065,.08,.085),.95),paper=material('Uncoated stock',(.76,.73,.65),.98),leaf=material('Living foliage',(.06,.16,.085),.65),pot=material('Stoneware planter',(.42,.39,.33),.92))
    pbr=ROOT/'public/assets/manga-office/pbr'
    config=json.loads((ROOT/'public/assets/manga-office/office-manifest.json').read_text()).get('materials',{})
    M['oak']['grain_vertical']=bool(config.get('oak',{}).get('color'))
    for key,prefix,channels in [('floor','concrete',[('color','Base Color',False),('roughness','Roughness',True),('normal','Normal',True)]),('oak','oak',[('color','Base Color',False),('roughness','Roughness',True)])]:
        family='concrete' if key=='floor' else key
        for suffix,socket,data in channels:
            file=ROOT/'public/assets/manga-office'/config.get(family,{}).get(suffix,f'pbr/{prefix}-{suffix}.png')
            texture(M[key],file,socket,data)
        if key=='oak' and config.get('oak',{}).get('normal'):texture(M[key],ROOT/'public/assets/manga-office'/config['oak']['normal'],'Normal',True)
    # Separate physical microstructure for plaster and upholstery, not one shared grain.
    for key,scale,strength in [('wall',170,.08),('cloth',420,.19)]:
        m=M[key];n=m.node_tree.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=scale
        bump=m.node_tree.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=strength;bump.inputs['Distance'].default_value=.004
        m.node_tree.links.new(n.outputs['Fac'],bump.inputs['Height']);m.node_tree.links.new(bump.outputs['Normal'],m.node_tree.nodes.get('Principled BSDF').inputs['Normal'])

def metric_uv(obj,grain=False):
    mesh=obj.data
    uv=mesh.uv_layers.active or mesh.uv_layers.new(name='MetricUV')
    for poly in mesh.polygons:
        axis=max(range(3),key=lambda i:abs(poly.normal[i]))
        # Oak fibres run along local X. UV scale is in metres, not generated cube islands.
        axes=(0,1) if axis==2 else ((0,2) if axis==1 else (1,2))
        for li in poly.loop_indices:
            co=mesh.vertices[mesh.loops[li].vertex_index].co
            if grain and M['oak'].get('grain_vertical'):uv.data[li].uv=(co[axes[1]]/.65,co[axes[0]]/1.8)
            else:uv.data[li].uv=(co[axes[0]]/(1.8 if grain else 2),co[axes[1]]/(.65 if grain else 2))

def box(name,size,pos,mat='oak',bevel=.012,arch=False):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz(pos));o=bpy.context.object;o.name=name;o.dimensions=(size[0],size[2],size[1])
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(M[mat] if isinstance(mat,str) else mat);metric_uv(o,mat=='oak')
    if bevel:
        mod=o.modifiers.new('Physical edge radii','BEVEL');mod.width=min(bevel,min(size)*.22);mod.segments=3
        mod=o.modifiers.new('Weighted corner normals','WEIGHTED_NORMAL');mod.keep_sharp=True
    MADE.append(o)
    if arch:ARCH.append(o)
    return o

def cylinder(name,r1,r2,h,pos,mat='black'):
    bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=r2,radius2=r1,depth=h,location=xyz(pos));o=bpy.context.object;o.name=name;o.data.materials.append(M[mat]);MADE.append(o)
    for p in o.data.polygons:p.use_smooth=True
    return o

def beam(name,a,b,r=.012,mat='metal'):
    av,bv=Vector(xyz(a)),Vector(xyz(b));mid=(av+bv)/2
    o=cylinder(name,r,r,(bv-av).length,(mid.x,mid.z,-mid.y),mat);o.rotation_euler=(bv-av).to_track_quat('Z','Y').to_euler();return o

def build_floor_shell():
    box('Floor / continuous cast concrete',[9.5,.16,8],[0,-.08,0],'floor',arch=True)
    box('Left mineral wall',[.18,3.35,8],[-4.75,1.675,0],'wall',arch=True)
    box('Ceiling',[9.5,.12,8],[0,3.41,0],'wall',arch=True)
    for name,size,pos in [('Back base',[9.5,.42,.22],[0,.21,-4]),('Right base',[.22,.42,8],[4.75,.21,0]),('Back lintel',[9.5,.19,.3],[0,3.255,-4]),('Right lintel',[.3,.19,8],[4.75,3.255,0])]:box(name,size,pos,'wall',arch=True)
    box('Back oak sill',[9.5,.055,.34],[0,.45,-3.93],arch=True);box('Right oak sill',[.34,.055,8],[4.68,.45,0],arch=True)
    for x in [-4.6,-3.05,-1.5,.05,1.6,3.15,4.7]:box('Back mullion',[.045,2.77,.075],[x,1.87,-3.97],'black',.004,True)
    for z in [-3.96,-2.4,-.8,.8,2.4,3.95]:box('Right mullion',[.075,2.77,.045],[4.71,1.87,z],'black',.004,True)
    for y in [.5,2.77,3.2]:
        box('Back transom',[9.4,.035,.075],[0,y,-3.97],'black',.004,True);box('Right transom',[.075,.035,8],[4.71,y,0],'black',.004,True)
    box('Left skirting',[.045,.095,8],[-4.62,.06,0],arch=True)
    for x in [-4.12,-2.55]:box('Dark entry jamb',[.11,2.7,.19],[x,1.35,3.76],'black',arch=True)
    box('Door head',[1.68,.11,.19],[-3.335,2.7,3.76],'black',arch=True)
    box('Entry return',[2.1,3.35,.2],[-1.45,1.675,4],'wall',arch=True)
    return ARCH

def fallback_prop(name):
    start=len(MADE)
    if name=='chair':
        cylinder('Gas lift',.03,.04,.42,[0,.25,0],'metal')
        for i in range(5):
            a=i*math.tau/5;tip=[math.cos(a)*.34,.08,math.sin(a)*.34]
            beam('Five star base',[0,.12,0],tip,.022);cylinder('Caster',.044,.044,.045,[tip[0],.055,tip[2]])
        box('Woven seat',[.52,.085,.5],[0,.49,0],'cloth',.04)
        back=box('Ergonomic back',[.48,.57,.065],[0,.84,.225],'cloth',.04);back.rotation_euler.x=-.12
        for x in [-.3,.3]:beam('Arm upright',[x,.47,.1],[x,.69,.08],.015,'black');box('Arm pad',[.065,.035,.3],[x,.7,0],'black')
    elif name=='lamp':
        cylinder('Lamp base',.105,.12,.028,[0,.014,0]);beam('Arm A',[0,.025,0],[.1,.38,-.1],.012,'black');beam('Arm B',[.1,.38,-.1],[-.27,.64,.04],.012,'black');cylinder('Lamp shade',.055,.13,.115,[-.27,.6,.04])
    else:
        cylinder('Ceramic planter',.24,.19,.43,[0,.215,0],'pot')
        for i in range(19):
            a=i*2.3999;tip=[math.cos(a)*(.23+i%4*.12),.72+i%7*.18,math.sin(a)*(.23+i%4*.12)]
            beam('Leaf stem',[0,.38,0],tip,.007,'leaf')
            bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,location=xyz(tip));o=bpy.context.object;o.name='Ficus leaf';o.scale=(.12,.026,.29);o.rotation_euler=(.3,0,a);o.data.materials.append(M['leaf']);MADE.append(o)
    return MADE[start:]

def import_slot(name,incoming,out):
    spec=LAYOUT['slots'][name];file=incoming/f'{name}.glb';license_file=incoming/f'{name}.license.json';objects=[]
    if (incoming/f'{name}-blender.glb').exists():file=incoming/f'{name}-blender.glb'
    compressed=False
    if file.exists():
        blob=file.read_bytes();length=struct.unpack_from('<I',blob,12)[0];gltf=json.loads(blob[20:20+length])
        compressed=bool(set(gltf.get('extensionsRequired',[])) & {'EXT_meshopt_compression','KHR_texture_basisu'})
    if compressed and license_file.exists():
        meta=json.loads(license_file.read_text())
        if meta.get('license')!='CC0' or not meta.get('source'):raise ValueError(f'{name}: CC0/source missing')
        shutil.copy2(file,out/f'{name}-source.glb')
        PROP_MANIFEST[name]={'file':f'{name}-source.glb','license':meta['license'],'source':meta['source'],'height':spec['height'],'normalized':False,'renderFallback':True}
        print('BLENDER_PROP_FALLBACK',name,'compressed source kept for Three; provide '+name+'-blender.glb for Cycles',flush=True)
    if file.exists() and license_file.exists() and not compressed:
        meta=json.loads(license_file.read_text())
        if meta.get('license')!='CC0' or not meta.get('source'):raise ValueError(f'{name}: expected CC0 source in {license_file}')
        before=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=str(file));objects=list(set(bpy.data.objects)-before)
        meshes=[o for o in objects if o.type=='MESH']
        if spec.get('node'):
            for o in meshes:
                if o.name!=spec['node']:o.hide_render=True;o.hide_viewport=True
            meshes=[o for o in meshes if o.name==spec['node']]
        coords=[o.matrix_world@Vector(v) for o in meshes for v in o.bound_box]
        if not coords:raise ValueError(f'{name}: no mesh')
        low=Vector([min(v[i] for v in coords) for i in range(3)]);high=Vector([max(v[i] for v in coords) for i in range(3)])
        base=spec.get('baseOffset',0);scale=(spec['height']-base)/max(high.z-low.z,.001);center=Vector(((low.x+high.x)/2,(low.y+high.y)/2,low.z))
        # Bake imported hierarchy into world transforms before normalizing uniformly.
        for o in meshes:
            matrix=o.matrix_world.copy();o.parent=None;o.matrix_world=matrix
            o.location=(o.location-center)*scale+Vector((0,0,base));o.scale*=scale
            o.matrix_world=Matrix.Rotation(spec.get('assetYaw',0),4,'Z')@o.matrix_world
        objects=meshes
        if name=='plant':objects.append(cylinder('Ceramic planter',.24,.19,.43,[0,.215,0],'pot'))
        select(objects);bpy.ops.export_scene.gltf(filepath=str(out/f'{name}.glb'),export_format='GLB',use_selection=True,export_apply=True,export_extras=True)
        PROP_MANIFEST[name]={'file':f'{name}.glb','license':meta['license'],'source':meta['source'],'height':spec['height'],'normalized':True}
    else:objects=fallback_prop(name)
    bpy.ops.object.empty_add(type='PLAIN_AXES',location=xyz(spec['position']));slot=bpy.context.object;slot.name='slot_'+name;slot.rotation_euler.z=spec['yaw']
    slot['world_y_up']=spec['position'];slot['asset_status']='licensed' if name in PROP_MANIFEST and not PROP_MANIFEST[name].get('renderFallback') else 'author fallback'
    for o in objects:o.parent=slot
    print('SLOT',name,slot['asset_status'],spec['position'],flush=True)

def area(name,pos,target,power,size,color):
    data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='DISK';data.size=size;data.color=color
    o=bpy.data.objects.new(name,data);bpy.context.scene.collection.objects.link(o);o.location=xyz(pos);o.rotation_euler=(Vector(xyz(target))-o.location).to_track_quat('-Z','Y').to_euler();return o

def office_scene(incoming,out):
    materials();build_floor_shell()
    box('Shelf recessed back',[.07,2.5,2.65],[-4.49,1.4,-1.65])
    for z in [-3,-.3]:box('Shelf cheek',[.56,2.65,.055],[-4.21,1.35,z])
    for y in [.13,.72,1.36,2.02,2.65]:box('Oak shelf',[.59,.055,2.75],[-4.2,y,-1.65])
    colors=[(.52,.48,.39),(.15,.23,.28),(.44,.19,.12),(.055,.1,.13),(.55,.4,.24),(.2,.26,.18)]
    for g in range(3):
        for i in range(7):
            h=.28+i%3*.035;cover=material(f'Cloth artbook {g}-{i}',colors[(i+g)%6],.9)
            box('Artbook pages',[.31,h-.014,.071],[-4.08,.75+g*.65+h/2,-2.83+i*.115],'paper',.002)
            box('Unique cloth spine',[.018,h,.083],[-3.918,.75+g*.65+h/2,-2.83+i*.115],cover,.002)
    box('Low cabinet',[1.45,.64,.48],[-3.35,.34,-3.34])
    for x in [-3.7,-3.02]:box('Cabinet front',[.66,.52,.025],[x,.36,-3.08]);box('Recessed pull',[.19,.015,.025],[x,.52,-3.055],'black')
    box('Oak workstation chamfer',[2.85,.075,1.15],[1.55,.7925,-1.85],bevel=.014)
    for x in [.28,2.82]:box('Powdercoat frame',[.055,.75,.9],[x,.375,-1.85],'metal')
    box('Pedestal',[.54,.66,.85],[2.43,.34,-1.91])
    for i in range(3):box('Drawer',[.49,.195,.026],[2.43,.15+i*.207,-1.467]);box('Small pull',[.16,.012,.018],[2.43,.21+i*.207,-1.448],'black')
    box('Rear workstation',[1.7,.055,.65],[-1.7,.76,-3.26])
    for x in [-2.4,-1]:box('Rear frame',[.04,.74,.5],[x,.37,-3.26],'metal')
    screen=material('Dark electronic editor',(.025,.047,.06),.29)
    for x,y,z,s in [(.68,.835,-2.12,1),(-1.65,.79,-3.4,.8)]:
        box('Monitor foot',[.35*s,.025*s,.22*s],[x,y,z],'black');box('Monitor arm',[.038*s,.3*s,.04*s],[x,y+.15*s,z-.04*s],'metal')
        box('Monitor housing',[.84*s,.5*s,.035*s],[x,y+.49*s,z-.04*s],'black');box('Display glass',[.79*s,.445*s,.002],[x,y+.49*s,z-.02*s],screen,.001)
    tablet=box('Professional pen display',[.98,.685,.039],LAYOUT['tablet'],'black',.022)
    # Tablet is built in its own local portrait-supporting display frame, not textured with the art in Blender.
    tablet.dimensions=(.98,.039,.685);bpy.context.view_layer.objects.active=tablet;tablet.select_set(True);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);tablet.rotation_euler.x=LAYOUT['tabletTilt']
    display=box('Tablet / blank dark editor',[.86,.573,.002],[0,0,0],screen,.001)
    display.parent=tablet;display.location=xyz([.012,0,.021])
    blank=box('Empty canvas / portrait',[.336,.504,.0005],[0,0,0],'paper',.0001)
    blank.parent=tablet;blank.location=xyz([.012,0,.0225])
    box('Keyboard',[.58,.018,.17],[.68,.845,-1.65],'black')
    for i in range(12):
        for j in range(4):box('Keycap',[.034,.009,.027],[.43+i*.043,.859,-1.71+j*.035],'metal',.002)
    for i in range(3):
        cover=material('Desk folio '+str(i),colors[i],.88)
        box('Desk folio pages',[.32,.026,.43],[.35,.86+i*.033,-1.77],'paper',.002)
        box('Desk folio cover',[.33,.005,.44],[.35,.875+i*.033,-1.77],cover,.001)
    box('Printed timing strip',[.48,.002,.3],[2.42,.84,-1.61],'paper',.001)
    for i in range(3):
        for j in range(2):box('Storyboard panel',[.13,.0008,.105],[2.27+i*.15,.842,-1.69+j*.13],'black',.001)
    cylinder('Pen vessel',.045,.039,.1,[2.75,.89,-1.62],'pot')
    for i in range(5):beam('Nib pen',[2.73+i*.01,.87,-1.62],[2.72+i*.015,1.065+i%2*.025,-1.62],.0035,'black')
    cylinder('Stoneware coffee',.05,.045,.085,[.31,.88,-1.37],'pot')
    for name in LAYOUT['slots']:import_slot(name,incoming,out)
    area('Window softbox',[1,2.3,-4.7],[0,.8,1],650,6,(.65,.8,1))
    area('Corner window fill',[5.3,2.1,0],[0,.8,-1],420,5,(.63,.8,1))
    area('Only warm practical',[2.4,1.37,-2.09],[1.7,.78,-1.45],32,.16,(1,.66,.34))
    # Glazing only in the render; the exported architecture leaves runtime rain/glass separate.
    glass=material('Cold thin glazing',(.42,.61,.75),.18,.15)
    bs=glass.node_tree.nodes.get('Principled BSDF');bs.inputs['Transmission Weight'].default_value=.94;bs.inputs['IOR'].default_value=1.46
    box('Back glass',[9.3,2.7,.009],[0,1.85,-3.995],glass,.001);box('Right glass',[.009,2.7,7.85],[4.735,1.85,0],glass,.001)
    skyline=material('Distant blue city',(.13,.21,.3),1)
    city=incoming/'town-dusk.webp'
    if not city.exists():city=out/'town-dusk.webp'
    if city.exists():
        texture(skyline,city,'Base Color');bs=skyline.node_tree.nodes.get('Principled BSDF');texture(skyline,city,'Emission Color');bs.inputs['Emission Strength'].default_value=.4
        if city.resolve()!=(out/'town-dusk.webp').resolve():shutil.copy2(city,out/'town-dusk.webp')
        PROP_MANIFEST['city']=json.loads((ROOT/'public/assets/manga-office/office-manifest.json').read_text()).get('city') or {'file':'town-dusk.webp','source':'user supplied exterior only'}
    far=box('Far city behind glazing',[32,13,.04],[0,3,-18],skyline,0)
    # Full-frame UV for the sole exterior plate.
    uv=far.data.uv_layers.active
    for poly in far.data.polygons:
        for li in poly.loop_indices:
            co=far.data.vertices[far.data.loops[li].vertex_index].co;uv.data[li].uv=(co.x/32+.5,co.z/13+.5)
    for i in range(9):box('Near tower',[1.1,3+i*7%5,1.4],[-5+i*1.65,(3+i*7%5)/2-1,-9-i%3*1.3],skyline,.01)
    return bpy.context.scene

def select(objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:o.select_set(True)
    if objects:bpy.context.view_layer.objects.active=objects[0]

def camera(name,eye,target,lens=34):
    data=bpy.data.cameras.new(name);o=bpy.data.objects.new(name,data);bpy.context.scene.collection.objects.link(o);o.location=xyz(eye);o.rotation_euler=(Vector(xyz(target))-o.location).to_track_quat('-Z','Y').to_euler();data.lens=lens;data.clip_end=80;return o

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--out',type=Path,default=ROOT/'public/assets/manga-office');parser.add_argument('--incoming',type=Path,default=Path('/tmp/atelier-manga-office/incoming'));parser.add_argument('--render',action='store_true');parser.add_argument('--samples',type=int,default=48)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    args.out.mkdir(parents=True,exist_ok=True)
    # A new empty scene leaves existing .blend data untouched and never imports any room template.
    fresh=bpy.data.scenes.new('Manga Office / authored');bpy.context.window.scene=fresh
    scene=office_scene(args.incoming,args.out);scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=args.samples;scene.cycles.use_denoising=True
    scene.render.threads_mode='FIXED';scene.render.threads=4
    scene.world=bpy.data.worlds.new('Cool dusk ambient');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.24,.34,.45,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.35
    scene.view_settings.view_transform='AgX';scene.view_settings.exposure=.5
    scene.render.image_settings.file_format='PNG';scene.render.resolution_percentage=100
    cameras=[('entry',LAYOUT['entry'],LAYOUT['entryTarget'],34),('middle',[-1.4,1.65,1.8],[1,1.1,-1.8],34),('desk',LAYOUT['deskEye'],[1.55,1,-1.7],32)]
    built=[(name,camera(name,eye,target,lens)) for name,eye,target,lens in cameras];scene.camera=built[0][1]
    select(ARCH)
    bpy.ops.export_scene.gltf(filepath=str(args.out/'office-shell.glb'),export_format='GLB',use_selection=True,export_apply=True,export_extras=True)
    manifest={'schema':1,'coordinateSystem':'metres, Y-up, feet/base at origin','shell':{'file':'office-shell.glb','license':'original','source':'scripts/manga-office/office_scene.py'},'city':None,'chair':None,'lamp':None,'plant':None,**PROP_MANIFEST}
    manifest['materials']=json.loads((ROOT/'public/assets/manga-office/office-manifest.json').read_text()).get('materials',{})
    for family in manifest['materials'].values():
        for channel in ['color','roughness','normal']:
            if channel in family:
                src=ROOT/'public/assets/manga-office'/family[channel];dst=args.out/family[channel];dst.parent.mkdir(parents=True,exist_ok=True)
                if src.resolve()!=dst.resolve():shutil.copy2(src,dst)
    (args.out/'office-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    # Do not publish the working blend as a runtime dependency.
    blend=Path('/tmp/atelier-manga-office/build/office-preview.blend');blend.parent.mkdir(parents=True,exist_ok=True);bpy.ops.wm.save_as_mainfile(filepath=str(blend))
    if args.render:
        renders=Path('/tmp/atelier-manga-office/renders');renders.mkdir(parents=True,exist_ok=True)
        for name,cam in built:
            scene.camera=cam;scene.render.resolution_x=1440;scene.render.resolution_y=900;scene.render.filepath=str(renders/f'{name}-1440.png');bpy.ops.render.render(write_still=True)
        scene.camera=built[0][1];scene.camera.data.lens=18;scene.render.resolution_x=390;scene.render.resolution_y=844;scene.render.filepath=str(renders/'entry-390.png');bpy.ops.render.render(write_still=True)
    print('OFFICE_READY',json.dumps({'shell':str(args.out/'office-shell.glb'),'manifest':str(args.out/'office-manifest.json'),'blend':str(blend)}),flush=True)
if __name__=='__main__':main()
