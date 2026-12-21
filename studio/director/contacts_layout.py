"""Optional desktop/mobile layout correction. Exact contact card assembly, no camera or input edits."""
DX=-.296
DY=-.015
PX=.362
PY=.088
PROOF=('PROP_registration_slip_back','PROP_registration_slip_front','PROP_registration_slip_single_clip')
CONTACTS=('HIT_contacts','PROP_contacts_printed_face','PROP_contacts_bound_page_edges')

def apply():
    import bpy
    objects=[bpy.data.objects[n] for n in CONTACTS]
    assert all(o.parent is None for o in objects)
    assert abs(objects[0].location.x-.81)<1e-5 and abs(objects[0].location.z-.787)<1e-5
    for o in objects: o.location.x+=DX;o.location.y+=DY
    proof=[bpy.data.objects[n] for n in PROOF]
    assert all(o.parent is None for o in proof)
    for o in proof:o.location.x+=PX;o.location.y+=PY
    from pathlib import Path
    image=Path(__file__).parent/'assets'/'g6-desk'/'contact-print.jpg'
    material=objects[1].data.materials[0]
    textures=[n for n in material.node_tree.nodes if n.type=='TEX_IMAGE']
    assert len(textures)==1
    textures[0].image=bpy.data.images.load(str(image),check_existing=True)
    return objects+proof
