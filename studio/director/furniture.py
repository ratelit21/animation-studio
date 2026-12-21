"""Registration Window B • workshop furniture, in metres.

Each rigid assembly owns its vertices. The screen and physical bezel collider deliberately
share a transform, never a parent. UVs are assigned on the original mesh.
"""
from math import cos, sin, pi, radians, exp
from pathlib import Path
from types import SimpleNamespace

import bpy
import numpy as np
import atelier_common as A


ASSETS = Path(__file__).resolve().parent / "assets" / "furniture"
SCREEN = (-.13, 1.24, 1.024)
TILT = radians(46)
TOP = .775
X, Y, Z = np.eye(3)
IDENTITY = np.eye(3)
ZERO = (0., 0., 0.)


def _unit(a):
    return a / np.linalg.norm(a)


def _axes(axis, along=None):
    """Right-handed rows. Third row is the extrusion or bearing axis."""
    z = _unit(np.asarray(axis))
    if along is None:
        along = Y if abs(z[0]) > .92 else X
    y = _unit(np.cross(z, along))
    return np.array([np.cross(y, z), y, z])


def _rounded(w, d, radius, steps):
    """CCW starting on the right, proceeding around the upper right corner."""
    a = np.arange(4)[:, None] * (pi/2)
    theta = (a + np.linspace(0, pi/2, steps+1)).ravel()
    centers = np.repeat(((1, 1), (-1, 1), (-1, -1), (1, -1)), steps+1, 0)
    return centers * (np.array((w, d))*.5-radius) + radius*np.c_[np.cos(theta), np.sin(theta)]


def _station(points, z):
    return np.c_[points, np.full(len(points), z)]


def _lengths(steps):
    d = np.r_[0., np.cumsum(np.linalg.norm(steps, axis=-1))]
    return d / d[-1]


