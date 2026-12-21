"""Read the actual exported UV1 charts and create chart-isolated HDR candidates."""
import argparse,base64,json,os,struct
from pathlib import Path
os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
import cv2
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage
from scipy.spatial.transform import Rotation

ROOT=Path(__file__).resolve().parents[2]
BASE=ROOT/'public/assets/registration-window'
STAGE=ROOT/'.project/build/lighting-refine'
PROOF=ROOT/'.project/evidence/g3-lighting'
W=np.array((.2126,.7152,.0722),dtype=np.float32)


def glb_info(file):
    b=file.read_bytes()
    assert b[:4]==b'glTF'
    jsize,=struct.unpack_from('<I',b,12)
    return json.loads(b[20:20+jsize]), memoryview(b)[28+jsize:]


def accessor(g,b,index):
    a=g['accessors'][index];v=g['bufferViews'][a['bufferView']]
    size={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
    dtype=np.dtype({5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']])
    elem=size*dtype.itemsize
    off=v.get('byteOffset',0)+a.get('byteOffset',0)
    return np.ndarray((a['count'],size),dtype,buffer=b,offset=off,strides=(v.get('byteStride',elem),dtype.itemsize))


def primitives(g,b,n):
    for p in g['meshes'][n['mesh']]['primitives']:
        attrs=p['attributes']
        assert 'TEXCOORD_1' in attrs,(n,p)
        uv=accessor(g,b,attrs['TEXCOORD_1'])
        pos=accessor(g,b,attrs['POSITION'])
        tri=accessor(g,b,p['indices']).reshape(-1,3)
        yield uv[tri],pos[tri]


def mask_of(triangles,res):
    result=np.zeros((res,res),np.uint8)
    for t in triangles:
        p=np.rint((t*res-.5)*16).astype(np.int32)
        cv2.fillConvexPoly(result,p,1,lineType=cv2.LINE_8,shift=4)
    return result.astype(bool)


def rgb_exr(p):
    data=cv2.imread(str(p),cv2.IMREAD_UNCHANGED)
    assert data is not None and data.dtype==np.float32 and data.shape[-1] in (3,4),p
    data=data[:,:,:3][:,:,::-1].copy()
    assert np.isfinite(data).all() and data.min()>=-.00001,p
    return np.maximum(data,0)


def write_exr(p, rgb):
    assert rgb.dtype==np.float32 and np.isfinite(rgb).all()
    assert cv2.imwrite(str(p),rgb[:,:,::-1].copy(),[cv2.IMWRITE_EXR_TYPE,cv2.IMWRITE_EXR_TYPE_HALF,
        cv2.IMWRITE_EXR_COMPRESSION,cv2.IMWRITE_EXR_COMPRESSION_ZIP])
    check=rgb_exr(p)
    assert np.max(np.abs(check-rgb)) <= max(.0001,float(rgb.max())*.00050)


def gauss(a,s):
    return cv2.GaussianBlur(a,(0,0),s)


def treatment(patch):
    # Filter outliers in a compressed exposure space, retaining large coherent
    # changes (contact shadows and occluder footprints) as edges. Reversible
    # log transform for the filter only; saved pixels remain scene-linear RGB.
    log=np.log1p(5*patch)
    med=np.stack([cv2.medianBlur(log[:,:,c].copy(),5) for c in range(3)],axis=2)
    loc=gauss(med, .70)
    dy,dx=np.gradient(loc@W)
    edge=np.clip((np.hypot(dx,dy)-.022)/.083,0,1)
    strength=(.80-.65*edge)[:,:,None]
    target=cv2.bilateralFilter((.85*med+.15*log).copy(),13,.29,2.4)
    return np.expm1(strength*target+(1-strength)*log).astype(np.float32)/5


def apply_chartwise(raw,labels,margin):
    clean=np.zeros_like(raw); pad=np.zeros_like(raw); owner=np.zeros_like(labels)
    for k,obj in enumerate(ndimage.find_objects(labels),1):
        if not obj: continue
        sx,sy=obj;x=slice(max(0,sx.start-margin-2),min(raw.shape[0],sx.stop+margin+2));y=slice(max(0,sy.start-margin-2),min(raw.shape[1],sy.stop+margin+2))
        a=raw[x,y];m=labels[x,y]==k
        # The rasterizer covers antialias boundary loops; ignore false zero edge
        # pixels from conservative UV rasterization, without excluding black interior.
        validity=m&((a.max(axis=2)>1e-8)|ndimage.binary_erosion(m,iterations=2))
        if not validity.any(): continue
        dist,idx=ndimage.distance_transform_edt(~validity,return_indices=True)
        fill=a[idx[0],idx[1]]
        reach=dist<=margin
        if np.any((owner[x,y]!=0)&reach):
            raise ValueError(f'Chart dilation crossed neighbor: {k}')
        owner[x,y][reach]=k;pad[x,y][reach]=fill[reach]
        f=treatment(fill) if min(fill.shape[:2])>=9 else fill
        # Preserve chart DC (minimizes exposure changes), bounded correction.
        scale=np.clip((a[validity].mean(axis=0)+1e-8)/(f[validity].mean(axis=0)+1e-8),.9,1.10)
        clean[x,y][reach]=np.maximum(f[reach]*scale,0)
    return clean,pad,owner


def norm_details(img,mask):
    if not mask.any(): return {}
    l=img@W
    c=l[mask];local=gauss(l,1.5)
    hf=np.abs((l-local)[mask])
    return {'pixels':int(mask.sum()),'meanY':float(c.mean()),'medianY':float(np.median(c)),
            'Y_p10p90':np.quantile(c,(.1,.9)).tolist(),
            'highpassMAE':float(hf.mean()),'highpassMADRel':float(np.median(hf)/(np.median(c)+1e-6))}


def largest(mask):
    l,n=ndimage.label(mask)
    sizes=np.bincount(l[mask]);sizes[0]=0
    return l==sizes.argmax()


def crop_aabb(mask):
    yy,xx=np.where(mask)
    return slice(yy.min(),yy.max()+1),slice(xx.min(),xx.max()+1)


def crop_preview(rgb):
    # Matched preview transform only, not the EXR encoding.
    tone=1.-np.exp(-2.2*rgb)
    tone=np.where(tone<=.0031308,12.92*tone,1.055*np.power(tone,1/2.4)-.055)
    return Image.fromarray(np.uint8(np.clip(255*tone,0,255)))


def projected_foot(g,b,node,uv,raw,filtered):
    # Render-world sample in the desktop plane at the right stand A-foot.
    own=np.eye(4);own[:3,:3]=Rotation.from_quat(node.get('rotation',[0,0,0,1])).as_matrix()@np.diag(node.get('scale',[1,1,1]));own[:3,3]=node.get('translation',[0,0,0])
    assert not node.get('matrix')
    endpoints=[]
    for xx in np.linspace(.265,.425,41):
        q=np.array((xx,1.045))
        hit=None
        for tt,pp in primitives(g,b,node):
            pp=pp@own[:3,:3].T+own[:3,3]
            for t,p in zip(tt,pp):
                if not np.all(np.abs(p[:,1]-.775)<.0008): continue
                coords=np.c_[p[:,0],-p[:,2]]
                try:
                    weights=np.linalg.solve(np.vstack((coords.T,[1,1,1])),[*q,1])
                except np.linalg.LinAlgError: continue
                if weights.min()>-1e-5:
                    hit=weights@t;break
            if hit is not None:break
        assert hit is not None,xx
        endpoints.append(hit)
    c=np.array(endpoints).T[::-1]*raw.shape[0]-.5
    def profile(image):
        return ndimage.map_coordinates(image@W,c,order=1,mode='nearest')
    def edge(y):
        center=np.median(y[15:26]); shoulder=np.median(np.r_[y[:7],y[-7:]])
        return {'centerY':float(center),'shoulderY':float(shoulder),'contrast':float((shoulder-center)/(shoulder+1e-6))}
    x,y=profile(raw),profile(filtered)
    return {'coordinates':'y=1.045m, x=.265… .425m actual right tablet foot, z=.775m; glTF barycentric UV1 projection',
            'raw':edge(x),'clean':edge(y),'profileRaw':x.tolist(),'profileClean':y.tolist(),'uvPoints':np.array(endpoints).tolist()}


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--base',type=Path,default=BASE)
    p.add_argument('--source',type=Path,default=None)
    p.add_argument('--tag',default='uv48')
    args=p.parse_args()
    base=args.base
    plan=json.loads((base/'lightmap-manifest.json').read_text())
    source=args.source or base
    g,buf=glb_info(base/'studio.glb')
    named={n.get('name'):n for n in g['nodes']}
    stage=STAGE/args.tag;stage.mkdir(parents=True,exist_ok=True)
    PROOF.mkdir(parents=True,exist_ok=True)
    stats={}
    for atlas in plan['atlases']:
        key, res=atlas['id'],atlas['size']
        raw=rgb_exr(source/atlas['file'])
        assert raw.shape==(res,res,3)
        objects={}
        for name in atlas['objects']:
            n=named[name];ts=[u for u,_ in primitives(g,buf,n)]
            objects[name]=mask_of(np.concatenate(ts),res)
        valid=np.stack(list(objects.values())).any(axis=0)
        labels,n=ndimage.label(valid)
        pos=raw.max(axis=2)>.00002
        core=ndimage.binary_erosion(valid,iterations=3)
        flipped=np.flipud(core)
        normal_fraction=float(pos[core].mean())
        flipped_fraction=float(pos[flipped].mean())
        assert normal_fraction>.40 and (key!='shell' or normal_fraction>flipped_fraction+.1),(key,normal_fraction,flipped_fraction)
        clean,pad,owner=apply_chartwise(raw,labels,plan['bakeMargin'])
        assert np.all(clean[owner==0]==0)
        write_exr(stage/atlas['file'],clean)
        np.savez_compressed(stage/f'{key}-charts.npz',labels=labels,owner=owner)
        write_exr(stage/f'{key}-padded.exr',pad)
        item={'atlasStats':{'chartCount':n,'occupied':float(valid.mean()),'corePositiveCorrectOrientation':normal_fraction,
                 'corePositiveFlippedOrientation':flipped_fraction,'rawMaxHDR':float(raw.max()),'filteredMaxHDR':float(clean.max())}}
        focus=('AR_window_lintel','AR_window_parapet','AR_left_board_2_1') if key=='shell' else ('DESK_ply_17',)
        for obj in focus:
            uv,pp=zip(*primitives(g,buf,named[obj]))
            uv=np.concatenate(uv);pp=np.concatenate(pp)
            # Blender glTF exports Z-up axes to Y-up. In local primitive
            # coordinates these authored axis-aligned boxes have frontmost +Z
            # faces toward the camera, +X toward the room on the left wall,
            # and +Y upward on the desktop.
            axis=1 if key=='top' else (0 if obj.startswith('AR_left_board') else 2)
            loc=pp[:,:,axis]
            frontal=np.all(np.abs(loc-loc.max())<.0010,axis=1)
            assert frontal.any(),(obj,axis)
            patch=largest(mask_of(uv[frontal],res))
            xs,ys=crop_aabb(patch)
            core2=ndimage.binary_erosion(patch,iterations=6)
            yy,xx=np.indices(patch.shape)
            # Central smooth zone only (no island borders, broad light falloff is high-pass suppressed).
            if key=='shell':
                center=((ys.start+ys.stop)//2,(xs.start+xs.stop)//2)
                core2 &= (np.abs(xx-center[0])<max(8,(ys.stop-ys.start)*.31)) & (np.abs(yy-center[1])<max(8,(xs.stop-xs.start)*.34))
            item[obj]={'atlasBox':[int(v) for v in (ys.start,xs.start,ys.stop,xs.stop)],'raw':norm_details(raw,core2),'clean':norm_details(clean,core2)}
            tile_a,tile_b=crop_preview(raw[xs,ys]),crop_preview(clean[xs,ys]);w,h=tile_a.size
            comp=Image.new('RGB',(max(330,w),2*h+40),'#262626')
            draw=ImageDraw.Draw(comp);draw.text((5,2),f'{obj} • input',fill='white')
            draw.text((5,h+22),f'{obj} • chart-isolated candidate',fill='white')
            comp.paste(tile_a,(0,19));comp.paste(tile_b,(0,h+39))
            comp.save(PROOF/f'{args.tag}-{obj}.png')
        if key=='top':item['rightEaselFoot']=projected_foot(g,buf,named['DESK_ply_17'],None,raw,clean)
        stats[key]=item
    (stage/'lightmap-manifest.json').write_text(json.dumps({**plan,'refinement':args.tag,'filter':'per-UV island robust luminance-guided HDR; energy corrected; dilated 12px'},indent=2))
    (PROOF/f'{args.tag}-stats.json').write_text(json.dumps(stats,indent=2)+'\n')

if __name__=='__main__': main()
