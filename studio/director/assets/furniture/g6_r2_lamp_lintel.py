"""Isolated G6 R1->R2 lamp optical shell and target chart study; keep exact light rig."""
import json,sys,struct,hashlib
from pathlib import Path
import numpy as np
from scipy import ndimage as d
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]))
import refine_lightmaps as F

def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()

def lamp(source,target):
    raw=source.read_bytes()
    sig,ver,n,jlen,jtype=struct.unpack_from('<5I',raw)
    assert (sig,ver,n,jtype)==(0x46546c67,2,len(raw),0x4e4f534a)
    orig=json.loads(raw[20:20+jlen]); g=json.loads(raw[20:20+jlen])
    fields={'LAMP_anodized_panel':[.705,1.0,.48], 'LAMP_full_length_opal':[.675,1.0,.235]}
    for name,value in fields.items():
        node,=[n for n in g['nodes'] if n['name']==name]
        assert node.get('scale') in (None,[1,1,1])
        node['scale']=value
    # The anodized cap is retained, but its downward chromatic insert was highlighted by
    # a crossing analytic area plane. Use matte black opto-mechanical baffle underneath.
    panel,=[v for v in g['nodes'] if v['name']=='LAMP_anodized_panel']
    holder=g['meshes'][panel['mesh']]
    capture,=[v for v in holder['primitives'] if 'powder coat' in g['materials'][v['material']]['name']]
    coating={'name':'G6 R2 · carbon-coated optical baffle','doubleSided':True,
             'extensions':{'KHR_materials_specular':{'specularFactor':0}},
             'pbrMetallicRoughness':{'baseColorFactor':[.024,.025,.026,1],'roughnessFactor':.91,'metallicFactor':0}}
    capture['material']=len(g['materials']);g['materials'].append(coating)
    flange,=[v for v in holder['primitives'] if 'Phosphate gunmetal' in g['materials'][v['material']]['name']]
    satin={'name':'G6 R2 · satin head collar','doubleSided':True,
           'extensions':{'KHR_materials_specular':{'specularFactor':.025}},
           'pbrMetallicRoughness':{'baseColorFactor':[.060,.064,.067,1],'roughnessFactor':.79,'metallicFactor':0}}
    flange['material']=len(g['materials']);g['materials'].append(satin)
    assert orig['materials']==g['materials'][:-2]
    assert all(orig[k]==g[k] for k in g if k not in ('nodes','meshes','materials'))
    assert all(old==new for i,(old,new) in enumerate(zip(orig['meshes'],g['meshes'])) if i!=panel['mesh'])
    assert all(old==new for old,new in zip(orig['nodes'],g['nodes']) if old['name'] not in fields)
    js=json.dumps(g,separators=(',',':'),ensure_ascii=False).encode()
    js=js.ljust(len(js)+(-len(js))%4,b' ')
    tail=raw[20+jlen:]
    target.write_bytes(struct.pack('<5I',sig,ver,20+len(js)+len(tail),len(js),jtype)+js+tail)