class _Part:
    """Batch machined components by assembly, retaining face-level finishes."""
    def __init__(self):
        self.v, self.f, self.uv = [], [], []
        self.slots, self.indices, self.smooth = [], [], []

    def face(self, ids, uv, finish, smooth=False):
        if finish not in self.slots:
            self.slots.append(finish)
        self.f.append(tuple(int(i) for i in ids))
        self.uv.append(uv)
        self.indices.append(self.slots.index(finish))
        self.smooth.append(smooth)

    def skin(self, rows, finish, *, caps=None, loop=False, smooth=True, profile=None):
        """Join closed sections. UV seams live on loops, never split the geometry."""
        rows = np.asarray(rows)
        count, n, _ = rows.shape
        ids = np.arange(count*n).reshape(count, n) + len(self.v)
        self.v.extend(rows.reshape(-1, 3).tolist())
        u = _lengths(np.diff(rows[0], axis=0, append=rows[0, :1]))
        route = np.concatenate((rows, rows[:1])) if loop else rows
        v = _lengths(np.linalg.norm(np.diff(route, axis=0), axis=2))
        for j in range(len(v)-1):
            a, b = ids[j], ids[(j+1) % count]
            m = finish[j] if isinstance(finish, (tuple, list)) else finish
            # Keep large straight walls and flat annuli optically flat. Only
            # blend across the little corner arcs and rolled/chamfered lips.
            flat_ring = straight_wall = False
            if profile is not None:
                below, above = profile[j], profile[(j+1) % count]
                flat_ring = below[3] == above[3]
                straight_wall = below[:2] == above[:2]
            for i in range(n):
                k = (i+1) % n
                flat = flat_ring or (straight_wall and (i+1) % (n//4) == 0)
                self.face((a[i], a[k], b[k], b[i]),
                          ((u[i], v[j]), (u[i+1], v[j]),
                           (u[i+1], v[j+1]), (u[i], v[j+1])), m, smooth and not flat)
        if caps is not None:
            for j, order in ((0, -1), (-1, 1)):
                plane = caps[j]
                uv = (plane - plane.min(0)) / np.ptp(plane, axis=0)
                m = finish[j] if isinstance(finish, (tuple, list)) else finish
                self.face(ids[j][::order], uv[::order].tolist(), m)

    def mold(self, center, profile, finish, steps=3, axes=IDENTITY, closed=False):
        # Section order goes up the outside and, for an open bezel, down the inside.
        sections = [_rounded(w, d, r, steps) for w, d, r, z in profile]
        rows = [_station(q, s[3]) for q, s in zip(sections, profile)]
        self.skin(np.asarray(rows) @ axes + center, finish, loop=closed,
                  caps=None if closed else sections, profile=profile)

    def box(self, c, size, m, r=.002, b=.00065, axes=IDENTITY, steps=2):
        w, d, h = size
        r = min(r, w*.49, d*.49)
        b = min(b, h*.42, r*.90)
        layers = [(w, d, r, -h/2+b), (w, d, r, h/2-b)]
        if b:
            layers = [(w-2*b, d-2*b, r-b, -h/2)] + layers + [(w-2*b, d-2*b, r-b, h/2)]
        self.mold(c, layers, m, steps, axes)

    def beam(self, a, b, w, depth, m, along=None, r=.002):
        a, b = np.asarray(a), np.asarray(b)
        self.box((a+b)/2, (w, depth, np.linalg.norm(b-a)), m, r, r*.32,
                 _axes(b-a, along), steps=2)

    def spindle(self, a, b, r, m, n=20, edge=.00055, end=None, along=None):
        a, b = np.asarray(a), np.asarray(b)
        h = np.linalg.norm(b-a)
        end = r if end is None else end
        edge = min(edge, h*.36, r*.36, end*.36)
        profile = [(r, edge), (end, h-edge)]
        if edge:
            profile = [(r-edge, 0.)] + profile + [(end-edge, h)]
        angles = np.arange(n) * (2*pi/n)
        circle = np.c_[np.cos(angles), np.sin(angles)]
        rings = [_station(rad*circle, z) for rad, z in profile]
        self.skin(np.array(rings) @ _axes(b-a, along)+a, m, caps=(circle, circle),
                  smooth=n > 8)

    def rail(self, points, radii, guide, m, n=10, loop=False, fillet=False):
        """Sweep an oval tube on a centreline, keeping one axis in a fixed plane."""
        p = np.array(points)
        radii = np.broadcast_to(radii, (len(p), 2))
        if fillet:
            # Cut corners on both the centreline and varying section together.
            curve = np.c_[p, radii]
            for _ in range(2):
                a, b = curve[:-1], curve[1:]
                pairs = np.stack((.75*a+.25*b, .25*a+.75*b), axis=1)
                curve = np.vstack((curve[0], pairs.reshape(-1, 5), curve[-1]))
            p, radii = curve[:, :3], curve[:, 3:]
        t = np.roll(p, -1, 0)-np.roll(p, 1, 0)
        if not loop:
            t[0], t[-1] = p[1]-p[0], p[-1]-p[-2]
        t /= np.linalg.norm(t, axis=1)[:, None]
        v = np.cross(t, guide)
        v /= np.linalg.norm(v, axis=1)[:, None]
        u = np.cross(v, t)
        theta = np.arange(n)*2*pi/n
        circle = np.c_[np.cos(theta), np.sin(theta)]
        rings = (circle * radii[:, None, :]) @ np.stack([u, v], 1)
        self.skin(p[:, None]+rings, m, loop=loop, caps=None if loop else (circle, circle))

    def make(self, name, center=ZERO, rot=ZERO):
        ob = A.geo_mesh(name, self.v, self.f, uvs=self.uv)
        for m in self.slots:
            ob.data.materials.append(m)
        for face, index, smooth in zip(ob.data.polygons, self.indices, self.smooth):
            face.material_index = index
            face.use_smooth = smooth
        ob.location, ob.rotation_euler = center, rot
        return ob


def _pen_display_material():
    # The illuminated pixels are a display signal, not coloured diffuse paint.
    # An absorbing etched front sheet limits broad room-light wash; the small
    # dielectric lobe still gives its surface away from a grazing viewpoint.
    m = A.mat('Furn • Etched SDR pen display', '121617', rough=.58, metal=0.)
    nt = m.node_tree
    bs = nt.nodes.get('Principled BSDF')
    bs.inputs['IOR'].default_value = 1.46
    bs.inputs['Specular IOR Level'].default_value = .065
    bs.inputs['Coat Weight'].default_value = 0.
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(str(ASSETS/'registration_idle.png'), check_existing=True)
    tex.label = 'Calibrated LCD signal • no diffuse feed'
    nt.links.new(tex.outputs['Color'], bs.inputs['Emission Color'])
    bs.inputs['Emission Strength'].default_value = .86
    return m


def _materials():
    def finish(label, color, rough=.52, metal=0.):
        return A.mat('Furn • '+label, color, rough, metal)

    m = SimpleNamespace(
        steel=finish('Blue-black oxide', '363b3e', .36, .69),
        coal=finish('Manganese enamel', '292c30', .44, .25),
        black=finish('Carbon black recess', '101214', .73),
        satin=finish('Satin nickel', 'aaaba6', .32, .78),
        alloy=finish('Warm anodized extrusion', 'bcb6a9', .37, .64),
        zinc=finish('Phosphate gunmetal', '626563', .38, .68),
        rubber=finish('EPDM', '202122', .82),
        olive=finish('Fired olive enamel', '51563e', .43, .23),
        olive_dark=finish('Folded edges', '393e30', .48, .24),
        slot=finish('Index plate insert', 'b5ad90', .7),
        edge=finish('Birch • long grain', 'bb936b', .61),
        cross=finish('Birch • end grain', '916747', .64),
        maple=finish('Birch • peeled veneer', 'd4b68c', .55),
        chassis=finish('Graphite PC-ABS', '313438', .45, .09),
        glass=finish('Black micro-shot PC bezel', '222527', .67, .0),
        pen_seam=finish('Graphite ceramic chamfer', '323639', .61, .09),
        film=_pen_display_material(),
        lcd=finish('Standby polarizer', '171a20', .31, .12),
        key=finish('Soft-touch resin', '484b4d', .51),
        red=finish('Wine piping', '782e29', .63),
        shell=finish('Glass-filled polyamide', '302c2c', .48),
        pad=finish('Armrest integral skin', '3b3735', .64),
        seat=finish('Brick wool', '923a31', .78),
    )
    # Reproducible UV0 maps are separate from baked incident light on UV1.
    def mapped(label, stem, rough, strength, metallic=0., specular=.5, scale=1.):
        p = A.pbr('Furn • '+label, ASSETS/f'g5-{stem}-color.png',
                  ASSETS/f'g5-{rough}-normal.png', ASSETS/f'g5-{stem}-rough.png',
                  scale=scale, normal_strength=strength)
        bs = p.node_tree.nodes.get('Principled BSDF')
        bs.inputs['Metallic'].default_value = metallic
        bs.inputs['Specular IOR Level'].default_value = specular
        return p
    finish = ASSETS/'g6'
    m.birch = A.pbr('Furn • Honed birch • satin burnish', finish/'plywood-Diffuse.jpg',
                   finish/'plywood-nor_gl.jpg', finish/'plywood-Rough.png', normal_strength=.31)
    m.birch.node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value = .36
    # Tinted face/body textures are authored in sRGB by make_g5_finishes.py,
    # matching the tested linear PBR tints. Use roughness constants to avoid
    # pulling narrow concentric UV routes into a copper/birch illusion.
    def graphite(label,stem,normal_strength,metallic,rough,specular,scale=1.):
        p=A.pbr('Furn • '+label,ASSETS/f'g5-{stem}-color.png',
                ASSETS/'g5-tablet-normal.png',normal_strength=normal_strength,scale=scale)
        bs=p.node_tree.nodes.get('Principled BSDF')
        bs.inputs['Metallic'].default_value=metallic
        bs.inputs['Roughness'].default_value=rough
        bs.inputs['Specular IOR Level'].default_value=specular
        return p
    m.glass=graphite('Black micro-shot PC bezel • graphite ceramic','graphite-face',.09,.015,.66,.115,scale=1.6)
    m.chassis=graphite('Graphite • PC-ABS rear panel','graphite-body',.10,.022,.64,.12)
    seam=m.pen_seam.node_tree.nodes.get('Principled BSDF')
    seam.inputs['Base Color'].default_value=(.014,.019,.027,1)
    seam.inputs['Metallic'].default_value=.12
    seam.inputs['Roughness'].default_value=.57
    seam.inputs['Specular IOR Level'].default_value=.15
    m.alloy = mapped('Anodized aluminum • directional brushing', 'alloy', 'metal', .31, metallic=.81)
    m.steel = mapped('Blue-black powder coat • folded steel', 'oxide', 'metal', .17, metallic=.36)
    m.satin = A.mat('Furn • Satin nickel highlight', 'bbbcb9', .30, .84)
    m.pad.node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value = .22
    def pressed(label, mapname):
        return A.pbr('Furn • '+label, finish/f'milled-edge-{mapname}.jpg',ASSETS/'g5-ply-normal.png',
                     finish/'milled-edge-rough.png',normal_strength=.11)
    m.edge = pressed('Birch • long grain', 'long')
    m.cross = pressed('Birch • end grain', 'cross')
    m.net = A.pbr('Furn • Open suspension weave', ASSETS/'oxblood_suspension.png',
                  ASSETS/'oxblood_relief.png', normal_strength=.52)
    # The cutout is a single continuous cloth surface. Use the same yarn on the
    # seat, backed by an opaque cushion. No transparency sorting between strands.
    for textile in (m.net, m.seat):
        nt = textile.node_tree
        bs = nt.nodes.get('Principled BSDF')
        bs.inputs['Roughness'].default_value = .73
        bs.inputs['Sheen Weight'].default_value = .26
        bs.inputs['Specular IOR Level'].default_value = .26
        if textile == m.net:
            color = bs.inputs['Base Color'].links[0].from_node
            # Blender glTF's explicit Math/ROUND recognizer emits MASK 0.5.
            clip = nt.nodes.new('ShaderNodeMath')
            clip.operation = 'ROUND'
            nt.links.new(color.outputs['Alpha'], clip.inputs[0])
            nt.links.new(clip.outputs[0], bs.inputs['Alpha'])
        else:
            yarn = nt.nodes.new('ShaderNodeTexImage')
            yarn.image = bpy.data.images.load(str(ASSETS/'oxblood_relief.png'), check_existing=True)
            yarn.image.colorspace_settings.name = 'Non-Color'
            normal = nt.nodes.new('ShaderNodeNormalMap')
            normal.inputs['Strength'].default_value = .38
            nt.links.new(yarn.outputs['Color'], normal.inputs['Color'])
            nt.links.new(normal.outputs['Normal'], bs.inputs['Normal'])
    return m


def _desk(m):
    # Seventeen pressed layers, not a strip decal. Origins stay on the individual
    # centre planes so a cutaway can separate the leaves without scaling the desk.
    depth = .051
    pitch = depth/17
    soffit = TOP-depth
    tones = (m.edge, m.cross, m.edge, m.cross, m.edge, m.cross, m.edge, m.cross)
    for i in range(17):
        part = _Part()
        half = pitch/2
        # One post-lamination milling pass: only the outer top/bottom receive an edge-break.
        # Internal veneers are flush (not seventeen glossy beads), with alternating wood pores.
        edge = .00135
        lo = -half + (edge if i == 0 else 0)
        hi = half - (edge if i == 16 else 0)
        profile = [(3.05, 1.13, .009, lo), (3.05, 1.13, .009, hi)]
        if i == 0:
            profile.insert(0,(3.05-2*edge, 1.13-2*edge, .009-edge, -half))
        if i == 16:
            profile.append((3.05-2*edge, 1.13-2*edge, .009-edge, half))
        part.mold(ZERO, profile, m.edge if i == 16 else tones[i % 8], steps=4)
        # One unbroken but non-identical edge pattern for each pressed leaf.
        # Keep a continuous surface; layer boundaries remain geometry, not an AO stripe texture.
        phase=(i*.081113+.024)%1
        part.uv[:-2] = [[(u*1.72+phase, v) for u, v in face] for face in part.uv[:-2]]
        if i == 16:
            part.slots.append(m.birch)
            part.indices[-1] = len(part.slots)-1
        ob = part.make('DESK_ply_%02d' % (i+1), (.005, 1.295, soffit+(i+.5)*pitch))
        ob['ply_index'] = i+1

    metal = _Part()
    for x, inward in ((-1.42, 1), (1.462, -1)):
        metal.box((x, 1.295, soffit-.019), (.054, 1.018, .038), m.steel, .004, .002)
        metal.box((x, 1.295, .055), (.050, .988, .043), m.steel, .004, .002)
        for side in (-1, 1):
            y = 1.295+side*.463
            metal.box((x, y, .38125), (.046, .046, .6095), m.steel, .004, .0013)
            metal.spindle((x, y, 0), (x, y, .016), .027, m.rubber, edge=.002)
            metal.spindle((x, y, .016), (x, y, .035), .009, m.zinc, 12)
            metal.spindle((x, y, .024), (x, y, .033), .014, m.satin, 6)
            # Welded knee and tab welded to the side of the upper stretcher.
            metal.beam((x, y-side*.014, .511), (x, y-side*.185, .693),
                       .028, .024, m.steel, X)
            tab_x = x+inward*.057
            for tab_y in (y-side*.041, y-side*.334):
                metal.box((tab_x, tab_y, soffit-.003), (.062, .069, .006), m.zinc)
                _bolt(metal, m, (tab_x, tab_y, soffit-.006), -Z)
    for y in (.882, 1.698):
        metal.box((.021, y, soffit-.019), (2.828, .044, .038), m.coal, .003, .001)
    metal.box((.021, 1.758, .142), (2.836, .030, .047), m.steel)
    for s in (-1, 1):
        a = np.array((.021+s*1.418, 1.75+s*.008, .135))
        b = np.array((.021-s*1.418, 1.75+s*.008, .701))
        metal.spindle(a, b, .006, m.zinc, 10, 0)
        metal.spindle(.83*a+.17*b, .77*a+.23*b, .011, m.steel, 8)
    metal.make('DESK_welded_end_frames_and_bracing')


def _bolt(p, m, center, axis):
    # Captive washer, hex nut, projecting threads on the stud.
    c = np.array(center)
    p.spindle(c, c+axis*.002, .012, m.satin, 14)
    p.spindle(c+axis*.002, c+axis*.009, .0088, m.zinc, 6)
    p.spindle(c+axis*.009, c+axis*.015, .0044, m.steel, 12, 0)
    thread = [c+axis*(.009+t*.00145)+.00448*(cos(2*pi*t)*X+sin(2*pi*t)*Y)
              for t in np.linspace(0, 4, 49)]
    p.rail(thread, (.00048, .00056), axis, m.satin, 5)


def _cabinet(m):
    # The suspended rails clear the index cabinet. Five inset drawer fronts
    # share the same reveal, but each is a separate sliding unit.
    x, y = 1.177, .825
    p = _Part()
    p.box((x, y+.352, .352), (.414, .64, .594), m.olive_dark, .006, .002)
    p.box((x, y+.030, .354), (.394, .011, .561), m.black)
    for s in (-1, 1):
        p.box((x+s*.201, y+.333, .352), (.014, .67, .594), m.olive, .003, .002)
        p.box((x, y+.331, .352+s*.292), (.418, .672, .016), m.olive, .004, .002)
        for dy in (.049, .613):
            a = np.array((x+s*.175, y+dy, 0))
            p.spindle(a, a+Z*.012, .018, m.rubber, 16)
            p.spindle(a+Z*.012, a+Z*.054, .014, m.zinc, 16, .001, end=.018)
    p.spindle((x+.145, y-.009, .644), (x+.145, y+.001, .644), .006, m.satin)
    p.box((x+.145, y-.009, .644), (.007, .001, .0015), m.black, .0003, 0)
    p.make('INDEX_olive_rolled_carcass')
    for i in range(5):
        d = _Part()
        d.box((0, .011, 0), (.383, .024, .108), m.olive, .003, .002)
        # One folded steel card holder and projecting return lip per drawer.
        d.box((0, -.003, .002), (.083, .005, .036), m.zinc, .002, .001)
        d.box((0, -.0058, .003), (.071, .001, .022), m.slot, .0008, .0003)
        for side in (-1, 1):
            d.box((side*.038, -.006, .002), (.005, .005, .034), m.satin)
            d.box((side*.039, -.012, -.012), (.004, .021, .009), m.zinc, .001)
        d.box((0, -.013, -.015), (.084, .023, .004), m.satin)
        d.box((0, -.023, -.011), (.084, .004, .010), m.satin, .0018)
        d.box((0, -.006, .017), (.081, .004, .003), m.satin)
        d.make('INDEX_slide_%02d' % (i+1), (x, y, .352+(2-i)*.112))


def _tablet(m):
    rot = (TILT, 0., 0.)
    # One front-facing quadrilateral. Its lower edge is the edge nearest the
    # visitor. Never place a clearcoat mesh over this interaction surface.
    uv = [(0., 0.), (1., 0.), (1., 1.), (0., 1.)]
    pts = [((u-.5)*.81, (v-.5)*.455, 0.) for u, v in uv]
    screen = A.geo_mesh('GFX_display', pts, [(0, 1, 2, 3)], m.film, [uv])
    screen.location, screen.rotation_euler = SCREEN, rot
    screen['action'] = 'tablet'
    # Art rectangle in original screen UI pixel coordinates (top-left origin).
    screen['ui_size'] = [1440, 810]
    screen['art_rect'] = [452, 87, 345, 518]

    shell = _Part()
    # The moulded rear cover narrows at its back. An inset band between the two
    # mouldings leaves real depth for the socket wells and cooling air channel.
    shell.mold(ZERO, [(.853, .481, .026, -.034),
                      (.891, .519, .024, -.029),
                      (.913, .543, .021, -.024),
                      (.917, .547, .020, -.0205)], m.chassis, 6)
    shell.box((0, 0, -.015), (.893, .519, .012), m.black, .022, .0008, steps=5)
    shell.mold(ZERO, [(.917, .547, .020, -.0095),
                      (.920, .550, .020, -.0075),
                      (.920, .550, .020, -.0036),
                      (.915, .545, .018, -.0009),
                      (.910, .540, .017, .00025),
                      (.819, .464, .004, .00025),
                      (.816, .461, .003, .00055),
                      (.8104, .4554, .00055, .00055),
                      (.8104, .4554, .00055, -.0015),
                      (.813, .458, .001, -.0095)],
               [m.coal, m.chassis, m.pen_seam, m.pen_seam, m.glass, m.pen_seam, m.glass,
                m.black, m.black, m.chassis], steps=7, closed=True)
    # Extruded side inserts flank the recessed USB-A ports. Each well has a
    # metal return, black floor and a tongue recessed 2.8 mm from the entry.
    for sign in (-1, 1):
        x = sign*.452
        openings = (-.118, -.088) if sign == 1 else ()
        start = -.249
        for sy in (*openings, .257):
            stop = sy-.008
            shell.box((x, (start+stop)/2, -.015), (.012, stop-start, .011),
                      m.chassis, .001, .0004)
            start = sy+.008
        for sy in openings:
            for s in (-1, 1):
                shell.box((x, sy, -.015+s*.00455), (.012, .016, .0019), m.zinc, .0004, .0002)
                shell.box((x, sy+s*.00745, -.015), (.012, .0011, .0072), m.satin, .0003, 0)
            shell.box((x-.0016, sy, -.0159), (.0096, .0117, .0016), m.black, .00045)
            for pin in (-.0038, -.00125, .00125, .0038):
                shell.box((x-.0005, sy+pin, -.01498), (.0062, .0008, .00024),
                          m.alloy, .0002, 0, steps=1)
    shell.box((0, -.266, -.015), (.878, .014, .011), m.coal)
    # The cooling slots are the gaps between radiused ribs, open to the plenum.
    for sign in (-1, 1):
        shell.box((sign*.349, .266, -.015), (.181, .014, .011), m.coal)
    for x in np.linspace(-.257, .257, 47):
        shell.box((x, .266, -.015), (.0031, .014, .011), m.chassis, .0012, 0, steps=1)
    shell.box((.382, .273, -.0148), (.033, .0048, .0068), m.zinc, .002)
    shell.box((.382, .27545, -.0148), (.010, .0005, .0014), m.alloy, .0002, 0)
    # Edge grips, the breaks following the tangency of the corner radii.
    for s in (-1, 1):
        shell.box((s*.449, 0, .00043), (.008, .477, .00054), m.chassis, .003, .00018)
        for t in (-1, 1):
            a = np.array((s*.405, t*.211, -.034))
            shell.spindle(a-Z*.001, a+Z*.0003, .0048, m.zinc, 12)
            shell.spindle(a-Z*.00115, a-Z*.00095, .002, m.black, 6, 0)
    hit = shell.make('HIT_tablet', SCREEN, rot)
    hit['action'] = 'tablet'
    hit['proxy'] = 'GFX_display'
    hit['hit_width'], hit['hit_height'] = .81, .455
    _easel(m)


def _easel(m):
    # Put the working A triangles just outside the graphite moulding. A
    # steel spindle passes through each sector and into the rear VESA carrier,
    # leaving a visible side-action hinge without intruding on the glass.
    tangent = np.array((0, cos(TILT), sin(TILT)))
    normal = np.cross(X, tangent)
    p = _Part()
    for sign in (-1, 1):
        x = SCREEN[0]+sign*.472
        origin = np.asarray(SCREEN)+sign*.472*X
        mount = np.asarray(SCREEN)+sign*.415*X
        pivot = origin+.114*tangent-.062*normal
        inner_pivot = mount+.114*tangent-.062*normal
        front = np.array((x, 1.045, .802))
        heel = np.array((x, 1.581, .802))
        p.box((x, 1.313, .794), (.060, .596, .016), m.steel, .011, .002)
        for foot in (front, heel):
            p.box((x, foot[1], .7805), (.064, .071, .011), m.rubber, .009, .0016)
            p.spindle(foot-X*.032, foot+X*.032, .014, m.coal, 18)
            p.spindle(foot+sign*X*.033, foot+sign*X*.035, .006, m.satin, 12)
        p.beam(front, pivot, .033, .027, m.steel, X, .004)
        p.beam(heel, pivot, .030, .023, m.zinc, X, .004)
        # Backplate follows the screen tilt; the crosswise yoke meets it
        # on both sides so the expanded supports have a real load path.
        p.beam(mount-.224*tangent-.041*normal, mount+.158*tangent-.041*normal,
               .052, .017, m.coal, X, .004)
        p.beam(inner_pivot, pivot, .037, .025, m.steel, Y, .005)
        p.spindle(inner_pivot-sign*.009*X, pivot+sign*.027*X, .031, m.steel, 28, .002)
        p.spindle(pivot+sign*.026*X, pivot+sign*.031*X, .026, m.zinc, 24)
        p.spindle(pivot+sign*.031*X, pivot+sign*.033*X, .012, m.satin, 14)
        p.spindle(pivot+sign*.033*X, pivot+sign*.035*X, .006, m.black, 6)
        for a in (-.70,-.35,0.,.35,.70):
            q=pivot+np.array((sign*.0315,.019*sin(a),.019*cos(a)))
            p.spindle(q,q+sign*.001*X,.0016,m.satin,8)
    p.spindle((SCREEN[0]-.472, 1.58, .800), (SCREEN[0]+.472, 1.58, .800), .009, m.steel)
    p.make('PEN_dual_A_support_tilt_lock')

def _monitor(m):
    pos = (.86, 1.63, 1.08)
    turn = radians(-11)
    r = (radians(86), 0, turn)
    p = _Part()
    p.mold(ZERO, [(.493, .292, .012, -.030),
                  (.526, .321, .008, -.019),
                  (.534, .329, .006, -.013),
                  (.534, .329, .006, -.002),
                  (.531, .326, .005, .0005),
                  (.514, .306, .002, .0005),
                  (.511, .303, .001, -.0015),
                  (.511, .303, .001, -.004),
                  (.491, .286, .005, -.012)],
           [m.chassis, m.steel, m.coal, m.chassis, m.coal, m.black,
            m.black, m.black, m.coal], closed=True)
    p.box((0, 0, -.0065), (.512, .304, .008), m.lcd, .002, .0003)
    p.box((0, -.1515, -.0003), (.512, .0078, .0024), m.coal)
    p.box((.222, -.158, .0007), (.005, .0015, .0008), m.zinc, .0005)
    p.box((0, -.022, -.032), (.191, .128, .023), m.chassis, .015, .005)
    p.spindle((-.057, -.046, -.051), (.057, -.046, -.051), .022, m.steel)
    for s in (-1, 1):
        p.spindle((s*.056, -.046, -.051), (s*.059, -.046, -.051), .014, m.zinc)
    p.make('MONITOR_thin_standby_LCD', pos, r)
    p = _Part()
    p.box((0, .027, .002), (.261, .176, .004), m.rubber, .025)
    p.mold((0, .027, 0), [(.274, .187, .024, .004),
                           (.274, .187, .024, .010),
                           (.256, .169, .021, .016),
                           (.198, .117, .018, .020)], m.coal, 5)
    p.box((0, .055, .025), (.108, .081, .012), m.steel, .015, .002)
    p.mold((0, .055, 0), [(.087, .055, .009, .029),
                           (.074, .043, .008, .053),
                           (.063, .035, .006, .246),
                           (.063, .034, .005, .258)], m.chassis)
    p.beam((0, .033, .052), (0, .036, .202), .048, .004, m.zinc, X, .001)
    p.make('MONITOR_swivel_pedestal', (.86, 1.63, TOP), (0, 0, turn))


def _remote(m):
    p = _Part()
    for s in (-1, 1):
        p.box((s*.127, 0, .0018), (.024, .118, .0036), m.rubber, .006)
    p.mold(ZERO, [(.317, .158, .017, .0036), (.327, .168, .021, .009),
                  (.327, .168, .021, .016), (.323, .164, .019, .018),
                  (.323, .164, .019, .023), (.319, .160, .017, .025)],
           [m.coal, m.coal, m.black, m.chassis, m.zinc], 5)
    p.box((0, 0, .025), (.318, .159, .002), m.chassis, .017, .0007, steps=4)
    p.box((.054, .001, .0262), (.188, .131, .002), m.black, .006)
    for j in range(3):
        for i in range(5):
            x, y = -.018 + i*.036, .001+(j-1)*.040
            p.mold((x, y, 0), [(.033, .037, .004, .027),
                                (.031, .035, .0045, .031),
                                (.028, .032, .005, .033)],
                   m.key if (j == 2 or i == 0) else m.coal, 2)
            if j == 1 and i in (0, 3):
                p.box((x, y-.011, .03325), (.010, .0017, .0007), m.zinc, .0008)
    dial = np.array((-.098, .010, 0))
    for z, h, r, mat in ((.025, .003, .046, m.black), (.028, .004, .042, m.satin),
                          (.032, .010, .040, m.steel), (.042, .001, .034, m.zinc),
                          (.043, .001, .028, m.black), (.044, .002, .025, m.key)):
        p.spindle(dial+z*Z, dial+(z+h)*Z, r, mat, 40, .0007)
    for i in range(32):
        a = i*pi/16
        radial = np.array((cos(a), sin(a), 0.))
        p.box(dial+.0399*radial+.037*Z, (.001, .0022, .0065), m.zinc,
              .00028, 0, _axes(Z, radial), steps=1)
    p.box(dial+.031*Y+.043*Z, (.0015, .005, .0005), m.alloy, .00045)
    for s in (-1, 1):
        p.box((-.098+s*.024, -.053, .028), (.043, .020, .006), m.key,
              .006, .0015)
    p.make('REMOTE_jog_wheel_and_key_bank', (-1.048, 1.125, TOP), (0, 0, radians(-6)))


def _lamp(m):
    base = np.array((-1.42, 1.66, .78))
    shoulder = base + .103*Z
    elbow = np.array((-.89, 1.65, 1.79))
    wrist = np.array((-.52, 1.40, 1.67))
    head = np.array((-.45, 1.22, 1.66))
    tilt = radians(-11.)
    head_rot = (tilt, 0., 0.)
    normal = np.array((0., -sin(tilt), cos(tilt)))  # +Z in shade space
    p = _Part()
    # Broad, weighted foot over a through-desk fastening. The bearing rides
    # above the stationary collar and is clamped from the underside.
    p.box(base-.003*Z, (.149, .144, .004), m.rubber, .019)
    p.box(base+.009*Z, (.157, .152, .020), m.alloy, .020, .003, steps=4)
    _bolt(p, m, (base[0], base[1], .686), -Z)
    p.spindle(base+.019*Z, base+.026*Z, .047, m.zinc, 28)
    p.spindle(base+.026*Z, shoulder, .025, m.satin, 28)
    p.spindle(base+.056*Z, base+.065*Z, .027, m.steel)
    # Pair of parallel links with an offset steel tie rod. Each end fits
    # inside the two cheek plates of its own bearing.
    for a, b, span in ((shoulder, elbow, .041), (elbow, wrist, .032)):
        direction = _unit(b-a)
        pin = _unit(np.cross(direction, Z))
        side = np.cross(pin, direction)
        for s in (-1, 1):
            off = side*s*span/2
            p.beam(a+off, b+off, .022, .013, m.alloy, pin, .0033)
            p.beam(a+off-.011*pin, b+off-.011*pin, .0016, .006, m.zinc, pin, .0007)
        p.spindle(a, b, .0045, m.steel, 12)
        p.spindle(a+(b-a)*.13, a+(b-a)*.51, .0081, m.satin, 16)
        p.spindle(a+(b-a)*.49, a+(b-a)*.52, .0094, m.zinc, 16)
        for joint in (a, b):
            radius = .035 if joint is not wrist else .023
            # The elbow has a yaw bearing, with a second smaller pair of cheeks
            # turning into the plane of the distal link.
            if joint is elbow and a is elbow:
                radius = .027
            p.spindle(joint-.024*pin, joint+.024*pin, radius, m.zinc, 28, .0013)
            for s in (-1, 1):
                q = joint+.024*s*pin
                p.spindle(q, q+.0035*s*pin, radius*.91, m.steel, 24)
                p.spindle(q+.0035*s*pin, q+.005*s*pin, .010, m.satin, 16)
                p.spindle(q+.005*s*pin, q+.0053*s*pin, .0046, m.coal, 6, 0)
    mount = head+.038*normal
    p.beam(wrist, mount, .030, .015, m.alloy, X, .004)
    p.spindle(head+.016*normal, mount, .031, m.steel, 26)
    p.spindle(mount-.043*X, mount+.043*X, .014, m.zinc)
    p.make('LAMP_balanced_parallel_links')
    shade = _Part()
    shade.mold(ZERO, [(1.086, .226, .009, -.017),
                      (1.090, .230, .010, -.015),
                      (1.090, .230, .010, .013),
                      (1.086, .226, .009, .016),
                      (1.027, .167, .007, .019)],
               [m.zinc, m.alloy, m.alloy, m.alloy], 5)
    shade.box((0, 0, -.0175), (1.069, .209, .002), m.steel, .007)
    for s in (-1, 1):
        shade.box((s*.536, 0, .0003), (.0015, .229, .029), m.zinc, .0006, 0)
        shade.box((0, s*.061, .0197), (.967, .008, .0028), m.alloy, .002, .0008)
    shade.make('LAMP_anodized_panel', head, head_rot)
    # The tilted analytic key crosses this cover plane. A reflective BRDF makes
    # its two sides of the plane visibly different in WebGL. Use emitted radiance
    # only on the visible opal; the actual area light stays exactly where it is.
    opal = A.mat('Furn • Lit opal', '000000', .58)
    bs = opal.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Specular IOR Level'].default_value = 0.
    bs.inputs['Emission Color'].default_value = (*A.rgb('ffe4b9'),1)
    bs.inputs['Emission Strength'].default_value = 1.34
    panel = _Part()
    panel.box((0, 0, -.0195), (1.058, .198, .003), opal, .006, .001, steps=4)
    diffuser = panel.make('LAMP_full_length_opal', head, head_rot)
    diffuser.visible_diffuse = False
    A.marker('LAMP_emit', head-.021*normal, head_rot, width=1.058, depth=.198)


def _cloth(part, surface, material, resolution, tiles, reverse=False):
    """Rounded corners in parameter space; UVs follow the tensioned fabric."""
    nx, ny = resolution
    grid, uv = [], []
    for j in range(ny+1):
        for i in range(nx+1):
            u, v = 2*i/nx-1, 2*j/ny-1
            a, b = max(0., (abs(u)-.72)/.28), max(0., (abs(v)-.78)/.22)
            x = u - np.sign(u)*.28*a*(1-(1-b*b*.5)**.5)
            y = v - np.sign(v)*.22*b*(1-(1-a*a*.5)**.5)
            grid.append(surface(x, y))
            uv.append(((x+1)*.5*tiles[0], (y+1)*.5*tiles[1]))
    start = len(part.v)
    part.v.extend(grid)
    idx = np.arange(len(grid)).reshape(ny+1, nx+1)
    for j in range(ny):
        for i in range(nx):
            ids = [idx[j, i], idx[j, i+1], idx[j+1, i+1], idx[j+1, i]]
            if reverse:
                ids.reverse()
            part.face([start+k for k in ids], [uv[k] for k in ids], material, True)
    boundary = np.r_[idx[0, :-1], idx[:-1, -1], idx[-1, :0:-1], idx[:0:-1, 0]]
    return np.array(grid)[boundary]


def _chair_back(u, v):
    t = .5*(v+1)
    lumbar = exp(-((t-.30)/.225)**2)
    span = .222 + .041*t - .023*lumbar
    depth = -.233-.121*t+.067*lumbar + (.042+.013*t)*u*u
    height = .514+.613*t-.013*t*u*u+.011*(1-t)*u*u
    return (u*span, depth, height)


def _chair_seat(u, v):
    width = .245 + .008*v - .013*v*v
    z = .478+.027*u*u-.024*max(v, 0)**4 + .016*max(-v, 0)**2
    z -= .013*exp(-((v+.23)/.49)**2)*(1-u*u)
    return (width*u, .017+.228*v, z)


def _chair(m):
    center = (-.68, .22, 0.)
    rot = (0., 0., radians(-17))
    net, rim = _Part(), _Part()
    outline = _cloth(net, _chair_back, m.net, (32, 38), (14, 18))
    net.make('CHAIR_tensioned_open_knit', center, rot)
    # Continuous return around a wine-red splined edge, with the clamp ring
    # visible on the visitor's side. The clear span has no backing shell.
    rim.rail(outline+.004*Y, (.021, .023), Y, m.red, 12, True)
    rim.rail(outline-.012*Y, (.0125, .020), Y, m.shell, 12, True)
    rim.rail(outline-.023*Y, (.0026, .0036), Y, m.coal, 6, True)
    # Elastic yoke spreads the tilt load into the side stiles, leaving the
    # middle open. Each shoulder follows the actual lumbar curve.
    for s in (-1, 1):
        q = np.array(_chair_back(s, -.40))
        path = [(s*.044, -.070, .390), (s*.079, -.195, .392),
                (s*.113, -.247, .422), (s*.139, -.257, .495),
                (s*.181, -.222, .561), q-.029*Y-.054*Z, q-.018*Y]
        rim.rail(path, [(.038, .017), (.034, .016), (.032, .016),
                        (.027, .015), (.022, .013), (.019, .011), (.017, .011)],
                 X, m.shell, 12, fillet=True)
        rim.spindle(q-.038*Y, q+.002*Y, .019, m.coal, 18)
        rim.spindle(q-.040*Y, q-.038*Y, .008, m.zinc, 12)
    rim.make('CHAIR_bent_return_and_yoke', center, rot)
    pad, pan = _Part(), _Part()
    edge = _cloth(pad, _chair_seat, m.seat, (28, 26), (31, 29))

    def bottom(u, v):
        x, y, z = _chair_seat(u, v)
        return (.936*x, .93*y, .407+.019*u*u+.009*v*v)

    low = _cloth(pan, bottom, m.shell, (28, 26), (1, 1), reverse=True)
    mid = edge*np.array((1.035, 1.029, 1.))-.018*Z
    join = low*np.array((1.057, 1.046, 1.))+.019*Z
    pad.skin([join, .5*(mid+join)+np.array((0, 0, .003)), mid, edge], m.red)
    pad.rail(edge-.002*Z, (.0034, .0037), Z, m.red, 6, True)
    pan.skin([low, join], m.shell)
    pad.make('CHAIR_waterfall_upholstery', center, rot)
    # Cantilevered arms with sliding inserts and domed soft-touch palm rests.
    for s in (-1, 1):
        pan.rail([(s*.115, -.048, .408), (s*.223, -.059, .398),
                  (s*.277, -.079, .425), (s*.293, -.095, .482),
                  (s*.295, -.072, .554), (s*.295, -.056, .586)],
                 [(.047, .020), (.043, .020), (.038, .021),
                  (.034, .017), (.033, .017), (.032, .016)], Y, m.shell, 12, fillet=True)
        pan.beam((s*.295, -.062, .563), (s*.295, -.010, .664),
                 .021, .042, m.zinc, X, .005)
        pan.box((s*.295, .003, .664), (.066, .214, .021), m.coal, .024, .004, steps=4)
        pan.mold((s*.295, .013, 0), [(.080, .254, .027, .670),
                                     (.086, .262, .032, .678),
                                     (.086, .261, .032, .692),
                                     (.076, .252, .029, .700),
                                     (.055, .212, .022, .703)], m.pad, steps=5)
    pan.make('CHAIR_seat_pan_and_armpads', center, rot)
    lift = _Part()
    lift.mold(ZERO, [(.160, .158, .031, .341), (.205, .219, .035, .372),
                     (.214, .231, .035, .411)], m.coal)
    lift.spindle((-.122, -.061, .380), (.122, -.061, .380), .028, m.steel, 24)
    lift.spindle((0, .097, .365), (0, .108, .310), .028, m.shell, 20, .002)
    lift.beam((.058, .012, .36), (.195, .074, .338), .012, .009, m.zinc)
    lift.box((.205, .078, .338), (.060, .041, .013), m.shell, .012, .003)
    for z, top, r, mat in ((.086, .161, .057, m.coal), (.161, .173, .046, m.zinc),
                           (.173, .267, .036, m.shell), (.267, .278, .037, m.rubber),
                           (.278, .346, .022, m.satin), (.336, .354, .043, m.steel)):
        lift.spindle(z*Z, top*Z, r, mat, 28, .0015)
    lift.make('CHAIR_gas_lift_synchro_tilt', center, rot)
    base = _Part()
    for i, swivel in enumerate((.37, -.71, .18, 1.08, -.22)):
        theta = 2*pi*i/5+.29
        radial = np.array((cos(theta), sin(theta), 0.))
        along = np.cross(Z, radial)
        base.rail([d*radial+h*Z for d, h in ((.030, .133), (.089, .135),
                   (.184, .119), (.267, .094), (.304, .085), (.321, .084))],
                  [(.035, .022), (.032, .019), (.026, .016),
                   (.022, .015), (.020, .014), (.015, .011)], along, m.steel, 10)
        king = .307*radial
        base.spindle(king+.056*Z, king+.098*Z, .017, m.coal, 16, .002)
        base.spindle(king+.050*Z, king+.070*Z, .010, m.zinc, 12)
        trail = cos(swivel)*radial+sin(swivel)*along
        axle = np.cross(Z, trail)
        hub = king-.023*trail+.033*Z
        base.beam(king+.059*Z, hub, .014, .030, m.shell, axle, .005)
        base.spindle(hub-.026*axle, hub+.026*axle, .010, m.zinc, 12)
        for side in (-1, 1):
            a = side*axle
            base.spindle(hub+.008*a, hub+.024*a, .033, m.rubber, 20, .002, along=Z)
            base.spindle(hub+.024*a, hub+.026*a, .023, m.shell, 18, along=Z)
            base.spindle(hub+.026*a, hub+.027*a, .008, m.zinc, 12, along=Z)
    base.make('CHAIR_five_spoke_twin_casters', center, rot)


def build():
    """Build inside the director's current section and restore its active layer."""
    layer = bpy.context.view_layer
    parent = layer.active_layer_collection
    furniture = bpy.data.collections.new('FURNITURE')
    parent.collection.children.link(furniture)
    layer.active_layer_collection = parent.children[furniture.name]
    try:
        materials = _materials()
        for construct in (_desk, _cabinet, _tablet, _monitor, _remote, _lamp, _chair):
            construct(materials)
    finally:
        layer.active_layer_collection = parent
    return furniture
