"""Atelier production primitives. Right-handed Blender meters: X right, Y forward, Z up.
All names are stable in GLB; author color values are sRGB, not linear constants."""
import bpy, math, random
from mathutils import Vector
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
def rgb(h):
    if not isinstance(h,str): return tuple(h[:3])
    h=h.lstrip("#")
    q=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in q)
def mat(name,color,rough=.52,metal=0.,emission=0.):
    m=bpy.data.materials.get(name)
    if m: return m
    m=bpy.data.materials.new(name);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF'); v=(*rgb(color),1.)
    p.inputs['Base Color'].default_value=v
    p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    if emission:
        p.inputs['Emission Color'].default_value=v
        p.inputs['Emission Strength'].default_value=emission
    m.diffuse_color=v
    return m
def surface(ob,m):
    if m is not None: ob.data.materials.append(m)
    return ob
def geo_mesh(name,verts,faces,m=None,uvs=None):
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    ob=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(ob)
    if uvs:
        uv=mesh.uv_layers.new(name="UVMap")
        for p in mesh.polygons:
            for j,li in enumerate(p.loop_indices): uv.data[li].uv=uvs[p.index][j]
    return surface(ob,m)
def bevelled(ob,width,segments=3):
    if width>0:
        mod=ob.modifiers.new('Machined edges','BEVEL');mod.width=width;mod.segments=segments;mod.limit_method='ANGLE'
        mod.harden_normals=True
        n=ob.modifiers.new('Face normals','WEIGHTED_NORMAL');n.keep_sharp=True
    return ob
def cube(name,loc,size,m,bevel=0,rot=(0,0,0)):
    # direct mesh instead of operator; UV0 at real scale (1 unit = 1m), seams per face
    x,y,z=[s*.5 for s in size]
    v=[(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
    faces=[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    dims=[(2*x,2*y),(2*x,2*y),(2*x,2*z),(2*y,2*z),(2*x,2*z),(2*y,2*z)]
    uv=[[(0,0),(w,0),(w,h),(0,h)] for w,h in dims]
    ob=geo_mesh(name,v,faces,m,uv);ob.location=loc;ob.rotation_euler=rot
    return bevelled(ob,bevel)
def cylinder(name,a,b,r,m,verts=24,bevel=0,r2=None):
    a=Vector(a);b=Vector(b);d=b-a
    bpy.ops.mesh.primitive_cone_add(vertices=verts,radius1=r,radius2=r if r2 is None else r2,depth=d.length,location=(a+b)*.5)
    ob=bpy.context.object;ob.name=name;ob.rotation_euler=d.to_track_quat('Z','Y').to_euler()
    for f in ob.data.polygons: f.use_smooth=len(f.vertices)==4
    return bevelled(surface(ob,m),bevel)
def tube(name,points,r,m,closed=False,res=2):
    cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.resolution_u=9;cu.bevel_depth=r;cu.bevel_resolution=res;cu.resolution_u=8
    s=cu.splines.new('BEZIER');s.bezier_points.add(len(points)-1)
    for bp,co in zip(s.bezier_points,points):
        bp.co=co;bp.handle_left_type='AUTO';bp.handle_right_type='AUTO'
    s.use_cyclic_u=closed;cu.materials.append(m)
    ob=bpy.data.objects.new(name,cu);bpy.context.collection.objects.link(ob);return ob
def orient(ob,target,axis='-Z',up='Y'):
    ob.rotation_euler=(Vector(target)-ob.location).to_track_quat(axis,up).to_euler();return ob
def marker(name,loc,rot=(0,0,0),**extras):
    ob=bpy.data.objects.new(name,None);ob.location=loc;ob.rotation_euler=rot;bpy.context.collection.objects.link(ob)
    for k,v in extras.items(): ob[k]=v
    return ob
def pbr(name,base,normal=None,rough=None,scale=1.,normal_strength=.55):
    m=mat(name,'b9b1a3');nt=m.node_tree;p=nt.nodes.get('Principled BSDF')
    uv=nt.nodes.new('ShaderNodeTexCoord');mapping=nt.nodes.new('ShaderNodeMapping');nt.links.new(uv.outputs['UV'],mapping.inputs['Vector']);mapping.inputs['Scale'].default_value=(scale,scale,scale)
    def img(path,noncolor=False):
        n=nt.nodes.new('ShaderNodeTexImage');n.image=bpy.data.images.load(str(path),check_existing=True);n.image.colorspace_settings.name='Non-Color' if noncolor else 'sRGB';nt.links.new(mapping.outputs[0],n.inputs[0]);return n
    nt.links.new(img(base).outputs['Color'],p.inputs['Base Color'])
    if rough: nt.links.new(img(rough,True).outputs['Color'],p.inputs['Roughness'])
    if normal:
        n=nt.nodes.new('ShaderNodeNormalMap');n.inputs['Strength'].default_value=normal_strength;nt.links.new(img(normal,True).outputs['Color'],n.inputs['Color']);nt.links.new(n.outputs['Normal'],p.inputs['Normal'])
    return m
def image_mat(name,path,emission=0.,rough=.62):
    m=mat(name,'ffffff',rough=rough);nt=m.node_tree;p=nt.nodes.get('Principled BSDF')
    n=nt.nodes.new('ShaderNodeTexImage');n.image=bpy.data.images.load(str(path),check_existing=True)
    nt.links.new(n.outputs['Color'],p.inputs['Base Color'])
    if emission: nt.links.new(n.outputs['Color'],p.inputs['Emission Color']);p.inputs['Emission Strength'].default_value=emission
    return m
