"""Blender 4.0+: the building-site props that must have exact pivots, thin lattice or seamless tiling.

blender --background --factory-startup --python tools/blender/generate_site_props.py -- [--only <asset-id>]

Text-to-3D melts thin lattice and cannot promise a pivot on the slewing axis, so the cranes, the
scaffold module, the hoarding, the brick and timber piles and the lorry are authored here. Everything else on a site comes
from import_generated_asset.py. Source axes +Z up, front -Y, metres.

Cranes: node `mast` is static, node `jib` turns about the vertical axis through its own origin, and the
empty `hook` is a child of `jib`, so its translation is relative to the slewing axis.
"""
import bpy, json, math, sys
import numpy as np
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]; sys.path.insert(0, str(Path(__file__).resolve().parent)); from glb_webp import convert as webp; from works_kit import motion, pack_motion, write_motion, STILL
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; ONLY = ARGS[ARGS.index('--only') + 1] if '--only' in ARGS else None
WORK = ROOT / 'artifacts/generated-textures'; WORK.mkdir(parents=True, exist_ok=True)

# ---------- one 128 px atlas: two 64 px patterns above eight 32 px swatches ----------
SWATCH = {'pine': (0, (.70, .55, .36)), 'timber': (1, (.42, .33, .24)), 'steel': (2, (.55, .57, .58)), 'iron': (3, (.17, .16, .16)),
          'yellow': (4, (.74, .55, .16)), 'concrete': (5, (.58, .56, .52)), 'rope': (6, (.50, .43, .31)), 'brick': (7, (.55, .27, .19))}


def atlas(path, size, paint={}):
    rng = np.random.default_rng(7); image = np.zeros((128, 128, 3))
    for row in range(8):                                             # brick courses, running bond
        for column in range(-1, 4):
            x = column * 16 + (8 if row % 2 else 0); tone = np.array((.56, .28, .20)) * rng.uniform(.78, 1.14)
            image[row * 8:row * 8 + 8, max(0, x):max(0, min(64, x + 16))] = (.40, .33, .28); image[row * 8 + 1:row * 8 + 8, max(0, x + 1):max(0, min(64, x + 16))] = tone
    for board in range(8):                                           # vertical fence boards
        image[:64, 64 + board * 8:72 + board * 8] = np.array((.52, .43, .32)) * rng.uniform(.8, 1.12); image[:64, 64 + board * 8] = (.20, .16, .12)
    for name, (index, colour) in SWATCH.items(): colour = paint.get(name, colour); row, column = divmod(index, 4); image[64 + row * 32:96 + row * 32, column * 32:column * 32 + 32] = colour
    grain = np.repeat(rng.normal(0, .035, (128, 16)), 8, axis=1) + rng.normal(0, .025, (128, 128)); image = np.clip(image + grain[..., None], 0, 1)
    while image.shape[0] > size: image = (image[::2, ::2] + image[1::2, ::2] + image[::2, 1::2] + image[1::2, 1::2]) / 4
    data = bpy.data.images.new('atlas', size, size); data.pixels.foreach_set(np.concatenate([image, np.ones((size, size, 1))], axis=2)[::-1].astype(np.float32).ravel()); data.filepath_raw = str(path); data.file_format = 'PNG'; data.save(); bpy.data.images.remove(data)


def region(name):
    if name == 'bricks': return (0, .5, .5, 1)
    if name == 'boards': return (.5, .5, 1, 1)
    row, column = divmod(SWATCH[name][0], 4); return (column * .25 + .05, .25 - row * .25 + .05, column * .25 + .2, .45 - row * .25)


