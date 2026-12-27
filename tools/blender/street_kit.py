"""Drawing kit for street vehicles: panels, lofts, wheels, lamps, people and horses, one small texture sheet per model.

Source axes: +Z up, +Y forward, +X right, metres (runtime: -Z forward, like every rail vehicle and site-lorry-1960).
A quad lists its corners counter-clockwise seen from outside, bottom left first. On the right side U runs towards the front.
Texture names: a palette colour, a painted cell, or GLASS / LAMP, which become separate meshes. Names that start with
"paint" carry _RF_TINT 1, everything else 0.
"""
import bpy, json, math
import numpy as np
from pathlib import Path
from mathutils import Vector
import works_kit
from works_arch import lettering
from glb_webp import convert as webp

ROOT = Path(__file__).resolve().parents[2]; WORK = ROOT / 'artifacts/generated-textures'; OUT = ROOT / 'assets/runtime/models/street'; REGIONS = ('norway', 'rhine', 'tyne', 'arizona')
W, H, SW = 256, 128, 16                                                # sheet size in texels, swatch edge
BASE = {'dark': (.075, .075, .08), 'tyre': (.115, .115, .12), 'iron': (.25, .25, .25), 'steel': (.60, .61, .61), 'chrome': (.78, .79, .78), 'cream': (.86, .80, .66), 'red': (.62, .13, .10), 'amber': (.85, .47, .12), 'wood': (.50, .36, .23), 'woodlight': (.66, .51, .34), 'skin': (.80, .60, .47), 'trunk': (.36, .20, .13), 'canvas': (.62, .58, .44), 'coat': (.20, .21, .25), 'trousers': (.26, .24, .22), 'hat': (.12, .12, .13), 'leather': (.17, .11, .08), 'horse': (.42, .25, .15), 'mane': (.13, .10, .09), 'muzzle': (.27, .18, .14)}


# ---------- texture ----------
class Canvas:
    """Painting area with U to the right and V up, both 0 to 1. Drawn four times larger than the sheet."""
    def __init__(self, w, h, back): self.w, self.h = w * 4, h * 4; self.px = np.ones((self.h, self.w, 3)) * np.array(back); y, x = np.mgrid[0:self.h, 0:self.w]; self.u, self.v = (x + .5) / self.w, 1 - (y + .5) / self.h; self.ratio = w / h
    def rect(self, u0, v0, u1, v1, colour): self.px[(self.u >= u0) & (self.u <= u1) & (self.v >= v0) & (self.v <= v1)] = colour; return self
    def line(self, u0, v0, u1, v1, wide, colour):
        """Stroke of `wide` texels."""
        p = np.stack([self.u * self.w, self.v * self.h], -1); a, b = np.array([u0 * self.w, v0 * self.h]), np.array([u1 * self.w, v1 * self.h]); d = b - a; t = np.clip(((p - a) @ d) / max(1e-9, d @ d), 0, 1); self.px[np.linalg.norm(p - a - t[..., None] * d, axis=-1) < wide * 2] = colour; return self
    def frame(self, u0, v0, u1, v1, wide, colour):
        for q in ((u0, v0, u1, v0), (u1, v0, u1, v1), (u1, v1, u0, v1), (u0, v1, u0, v0)): self.line(*q, wide, colour)
        return self
    def disc(self, u, v, r, colour, inner=0): d = np.hypot((self.u - u) * self.ratio, self.v - v); self.px[(d <= r) & (d >= inner)] = colour; return self   # r in cell heights
    def text(self, words, u0, v0, u1, v1, colour): self.px[lettering(words, self.w, self.h, (u0, v0, u1, v1), 0 if 'M' in words else .012)] = colour; return self   # a bolder M folds over itself


# ---------- model ----------
def outline(hw, y0, y1, rx, ry=None, n=1):
    """Rounded rectangle, counter-clockwise from the rear right: [(x, y)], and one name per edge: R, FR, F, FL, L, BL, B, BR."""
    ry = rx if ry is None else ry; rx = min(rx, hw * .98); pts, names = [], []
    for cx, cy, start, corner, side in ((hw - rx, y1 - ry, 0, 'FR', 'F'), (rx - hw, y1 - ry, 1, 'FL', 'L'), (rx - hw, y0 + ry, 2, 'BL', 'B'), (hw - rx, y0 + ry, 3, 'BR', 'R')):
        for k in range(n + 1): t = math.pi / 2 * (start + k / n); pts.append((cx + rx * math.cos(t), cy + ry * math.sin(t))); names.append(corner if k < n else side)
    return pts, names


def rect(hw, y0, y1): return [(hw, y0), (hw, y1), (-hw, y1), (-hw, y0)], ['R', 'F', 'L', 'B']


