"""Lossless G5 R3 opal hotfix: SOURCE.glb OUT.glb. Works for desktop and compact.

This changes only the visible diffuser material. The separate analytic lamp,
geometry, UVs, buffer bytes and external rig/lightmaps remain untouched. Normally
re-export furniture.py; use this when the accepted R3 assets are already baked.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import struct

SLAB = 'LAMP_full_length_opal'
MAT = 'Furn • Lit opal'
RGB = (1.0, 0.7758222222328186, 0.48514994978904724)
SPECULAR = 'KHR_materials_specular'
EMISSION = 'KHR_materials_emissive_strength'

def patch(raw):
    magic, version, file_len, size, kind = struct.unpack_from('<4sIII4s', raw)
    if (magic, version, file_len, kind) != (b'glTF', 2, len(raw), b'JSON'):
        raise ValueError('Expected a complete binary glTF 2.0')
    before = json.loads(raw[20:20+size])
    after = json.loads(raw[20:20+size])
    nodes = [node for node in after['nodes'] if node.get('name') == SLAB]
    if len(nodes) != 1:
        raise ValueError('Expected one opal fixture with its exact R3 name')
    mesh_id = nodes[0]['mesh']
    prims = after['meshes'][mesh_id]['primitives']
    if len(prims) != 1:
        raise ValueError('Expected a single material primitive on the opal fixture')
    idx = prims[0]['material']
    if sum(p.get('material') == idx for mesh in after['meshes'] for p in mesh['primitives']) != 1:
        raise ValueError('Opal is not independent: this material is shared')
    m = after['materials'][idx]
    pbr = m['pbrMetallicRoughness']
    ext = m['extensions']
    if (m.get('extras', {}).get('atelier_source_material') != MAT
            or any(abs(a-b) > 1e-6 for a,b in zip(m['emissiveFactor'],RGB))
            or pbr['baseColorFactor'] != [*m['emissiveFactor'],1]
            or abs(ext[EMISSION]['emissiveStrength']-1.65) > 1e-6):
        raise ValueError('Not the measured unpatched R3 material; export the source instead')
    pbr['baseColorFactor'] = [0,0,0,1]
    ext[SPECULAR] = {'specularFactor':0}
    ext[EMISSION]['emissiveStrength'] = 1.34
    if SPECULAR not in after['extensionsUsed']:
        after['extensionsUsed'].append(SPECULAR)
    if any(before[k] != after[k] for k in before if k not in ('materials','extensionsUsed')):
        raise RuntimeError('Unexpected GLB changes')
    if sum(a!=b for a,b in zip(before['materials'],after['materials'])) != 1:
        raise RuntimeError('Exactly one material must change')
    data = json.dumps(after, separators=(',',':'), ensure_ascii=False).encode()
    data += b' '*((-len(data))%4)
    bin_chunk = raw[20+size:]
    out = struct.pack('<4sIII4s', b'glTF',2,20+len(data)+len(bin_chunk),len(data),b'JSON')+data+bin_chunk
    return out,sha256(bin_chunk).hexdigest()

if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path)
    cli.add_argument('output',type=Path)
    a = cli.parse_args()
    result,binary = patch(a.source.read_bytes())
    with a.output.open('xb') as f:
        f.write(result)
    print(f'{a.output}: BIN SHA256 {binary}; one material changed')