class Part:
    """A flat-shaded mesh whose faces are mapped into the atlas."""
    def __init__(self): self.verts, self.faces, self.uvs = [], [], []

    def quad(self, corners, tex, span=(0, 0, 1, 1)):
        u0, v0, u1, v1 = region(tex); base = len(self.verts); self.verts += [tuple(c) for c in corners]; self.faces.append(tuple(range(base, base + len(corners))))
        a, b, c, d = span; at = [(a, b), (c, b), (c, d), (a, d)] if len(corners) == 4 else [(.5 + .5 * math.cos(math.tau * i / len(corners)), .5 + .5 * math.sin(math.tau * i / len(corners))) for i in range(len(corners))]; self.uvs += [(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v) for u, v in at]

    def box(self, low, high, tex, bottom=False, ends=None):
        x0, y0, z0 = low; x1, y1, z1 = high; p = lambda x, y, z: (x, y, z)
        self.quad([p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1)], tex); self.quad([p(x1, y1, z0), p(x0, y1, z0), p(x0, y1, z1), p(x1, y1, z1)], tex)
        self.quad([p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1)], ends or tex); self.quad([p(x0, y1, z0), p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1)], ends or tex)
        self.quad([p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)], tex)
        if bottom: self.quad([p(x0, y1, z0), p(x1, y1, z0), p(x1, y0, z0), p(x0, y0, z0)], tex)

    def bar(self, a, b, width, tex, sides=4, caps=False):
        a, b = Vector(a), Vector(b); axis = (b - a).normalized(); up = Vector((0, 0, 1)) if abs(axis.z) < .95 else Vector((0, 1, 0)); u = axis.cross(up).normalized(); v = axis.cross(u); ring = [math.tau * (i + .5) / sides for i in range(sides)]; r = width / 2 / math.cos(math.pi / sides) if sides == 4 else width / 2
        off = [(u * math.cos(t) + v * math.sin(t)) * r for t in ring]
        for i in range(sides): j = (i + 1) % sides; self.quad([a + off[i], a + off[j], b + off[j], b + off[i]], tex)
        if caps: self.quad([b + o for o in off], tex); self.quad([a + o for o in reversed(off)], tex)

    def make(self, name, material):
        mesh = bpy.data.meshes.new(name); mesh.from_pydata(self.verts, [], self.faces); layer = mesh.uv_layers.new()
        for loop in mesh.loops: layer.data[loop.index].uv = self.uvs[loop.vertex_index]
        mesh.materials.append(material); mesh.update(); obj = bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(obj); return obj


# ---------- assets: each returns (parts {node: Part}, node positions {node: position}, empties {name: (parent, position)}) ----------
def derrick(lod):
    mast, jib = Part(), Part(); sides = 4
    for x, y in ((0, 2.6), (2.4, -1.2), (-2.4, -1.2)):               # three sleepers and raking legs that keep the post upright
        mast.bar((0, 0, .15), (x, y, .15), .28, 'timber', 4, lod == 0); mast.bar((x * .94, y * .94, .25), (0, y * .02, 8.6), .17, 'timber', 4 if lod == 0 else 3)
    mast.bar((0, 0, 0), (0, 0, 9.0), .32, 'timber', 4, lod == 0)
    if lod == 0:
        for z in (2.6, 5.4):
            s = 1 - z / 8.6; feet = [Vector((x * .94 * s, y * .94 * s, z)) for x, y in ((0, 2.6), (2.4, -1.2), (-2.4, -1.2))]
            for i in range(3): mast.bar(feet[i], feet[(i + 1) % 3], .10, 'timber')
        mast.bar((-.75, 1.15, .95), (.75, 1.15, .95), .42, 'rope', 8, True)      # winch drum with cheeks and crank
        for x in (-.8, .8): mast.bar((x, 1.15, .3), (x, 1.15, 1.25), .16, 'timber', 4, True)
        for x in (-1.0, 1.0): mast.bar((x, 1.15, .95), (x, 1.5, 1.25), .06, 'iron')
        mast.bar((0, 1.15, 1.1), (0, .1, 8.9), .04, 'rope', 3)
        for z in (.9, 4, 8.8): mast.box((-.19, -.19, z), (.19, .19, z + .10), 'iron')
    # The boom stands above the legs' heads and turns freely through 360 degrees.
    jib.bar((0, 0, 0), (0, 0, 2.6), .20, 'timber', 4, lod == 0); tip = Vector((0, -6.2, 3.0)); jib.bar((0, .9, -.08), tip, .20, 'timber', 4, lod == 0); jib.bar((0, 0, 2.55), tip, .05, 'rope', 3); jib.bar((0, 0, 2.55), (0, .9, -.05), .05, 'rope', 3)
    jib.bar(tip, tip - Vector((0, 0, 3.4)), .045, 'rope', 3); foot = tip.z - 3.4
    if lod == 0:
        jib.box((-.24, -.24, -.12), (.24, .24, .10), 'iron', True); jib.bar((-.10, tip.y, tip.z - .1), (.10, tip.y, tip.z - .1), .42, 'iron', 8, True)
        jib.box((-.10, tip.y - .10, foot), (.10, tip.y + .10, foot + .36), 'iron', True); jib.bar((0, tip.y, foot), (0, tip.y + .10, foot - .22), .06, 'iron'); jib.bar((0, tip.y + .10, foot - .22), (0, tip.y - .06, foot - .30), .06, 'iron')
    else: jib.box((-.1, tip.y - .1, foot - .3), (.1, tip.y + .1, foot + .3), 'iron')
    return {'mast': mast, 'jib': jib}, {'jib': (0, 0, 9.15)}, {'hook': ('jib', (0, tip.y, foot - .30))}