class Model:
    def __init__(self, name, lod, palette, cells=None, smooth=38):
        """palette: name -> sRGB. cells: name -> (width, height in texels, painter(canvas), background colour name)."""
        self.name, self.lod, self.smooth = name, lod, math.cos(math.radians(smooth)); self.colours = {**BASE, **palette}; self.cells = dict(cells or {}); self.cells.setdefault('wheel', (32, 32, lambda c: c.disc(.5, .5, .33, self.colours.get('hub', self.colours['steel'])).disc(.5, .5, .10, self.colours['iron']), 'tyre')); self.faces = []; self.shrink = 1; self.bend = None; self.move = works_kit.STILL; self.table = []; self.empties = {}; self.slots = {}; self.used = {}
        x, y, shelf = 0, H, 0                                          # shelves from the top of the sheet
        for key, (w, h, _paint, _back) in sorted(self.cells.items(), key=lambda c: -c[1][1]):
            if x + w > W: x, y = 0, y - shelf; shelf = 0
            shelf = max(shelf, h); self.slots[key] = (x, y - h, x + w, y); x += w
        self.cell_floor = y - shelf
    @property
    def near(self): return not self.lod

    def region(self, tex):
        if tex in self.slots: a, b, c, d = self.slots[tex]; return (a + .5) / W, (b + .5) / H, (c - .5) / W, (d - .5) / H
        i = self.used.setdefault(tex, len(self.used)); assert tex in self.colours, tex; x, y = i % (W // SW) * SW, i // (W // SW) * SW; assert y + SW <= self.cell_floor, 'sheet is full'; return (x + 6) / W, (y + 6) / H, (x + 10) / W, (y + 10) / H

    def face(self, corners, tex, uv=None, smooth=True):
        q = [Vector(c) for c in corners]; n = len(q)
        if n == 4:                                                     # a corner that collapses gives a triangle
            keep = [i for i in range(4) if (q[i] - q[i - 1]).length > 1e-5]
            if len(keep) < 3: return
            uv = uv or [(0, 0), (1, 0), (1, 1), (0, 1)]; q, uv = [q[i] for i in keep], [uv[i] for i in keep]
        uv = uv or ([(0, 0), (1, 0), (.5, 1)] if n == 3 else [(.5 + .5 * math.cos(math.tau * i / n), .5 + .5 * math.sin(math.tau * i / n)) for i in range(n)])
        layer = tex if tex in ('GLASS', 'LAMP') else 'BODY'
        if layer == 'BODY': a, b, c, d = self.region(tex); uv = [(a + (c - a) * min(1, max(0, u)), b + (d - b) * min(1, max(0, v))) for u, v in uv]
        self.faces.append((layer, q, uv, 1. if tex.startswith('paint') else 0., self.move, smooth))

    def both(self, corners, tex, read=False, uv=None, smooth=True):
        """A panel and its mirror image on the other side; `read` keeps lettering readable on both."""
        self.face(corners, tex, uv, smooth); m = [(-p[0], p[1], p[2]) for p in corners]
        if len(m) == 4 and uv is None: uv = [(0, 0), (1, 0), (1, 1), (0, 1)]
        if read: self.face([m[1], m[0], m[3], m[2]], tex, uv, smooth)
        else: self.face(m[::-1], tex, uv[::-1] if uv else None, smooth)

    def part(self, name, pivot, axis, amplitude=0.):
        """Following faces move. spin: amplitude holds the wheel radius; swing: the largest angle. The rate is 0, the renderer drives it."""
        self.move = works_kit.motion(name.split('_')[0], pivot, axis, 0, amplitude, slew=self.bend); self.table.append({'name': name, 'kind': name.split('_')[0], **{k: [round(float(x), 4) for x in v] for k, v in self.move.items()}})
    def still(self): self.move = works_kit.motion('static', slew=self.bend, axis=(0, 0, 1)) | {'axis': (0, 0, 0)} if self.bend else works_kit.STILL
    def half(self, share):
        """Following faces belong to one rigid section of an articulated vehicle and turn by share * bend about the joint at the origin."""
        self.bend = ((0, 0), 0, share) if share else None; self.still()
    def empty(self, name, at): self.empties[name] = tuple(at)

    # ---------- shapes ----------
    def box(self, low, high, tex, skip='', top=None, front=None, smooth=False):
        """skip: letters of faces to leave out: R L F B T U(nderside). The underside is always skipped unless '+U' is given."""
        x0, y0, z0 = low; x1, y1, z1 = high; faces = {'R': [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], 'L': [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], 'F': [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], 'B': [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], 'T': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]}
        if '+U' in skip: faces['U'] = [(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)]; skip = skip.replace('+U', '')
        for key, q in faces.items():
            if key not in skip: self.face(q, top if key == 'T' and top else front if key == 'F' and front else tex, smooth=smooth)

    def boxes(self, low, high, tex, **kw):
        """The box and its mirror image."""
        self.box(low, high, tex, **kw); skip = kw.pop('skip', '').translate(str.maketrans('RL', 'LR')); self.box((-high[0], low[1], low[2]), (-low[0], high[1], high[2]), tex, skip=skip, **kw)

    def plate(self, low, high, tex, side=1):
        """Small part on the front (side 1) or the rear (-1): a box near, one quad far."""
        if self.near: self.box(low, high, tex, skip='+U' + ('B' if side > 0 else 'F')); return
        (x0, y0, z0), (x1, y1, z1) = low, high; self.face([(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)] if side > 0 else [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], tex, smooth=False)

    def bar(self, a, b, wide, tex, sides=4, caps=False, cap=None, taper=1., high=None, turn=None):
        """Prism from a to b; wide across, high in the other direction, taper scales the far end."""
        a, b = Vector(a), Vector(b); axis = (b - a).normalized(); up = Vector((0, 0, 1)) if abs(axis.z) < .9 else Vector((0, 1, 0)); u = axis.cross(up).normalized(); v = u.cross(axis); r = 1 / math.cos(math.pi / sides) if sides == 4 else 1; p, q = u * wide / 2 * r, v * (high or wide) / 2 * r; spin = math.pi / sides if turn is None else turn
        off = [p * math.cos(t) + q * math.sin(t) for t in (math.tau * i / sides + spin for i in range(sides))]
        for i in range(sides): j = (i + 1) % sides; self.face([a + off[j], a + off[i], b + off[i] * taper, b + off[j] * taper], tex)
        if caps: self.face([a + o for o in off], cap or tex, smooth=False); self.face([b + o * taper for o in reversed(off)], cap or tex, smooth=False)

    def rings(self, rings, tex, caps=(False, True)):
        """Skin over rings of equal length, listed clockwise seen along the direction of travel's end (see `ring`). tex: name or f(ring, segment)."""
        n = len(rings[0]); pick = tex if callable(tex) else lambda i, j: tex
        for i, (p, q) in enumerate(zip(rings, rings[1:])):
            for j in range(n): k = (j + 1) % n; self.face([p[k], p[j], q[j], q[k]], pick(i, j))
        if caps[0]: self.face(rings[0], pick(0, 0))
        if caps[1]: self.face(rings[-1][::-1], pick(len(rings) - 2, 0))
    @staticmethod
    def ring(centre, along, wide, high, n, turn=0.):
        """n points around `along`; wide across X, high at right angles to it."""
        c, axis = Vector(centre), Vector(along).normalized(); u = Vector((1, 0, 0)); v = u.cross(axis); return [c + u * wide * math.cos(t) + v * high * math.sin(t) for t in (math.tau * i / n + turn for i in range(n))]

    def shell(self, levels, tex, lid=None):
        """Skin through outlines at rising heights: levels = [(z or f(x, y), (points, names))]. tex(name, band) gives the texture. Returns quad(name, band)."""
        grid = [[(x, y, z(x, y) if callable(z) else z) for x, y in pts] for z, (pts, _n) in levels]; names = levels[0][1][1]; n = len(names); pick = tex if callable(tex) else lambda name, band: tex; found = {}
        for k, (low, high) in enumerate(zip(grid, grid[1:])):
            for i in range(n):
                j = (i + 1) % n; q = [low[i], low[j], high[j], high[i]]; found.setdefault((names[i], k), q); skin = pick(names[i], k)
                if skin: self.face(q, skin)
        if lid: self.face(grid[-1], lid)
        return lambda name, band: found[name, band]
    @staticmethod
    def on(q, u0, v0, u1, v1, lift=.012):
        """A smaller panel laid just outside quad q."""
        a, b, c, d = (Vector(p) for p in q); n = (c - a).cross(d - b).normalized() * lift; at = lambda u, v: a.lerp(b, u).lerp(d.lerp(c, u), v) + n; return [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
    def pane(self, q, u0, v0, u1, v1, frame=None, rim=.035, mirror=False, tex='GLASS', lift=.012):
        """Glass on q with an optional frame of `rim` metres around it."""
        put = self.both if mirror else self.face
        if frame and self.near: wide = (Vector(q[1]) - Vector(q[0])).length; high = (Vector(q[3]) - Vector(q[0])).length; put(self.on(q, u0 - rim / wide, v0 - rim / high, u1 + rim / wide, v1 + rim / high, lift), frame, smooth=False); lift += .012
        put(self.on(q, u0, v0, u1, v1, lift), tex, smooth=False)

    def disc(self, x, y, z, r, tex, side, n, axis='x', turn=.5):
        """Flat disc that faces side * axis."""
        self.face([(x, y + side * r * math.cos(t), z + r * math.sin(t)) if axis == 'x' else (x - side * r * math.cos(t), y, z + r * math.sin(t)) for t in (math.tau * (i + turn) / n for i in range(n))], tex, smooth=False)

    # ---------- body side with wheel openings ----------
    def lofted(self, stations, tex, arches=(), sill=.25, n=6, depth=.24, project=None, caps=(None, None), top='paint', extra=(), wall=True, lining=False):
        """Body from cross sections: stations = [(y, [(half width, z) from the lowest point to the top])], rear to front. The lowest point rises over the
        arches [(y, z, radius)]. project: (cell, y0, z0, y1, z1) paints the sides from one cell; caps: cells for the rear and the front end."""
        if not self.near and len(stations[0][1]) == 4: stations = [(y, [p[0], p[1], p[3]]) for y, p in stations]; tex = (lambda j, y, f=tex: f(2 * j, y)) if callable(tex) else tex
        ys = {s[0] for s in stations} | set(extra); edge = {}
        for cy, cz, r in arches:
            arc = [(-r, sill), *((-r * math.cos(math.pi * i / n), cz + r * math.sin(math.pi * i / n)) for i in range(1, n)), (r, sill)] if n < 4 else [(-r - .013, sill), *((-r * math.cos(math.pi * i / (n - 2)), cz + r * math.sin(math.pi * i / (n - 2))) for i in range(n - 1)), (r + .013, sill)]   # upright below the axle
            if sill > cz: t0 = math.asin((sill - cz) / r); arc = [(-r * math.cos(t), cz + r * math.sin(t)) for t in (t0 + (math.pi - 2 * t0) * i / n for i in range(n + 1))]   # the skirt ends above the axle
            ys = {o for o in ys if abs(o - cy) > arc[-1][0] + .012}
            for dy, z in arc: ys.add(cy + dy); edge[cy + dy] = z
        ys = sorted(ys); keys = [s[0] for s in stations]
        def section(y):
            i = min(max(1, next((k for k, o in enumerate(keys) if o >= y - 1e-9), len(keys) - 1)), len(keys) - 1); a, b = stations[i - 1], stations[i]; f = min(1, max(0, (y - a[0]) / (b[0] - a[0]))); pts = [(p[0] + (q[0] - p[0]) * f, y, p[1] + (q[1] - p[1]) * f) for p, q in zip(a[1], b[1])]
            if y in edge: pts[0] = (pts[0][0], y, max(edge[y], pts[0][2])); pts = [(p[0], p[1], max(p[2], pts[0][2])) for p in pts]
            return pts
        rows = [section(y) for y in ys]; m = len(rows[0])
        def uv(q): c, y0, z0, y1, z1 = project; return [((p[1] - y0) / (y1 - y0), (p[2] - z0) / (z1 - z0)) for p in q]
        for p, q in zip(rows, rows[1:]):
            for j in range(m - 1):
                quad = [p[j], q[j], q[j + 1], p[j + 1]]; name = tex(j, (p[0][1] + q[0][1]) / 2) if callable(tex) else tex
                if name is None: continue
                if project and name == project[0]: self.both(quad, name, uv=uv(quad))
                else: self.both(quad, name)
            if top: self.face([(-p[-1][0], *p[-1][1:]), p[-1], q[-1], (-q[-1][0], *q[-1][1:])], top)
        for row, name, front in ((rows[0], caps[0], 0), (rows[-1], caps[1], 1)):
            if not name: continue
            z0, z1, wide = row[0][2], max(p[2] for p in row), max(p[0] for p in row)
            for a, b in zip(row, row[1:]):
                q = [(-a[0], *a[1:]), a, b, (-b[0], *b[1:])]; at = [((p[0] / wide + 1) / 2, (p[2] - z0) / max(.01, z1 - z0)) for p in q]
                if front: q = [q[1], q[0], q[3], q[2]]; at = [(1 - u, v) for u, v in (at[1], at[0], at[3], at[2])]
                self.face(q, name, at)
        for cy, cz, r in arches:                                       # dark lining and back wall
            pts = [y for y in ys if y in edge and abs(y - cy) <= r + .014]; at = lambda y, x: (x, y, edge[y])
            x = section(cy)[0][0]
            if self.near or lining:
                for a, b in zip(pts, pts[1:]): self.both([at(b, section(b)[0][0]), at(a, section(a)[0][0]), at(a, x - depth), at(b, x - depth)], 'dark')
            if wall: self.both([(x - (depth if self.near or lining else .10), y, edge[y]) for y in pts[::-1]], 'dark', smooth=False)
        return section

    def coach(self, hw, y0, y1, corner, z0, z1, upper, lower, arches=(), n=2, cell=None, over=None, depth=.30, mid=None, seg=7, lid='roof', extra=(), wall=True):
        """Body of a bus, tram or cab: lower sides with wheel openings, rounded ends, and everything above z1 as one shell.
        corner: (across, along). upper: [(z, half width, rear y, front y)]; over(name, band) textures it. lower: texture of the skirt; cell: projected side cell.
        Returns quad(name, band) of the upper shell and of the lower ends."""
        n = n if self.near else 1; o = lambda h, a, b: outline(h, a, b, corner[0], corner[1], n); a, b = y0 + corner[1], y1 - corner[1]; mid = mid or (z0 + z1) / 2; pts = [(hw, z0), (hw, mid), (hw, z1)]
        self.lofted([(a, pts), (b, pts)], cell or lower, arches, z0, seg if self.near else 3, depth, (cell, a, z0, b, z1) if cell else None, top=None, extra=extra, wall=wall, lining=True)
        ends = self.shell([(z0, o(hw, y0, y1)), (z1, o(hw, y0, y1))], lambda name, band: None if name in 'RL' else lower)
        return self.shell([(z, o(h, p, q)) for z, h, p, q in upper], over, lid=lid), ends

    def panes(self, q, spans, y0, y1, v0, v1, frame='dark', rim=.03, sides='both', tex='GLASS'):
        """Side windows between metres along Y on the right side quad q that runs from y0 to y1; sides: both, R or L."""
        spans = spans if self.near or len(spans) < 3 else [(spans[0][0], spans[-1][1])]
        for a, b in spans:
            u, w = (a - y0) / (y1 - y0), (b - y0) / (y1 - y0)
            if sides == 'L': self.pane([(-q[1][0], *q[1][1:]), (-q[0][0], *q[0][1:]), (-q[3][0], *q[3][1:]), (-q[2][0], *q[2][1:])], 1 - w, v0, 1 - u, v1, frame, rim, tex=tex)
            else: self.pane(q, u, v0, w, v1, frame, rim, sides == 'both', tex)

    # ---------- wheels, lamps ----------
    def tyres(self, name, y, r, wide, track, rim='steel', hub=None, face=None, n=14, inner=True, tread='tyre'):
        """Axle with two disc wheels. track: distance between the outer faces. face: cell for the whole disc."""
        self.part('spin_' + name, (0, y, r), (-1, 0, 0), r); n = n if self.near else 6
        for s in (-1, 1):
            x = s * track / 2; w = s * wide; ring = [(math.cos(t) * r, math.sin(t) * r) for t in (math.tau * (i + .5) / n for i in range(n))]
            for i in range(n): (a, b), (c, d) = ring[i], ring[(i + 1) % n]; q = [(x - w, y + a, r + b), (x, y + a, r + b), (x, y + c, r + d), (x - w, y + c, r + d)]; self.face(q[::-1] if s > 0 else q, tread)
            if self.near and not face:                                 # tyre wall, dished rim, hub
                k = n; o = [(math.cos(t), math.sin(t)) for t in (math.tau * (i + .5) / k for i in range(k))]; R = r * .64
                for i in range(k): (a, b), (c, d) = o[i], o[(i + 1) % k]; q = [(x, y + a * r, r + b * r), (x, y + c * r, r + d * r), (x, y + c * R, r + d * R), (x, y + a * R, r + b * R)]; self.face(q if s > 0 else q[::-1], 'tyre', smooth=False)
                self.disc(x - s * .004, y, r, R, rim, s, k)
                if hub: self.bar((x - s * .03, y, r), (x + s * .025, y, r), r * .52, hub, 8, False); self.disc(x + s * .025, y, r, r * .26, hub, s, 8)
            else:
                self.disc(x, y, r, r, face or 'wheel', s, n)
            if inner and self.near: self.disc(x - w, y, r, r, tread, -s, n)
        self.still()

    def spoked(self, name, y, r, track, wood='spoke', iron='tyre', spokes=7, n=10, wide=.06, face=None, z=None, axle=True):
        """Axle with two open wooden wheels; the far level shows them as thin discs painted with `face`."""
        z = r if z is None else z; self.part('spin_' + name, (0, y, z), (-1, 0, 0), r)
        for s in (-1, 1):
            x = s * track / 2
            if not self.near:
                for e in (-1, 1): self.disc(x + e * .02, y, z, r, face, e, 7)
                continue
            R = r - .075; at = lambda t, q, o: (x + o, y + math.cos(t) * q, z + math.sin(t) * q); h = wide / 2
            for i in range(n):
                a, b = math.tau * i / n, math.tau * (i + 1) / n
                self.face([at(b, r, -h), at(b, r, h), at(a, r, h), at(a, r, -h)], iron); self.face([at(a, r, h), at(b, r, h), at(b, R, h), at(a, R, h)], wood, smooth=False)
                self.face([at(b, r, -h), at(a, r, -h), at(a, R, -h), at(b, R, -h)], wood, smooth=False); self.face([at(b, R, h), at(b, R, -h), at(a, R, -h), at(a, R, h)], wood)
            for i in range(spokes):
                t = math.tau * (i + .5) / spokes; c, d = math.cos(t), math.sin(t); k = .024; foot, tip = .05, R + .01
                for e in (-1, 1): q = [(x + e * h * .8, y + c * foot - d * k * e, z + d * foot + c * k * e), (x + e * h * .8, y + c * foot + d * k * e, z + d * foot - c * k * e), (x + e * h * .4, y + c * tip + d * k * e, z + d * tip - c * k * e), (x + e * h * .4, y + c * tip - d * k * e, z + d * tip + c * k * e)]; self.face(q, wood, smooth=False)
            self.bar((x - s * .07, y, z), (x + s * .10, y, z), .15, wood, 6); self.disc(x + s * .10, y, z, .075, 'iron', s, 6)
        self.still()
        if axle and self.near: self.bar((-track / 2 + .05, y, z), (track / 2 - .05, y, z), .06, 'iron', 4)

    def lamp(self, x, y, z, r, shell='chrome', length=.16, name='headlamp', side=1, both=True, n=12, stalk=None):
        """Round headlamp with a rim and a separate lens facing side * Y; far level: a lens on a short box."""
        for s in (-1, 1) if both else (1,):
            X = s * x
            if self.near:
                if length: self.bar((X, y - side * length, z), (X, y, z), r * 1.5, shell, n, False, taper=2.2 * r / (1.5 * r))
                self.bar((X, y - side * .015, z), (X, y + side * .03, z), r * 2.2, 'chrome' if shell != 'iron' else shell, n, True)
                if stalk: self.bar((X, y - side * length * .5, stalk), (X, y - side * length * .5, z - r * .7), .05, 'iron', 4)
            elif stalk: self.box((X - r, min(y, y - side * length), z - r), (X + r, max(y, y - side * length), z + r), shell, skip='BF')
            self.disc(X, y + side * (.038 if self.near else .012), z, r * (.90 if self.near else 1.05), 'LAMP', side, n if self.near else 5, 'y')
        if name:
            if both: self.empty(name + '_l', (-x, y + side * .04, z)); self.empty(name + '_r', (x, y + side * .04, z))
            else: self.empty(name, (x, y + side * .04, z))

    def lens(self, x0, x1, y, z0, z1, frame='dark', name='headlamp', depth=.05):
        """Pair of rectangular headlamps whose lenses face forward at y."""
        for s in (-1, 1):
            a, b = sorted((s * x0, s * x1))
            if self.near and frame: self.box((a - .02, y - depth, z0 - .02), (b + .02, y, z1 + .02), frame, skip='+UB')
            self.face([(b, y + .006, z0), (a, y + .006, z0), (a, y + .006, z1), (b, y + .006, z1)], 'LAMP', smooth=False)
        if name: self.empty(name + '_l', (-(x0 + x1) / 2, y, (z0 + z1) / 2)); self.empty(name + '_r', ((x0 + x1) / 2, y, (z0 + z1) / 2))

    def wing(self, y, z, r, x0, x1, start, end, tex='paint', lip=.08, n=6):
        """Open mudguards over both wheels of an axle. Angles in degrees from the rear horizontal over the top to the front."""
        n = n if self.near else 3; at = lambda x, q, i: (x, y - q * math.cos(math.radians(start + (end - start) * i / n)), z + q * math.sin(math.radians(start + (end - start) * i / n)))
        for i in range(n):
            top = [at(x1, r, i), at(x1, r, i + 1), at(x0, r, i + 1), at(x0, r, i)]; side = [at(x1, r - lip, i), at(x1, r - lip, i + 1), at(x1, r, i + 1), at(x1, r, i)]; self.both(top, tex); self.both(side if self.near else [at(x0, r - .01, i), at(x0, r - .01, i + 1), at(x1, r - .01, i + 1), at(x1, r - .01, i)], tex if self.near else 'dark')
            if self.near: d = .008; self.both([at(x1 - d, r - d, i), at(x0, r - d, i), at(x0, r - d, i + 1), at(x1 - d, r - d, i + 1)], 'dark'); self.both([(p[0] - d, *p[1:]) for p in side[::-1]], 'dark')

    # ---------- people and horses ----------
    def person(self, x, y, z, coat='coat', trousers='trousers', hat='hat', pose='sit', turn=0., top=False, reach=(.42, .30), brim=True, walk=None):
        """1.75 m tall figure. sit: z is the seat; stand: z is the floor. walk: name of the two leg parts that swing about the hip. turn in degrees, 0 looks forward. reach: how far the hands go forward and up from the hip."""
        n = 6 if self.near else 4; c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn)); at = lambda a, b, h: (x + a * c - b * s, y + a * s + b * c, z + h); hip = .04 if pose == 'sit' else .86; axis = Vector((-s, c, 0)); side = Vector((c, s, 0))
        def ring(h, b, w, d): return [Vector(at(0, b, h)) + side * w * math.cos(t) + axis * d * math.sin(t) for t in (math.tau * (i + .5) / n for i in range(n))]
        flip = lambda rows: [r[::-1] for r in rows]
        self.rings(flip([ring(hip - (.02 if pose == 'sit' else .24), 0, .19 if pose == 'sit' else .235, .15), *([ring(hip + .22, 0, .165, .125)] if self.near else []), ring(hip + .46, .01, .215, .125), ring(hip + .56, .01, .09, .07)]), coat, (False, False))
        self.rings(flip([ring(hip + .54, .02, .055, .06), *([ring(hip + .66, .03, .085, .10)] if self.near else []), ring(hip + .76, .03, .088, .105)]), 'skin', (False, False))
        if brim and self.near: self.rings(flip([ring(hip + .755, .03, .15, .17), ring(hip + .775, .03, .15, .17)]), hat, (True, True))
        self.rings(flip([ring(hip + .765, .03, .095, .112), ring(hip + (.95 if top else .87), .03, .088 if top else .07, .10 if top else .08)]), hat)
        for e in (-1, 1):
            if self.near: self.bar(at(e * .195, .0, hip + .50), at(e * .25, .05 + reach[0] * .33, hip + .23), .105, coat, 4, True, taper=.88); self.bar(at(e * .25, .05 + reach[0] * .30, hip + .25), at(e * .16, reach[0], hip + reach[1]), .085, coat, 4, taper=.75); self.bar(at(e * .16, reach[0] - .01, hip + reach[1]), at(e * .15, reach[0] + .08, hip + reach[1]), .07, 'skin', 4, True)
            if pose == 'sit': self.bar(at(e * .10, -.02, .07), at(e * .12, .44, .09), .16, trousers, 4 if self.near else 3, taper=.85); self.near and self.bar(at(e * .12, .41, .12), at(e * .12, .47, -.36), .12, trousers, 4 if self.near else 3, taper=.8); self.near and self.box((at(e * .12, .47, 0)[0] - .05, at(e * .12, .40, 0)[1], z - .43), (at(e * .12, .47, 0)[0] + .05, at(e * .12, .64, 0)[1], z - .34), 'dark', skip='+U')
            else:
                if walk: self.part(f"swing_{walk}_{'r' if e > 0 else 'l'}", at(e * .10, 0, hip - .05), (1, 0, 0), .45 * e)
                self.bar(at(e * .085, 0, hip - .12), at(e * .095, 0, .0), .135, trousers, 4, taper=.8)
                if self.near: self.box((at(e * .10, 0, 0)[0] - .05, at(0, -.06, 0)[1], z), (at(e * .10, 0, 0)[0] + .05, at(0, .17, 0)[1], z + .09), 'dark')
                self.still()

    def horse(self, x, y, coat='horse', mane='mane', hoof='dark', harness='leather', n=8):
        """Work horse, 1.6 m at the withers, 2.4 m long, y at the middle of the trunk. Four legs swing about shoulder and hip: diagonal pairs carry opposite signs."""
        near = self.near; n = n if near else 6; at = lambda b, h: (x, y + b, h); turn = math.pi / n
        body = [(-.83, 1.32, .09, .12), (-.74, 1.27, .23, .26), (-.46, 1.24, .30, .34), (-.08, 1.18, .29, .32), (.28, 1.20, .27, .36), (.52, 1.22, .22, .32), (.68, 1.22, .12, .20)]
        body = body if near else [(-.80, 1.29, .20, .25), (-.35, 1.22, .30, .34), (.50, 1.23, .24, .35)]
        self.rings([self.ring(at(b, h), (0, 1, 0), w, d, n, turn) for b, h, w, d in body], coat, (True, True))
        neck = [(.36, 1.38, .17, .30), (.66, 1.68, .115, .20), (.88, 1.98, .085, .14)]; neck = neck if near else [(.30, 1.36, .17, .32), (.88, 1.98, .09, .15)]
        self.rings([self.ring(at(b, h), (0, .60, .74), w, d, n if near else 4, turn if near else math.pi / 4) for b, h, w, d in neck], coat, (False, True))
        head = [(.84, 2.06, .07, .09), (.97, 1.96, .105, .15), (1.16, 1.74, .075, .105), (1.30, 1.57, .062, .075)]; head = head if near else [(.86, 2.05, .09, .15), (1.30, 1.57, .065, .08)]
        self.rings([self.ring(at(b, h), (0, .60, -.62), w, d, 6 if near else 4, math.pi / 6 if near else math.pi / 4) for b, h, w, d in head], (lambda i, j: 'muzzle' if i == 2 else coat) if near else coat, (True, True))
        crest = [(.26, 1.60), (.50, 1.88), (.76, 2.13), (.98, 2.12)]
        if not near: self.bar(at(.34, 1.70), at(.92, 2.18), .06, mane, 3, high=.16)
        if near:
            for a, b in zip(crest, crest[1:]): self.bar(at(a[0] - (b[0] - a[0]) * .12, a[1] - .03 - (b[1] - a[1]) * .12), at(b[0] + (b[0] - a[0]) * .12, b[1] - .03 + (b[1] - a[1]) * .12), .07, mane, 4, a[0] > .7, high=.17)
            for e in (-1, 1): self.bar((x + e * .06, y + .90, 2.08), (x + e * .075, y + .91, 2.24), .07, coat, 3, taper=.1)
        near and self.bar(at(-.80, 1.44), at(-.96, 1.22), .10, mane, 5, taper=1.35); self.bar(at(-.955, 1.24) if near else at(-.80, 1.44), at(-1.0, .62), .14, mane, 5 if near else 3, near, taper=.45)
        for name, e, b, sign in (('front_l', -1, .44, 1), ('front_r', 1, .44, -1), ('hind_l', -1, -.56, -1), ('hind_r', 1, -.56, 1)):
            top = (x + e * .15, y + b, 1.10); self.part('swing_leg_' + name, top, (1, 0, 0), .42 * sign); fore = b > 0; knee = (top[0], y + b + (.02 if fore else -.12), .52); foot = (top[0], y + b + (.0 if fore else -.07), .10)
            if near: self.bar(top, knee, .20 if fore else .23, coat, 5 if n > 7 else 4, taper=.52, high=.26 if fore else .36); self.bar((knee[0], knee[1], knee[2] + .03), foot, .105, coat, 5 if n > 7 else 4, taper=.85); self.bar((foot[0], foot[1], .13), (foot[0], foot[1] + .03, .0), .115, hoof, 5 if n > 7 else 4, taper=1.3)
            else: self.bar(top, (foot[0], foot[1], 0), .18, coat, 3, taper=.55)
        self.still()
        if harness and near:                                                    # collar, saddle pad with girth, bridle
            c = [self.ring(at(b, h), (0, .72, .60), w, d, n, turn) for b, h, w, d in ((.42, 1.38, .235, .37), (.52, 1.42, .225, .35))]; self.rings([c[0], c[1]], harness, (False, False))
            if near:
                inner = [self.ring(at(b, h), (0, .72, .60), w, d, n, turn) for b, h, w, d in ((.53, 1.43, .13, .22), (.41, 1.37, .13, .22))]; self.rings([c[1], inner[0]], harness, (False, False)); self.rings([inner[1], c[0]], harness, (False, False))
                g = [self.ring(at(b, 1.19), (0, 1, 0), .305, .365, n, turn) for b in (.10, .20)]; self.rings(g, harness, (False, False)); self.box((x - .10, y + .06, 1.50), (x + .10, y + .24, 1.60), harness)
                k = [self.ring(at(b, h), (0, .60, -.62), w, d, 6, math.pi / 6) for b, h, w, d in ((1.14, 1.765, .088, .118), (1.17, 1.73, .086, .114))]; self.rings(k, harness, (False, False))

    def shafts(self, x, y, back, z0, wide=.36, tex='wood', reins=None):
        """Two shafts from the vehicle at `back` to the horse's collar, and the reins from the driver's hands to the bit."""
        for s in (-1, 1):
            self.bar((x + s * (wide + .04), back, z0), (x + s * wide, y + .56, 1.12), .055, tex, 4 if self.near else 3, self.near)
            if self.near: self.bar((x + s * (wide - .01), y + .15, 1.10), (x + s * .27, y + .15, 1.45), .035, 'leather', 3)
            if reins and self.near: self.bar((x + s * .14, reins[0], reins[1]), (x + s * .16, y + .40, 1.70), .018, 'leather', 3); self.bar((x + s * .16, y + .40, 1.70), (x + s * .08, y + 1.22, 1.68), .018, 'leather', 3)

    # ---------- output ----------
    def paint(self, scale):
        """Sheet at 256 x 128 texels / scale."""
        k = 4; big = np.zeros((H * k, W * k, 3)) + .3
        for name, i in self.used.items(): x, y = i % (W // SW) * SW * k, H * k - (i // (W // SW) + 1) * SW * k; big[y:y + SW * k, x:x + SW * k] = self.colours[name]
        for name, (x0, y0, x1, y1) in self.slots.items(): w, h, draw, back = self.cells[name]; c = Canvas(w, h, self.colours[back]); draw(c); big[(H - y1) * k:(H - y0) * k, x0 * k:x1 * k] = c.px
        while big.shape[0] > H / scale: big = (big[::2, ::2] + big[1::2, ::2] + big[::2, 1::2] + big[1::2, 1::2]) / 4
        return big

    def normals(self):
        """Area-weighted normals, shared only between faces that meet below the smoothing angle."""
        flat = []; at = {}
        for i, (layer, q, _uv, _t, _m, smooth) in enumerate(self.faces):
            n = Vector(); [n.__iadd__(q[k].cross(q[(k + 1) % len(q)])) for k in range(len(q))]; flat.append(n); assert n.length > 1e-9, (self.name, layer, q)
            if smooth and layer == 'BODY':
                for p in q: at.setdefault(tuple(round(c, 4) for c in p), []).append(i)
        out = []
        for i, (layer, q, _uv, _t, _m, smooth) in enumerate(self.faces):
            unit = flat[i].normalized()
            for p in q: out.append(unit if not smooth or layer != 'BODY' else sum((flat[j] for j in at[tuple(round(c, 4) for c in p)] if flat[j].normalized().dot(unit) > self.smooth), Vector()).normalized())
        return out

    def write(self, colours=(), roughness=.55, glass=(.06, .10, .12)):
        path = OUT / f'{self.name}_lod{self.lod}.glb'; path.parent.mkdir(parents=True, exist_ok=True); WORK.mkdir(parents=True, exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True)
        normals = self.normals(); image = self.paint((1 if self.near else 2) * self.shrink); h, w, _ = image.shape; pic = bpy.data.images.new('sheet', w, h); pic.pixels.foreach_set(np.concatenate([np.clip(image[::-1], 0, 1), np.ones((h, w, 1))], 2).astype(np.float32).ravel()); png = WORK / f'{self.name}_lod{self.lod}.png'; pic.filepath_raw = str(png); pic.file_format = 'PNG'; pic.save(); count = 0; k = 0; spans = []
        for face in self.faces: spans.append(k); k += len(face[1])
        for layer, mesh, material, colour, rough in (('BODY', 'RF_Street_Body', 'RF_Street_' + self.name.replace('-', '_'), None, roughness), ('GLASS', 'RF_Street_Window', 'RF_Glass', glass, .25), ('LAMP', 'RF_Street_Lamp', 'RF_Lamp_Head', (.95, .86, .62), .3)):
            picked = [i for i, f in enumerate(self.faces) if f[0] == layer]
            if not picked: continue
            verts, faces, uvs, moves, tint, custom = [], [], [], [], [], []
            for i in picked: _l, q, uv, t, move, _s = self.faces[i]; base = len(verts); verts += [tuple(p) for p in q]; faces.append(tuple(range(base, base + len(q)))); uvs += uv; moves += [move] * len(q); tint += [t] * len(q); custom += [tuple(n) for n in normals[spans[i]:spans[i] + len(q)]]; count += len(q) - 2
            data = bpy.data.meshes.new(mesh); data.from_pydata(verts, [], faces); data.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array(uvs, np.float32).ravel()); works_kit.write_motion(data, moves); data.attributes.new('_RF_TINT', 'FLOAT', 'POINT').data.foreach_set('value', np.array(tint, np.float32))
            data.use_auto_smooth = True; [setattr(p, 'use_smooth', True) for p in data.polygons]; data.normals_split_custom_set(custom)
            m = bpy.data.materials.new(material); m.use_nodes = True; m.use_backface_culling = True; shader = m.node_tree.nodes['Principled BSDF']; shader.inputs['Roughness'].default_value = rough; shader.inputs['Metallic'].default_value = 0
            if colour: shader.inputs['Base Color'].default_value = (*colour, 1)
            else: node = m.node_tree.nodes.new('ShaderNodeTexImage'); node.image = bpy.data.images.load(str(png)); node.interpolation = 'Linear'; m.node_tree.links.new(node.outputs['Color'], shader.inputs['Base Color'])
            data.materials.append(m); obj = bpy.data.objects.new(mesh, data); bpy.context.collection.objects.link(obj); used = {id(mv) for mv in moves}
            if layer == 'BODY': obj['rf_animated'] = json.dumps(self.table); obj['rf_paint'] = hexed(self.colours['paint']) if 'paint' in self.colours else ''; obj['rf_colours'] = json.dumps(list(colours))
        for name, at in {'ground_origin': (0, 0, 0), 'forward_probe': (0, 1, 0), **self.empties}.items(): e = bpy.data.objects.new(name, None); e.location = at; bpy.context.collection.objects.link(e)
        bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True, export_animations=False, export_cameras=False, export_lights=False, export_attributes=True, export_colors=False, export_extras=True); webp(path, 92, None); works_kit.pack_motion(path)
        p = np.array([v for f in self.faces for v in f[1]]); size = p.max(0) - p.min(0); assert p[:, 2].min() > -.02, (self.name, p[:, 2].min())
        print('RF_STREET', self.name, 'lod', self.lod, 'triangles', count, 'size', [round(float(s), 2) for s in size], 'bytes', path.stat().st_size, 'middle', round(float(p[:, 1].max() + p[:, 1].min()) / 2, 2)); return {'triangles': count, 'size': size, 'bytes': path.stat().st_size, 'nodes': ['ground_origin', 'forward_probe', *self.empties]}


def hexed(c): return '#%02x%02x%02x' % tuple(round(v * 255) for v in c)


def register(name, near, far):
    """Write the entry into the Norway manifest; tools/share-generated-assets.ts copies it to the other packs."""
    path = ROOT / 'assets/runtime/packs/norway.json'; pack = json.loads(path.read_text()); size = np.maximum(near['size'], far['size']); up = lambda v, step: int(math.ceil(v * 1.12 / step) * step)
    entry = {'id': name, 'kind': 'infrastructure', 'requiredNodes': near['nodes'], 'maxDimensionsM': [round(float(size[i]) + .15, 1) for i in (0, 2, 1)], 'lods': [{'path': f'/models/street/{name}_lod{k}.glb', 'maxTriangles': up(level['triangles'], 20), 'maxBytes': up(level['bytes'], 1000)} for k, level in enumerate((near, far))]}
    at = next((i for i, a in enumerate(pack['assets']) if a['id'] == name), None)
    if at is None: pack['assets'].append(entry)
    else: pack['assets'][at] = entry
    path.write_text(json.dumps(pack, indent=2, ensure_ascii=False) + '\n')
