"""Blender 4.0+: the works railway. A small 0-4-0 tank engine and the wagons of a plant's own track.

blender --background --factory-startup --python tools/blender/generate_works_railway.py -- [--only <asset-id>]

Authored here, not generated: flat panels in a handful of plain colours, hard edges, one material and one
128 px atlas (64 px for the far level). The vehicles are scenery: they run on the works' own track as one rigid
rake, so wheels do not turn and nothing is animated. Source axes +Z up, length along Y, front -Y, metres; the
origin lies on the rail head in the middle of the vehicle. Standard gauge.

Era variants (a diesel shunter for 1960) are further entries of ASSETS; the renderer picks by year.
"""
import bpy, json, math, sys
import numpy as np
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]; sys.path.insert(0, str(Path(__file__).resolve().parent)); from glb_webp import convert as webp
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; ONLY = ARGS[ARGS.index('--only') + 1] if '--only' in ARGS else None
WORK = ROOT / 'artifacts/generated-textures'; WORK.mkdir(parents=True, exist_ok=True)

# ---------- one atlas of sixteen plain swatches, 32 px each ----------
SWATCH = {'black': (.085, .085, .095), 'green': (.10, .27, .17), 'red': (.60, .11, .09), 'steel': (.40, .42, .44), 'rust': (.33, .19, .13), 'hot': (1.0, .52, .10),
          'brass': (.74, .58, .22), 'timber': (.40, .30, .21), 'coal': (.05, .05, .055), 'glass': (.10, .15, .18), 'rod': (.62, .63, .64), 'wheel': (.15, .14, .14),
          'cream': (.82, .76, .56), 'grey': (.27, .28, .30), 'ore': (.44, .27, .20), 'glow': (.95, .30, .06)}
ORDER = list(SWATCH)


def atlas(path, size):
    """Plain colours with the faintest grain: nothing that reads as a blotch at any distance."""
    rng = np.random.default_rng(11); image = np.zeros((128, 128, 3))
    for index, name in enumerate(ORDER): row, column = divmod(index, 4); image[row * 32:row * 32 + 32, column * 32:column * 32 + 32] = SWATCH[name]
    image = np.clip(image * (1 + rng.normal(0, .012, (128, 128))[..., None]), 0, 1)
    while image.shape[0] > size: image = (image[::2, ::2] + image[1::2, ::2] + image[::2, 1::2] + image[1::2, 1::2]) / 4
    data = bpy.data.images.new('atlas', size, size); data.pixels.foreach_set(np.concatenate([image, np.ones((size, size, 1))], axis=2)[::-1].astype(np.float32).ravel()); data.filepath_raw = str(path); data.file_format = 'PNG'; data.save()


def region(name):
    row, column = divmod(ORDER.index(name), 4); return (column * .25 + .06, .75 - row * .25 + .06, column * .25 + .19, 1 - row * .25 - .06)