def tower_crane(lod):
    mast, jib = Part(), Part(); h, w, top = 18.0, .6, 18.0; corners = [(-w, -w), (w, -w), (w, w), (-w, w)]
    mast.bar((-2.4, -2.4, .18), (2.4, 2.4, .18), .34, 'iron', 4, lod == 0); mast.bar((-2.4, 2.4, .18), (2.4, -2.4, .18), .34, 'iron', 4, lod == 0)
    for x, y in ((-1.25, 0), (1.25, 0)): mast.box((x - .45, -1.0, .36), (x + .45, 1.0, 1.5), 'concrete')
    for x, y in corners: mast.bar((x, y, .2), (x, y, h), .14, 'yellow', 4 if lod == 0 else 3)
    bays = 12 if lod == 0 else 3; step = (h - .6) / bays
    for i in range(bays):
        for k in range(4):
            a, b = corners[k], corners[(k + 1) % 4]; low, high = .6 + i * step, .6 + (i + 1) * step
            if i % 2: a, b = b, a
            mast.bar((*a, low), (*b, high), .07 if lod == 0 else .10, 'yellow', 3)
            if lod == 0 and i % 2: mast.bar((*a, high), (*b, high), .07, 'yellow', 3)
    mast.box((-.75, -.75, h), (.75, .75, h + .25), 'iron', True)
    # Jib along -Y, counter-jib along +Y, everything relative to the slewing axis at the top of the mast.
    reach, back, deck = -14.0, 5.2, .45; bays = 13 if lod == 0 else 4; step = (reach + .6) / bays; ridge = deck + .85
    for x in (-.45, .45): jib.bar((x, back, deck), (x, reach, deck), .12, 'yellow', 4 if lod == 0 else 3)
    jib.bar((0, -.6, ridge), (0, reach + .5, ridge), .12, 'yellow', 4 if lod == 0 else 3)
    for i in range(bays):
        y0, y1 = -.6 + i * step, -.6 + (i + 1) * step; middle = (y0 + y1) / 2
        for x in (-.45, .45) if lod == 0 else ((-.45,) if i % 2 else (.45,)):
            jib.bar((x, y0, deck), (0, middle, ridge), .06 if lod == 0 else .09, 'yellow', 3)
            if lod == 0: jib.bar((0, middle, ridge), (x, y1, deck), .06, 'yellow', 3)
        if lod == 0: jib.bar((-.45, y0, deck), (.45, y1, deck), .06, 'yellow', 3)
    head = 3.6
    for x in (-.45, .45): jib.bar((x, -.5, deck), (0, 0, head), .12, 'yellow', 3); jib.bar((x, .6, deck), (0, 0, head), .12, 'yellow', 3) if lod == 0 else None
    jib.bar((0, 0, head), (0, reach * .62, ridge), .05, 'iron', 3); jib.bar((0, 0, head), (0, back - .4, deck), .05, 'iron', 3)
    jib.box((-.6, back - 1.5, deck - .75), (.6, back - .1, deck + .45), 'concrete', True); jib.box((-.55, .9, deck), (.55, 2.4, deck + .06), 'steel') if lod == 0 else None
    jib.box((.55, -1.35, -.05), (1.45, .15, 1.6), 'steel', True)
    if lod == 0: jib.box((.60, -1.39, .65), (1.40, -1.35, 1.35), 'iron'); jib.box((1.45, -1.2, .65), (1.49, 0, 1.35), 'iron')
    y = -10.0; foot = -6.5
    if lod == 0: jib.box((-.5, y - .45, deck - .22), (.5, y + .45, deck - .08), 'iron', True)
    for x in (-.12, .12) if lod == 0 else (0,): jib.bar((x, y, deck - .2), (x, y, foot + .3), .04, 'iron', 3)
    jib.box((-.18, y - .12, foot - .1), (.18, y + .12, foot + .35), 'iron', True)
    if lod == 0: jib.bar((0, y, foot - .1), (0, y + .12, foot - .35), .07, 'iron'); jib.bar((0, y + .12, foot - .35), (0, y - .08, foot - .42), .07, 'iron')
    return {'mast': mast, 'jib': jib}, {'jib': (0, 0, top + .25)}, {'hook': ('jib', (0, y, foot - .42))}