def lintel(bundle,index_path,target):
    m=json.loads((bundle/'lightmap-manifest.json').read_text())
    atlas=next(a for a in m['atlases'] if a['id']=='shell')
    g,buf=F.glb_info(bundle/'studio.glb')
    n=atlas['size']; nodes={v.get('name'):v for v in g['nodes']}
    raw=F.rgb_exr(bundle/atlas['file'])
    res=raw.copy()
    idx=np.load(index_path); charts=idx['labels']; owner=idx['owner']
    whole=np.zeros(raw.shape[:2],dtype=bool)
    for name in atlas['objects']:
        whole|=F.mask_of(np.concatenate([t for t,_ in F.primitives(g,buf,nodes[name])]),n)
    assert np.array_equal(whole, charts>0),'Index must be generated from this same exact R1 GLB'
    node=nodes['AR_window_lintel']
    uv,pos=map(np.concatenate,zip(*F.primitives(g,buf,node)))
    use=np.all(np.abs(pos[:,:,2]-pos[:,:,2].max())<.0010,axis=1)
    front=F.largest(F.mask_of(uv[use],n))
    label=np.bincount(charts[front].reshape(-1))[1:].argmax()+1
    front &= charts==label
    assert np.count_nonzero(front)>100
    ss=F.crop_aabb(front)
    core=front[ss]; tex=raw[ss]
    _,near=d.distance_transform_edt(~core,return_indices=True)
    a=tex[near[0],near[1]]
    # Infer which chart dimension is horizontal from actual wall UV <- local XYZ.
    X=np.concatenate([pos[use].reshape(-1,3)[:,[0,1]],np.ones((np.count_nonzero(use)*3,1))],axis=1)
    Y=uv[use].reshape(-1,2)
    af=np.linalg.lstsq(X,Y,rcond=None)[0]; assert np.max(np.abs(X@af-Y))<.0002
    # Treat unwanted low/mid frequency bake ripples more along the wall length than across the ceiling-to-sill gradient.
    along=1-int(np.argmax(np.abs(af[0])))
    sig=[1.6,1.6];sig[along]=9.5
    diffuse=d.gaussian_filter(a,(*sig,0),mode='nearest')
    small=d.gaussian_filter(a,(.8,.8,0),mode='nearest')
    lumin=diffuse@F.W
    ratio=(small@F.W-lumin)/np.maximum(.022,lumin)
    # Continuous local fixture masks at actual wall x/z, with an affine UV-to-wall inverse.
    yy,xx=np.mgrid[ss[0],ss[1]]
    upright=np.stack([(xx+.5)/n,(yy+.5)/n],axis=-1)
    xyz=(upright-af[2])@np.linalg.inv(af[:2])
    x=xyz[:,:,0]; z=xyz[:,:,1]+node['translation'][1]
    fixtures=np.zeros(core.shape,dtype=float)
    # Vent, old anchor, and the plane's visible mechanical fasteners only.
    for cx,cz,hx,hz in [(.977,2.322,.245,.097),(.36,2.36,.066,.142),(-1.21,2.368,.020,.025),(-.262,2.364,.020,.025),(.666,2.369,.020,.026),(1.505,2.367,.020,.026)]:
        near_mag=np.maximum((abs(x-cx)-hx)/.08,(abs(z-cz)-hz)/.045)
        fixtures=np.maximum(fixtures,np.clip(1.-near_mag,0,1))
    # Make the surrounding field even. Preserve shadows where hardware actually casts them.
    w=.91*(1-.92*fixtures*np.clip((-ratio+.10)/.32,0,1))
    v=w[:,:,None]
    corrected=a*(1-v)+diffuse*v
    correction=((a-corrected)*core[:,:,None]).sum((0,1))/max(1.,w[core].sum())
    corrected=np.maximum(0,corrected+v*correction)
    # Extend from the same corrected front face into its own gutter only. Other face charts are untouched.
    _,p=d.distance_transform_edt(charts!=label,return_indices=True)
    apply=(owner==label)&front[p[0],p[1]]
    a_full=raw.copy();a_full[ss][core]=corrected[core]
    values=a_full[p[0],p[1]]
    res[apply]=values[apply]
    F.crop_preview(a).save(target.parent/'atlas-r1-lintel.png')
    F.crop_preview(corrected).save(target.parent/'atlas-r2-lintel.png')
    secondary={}
    for name in ('AR_window_parapet','AR_left_board_2_0','AR_left_board_2_1','AR_left_board_3_0','AR_left_board_3_1'):
        side=name.startswith('AR_left_board_')
        uv,pos=map(np.concatenate,zip(*F.primitives(g,buf,nodes[name])))
        axis=0 if side else 2
        use=np.all(np.abs(pos[:,:,axis]-pos[:,:,axis].max())<.0010,axis=1)
        f=F.largest(F.mask_of(uv[use],n))
        lab=np.bincount(charts[f].reshape(-1))[1:].argmax()+1
        f &= charts==lab
        src=F.crop_aabb(f); c=f[src]
        _,near=d.distance_transform_edt(~c,return_indices=True)
        a=raw[src][near[0],near[1]]
        cent_uv=np.clip(np.floor(uv.mean(axis=1)*n).astype(int),0,n-1)
        use &= charts[cent_uv[:,1],cent_uv[:,0]]==lab
        assert np.count_nonzero(use)>0,name
        xyz=pos[use].reshape(-1,3)
        xylist=[2,1] if side else [0,1]
        xs=np.concatenate([xyz[:,xylist],np.ones((len(xyz),1))],axis=1)
        ut=uv[use].reshape(-1,2)
        aff=np.linalg.lstsq(xs,ut,rcond=None)[0];assert np.max(np.abs(xs@aff-ut))<.001,(name,float(np.max(np.abs(xs@aff-ut))))
        h=1-int(np.argmax(np.abs(aff[0])))
        sig=[1.6,1.6];sig[h]=5.7 if side else 8.5
        sm=d.gaussian_filter(a,(*sig,0),mode='nearest')
        local=d.gaussian_filter(a,(.65,.65,0),mode='nearest')
        ls=sm@F.W
        deviation=(local@F.W-ls)/np.maximum(.022,ls)
        # Keep steep, real shadow edges and the wall contact at chart/physical corner.
        dist=d.distance_transform_edt(np.pad(c,1))[1:-1,1:-1]
        wall=np.clip((dist-1.)/4.,0,1)
        if side:
            fade=.75*wall
        else:
            yy,xx=np.mgrid[src[0],src[1]]
            uv_at=np.stack([(xx+.5)/n,(yy+.5)/n],axis=-1)
            world=(uv_at-aff[2])@np.linalg.inv(aff[:2])
            z=world[:,:,1]+nodes[name]['translation'][1]
            # Calibrate the under-sill band only, not the broad already stable wall/body.
            fade=.93*np.clip((z-1.08)/.12,0,1)
        weight=fade*(1-.82*np.clip((-deviation-.16)/.27,0,1))
        v=weight[:,:,None]
        candidate=a*(1-v)+v*sm
        delta=((a-candidate)*c[:,:,None]).sum((0,1))/max(1.,weight[c].sum())
        candidate=np.maximum(0,candidate+v*delta)
        _,lookup=d.distance_transform_edt(charts!=lab,return_indices=True)
        apply2=(owner==lab)&f[lookup[0],lookup[1]]
        assert not np.any(apply2&apply)
        a2=raw.copy();a2[src][c]=candidate[c]
        res[apply2]=a2[lookup[0],lookup[1]][apply2]
        apply|=apply2
        secondary[name]={'chart':int(lab),'before':F.norm_details(raw,f),'after':F.norm_details(res,f)}
    F.write_exr(target,res)
    check=F.rgb_exr(target)
    assert np.array_equal(check[~apply],raw[~apply])
    return {'matchedAtlas':str(index_path),'lintelChart':int(label),'shape':list(core.shape),'pixels':int(apply.sum()),'secondary':secondary,
      'before':F.norm_details(raw,front),'after':F.norm_details(check,front),'untouchedOtherPixels':int((~apply).sum()),
      'atlasBeforeSha':sha(bundle/atlas['file']),'atlasAfterSha':sha(target),'unchangedRigSha':sha(bundle/'rig.json'),
      'unchangedTopExrSha':sha(bundle/'top.exr')}

if __name__=='__main__':
    source,index,target=map(Path,sys.argv[1:])
    for name in ('studio.glb','studio-compact.glb'):lamp(source/name,target/('r2-'+name))
    r=lintel(source,index,target/'r2-shell.exr')
    (target/'proof.json').write_text(json.dumps(r,indent=2))
