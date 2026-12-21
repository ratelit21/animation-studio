"""Re-bake one measured UV1 receiver and splice only its owned chart pixels.

Blender pass:
  Blender -b MASTER --python-exit-code 1 --python studio/director/refine_receiver.py -- bake --plan PLAN --bundle RAW --output FRESH_DIR --receiver AR_window_lintel --expected-master-sha HASH
Python (cv2 numpy scipy pillow):
  python studio/director/refine_receiver.py splice --bundle FINAL --chart-index RENDERED/shell-charts.npz --raw-bake FRESH_DIR --output FRESH_FILE.exr --receiver AR_window_lintel
Use a new local directory and bundle made from the same immutable master. Do not copy a previous scene's atlas.
"""
from pathlib import Path
import argparse,sys,json,hashlib
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
def sha(f):
    with f.open('rb') as b:return hashlib.file_digest(b,'sha256').hexdigest()
def cli(argv):
    all=argparse.ArgumentParser(description=__doc__)
    subs=all.add_subparsers(dest='stage',required=True)
    b=subs.add_parser('bake');c=subs.add_parser('splice')
    for p in (b,c):
        p.add_argument('--bundle',required=True,type=Path);p.add_argument('--output',required=True,type=Path);p.add_argument('--receiver',required=True)
        p.add_argument('--atlas',default='shell')
    b.add_argument('--plan',required=True,type=Path);b.add_argument('--expected-master-sha',required=True);b.add_argument('--samples',default=512,type=int);b.add_argument('--preserve-receiver-normal',action='store_true')
    c.add_argument('--chart-index',required=True,type=Path);c.add_argument('--raw-bake',required=True,type=Path);c.add_argument('--sigma',default=1.15,type=float)
    return all.parse_args(argv)
def defn(args):
    m=json.loads((args.bundle/'lightmap-manifest.json').read_text())
    atlas=next(a for a in m['atlases'] if a['id']==args.atlas)
    assert args.receiver in atlas['objects']
    return m,atlas
def bake(args):
    import bpy
    from prepare_export import prepare_director_export
    from light_transfer import bake_director_lightmaps
    m,atlas=defn(args)
    path=Path(bpy.data.filepath).resolve()
    assert sha(path)==args.expected_master_sha
    proof=json.loads((args.bundle/'export-preparation.json').read_text())
    assert proof['inputSha256']==args.expected_master_sha
    assert not args.output.exists(),args.output
    plan=json.loads(args.plan.read_text())
    regenerated,_=prepare_director_export(plan['atlases'],**plan.get('prepare',{}))
    assert regenerated['glbSelection']==proof['glbSelection']
    obj=bpy.data.objects[args.receiver]
    mesh_uv=obj.data.uv_layers['Lightmap']
    raw=[(round(float(v.uv.x),8),round(float(1-v.uv.y),8)) for v in mesh_uv.data]
    layout_digest=hashlib.sha256(json.dumps(sorted(set(raw))).encode()).hexdigest()
    solo=bpy.data.collections.new('UV1_single_receiver')
    bpy.context.scene.collection.children.link(solo);solo.objects.link(obj)
    s=bpy.context.scene
    s.cycles.use_adaptive_sampling=False;s.cycles.use_denoising=False;s.render.threads_mode='FIXED';s.render.threads=3
    if not args.preserve_receiver_normal:
        for slot in obj.material_slots:
            mat=slot.material.copy();slot.link='OBJECT';slot.material=mat
            for node in mat.node_tree.nodes:
                if node.type in ('BSDF_PRINCIPLED','BSDF_DIFFUSE'):
                    for li in tuple(node.inputs['Normal'].links):mat.node_tree.links.remove(li)
    bake_director_lightmaps(args.output,[{'id':args.atlas,'size':atlas['size'],'collections':[solo.name]}],samples=args.samples,margin=m['bakeMargin'])
    result={'master':sha(path),'glb':sha(args.bundle/'studio.glb'),'receiver':args.receiver,'atlas':args.atlas,'uv_vertices':sorted(set(raw)),'layout_digest':layout_digest,'samples':args.samples,'neutral_receiver_normal':not args.preserve_receiver_normal}
    (args.output/'uv_witness.json').write_text(json.dumps(result,indent=2))
def splice(args):
    import numpy as np
    from scipy import ndimage as d
    import refine_lightmaps as f
    m,atlas=defn(args)
    assert not args.output.exists(),args.output
    n=atlas['size']
    wit=json.loads((args.raw_bake/'uv_witness.json').read_text())
    assert wit['receiver']==args.receiver and wit['atlas']==args.atlas and wit['glb']==sha(args.bundle/'studio.glb')
    G,buf=f.glb_info(args.bundle/'studio.glb')
    nodes={v.get('name'):v for v in G['nodes']}
    def tris(name):return np.concatenate([v for v,_ in f.primitives(G,buf,nodes[name])])
    own=f.mask_of(tris(args.receiver),n)
    truth=np.array(wit['uv_vertices'],dtype=np.float64)
    actual=np.unique(tris(args.receiver).reshape(-1,2),axis=0)
    # Match exact geometrical UV vertices with Blender's float32 V conversion.
    from scipy.spatial import cKDTree
    assert cKDTree(truth).query(actual)[0].max()<1e-6 and cKDTree(actual).query(truth)[0].max()<1e-6
    frame=np.load(args.chart_index);labels,owner=frame['labels'],frame['owner']
    other=np.zeros_like(own)
    for name in set(atlas['objects'])-{args.receiver}:other|=f.mask_of(tris(name),n)
    assert np.array_equal((labels>0),own|other),'chart index does not match the provided GLB'
    labels_in=np.setdiff1d(np.unique(labels[own]),[0])
    assert not np.any(np.isin(labels,labels_in)&other),'a receiver chart touches other objects'
    area=np.isin(owner,labels_in)
    cur=f.rgb_exr(args.bundle/atlas['file'])
    raw=f.rgb_exr(args.raw_bake/atlas['file'])
    out=cur.copy()
    owner_regions=d.find_objects(owner)
    for i in labels_in:
        region=owner_regions[i-1]
        if region is None:continue
        core=labels[region]==i
        nearest=d.distance_transform_edt(~core,return_distances=False,return_indices=True)
        layer=raw[region][nearest[0],nearest[1]]
        refined=d.gaussian_filter(layer,sigma=(args.sigma,args.sigma,0),mode='nearest')
        who=owner[region]==i
        out[region][who]=refined[who]
    f.write_exr(args.output,out)
    result=f.rgb_exr(args.output)
    assert np.array_equal(result[~area],cur[~area]),'non-receiver pixels changed'
    axis=2 if args.atlas=='shell' else 1
    uv,ps=zip(*f.primitives(G,buf,nodes[args.receiver]));uv=np.concatenate(uv);ps=np.concatenate(ps)
    face=np.all(np.abs(ps[:,:,axis]-ps[:,:,axis].max())<.0010,axis=1)
    roi=d.binary_erosion(f.largest(f.mask_of(uv[face],n)),iterations=5)
    stats=dict(old=f.norm_details(cur,roi),new=f.norm_details(result,roi),ownedPixels=int(area.sum()),changedOutside=0,glb=wit['glb'])
    args.output.with_suffix('.metrics.json').write_text(json.dumps(stats,indent=2))
    print(json.dumps(stats,indent=2))
if __name__=='__main__':
    args=cli(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:])
    {'bake':bake,'splice':splice}[args.stage](args)