def scaffold(lod):
    """2.5 m bay, 1.0 m deep, one 2.0 m lift. Repeat every 2.5 m along X and 2.0 m upwards; the wall side is +Y."""
    p = Part(); near, far = -.5, .5; sides = 4 if lod == 0 else 3
    for x in (-1.25, 1.25) if lod == 0 else (-1.25,):
        for y in (near, far): p.bar((x, y, 0), (x, y, 2.0), .09, 'pine', sides)
        p.bar((x, near, 1.84), (x, far, 1.84), .08, 'pine', sides)
    for y in (near, far) if lod == 0 else (near,): p.bar((-1.25, y, 1.80), (1.25, y, 1.80), .08, 'pine', sides)
    p.bar((-1.25, near, .95), (1.25, near, .95), .07, 'pine', sides); p.bar((-1.25, near - .06, .05), (1.25, near - .06, 1.8), .07, 'pine', sides)
    if lod == 0:
        for k in range(4): y = -.46 + k * .235; p.box((-1.25 + k % 2 * .06, y, 1.89), (1.25 - (k + 1) % 2 * .05, y + .215, 1.94), 'timber', True)
    else: p.box((-1.25, -.46, 1.89), (1.25, .46, 1.94), 'timber', True)
    return {'RF_Site_Scaffold': p}, {}, {'module_next_x': (None, (2.5, 0, 0)), 'module_next_y': (None, (0, 0, 2.0))}


def hoarding(lod):
    """2.5 m fence segment along X, street side -Y. Repeat every 2.5 m; the post stands at the left end."""
    p = Part(); p.box((-1.25, -.02, .06), (1.25, .02, 1.85), 'boards', False, 'timber')
    if lod == 0:
        p.bar((-1.19, .09, 0), (-1.19, .09, 1.95), .12, 'timber', 4, True); p.bar((-1.19, .1, 1.5), (-1.19, .85, .03), .08, 'timber')
        for z in (.45, 1.45): p.bar((-1.25, .06, z), (1.25, .06, z), .08, 'pine')
        p.box((-1.25, -.06, 1.85), (1.25, .06, 1.90), 'timber', True)
    return {'RF_Site_Hoarding': p}, {}, {'module_next_x': (None, (2.5, 0, 0))}