class Part:
    """A flat-shaded mesh whose faces are mapped into the atlas."""
    def __init__(self): self.verts, self.faces, self.uvs = [], [], []

    def quad(self, corners, tex):
        u0, v0, u1, v1 = region(tex); base = len(self.verts); self.verts += [tuple(c) for c in corners]; self.faces.append(tuple(range(base, base + len(corners))))
        at = [(0, 0), (1, 0), (1, 1), (0, 1)] if len(corners) == 4 else [(.5 + .5 * math.cos(math.tau * i / len(corners)), .5 + .5 * math.sin(math.tau * i / len(corners))) for i in range(len(corners))]
        self.uvs += [(u0 + (u1 - u0) * a, v0 + (v1 - v0) * b) for a, b in at]

    def box(self, low, high, tex, bottom=False, top=None):
        x0, y0, z0 = low; x1, y1, z1 = high
        self.quad([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], tex); self.quad([(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], tex)
        self.quad([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], tex); self.quad([(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], tex)
        self.quad([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], top or tex)
        if bottom: self.quad([(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], tex)

    def tube(self, a, b, ra, rb, tex, sides=10, cap_a=None, cap_b=None):
        """A round or tapered body from a to b; caps are named by their swatch."""
        a, b = Vector(a), Vector(b); axis = (b - a).normalized(); up = Vector((0, 0, 1)) if abs(axis.z) < .95 else Vector((0, 1, 0)); u = axis.cross(up).normalized(); v = axis.cross(u)
        ring = [math.tau * (i + .5) / sides for i in range(sides)]; off = [u * math.cos(t) + v * math.sin(t) for t in ring]
        for i in range(sides): j = (i + 1) % sides; self.quad([a + off[i] * ra, a + off[j] * ra, b + off[j] * rb, b + off[i] * rb], tex)
        if cap_b: self.quad([b + o * rb for o in off], cap_b)
        if cap_a: self.quad([a + o * ra for o in reversed(off)], cap_a)

    def make(self, name, material):
        mesh = bpy.data.meshes.new(name); mesh.from_pydata(self.verts, [], self.faces); layer = mesh.uv_layers.new()
        for loop in mesh.loops: layer.data[loop.index].uv = self.uvs[loop.vertex_index]
        mesh.materials.append(material); mesh.update(); obj = bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(obj); return obj


GAUGE = 1.435 / 2


def wheelset(p, y, radius, lod, spokes=True, wagon=False):
    """Two wheels on the rail head and their axle; the tyre is steel, the centre dark. Far wagons carry plain discs."""
    sides = (8 if wagon else 12) if lod == 0 else 6
    if wagon and lod:
        for s in (-1, 1): disc = [(s * (GAUGE + .07), y + math.cos(math.tau * i / 6) * radius, radius + math.sin(math.tau * i / 6) * radius) for i in range(6)]; p.quad(disc[::s], 'wheel')
        return
    for s in (-1, 1):
        x = s * GAUGE; inner, outer = x - s * .06, x + s * .07
        p.tube((min(inner, outer), y, radius), (max(inner, outer), y, radius), radius, radius, 'steel', sides, 'wheel' if s < 0 else None, 'wheel' if s > 0 else None)
        if lod == 0 and spokes: p.tube((outer, y, radius), (outer + s * .03, y, radius), radius * .32, radius * .28, 'rod', 8, 'rod' if s < 0 else None, 'rod' if s > 0 else None)
    if lod == 0: p.tube((-GAUGE, y, radius), (GAUGE, y, radius), .07, .07, 'wheel', 4)


def buffers(p, y, front, lod, height=1.05, beam='red', wagon=False):
    """A buffer beam with two buffers and a coupling hook, at one end; `front` is -1 toward -Y."""
    p.box((-1.2, min(y, y + front * .14), height - .22), (1.2, max(y, y + front * .14), height + .22), beam, lod == 0)
    if wagon and lod: return
    for x in (-.86, .86):
        tip = y + front * .62
        if lod == 0: p.tube((x, y + front * .14, height), (x, tip - front * .08, height), .08, .08, 'grey', 4 if wagon else 6); p.tube((x, tip - front * .08, height), (x, tip, height), .21, .21, 'rod', 6 if wagon else 8, 'rod', 'rod')
        else: p.box((x - .15, min(y, tip), height - .15), (x + .15, max(y, tip), height + .15), 'grey')
    if lod == 0 and not wagon: p.box((-.05, min(y, y + front * .42), height - .16), (.05, max(y, y + front * .42), height - .04), 'wheel', True)


def shunter(lod):
    """A saddle-tank 0-4-0, some 7 m over buffers: black smokebox and frames, green tank and cab, red beams, brass dome."""
    p = Part(); r = .62; back, fore = 2.75, -2.75                    # frame ends; the cab is at +Y
    p.box((-.58, fore, .50), (.58, back, 1.10), 'black', True)                                     # frames between the wheels
    p.box((-1.2, fore, 1.10), (1.2, back, 1.18), 'grey', True)                                     # running plate above them
    for y in (-1.05, 1.05): wheelset(p, y, r, lod)
    for s in (-1, 1):                                                                              # outside cylinders, slide bars, coupling rods
        x = s * 1.04
        if lod == 0:
            p.tube((x, -2.45, .62), (x, -1.75, .62), .24, .24, 'black', 8, 'rod', 'black'); p.box((min(x - .04, x + .04), -1.75, .58), (max(x - .04, x + .04), -1.05, .66), 'rod', True)
            p.box((x + s * .08 - .035, -1.12, r - .07), (x + s * .08 + .035, 1.12, r + .07), 'rod', True)
            for y in (-1.05, 1.05): p.tube((x + s * .04 if s > 0 else x + s * .13, y, r), (x + s * .13 if s > 0 else x + s * .04, y, r), .09, .09, 'rod', 6, 'rod', 'rod')
        else: p.box((min(x - .2, x + .2), -2.45, .40), (max(x - .2, x + .2), -1.75, .84), 'black', True)
    sides = 12 if lod == 0 else 6; axis = 1.92                                                     # boiler centre line
    p.tube((0, -2.55, axis), (0, -1.75, axis), .66, .66, 'black', sides, 'black')                  # smokebox
    if lod == 0: p.tube((0, -2.59, axis), (0, -2.55, axis), .50, .52, 'grey', 12, 'grey'); p.tube((0, -2.63, axis), (0, -2.59, axis), .06, .06, 'brass', 6, 'brass')
    p.tube((0, -1.75, axis), (0, 1.05, axis), .60, .60, 'black', sides)
    # The saddle tank wraps the boiler: flat flanks, chamfered shoulders, a flat top.
    w, low, top, c = .86, 1.62, 2.74, .26; y0, y1 = -1.62, .92
    ring = [(-w, low), (-w, top - c), (-w + c, top), (w - c, top), (w, top - c), (w, low)]
    for i in range(5): (xa, za), (xb, zb) = ring[i], ring[i + 1]; p.quad([(xa, y0, za), (xb, y0, zb), (xb, y1, zb), (xa, y1, za)], 'green')
    p.quad([(x, y0, z) for x, z in ring], 'green'); p.quad([(x, y1, z) for x, z in reversed(ring)], 'green')
    if lod == 0:
        for s in (-1, 1): p.box((min(s * .865, s * .875), y0 + .12, low + .12), (max(s * .865, s * .875), y1 - .12, low + .17), 'cream'); p.box((min(s * .865, s * .875), y0 + .12, top - c - .12), (max(s * .865, s * .875), y1 - .12, top - c - .07), 'cream')
        p.tube((0, .25, top), (0, .25, top + .10), .16, .16, 'brass', 8, None, 'brass')            # tank filler
    # Chimney, dome and safety valves.
    p.tube((0, -2.15, axis + .60), (0, -2.15, 3.30), .19, .17, 'black', 8 if lod == 0 else 4, None, 'coal')
    if lod == 0:
        p.tube((0, -2.15, 3.30), (0, -2.15, 3.42), .17, .25, 'black', 8, None, 'coal'); p.tube((0, -2.15, axis + .52), (0, -2.15, axis + .68), .30, .20, 'black', 8)
        p.tube((0, -.55, top), (0, -.55, top + .30), .27, .27, 'brass', 10); p.tube((0, -.55, top + .30), (0, -.55, top + .44), .27, .12, 'brass', 10, None, 'brass')
        for x in (-.1, .1): p.tube((x, .60, top), (x, .60, top + .28), .045, .045, 'brass', 5, None, 'brass')
    else: p.box((-.24, -.79, top), (.24, -.31, top + .40), 'brass')
    # Cab: flanks with an opening, spectacle plate, a curved roof.
    cy0, cy1, cz = 1.05, 2.62, 3.02
    p.box((-1.16, cy0, 1.18), (1.16, cy1, cz), 'green', False)
    roof = [(-1.26, cz - .02), (-.9, cz + .16), (0, cz + .26), (.9, cz + .16), (1.26, cz - .02)]
    for i in range(4): (xa, za), (xb, zb) = roof[i], roof[i + 1]; p.quad([(xa, cy0 - .12, za), (xb, cy0 - .12, zb), (xb, cy1 + .14, zb), (xa, cy1 + .14, za)], 'grey')
    p.quad([(x, cy0 - .12, z) for x, z in roof], 'grey'); p.quad([(x, cy1 + .14, z) for x, z in reversed(roof)], 'grey')
    if lod == 0:
        for s in (-1, 1):
            x = s * 1.165; p.quad([(x, cy0 + .35, 1.95), (x, cy1 - .30, 1.95), (x, cy1 - .30, 2.72), (x, cy0 + .35, 2.72)][::s], 'glass')        # side opening
            p.box((min(x, x + s * .01), cy0 + .30, 1.86), (max(x, x + s * .01), cy1 - .25, 1.92), 'cream')
            p.tube((s * .42, cy0 - .012, 2.55), (s * .42, cy0 - .002, 2.55), .2, .2, 'glass', 10, 'brass')                                          # front spectacles
            p.tube((s * .42, cy1 + .002, 2.55), (s * .42, cy1 + .012, 2.55), .2, .2, 'glass', 10, None, 'brass')
            p.box((min(s * .98, s * 1.24), cy0 + .45, .40), (max(s * .98, s * 1.24), cy1 - .45, .46), 'grey', True)                                   # cab step on two hangers
            for y in (cy0 + .45, cy1 - .51): p.box((min(s * 1.19, s * 1.23), y, .46), (max(s * 1.19, s * 1.23), y + .06, 1.10), 'black')
        p.box((-.9, cy1, 1.18), (.9, cy1 + .13, 2.05), 'green', True); p.box((-.8, cy1 + .13 - .7, 2.05), (.8, cy1 + .1, 2.16), 'coal')           # bunker with coal
        p.tube((.55, -2.66, 1.38), (.55, -2.60, 1.38), .13, .13, 'cream', 8, 'cream')                                                               # lamp
    buffers(p, fore, -1, lod); buffers(p, back, 1, lod)
    return {'RF_WorksRail_Shunter': p}, {'coupler_a': (0, fore - .62, 1.05), 'coupler_b': (0, back + .62, 1.05), 'smoke_origin_1': (0, -2.15, 3.45)}


def underframe(p, half, lod, radius=.46, colour='grey'):
    p.box((-1.05, -half, .72), (1.05, half, .98), colour, lod == 0)
    for y in (-half + 1.0, half - 1.0):
        wheelset(p, y, radius, lod, False, True)
        if lod == 0:
            for s in (-1, 1): p.box((min(s * .9, s * 1.02), y - .28, .34), (max(s * .9, s * 1.02), y + .28, .72), 'black')                        # axle boxes and guards
    buffers(p, -half, -1, lod, .92, 'grey', True); buffers(p, half, 1, lod, .92, 'grey', True)


def ladle_car(lod):
    """A heavy four-wheeled car with a hot-metal ladle in trunnion stands: the rim glows."""
    p = Part(); half = 2.3; underframe(p, half, lod); sides = 10 if lod == 0 else 6
    p.tube((0, 0, 1.18), (0, 0, 3.02), .92, 1.22, 'rust', sides, 'rust')                                                                           # ladle shell, wider at the lip
    if lod == 0:
        p.tube((0, 0, 3.02), (0, 0, 3.12), 1.28, 1.28, 'black', 10)                                                                               # lip band
        p.quad([Vector((math.cos(math.tau * (i + .5) / 10) * 1.28, math.sin(math.tau * (i + .5) / 10) * 1.28, 3.12)) for i in range(10)], 'glow')
        p.quad([Vector((math.cos(math.tau * (i + .5) / 10) * 1.02, math.sin(math.tau * (i + .5) / 10) * 1.02, 3.13)) for i in range(10)], 'hot')      # the metal
        for z in (2.1,): p.tube((0, 0, z), (0, 0, z + .10), .92 + (z - 1.18) * .163 + .03, .92 + (z + .10 - 1.18) * .163 + .03, 'black', 10)       # hoop
        for s in (-1, 1):
            p.tube((s * 1.02, 0, 2.20), (s * 1.38, 0, 2.20), .14, .14, 'rod', 6, 'rod' if s < 0 else None, 'rod' if s > 0 else None)               # trunnions
            for y in (-.85, .85): p.tube((s * 1.22, y, .98), (s * 1.22, 0, 2.22), .09, .09, 'black', 4)                                             # A-frame stands
            p.box((min(s * 1.12, s * 1.32), -.95, .98), (max(s * 1.12, s * 1.32), .95, 1.10), 'black')
        p.tube((0, -1.18, 2.92), (0, -1.50, 3.02), .16, .12, 'rust', 6, None, 'hot')                                                                # pouring spout
    else:
        p.quad([Vector((math.cos(math.tau * (i + .5) / 6) * 1.2, math.sin(math.tau * (i + .5) / 6) * 1.2, 3.03)) for i in range(6)], 'hot')
        for s in (-1, 1): p.box((min(s * 1.1, s * 1.34), -.5, .98), (max(s * 1.1, s * 1.34), .5, 2.3), 'black')
    return {'RF_WorksRail_Ladle': p}, {'coupler_a': (0, -half - .62, .92), 'coupler_b': (0, half + .62, .92)}


def ingot_car(lod):
    """A flat car with three ingot moulds on stools; the ingots stand a hand above the moulds and still glow."""
    p = Part(); half = 2.6; underframe(p, half, lod)
    p.box((-1.15, -half, .98), (1.15, half, 1.16), 'timber')
    for y in (-1.55, 0, 1.55):
        if lod == 0: p.box((-.62, y - .58, 1.16), (.62, y + .58, 1.30), 'black')
        low, high = .52, .44                                                                                                                         # moulds taper upward
        base = [(-low, y - low, 1.30), (low, y - low, 1.30), (low, y + low, 1.30), (-low, y + low, 1.30)]; top = [(-high, y - high, 2.55), (high, y - high, 2.55), (high, y + high, 2.55), (-high, y + high, 2.55)]
        for i in range(4): j = (i + 1) % 4; p.quad([base[i], base[j], top[j], top[i]], 'rust')
        p.quad(top, 'black' if lod == 0 else 'hot')
        if lod == 0: p.box((-.32, y - .32, 2.55), (.32, y + .32, 2.78), 'glow', False, 'hot')
        if lod == 0:
            p.box((-high - .03, y - high - .03, 2.30), (high + .03, y + high + .03, 2.40), 'black')
            for s in (-1, 1): p.box((min(s * .50, s * .66), y - .10, 2.05), (max(s * .50, s * .66), y + .10, 2.22), 'grey')                        # lifting lugs
    return {'RF_WorksRail_Ingot': p}, {'coupler_a': (0, -half - .62, .92), 'coupler_b': (0, half + .62, .92)}


def tub_wagon(lod):
    """A small steel tipping wagon on four wheels, heaped: the tub of pits, quarries and coke ovens."""
    p = Part(); half = 1.75; underframe(p, half, lod, .40)
    y0, y1 = -1.45, 1.45; lip, floor, zl, zf = 1.12, .40, 2.25, 1.14
    for s in (-1, 1): side = [(s * floor, y0, zf), (s * floor, y1, zf), (s * lip, y1, zl), (s * lip, y0, zl)]; p.quad(side[::-s], 'steel')
    for y, flip in ((y0, 1), (y1, -1)): end = [(-floor, y, zf), (floor, y, zf), (lip, y, zl), (-lip, y, zl)]; p.quad(end[::flip], 'steel')
    p.quad([(-floor, y1, zf), (floor, y1, zf), (floor, y0, zf), (-floor, y0, zf)], 'steel')
    heap = [(-lip + .08, y0 + .06, zl - .06), (lip - .08, y0 + .06, zl - .06), (lip - .08, y1 - .06, zl - .06), (-lip + .08, y1 - .06, zl - .06)]; peak = [(-.3, -.6, zl + .34), (.3, -.6, zl + .34), (.3, .6, zl + .34), (-.3, .6, zl + .34)]
    for i in range(4): j = (i + 1) % 4; p.quad([heap[i], heap[j], peak[j], peak[i]], 'coal')
    p.quad(peak, 'coal')
    if lod == 0:
        for s in (-1, 1): p.box((min(s * lip, s * (lip + .05)), y0, zl - .08), (max(s * lip, s * (lip + .05)), y1, zl), 'black', True)            # rolled lip
        for y in (y0 - .08, y1 + .02):                                                                                                               # end frames the tub hangs in
            p.box((-.07, y, .98), (.07, y + .06, 1.9), 'black', True)
            for s in (-1, 1): p.tube((s * .85, y + .03, .98), (0, y + .03, 1.85), .05, .05, 'black', 4)
    return {'RF_WorksRail_Tub': p}, {'coupler_a': (0, -half - .62, .92), 'coupler_b': (0, half + .62, .92)}


# id: (maker, triangle budgets, largest size x, y, z at runtime)
ASSETS = {'shared-works-shunter-1900': (shunter, (1500, 300), (2.7, 3.6, 6.9)), 'shared-works-ladle-car': (ladle_car, (600, 120), (2.9, 3.3, 6.0)),
          'shared-works-ingot-car': (ingot_car, (600, 120), (2.6, 3.0, 6.6)), 'shared-works-tub-wagon': (tub_wagon, (600, 120), (2.6, 2.8, 4.9))}


def build(name, lod):
    for collection in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.images):
        for item in list(collection): collection.remove(item)
    texture = WORK / f'{name}_lod{lod}.png'; atlas(texture, 64 if lod else 128); value = bpy.data.materials.new('RF_WorksRail_Authored'); value.use_nodes = True; value.use_backface_culling = False
    shader = value.node_tree.nodes['Principled BSDF']; shader.inputs['Roughness'].default_value = .78; shader.inputs['Metallic'].default_value = 0
    image = bpy.data.images.load(str(texture)); image.pack(); node = value.node_tree.nodes.new('ShaderNodeTexImage'); node.image = image; node.interpolation = 'Closest'; value.node_tree.links.new(node.outputs['Color'], shader.inputs['Base Color'])
    parts, empties = ASSETS[name][0](lod); made = {node_name: part.make(node_name, value) for node_name, part in parts.items()}
    for node_name, position in {'ground_origin': (0, 0, 0), **empties}.items(): obj = bpy.data.objects.new(node_name, None); bpy.context.collection.objects.link(obj); obj.location = position
    path = ROOT / 'assets/runtime/models/works' / f'{name}_lod{lod}.glb'; path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True, export_animations=False, export_cameras=False, export_lights=False, export_colors=False, export_extras=True); webp(path, 90, None)
    print('RF_WORKSRAIL', name, 'lod', lod, 'triangles', sum(len(p.vertices) - 2 for o in made.values() for p in o.data.polygons), 'bytes', path.stat().st_size); return ['ground_origin', *empties]


pack = ROOT / 'assets/runtime/packs/norway.json'; manifest = json.loads(pack.read_text())
for name, (_make, limits, size) in ASSETS.items():
    if ONLY and name != ONLY: continue
    required = [build(name, lod) for lod in (0, 1)][0]
    entry = {'id': name, 'kind': 'infrastructure', 'requiredNodes': required, 'maxDimensionsM': size, 'lods': [{'path': f'/models/works/{name}_lod{lod}.glb', 'maxTriangles': limits[lod], 'maxBytes': (100_000, 30_000)[lod]} for lod in (0, 1)]}
    manifest['assets'] = [a for a in manifest['assets'] if a['id'] != name] + [entry]
pack.write_text(json.dumps(manifest, indent=2) + '\n')