def brick_pile(lod):
    p = Part(); rng = np.random.default_rng(3)
    if lod: p.box((-.75, -.5, 0), (.75, .5, .95), 'bricks'); return {'RF_Site_Bricks': p}, {}, {}
    for y in (-.32, .32): p.box((-.8, y - .06, 0), (.8, y + .06, .10), 'timber')
    p.box((-.75, -.5, .10), (.75, .5, .88), 'bricks')
    for x0, x1, y0, y1, z in ((-.75, .30, -.5, .5, 1.06), (-.75, -.22, -.5, .22, 1.24)): p.box((x0, y0, z - .19), (x1, y1, z), 'bricks')
    for _ in range(9):                                               # loose bricks at the foot and on top
        x, y = (rng.uniform(.95, 1.35), rng.uniform(-.55, .5)); a = rng.uniform(0, math.pi); d = Vector((math.cos(a), math.sin(a), 0)) * .125; p.bar(Vector((x, y, .06)) - d, Vector((x, y, .06)) + d, .115, 'brick', 4, True)
    for x, y in ((.05, .1), (.12, -.3), (-.45, .36)): p.bar((x - .12, y, 1.115 if x > -.3 else 1.115), (x + .12, y + .05, 1.115), .11, 'brick', 4, True)
    return {'RF_Site_Bricks': p}, {}, {}


def timber_stack(lod):
    """Sawn planks in layers on bearers, 4.2 m long along Y."""
    p = Part(); rng = np.random.default_rng(5)
    if lod: p.box((-.7, -2.1, .1), (.7, 2.1, .95), 'pine'); p.box((-.7, -1.4, 0), (.7, -1.25, .1), 'timber'); p.box((-.7, 1.25, 0), (.7, 1.4, .1), 'timber'); return {'RF_Site_Timber': p}, {}, {}
    for y in (-1.35, 0, 1.35): p.box((-.75, y - .07, 0), (.75, y + .07, .10), 'timber')
    z = .10
    for layer, planks in enumerate((5, 5, 5, 4)):
        width = 1.4 / 5; left = -.7 + rng.uniform(0, .2) if planks < 5 else -.7
        for k in range(planks): shift, high = rng.uniform(-.10, .10), .16; x = left + k * width; p.box((x + .01, -2.1 + shift, z), (x + width - .015, 2.1 + shift, z + high), 'pine' if (k + layer) % 3 else 'timber')
        z += .16
        if layer < 3:
            for y in (-1.2, 1.2): p.box((-.72, y - .04, z), (.72, y + .04, z + .05), 'timber')
            z += .05
    p.bar((-.45, -1.7, z + .06), (.35, 1.9, z + .06), .12, 'pine', 4, True); return {'RF_Site_Timber': p}, {}, {}


def lorry(lod):
    """Plain bonneted flatbed of about 1960, front +Y (forward_probe), loaded with concrete blocks. No badge, no lettering."""
    p = Part(); sides = 10 if lod == 0 else 6
    for x in (-.86, .86):
        for y in (-1.75, 1.95):
            w = .30 if y > 0 else .42; p.bar((x - w / 2, y, .46), (x + w / 2, y, .46), .92, 'iron', sides, True)
            if lod == 0: p.bar((x + math.copysign(w / 2, x), y, .46), (x + math.copysign(w / 2 + .03, x), y, .46), .42, 'steel', 8, True)
    if lod: p.box((-.95, .75, .55), (.95, 2.05, 2.05), 'yellow', True); p.box((-.8, 2.05, .55), (.8, 2.95, 1.35), 'yellow', True); p.box((-1.1, -3.0, .95), (1.1, .65, 1.75), 'timber', True); p.box((-.9, .73, 1.4), (.9, 2.08, 1.85), 'iron'); return {'RF_Site_Lorry': p}, {}, {'forward_probe': (None, (0, 1, 0))}
    p.box((-.42, -2.9, .55), (.42, 2.8, .80), 'iron', True)                       # chassis
    def loft(rings, tex):                                                         # rounded cab and bonnet from cross sections along Y
        for (y0, r0), (y1, r1) in zip(rings, rings[1:]):
            for i in range(len(r0)): j = (i + 1) % len(r0); p.quad([(r0[i][0], y0, r0[i][1]), (r0[j][0], y0, r0[j][1]), (r1[j][0], y1, r1[j][1]), (r1[i][0], y1, r1[i][1])], tex)
        p.quad([(x, rings[-1][0], z) for x, z in rings[-1][1]], tex); p.quad([(x, rings[0][0], z) for x, z in rings[0][1][::-1]], tex)
    def ring(w, low, high, c): return [(-w, low), (-w, high - c), (-w + c, high), (w - c, high), (w, high - c), (w, low)]
    loft([(.72, ring(.95, .70, 2.12, .22)), (1.62, ring(.95, .70, 2.12, .22)), (2.02, ring(.90, .70, 1.42, .18)), (2.80, ring(.72, .70, 1.32, .20)), (2.96, ring(.62, .74, 1.20, .16))], 'yellow')
    p.quad([(-.72, 1.70, 2.02), (-.76, 1.99, 1.50), (.76, 1.99, 1.50), (.72, 1.70, 2.02)], 'iron')   # windscreen
    for s in (-1, 1):
        side = [(s * .965, .95, 1.42), (s * .965, 1.62, 1.42), (s * .965, 1.55, 1.88), (s * .965, .95, 1.88)]; p.quad(side if s > 0 else side[::-1], 'iron')
        p.box((min(s * .66, s * 1.02), 1.42, .86), (max(s * .66, s * 1.02), 2.48, 1.02), 'yellow', True); p.box((min(s * .72, s * 1.0), 1.0, .50), (max(s * .72, s * 1.0), 1.42, .60), 'iron', True)
        p.bar((s * .66, 2.80, 1.08), (s * .66, 2.99, 1.08), .24, 'concrete', 8, True)
    p.box((-.40, 2.955, .80), (.40, 2.985, 1.12), 'iron'); p.box((-.95, 2.98, .56), (.95, 3.08, .72), 'steel', True)      # grille, bumper
    p.box((-1.12, -3.0, .95), (1.12, .62, 1.05), 'timber', True)
    for x in (-1.12, 1.06): p.box((x, -3.0, 1.05), (x + .06, .62, 1.55), 'boards', False, 'timber')
    p.box((-1.12, -3.0, 1.05), (1.12, -2.94, 1.55), 'timber'); p.box((-1.12, .56, 1.05), (1.12, .62, 1.95), 'boards', False, 'timber')
    for k, y in enumerate((-2.8, -1.95, -1.1, -.25)):
        for i, x in enumerate((-1.0, -.32, .36)): p.box((x, y, 1.05), (x + .62, y + .78, 1.62 + .22 * ((k + i) % 2)), 'concrete')
    return {'RF_Site_Lorry': p}, {}, {'forward_probe': (None, (0, 1, 0))}


PAINT = {'site-lorry-1960': {'yellow': (.24, .36, .47)}}
ASSETS = {'site-lorry-1960': (lorry, (800, 150), (2.6, 2.4, 6.4)), 'site-timber-stack': (timber_stack, (420, 40), (2, 1.5, 5)), 'site-derrick-1900': (derrick, (600, 150), (6, 13, 13.5)), 'site-tower-crane-1960': (tower_crane, (1500, 280), (6, 23, 20.5)),
          'site-scaffold-module': (scaffold, (160, 60), (2.8, 2.2, 1.4)), 'site-hoarding-fence': (hoarding, (80, 20), (2.7, 2.1, 1.3)), 'site-brick-pile': (brick_pile, (240, 20), (2.6, 1.5, 1.4))}


def crane_motion(slew, turn, angle, tip, drop, hoist):
    """Jib swings about the mast axis; everything below the rope's upper end also travels up and down, so the rope stretches."""
    top = (0, 0, slew); jib = motion('swing', top, (0, 0, 1), turn, angle); hook = motion('slide', (0, tip, drop), (0, 0, 1), turn * 3.7, hoist, 1.1, ((0, 0, 0), turn, angle))
    return [(lambda node, at: node == 'jib' and abs(at.y - tip) < .3 and at.z < drop + .8, hook, 'slide_hook'), (lambda node, at: node == 'jib', jib, 'swing_jib')]


MOTION = {'site-derrick-1900': crane_motion(9.15, .11, 1.25, -6.2, 8.45, 1.1), 'site-tower-crane-1960': crane_motion(18.25, .07, 1.5, -10.0, 11.33, 2.6)}


def build(name, lod):
    for collection in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.images):
        for item in list(collection): collection.remove(item)
    texture = WORK / f'{name}_lod{lod}.png'; atlas(texture, 64 if lod else 128, PAINT.get(name, {})); value = bpy.data.materials.new('RF_Site_Authored'); value.use_nodes = True; value.use_backface_culling = True; shader = value.node_tree.nodes['Principled BSDF']; shader.inputs['Roughness'].default_value = .9; shader.inputs['Metallic'].default_value = 0
    image = bpy.data.images.load(str(texture)); image.pack(); node = value.node_tree.nodes.new('ShaderNodeTexImage'); node.image = image; value.node_tree.links.new(node.outputs['Color'], shader.inputs['Base Color'])
    parts, places, empties = ASSETS[name][0](lod); made = {}; crane = name in MOTION
    for node_name, part in parts.items(): made[node_name] = part.make(node_name, value); made[node_name].location = places.get(node_name, (0, 0, 0))
    if crane:                                                         # both meshes carry the attributes, so they can still be merged by material
        table = MOTION[name]
        for node_name, obj in made.items():
            place = Vector(places.get(node_name, (0, 0, 0))); values = []
            for vertex in obj.data.vertices:
                at = vertex.co + place; values.append(next((move for test, move, _label in table if test(node_name, at)), STILL))
            write_motion(obj.data, values); names = [(label, move) for test, move, label in table if any(v is move for v in values)]
            obj['rf_animated'] = json.dumps([{'name': label, 'kind': label.split('_')[0], **{k: [round(float(x), 4) for x in v] for k, v in move.items()}} for label, move in names])
    for node_name, (parent, position) in {'ground_origin': (None, (0, 0, 0)), **empties}.items():
        obj = bpy.data.objects.new(node_name, None); bpy.context.collection.objects.link(obj); obj.location = position
        if parent: obj.parent = made[parent]
    path = ROOT / 'assets/runtime/models/site' / f'{name}_lod{lod}.glb'; path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True, export_animations=False, export_cameras=False, export_lights=False, export_attributes=True, export_colors=False, export_extras=True); webp(path, 82, None); pack_motion(path) if crane else None
    print('RF_SITE', name, 'lod', lod, 'triangles', sum(len(p.vertices) - 2 for o in made.values() for p in o.data.polygons), 'bytes', path.stat().st_size); return ['ground_origin', *(['mast', 'jib', 'hook'] if 'jib' in parts else [n for n in empties])]


pack = ROOT / 'assets/runtime/packs/norway.json'; manifest = json.loads(pack.read_text())
for name, (_make, limits, size) in ASSETS.items():
    if ONLY and name != ONLY: continue
    required = [build(name, lod) for lod in (0, 1)][0]
    entry = {'id': name, 'kind': 'infrastructure', 'requiredNodes': required, 'maxDimensionsM': size, 'lods': [{'path': f'/models/site/{name}_lod{lod}.glb', 'maxTriangles': limits[lod], 'maxBytes': ((160_000, 40_000) if name in MOTION else (90_000, 30_000))[lod]} for lod in (0, 1)]}
    manifest['assets'] = [a for a in manifest['assets'] if a['id'] != name] + [entry]
pack.write_text(json.dumps(manifest, indent=2) + '\n')
