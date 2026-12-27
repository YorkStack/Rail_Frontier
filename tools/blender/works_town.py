"""Town models drawn as real construction (works_arch.py): building-site stages, demolition rubble, site props and the era buildings
that text-to-3D had melted. Everything stands on z = 0; towns level their own plots. Source axes: +Z up, street side -Y, metres.

Plot classes: small 9 x 12 m, large 18 x 10 m (the footprint empties in the specs).
"""
import math
import numpy as np
from mathutils import Euler, Vector

from works_arch import SKINS

PLOTS = {'small': (4.5, 6.0), 'large': (9.0, 5.0)}


def opened_wall(b, a, c, z0, z1, holes, skin, t=.34, top='stonecap', inside=None):
    """Masonry wall with real holes; the outside is to the right of a -> c. holes: (from, to, sill, head) in metres along the wall."""
    a, c = Vector((*a, 0)), Vector((*c, 0)); d = (c - a).normalized(); n = Vector((d.y, -d.x, 0)); L = (c - a).length; at = lambda u, z, o: tuple(a + d * u + n * o + Vector((0, 0, z))); inside = inside or skin; low, high = b.kit.sheet.row(skin); rise = SKINS[skin][2]
    def face(u0, u1, q0, q1):
        if u1 - u0 < .01 or q1 - q0 < .01: return
        k = math.floor((q0 - z0) / rise + 1e-6)                        # one course grid for the whole wall: joints run on past every opening
        while z0 + k * rise < q1 - .01:
            lo, hi = max(q0, z0 + k * rise), min(q1, z0 + (k + 1) * rise); v0, v1 = (low + (high - low) * ((z - z0) / rise - k) for z in (lo, hi)); k += 1
            b.add([at(u0, lo, 0), at(u1, lo, 0), at(u1, hi, 0), at(u0, hi, 0)], [(u0 / 8, v0), (u1 / 8, v0), (u1 / 8, v1), (u0 / 8, v1)])
        b.strip([at(u1, q0, -t), at(u0, q0, -t), at(u0, q1, -t), at(u1, q1, -t)], inside, (u0 / 8, u1 / 8))
    if b.lod:                                                          # far away: a plain wall with dark openings
        b.strip([at(0, z0, 0), at(L, z0, 0), at(L, z1, 0), at(0, z1, 0)], skin, (0, L / 8)); [b.quad([at(u0, q0, .03), at(u1, q0, .03), at(u1, q1, .03), at(u0, q1, .03)], 'dark') for u0, u1, q0, q1 in holes]; return
    edge = 0
    for u0, u1, sill, head in sorted(holes):
        face(edge, u0, z0, z1); face(u0, u1, z0, sill); face(u0, u1, head, z1); edge = u1
        b.quad([at(u0, sill, 0), at(u0, sill, -t), at(u0, head, -t), at(u0, head, 0)], 'stonecap'); b.quad([at(u1, sill, -t), at(u1, sill, 0), at(u1, head, 0), at(u1, head, -t)], 'stonecap')
        b.quad([at(u0, sill, 0), at(u1, sill, 0), at(u1, sill, -t), at(u0, sill, -t)], 'stonecap'); b.quad([at(u0, head, -t), at(u1, head, -t), at(u1, head, 0), at(u0, head, 0)], 'stonecap')
        for q0, q1, w, o in ((head, head + .22, .18, .035), (sill - .11, sill, .09, .08)) if u1 - u0 < 2 else ():   # lintel and sill stand proud of the wall and draw the opening
            l, r = u0 - w, u1 + w; b.quad([at(l, q0, o), at(r, q0, o), at(r, q1, o), at(l, q1, o)], 'stonecap'); b.quad([at(l, q1, o), at(r, q1, o), at(r, q1, 0), at(l, q1, 0)], 'stonecap'); b.quad([at(l, q0, 0), at(r, q0, 0), at(r, q0, o), at(l, q0, o)], 'stonecap')
    face(edge, L, z0, z1); b.quad([at(0, z1, 0), at(L, z1, 0), at(L, z1, -t), at(0, z1, -t)], top)


def shell(b, X, Y, z0, z1, skin, holes, **more):
    """Four walls round a plot; holes per face, u measured from the left corner as seen from outside."""
    for name, a, c in (('front', (-X, -Y), (X, -Y)), ('right', (X, -Y), (X, Y)), ('back', (X, Y), (-X, Y)), ('left', (-X, Y), (-X, -Y))): opened_wall(b, a, c, z0, z1, holes.get(name, []), skin, **more)


def row(length, n, w, sill, head, skip=()):
    return [(length * (i + .5) / n - w / 2, length * (i + .5) / n + w / 2, sill, head) for i in range(n) if i not in skip]


def scaffold(b, a, c, lifts, tex='pine', gap=.30, deep=.85, bay=2.3):
    """Pole scaffold outside the wall a -> c (outside is to the right): standards on sole plates, ledgers, plank decks, braces, ladder."""
    a, c = Vector((*a, 0)), Vector((*c, 0)); d = (c - a).normalized(); n = Vector((d.y, -d.x, 0)); L = (c - a).length; k = max(2, round(L / bay)) if not b.lod else 2; up = Vector((0, 0, 1)); w = .10 if tex != 'steel' else .07; head = lifts[-1] + 1.05
    for i in range(k + 1):
        p = a + d * L * i / k
        for o in (gap, gap + deep): b.beam(p + n * o, p + n * o + up * head, w, tex, False)
        if not b.lod: [b.beam(p + n * gap + up * (z - .12), p + n * (gap + deep) + up * (z - .12), w * .8, tex, False) for z in lifts]
    for z in lifts:
        q = [a + n * (gap + deep) + up * z, c + n * (gap + deep) + up * z, c + n * (gap + .05) + up * z, a + n * (gap + .05) + up * z]; b.strip(q, 'deck', (0, L / 8)); b.strip([v - up * .05 for v in (q[1], q[0], q[3], q[2])], 'deck', (0, L / 8)) if not b.lod else None
        if not b.lod: [b.beam(a + n * o + up * h, c + n * o + up * h, w * .8, tex, False) for o, h in ((gap + deep, z + .95), (gap + deep, z + .5), (gap + deep, z - .06))]
    if b.lod: return
    for i in range(0, k, 2): p, q = a + d * L * i / k + n * (gap + deep + .06), a + d * L * (i + 1) / k + n * (gap + deep + .06); b.beam(p + up * .1, q + up * lifts[0], w * .8, tex, False)
    foot, top = a + d * (L / k * .5) + n * (gap + deep + .40), a + d * (L / k * .5) + n * (gap + deep + .08) + up * (lifts[0] + .8)
    for s in (-.2, .2): b.beam(foot + d * s, top + d * s, .06, tex, False)
    for i in range(1, 9): p = foot.lerp(top, i / 9.5); b.beam(p - d * .2, p + d * .2, .045, tex, False)


def brick_stack(b, x, y, z=0, w=1.3, tex='brick'): b.block((x, y, z), (x + w, y + .7, z + .75), tex); b.block((x + .1, y + .05, z + .75), (x + w * .6, y + .65, z + 1.0), tex) if not b.lod else None


# ---------- building stages ----------
def foundation(kit, lod, size='small'):
    """Trench walls to plinth height with a gap for the door, first brick courses racked up in two corners, profile boards with lines."""
    b = kit.use(['rubble', 'earth', 'brick', 'deck'], (), ['iron', 'sack', 'rope', 'cement']); X, Y = PLOTS[size]; h, t, g = .72, .5, .9
    b.flat(-X + t, -Y + t, X - t, Y - t, .10, 'earth'); b.strip([(-g, -Y, .10), (g, -Y, .10), (g, -Y + t, .10), (-g, -Y + t, .10)], 'earth', (0, .2))
    for x0, y0, x1, y1 in ((-X, -Y, -g, -Y + t), (g, -Y, X, -Y + t), (-X, Y - t, X, Y), (-X, -Y + t, -X + t, Y - t), (X - t, -Y + t, X, Y - t)): b.block((x0, y0, 0), (x1, y1, h), 'rubble', 'stonecap')
    if size == 'small': b.block((-X + t, .6, 0), (.6, 1.0, h - .12), 'brick', 'stonecap'); b.block((1.8, .6, 0), (X - t, 1.0, h - .12), 'brick', 'stonecap')
    else: [b.block((x, -Y + t, 0), (x + .4, .6, h - .12), 'brick', 'stonecap') for x in (-3.4, 3.0)]; b.block((-X + t, .6, 0), (X - t, 1.0, h - .12), 'brick', 'stonecap')
    e = .08
    for sx, sy in ((-1, 1), (1, 1)):                                   # racked corners
        for reach, z0, z1 in ((2.6, h, h + .34), (1.8, h + .34, h + .68), (1.0, h + .68, h + 1.02)):
            x, y = sx * (X - e), sy * (Y - e); b.block((min(x, x - sx * reach), min(y, y - sy * .34), z0), (max(x, x - sx * reach), max(y, y - sy * .34), z1), 'brick'); b.block((min(x, x - sx * .34), min(y - sy * .34, y - sy * reach), z0), (max(x, x - sx * .34), max(y - sy * .34, y - sy * reach), z1), 'brick')
    brick_stack(b, -X + 1.2, -Y + 1.4, .1); brick_stack(b, X - 3.0, Y - 2.6, .1)
    if lod: return
    for sx in (-1, 1):                                                 # profile boards and mason's lines
        for sy in (-1, 1): x, y = sx * (X - .9), sy * (Y + .45); [b.beam((x + s, y, 0), (x + s, y, 1.25), .08, 'pine', False) for s in (-.5, .5)]; b.beam((x - .65, y, 1.15), (x + .65, y, 1.15), .05, 'pine', True, .16)
        b.bar((sx * (X - .1), -Y - .45, 1.2), (sx * (X - .1), Y + .45, 1.2), .025, 'rope', 3)
    b.strip([(-.45, -Y - .55, .04), (.45, -Y - .55, .04), (.45, -Y + 1.8, .22), (-.45, -Y + 1.8, .22)], 'deck', (0, .12))
    b.block((.9, -Y + 2.0, .1), (2.3, -Y + 2.9, .42), 'timber', 'cement'); [b.bar((-X + 3.4 + i * .5, -Y + 1.5, .1), (-X + 3.4 + i * .5, -Y + 1.5, .72), .42, 'sack', 6, True, taper=.8) for i in range(3)]


def rafters(b, X, Y, z, rise, along, spots, w=.14, eave=.5):
    """Rafter pairs with collars under a ridge board; returns nothing, rests on plates at height z."""
    half = X if along == 'y' else Y; P = (lambda s, t, q: (t, s, q)) if along == 'y' else (lambda s, t, q: (s, t, q)); k = rise / half
    for s in spots:
        for o in (-1, 1): b.beam(P(s, o * (half + eave), z - eave * k), P(s, 0, z + rise), w * .7, 'pine', not b.lod, w * 1.4)
        if not b.lod: b.beam(P(s, -half * .5, z + rise * .5), P(s, half * .5, z + rise * .5), w * .7, 'pine', False, w)
    b.beam(P(spots[0], 0, z + rise), P(spots[-1], 0, z + rise), w * .7, 'pine', True, w * 1.6)


def frame(kit, lod, size='small'):
    """Ground floor walled up with open window holes; joists and half the floor laid; posts, plates and the first rafters of the roof."""
    b = kit.use(['rubble', 'brick', 'deck', 'earth'], (), ['iron']); X, Y = PLOTS[size]; H, K, rise = 3.0, 4.35, 2.95; along = 'y' if size == 'small' else 'x'; holes = {'front': row(2 * X, 3 if size == 'small' else 7, 1.05, 1.4, 2.6), 'back': row(2 * X, 3 if size == 'small' else 7, 1.05, 1.4, 2.6), 'left': row(2 * Y, 4 if size == 'small' else 3, 1.05, 1.4, 2.6), 'right': row(2 * Y, 4 if size == 'small' else 3, 1.05, 1.4, 2.6)}
    middle = len(holes['front']) // 2; m = X; holes['front'][middle] = (m - .6, m + .6, .5, 2.6)
    e = .08; [b.wall(a, c, 0, .5, 'rubble') for a, c in (((-X - e, -Y - e), (X + e, -Y - e)), ((X + e, -Y - e), (X + e, Y + e)), ((X + e, Y + e), (-X - e, Y + e)), ((-X - e, Y + e), (-X - e, -Y - e)))]; b.flat(-X - e, -Y - e, X + e, Y + e, .5, 'earth'); shell(b, X, Y, .5, H, 'brick', holes); b.block((-.8, -Y - .55, 0), (.8, -Y, .28), 'timber') if not lod else None
    # joists over the short span, boards on the back half
    n = round(2 * (Y if along == 'y' else X) / (1.0 if not lod else 3)); half = Y if along == 'y' else X; span = X if along == 'y' else Y
    for i in range(1, n) if not lod else (): s = -half + 2 * half * i / n; b.beam(*(((-span + .05, s, H + .11), (span - .05, s, H + .11)) if along == 'y' else ((s, -span + .05, H + .11), (s, span - .05, H + .11))), .12, 'pine', not lod, .22)
    lay = (-X, -Y, X, Y) if lod else (-X + .2, .2, X - .2, Y - .2) if along == 'y' else (-.4, -Y + .2, X - .2, Y - .2); b.flat(*lay, H + .24, 'deck'); under = H + .20; b.strip([(lay[0], lay[3], under), (lay[2], lay[3], under), (lay[2], lay[1], under), (lay[0], lay[1], under)], 'deck', (0, 1)) if not lod else None
    for a, c in (((-X, -Y), (X, -Y)), ((X, -Y), (X, Y)), ((X, Y), (-X, Y)), ((-X, Y), (-X, -Y))):   # sill, posts, plate, corner braces
        A, C = Vector((*a, 0)), Vector((*c, 0)); d = (C - A).normalized(); n_in = Vector((-d.y, d.x, 0)) * .17; L = (C - A).length; m = round(L / 1.5) if not lod else 2; at = lambda u, z: A + d * u + n_in + Vector((0, 0, z))
        b.beam(at(0, H + .08), at(L, H + .08), .16, 'pine', False); b.beam(at(0, K - .08), at(L, K - .08), .16, 'pine')
        for i in range(m): b.beam(at(L * i / m, H + .1), at(L * i / m, K - .1), .14, 'pine', False)
        if not lod: b.beam(at(L / m, H + .15), at(.08, K - .2), .11, 'pine', False); b.beam(at(L - L / m, H + .15), at(L - .08, K - .2), .11, 'pine', False)
    count = 6 if not lod else 3; low, high = (-Y * .35, Y) if along == 'y' else (-X * .3, X); spots = [low + (high - low) * i / (count - 1) for i in range(count)][::-1]; rafters(b, X, Y, K, rise, along, spots)
    s = spots[0] - .05; [b.beam(((t, s, K) if along == 'y' else (s, t, K)), ((t, s, K + rise * (1 - abs(t) / span) - .1) if along == 'y' else (s, t, K + rise * (1 - abs(t) / span) - .1)), .11, 'pine', False) for t in (-span * .5, 0, span * .5)] if not lod else None
    scaffold(b, *(((-X, Y), (-X, -Y)) if size == 'small' else ((-X, -Y), (X, -Y))), (1.9,) if size == 'small' else (2.85,)); brick_stack(b, X - 1.7, -Y - 1.0 if size == 'large' else -Y + 1.0, 0 if size == 'large' else .5) if size == 'small' else None


def roofing(kit, lod, size='small'):
    """Walls up to the eaves with open window holes, tiles laid on the back part of the roof, battens bare in front, scaffold at the eaves."""
    b = kit.use(['rubble', 'brick', 'deck', 'redtile'], (), ['iron', 'brick_cap']); X, Y = PLOTS[size]; X, Y = X - .15, Y - .15; H, rise = 5.7, 3.5; along = 'y' if size == 'small' else 'x'; half, span = (Y, X) if along == 'y' else (X, Y); k = rise / span
    nf, ns = (3, 4) if size == 'small' else (6, 3); holes = {'front': row(2 * X, nf, 1.0, 1.35, 2.7) + row(2 * X, nf, 1.0, 3.95, 5.2), 'back': row(2 * X, nf, 1.0, 1.35, 2.7) + row(2 * X, nf, 1.0, 3.95, 5.2), 'left': row(2 * Y, ns, 1.0, 1.35, 2.7) + row(2 * Y, ns, 1.0, 3.95, 5.2), 'right': row(2 * Y, ns, 1.0, 1.35, 2.7) + row(2 * Y, ns, 1.0, 3.95, 5.2)}
    # openings of the two storeys stand above each other: one pier rhythm, so the storeys are two walls
    door = (X - .6, X + .6, .5, 2.7); front = [h for h in holes['front'] if h[2] < 3]; front = [h for h in front if h[1] < door[0] - .2 or h[0] > door[1] + .2] + [door]
    e = .08; [b.wall(a, c, 0, .5, 'rubble') for a, c in (((-X - e, -Y - e), (X + e, -Y - e)), ((X + e, -Y - e), (X + e, Y + e)), ((X + e, Y + e), (-X - e, Y + e)), ((-X - e, Y + e), (-X - e, -Y - e)))]; b.flat(-X - e, -Y - e, X + e, Y + e, .5, 'deck')
    shell(b, X, Y, .5, 3.2, 'brick', {**{f: [h for h in v if h[2] < 3] for f, v in holes.items()}, 'front': front}); shell(b, X, Y, 3.2, H, 'brick', {f: [h for h in v if h[2] > 3] for f, v in holes.items()}); b.flat(-X + .3, -Y + .3, X - .3, Y - .3, 3.2, 'deck'); b.flat(-X + .3, -Y + .3, X - .3, Y - .3, H - .02, 'deck')
    P = (lambda s, t, q: (t, s, q)) if along == 'y' else (lambda s, t, q: (s, t, q))
    for s, o in ((-half, 1), (half, -1)):                              # gables, both faces
        q = [P(s, -span * (1 if along == 'y' else -1) * o * (-1 if along == 'x' else 1), H), P(s, span * (1 if along == 'y' else -1) * o * (-1 if along == 'x' else 1), H), P(s, 0, H + rise)]
        n = (Vector(q[1]) - Vector(q[0])).cross(Vector(q[2]) - Vector(q[0])); out = Vector(P(s, 0, 0)); q = q if n.dot(out) > 0 else [q[1], q[0], q[2]]; b.tri(*q, 'brick'); i = Vector(P(-.3 if s > 0 else .3, 0, 0)); b.tri(*[tuple(Vector(v) + i) for v in (q[1], q[0], q[2])], 'brick'); [b.quad(w if (Vector(w[1]) - Vector(w[0])).cross(Vector(w[3]) - Vector(w[0])).z > 0 else w[::-1], 'brick_cap') for p in (q[0], q[1]) for w in [[tuple(p), tuple(q[2]), tuple(Vector(q[2]) + i), tuple(Vector(p) + i)]]]
    cut = -half * .12; m = 7 if not lod else 3; rafters(b, X, Y, H + .1, rise, along, [cut - (half + .35 + cut) * i / (m - 1) for i in range(m)][::-1], eave=.45)
    z = lambda t: H + .24 + rise * (1 - abs(t) / span)
    for o in (-1, 1):
        for i in range(7 if not lod else 3): t = o * (span + .4) * (1 - i / (7.0 if not lod else 3)); b.beam(P(-half - .4, t, z(t)), P(cut, t, z(t)), .07, 'pine', False)   # battens
        c = [P(cut, o * (span + .5), z(span + .5) + .08), P(half + .4, o * (span + .5), z(span + .5) + .08), P(half + .4, 0, z(0) + .08), P(cut, 0, z(0) + .08)]; n = (Vector(c[1]) - Vector(c[0])).cross(Vector(c[3]) - Vector(c[0])); c = c if n.z > 0 else [c[1], c[0], c[3], c[2]]; b.strip(c, 'redtile', (0, (half + .4 - cut) / 8)); low = [tuple(Vector(v) - Vector((0, 0, .10))) for v in c]; b.strip([low[1], low[0], low[3], low[2]], 'deck', (0, (half + .4 - cut) / 8))
        for i, j in ((0, 1), (1, 2), (3, 0)): b.quad([low[i], low[j], c[j], c[i]], 'brick_cap')
        if not lod:
            for i in range(3): t = o * span * (.75 - i * .22); s = cut - 1.0 - i * 1.3; b.block((P(s, t, 0)[0] - .25, P(s, t, 0)[1] - .25, z(t) + .02), (P(s, t, 0)[0] + .25, P(s, t, 0)[1] + .25, z(t) + .42), 'redtile')   # tiles handed up
    at = P(half * .45, span * .12, 0); b.block((at[0] - .4, at[1] - .4, H + rise * .6), (at[0] + .4, at[1] + .4, H + rise + 1.0), 'brick', 'brick_cap')
    scaffold(b, *(((-X, Y), (-X, -Y)) if size == 'small' else ((-X, -Y), (X, -Y))), (2.2, 4.6), deep=.85)


def frame_modern(kit, lod, size='small'):
    """Concrete frame: columns and slabs, block infill growing from the ground, steel shores under the fresh upper slab, starter bars on top."""
    b = kit.use(['concrete', 'blocks', 'deck', 'earth'], (), ['steel', 'iron', 'red_paint']); X, Y = PLOTS[size]; nx, ny = (3, 3) if size == 'small' else (5, 3); S = .24; F1, F2 = 3.15, 6.15; g = .18
    b.block((-X + .06, -Y + .30, .2), (X - .06, Y - .06, F1 - S), 'dark') if lod else None; b.block((-X - .42, -Y - .42, 0), (X + .42, Y + .42, .06), 'earth'); b.block((-X - .16, -Y - .16, .06), (X + .16, Y + .16, .2), 'concrete'); xs = [-X + g + (2 * X - 2 * g) * i / (nx - 1) for i in range(nx)]; ys = [-Y + g + (2 * Y - 2 * g) * i / (ny - 1) for i in range(ny)]
    for z in (F1, F2): b.block((-X - .1, -Y - .1, z - S), (X + .1, Y + .1, z), 'concrete', bottom=True)
    for x in xs:
        for y in ys if not lod else (ys[0], ys[-1]):
            for z0, z1 in ((.2, F1 - S), (F1, F2 - S)) if not lod else ((F1, F2 - S),): b.block((x - .16, y - .16, z0), (x + .16, y + .16, z1), 'concrete')
            if not lod: [b.beam((x + p, y + q, F2), (x + p, y + q, F2 + .85), .035, 'iron', False) for p, q in ((-.1, -.1), (.1, .1), (.1, -.1))]
    # infill: ground floor closed on three sides with window holes, front half built; upper floor begun at the back
    w = 1.5; H = F1 - S; back = row(2 * X - .5, 2 if size == 'small' else 4, w, 1.1, 2.4); side = row(2 * Y - .5, 2, w, 1.1, 2.4)
    opened_wall(b, (X - .05, -Y + .25), (X - .05, Y - .25), .2, H, side, 'blocks', .22); opened_wall(b, (X - .25, Y - .05), (-X + .25, Y - .05), .2, H, back, 'blocks', .22); opened_wall(b, (-X + .05, Y - .25), (-X + .05, -Y + .25), .2, H, side, 'blocks', .22)
    for x0, x1, h in ((-X + .25, -X + 2.2, 2.3), (-X + 2.2, -X + 3.0, 1.5), (1.0, X - .25, 1.1)): b.block((x0, -Y + .05, .2), (x1, -Y + .27, h), 'blocks', 'stonecap')
    b.block((-X + .25, Y - .27, F1), (X - 2.0, Y - .05, F1 + 1.1), 'blocks', 'stonecap'); b.block((-X + .25, Y - .27, F1 + 1.1), (-X + 3.0, Y - .05, F1 + 1.9), 'blocks', 'stonecap'); b.block((-X + .05, .6, F1), (-X + .27, Y - .3, F1 + 1.1), 'blocks', 'stonecap')
    for a, c in (((-X - .13, -Y - .13), (X + .13, -Y - .13)), ((X + .13, -Y - .13), (X + .13, Y + .13)), ((-X - .13, Y + .13), (-X - .13, -Y - .13))): b.beam((*a, F2 - .08), (*c, F2 - .08), .05, 'pine', True, .42)
    if not lod:                                                        # shores, edge boards of the formwork, stair, block pallets
        for i in range(4 if size == 'small' else 7): x = -X + 1.2 + i * 2.2; [(b.bar((x, y, F1), (x, y, F2 - S - .1), .07, 'red_paint', 5), b.block((x - .1, y - .1, F1), (x + .1, y + .1, F1 + .03), 'iron')) for y in (-Y * .62, -Y * .2)]
        for y in (-Y * .62, -Y * .2): b.beam((-X + .4, y, F2 - S - .06), (X - .4, y, F2 - S - .06), .12, 'pine')
        n = 9
        for i in range(n): b.block((X - 2.0 - (i + 1) * .28, 1.6, .2 + i * F1 / n * .93), (X - 2.0 - i * .28, 2.8, .2 + (i + 1) * F1 / n * .93), 'concrete')
        [b.block((x, -Y + 1.2, F1), (x + 1.1, -Y + 2.2, F1 + .8), 'blocks') for x in (-X + 2.4, X - 2.6)]
    scaffold(b, *(((-X - .1, Y), (-X - .1, -Y)) if size == 'small' else ((-X, -Y - .1), (X, -Y - .1))), (2.0, 4.1), 'steel', gap=.3, deep=.85, bay=2.5)


def lump(b, centre, size, yaw, pitch, roll, tex, cap=None):
    """Broken piece of wall, turned freely; every face keeps the natural scale of its skin."""
    turn = Euler((pitch, roll, yaw)).to_matrix(); c = Vector(centre); x, y, z = (v / 2 for v in size); at = lambda i, j, k: tuple(c + turn @ Vector((i * x, j * y, k * z)))
    for q, skin in (([(-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)], tex), ([(1, 1, -1), (-1, 1, -1), (-1, 1, 1), (1, 1, 1)], tex), ([(1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)], cap or tex), ([(-1, 1, -1), (-1, -1, -1), (-1, -1, 1), (-1, 1, 1)], cap or tex), ([(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)], cap or tex)):
        p = [at(*v) for v in q]
        if skin in b.kit.sheet.slots: b.quad(p, skin)
        else: b.strip(p, skin, (.1, .1 + (Vector(p[1]) - Vector(p[0])).length / 8))


def rubble(kit, lod, size='small'):
    """Demolished house: ragged wall stumps with a window reveal, mounds of brickbats with whole lumps of wall, single bricks and broken beams on them."""
    b = kit.use(['debris', 'brick', 'plaster', 'earth'], (), ['brick_cap', 'plank', 'cement', 'char']); X, Y = PLOTS[size]; X, Y = X - .3, Y - .6; t = .42
    b.heap((0, 0, 0), X * 1.02, Y * 1.0, .30, 'earth', 12 if not lod else 6, 3, 1); rng = np.random.default_rng(12 if size == 'small' else 31)
    for sx, sy, h in ((-1, 1, 2.9), (1, 1, 1.5), (1, -1, 2.0)) if size == 'small' else ((-1, 1, 3.0), (1, 1, 1.9), (1, -1, 1.3), (-1, -1, 1.7))[:4 if not lod else 3]:
        x, y = sx * X, sy * Y
        for reach0, reach1, q in ((0, .7, h), (.7, 1.25, h * .80), (1.25, 1.8, h * .58), (1.8, 2.5, h * .40), (2.5, 3.3, h * .22)) if not lod else ((0, 1.3, h * .95), (1.3, 2.8, h * .45)):
            b.block((min(x - sx * reach0, x - sx * reach1), min(y, y - sy * t), 0), (max(x - sx * reach0, x - sx * reach1), max(y, y - sy * t), q), 'brick', 'cement')
            r0, r1 = max(t, reach0), reach1 + (.3 if reach0 else 0); x_in = x - sx * t; low, high = min(x, x_in), max(x, x_in)
            if r1 <= r0: continue
            b.block((low, min(y - sy * r0, y - sy * r1), 0), (high, max(y - sy * r0, y - sy * r1), q * .9), 'brick', 'cement')
            u, v = (y - sy * r0, y - sy * r1) if sx * 1 < 0 else (y - sy * r1, y - sy * r0); lo, hi = min(u, v), max(u, v); o = x_in - sx * .012; q9 = q * .9 - .10    # plaster left on the room side
            if q9 > .3: f = [(o, hi, .1), (o, lo, .1), (o, lo, q9), (o, hi, q9)]; b.strip(f if sx > 0 else [f[1], f[0], f[3], f[2]], 'plaster', (0, (hi - lo) / 8))
    spots = ((-1.6, -2.6, 2.6, 2.2, .95), (1.7, .6, 2.4, 2.8, 1.15), (-1.4, 2.4, 2.4, 2.0, 1.0), (1.2, -3.4, 2.2, 1.5, .75)) if size == 'small' else ((-5.6, .8, 3.0, 2.6, 1.2), (-1.6, -.8, 3.2, 2.8, 1.05), (2.8, .9, 3.2, 2.5, 1.3), (6.0, -.6, 2.4, 2.6, .95))
    for i, (x, y, rx, ry, h) in enumerate(spots if not lod else spots[:3]): b.heap((x, y, .05), rx, ry, h, 'debris', 9 if not lod else 6, i + 2, 2 if not lod else 1)
    def on_heap(i, far=.85):                                           # a point on the flank of mound i
        x, y, rx, ry, h = spots[i % len(spots)]; a, r = rng.uniform(0, math.tau), rng.uniform(.15, far); return Vector((x + math.cos(a) * rx * r, y + math.sin(a) * ry * r, .05 + h * (1 - r) ** .92)), a
    for i in range(9 if not lod else 4):                               # lumps of wall that broke in one piece
        p, a = on_heap(i); w = rng.uniform(.75, 1.35); lump(b, p + Vector((0, 0, .10)), (w, .42, rng.uniform(.45, .8)), a, rng.uniform(-.5, .5), rng.uniform(-.4, .4), 'brick', 'brick_cap')
    if lod: b.verts = [(x, y, max(0, z)) for x, y, z in b.verts]; return
    for i in range(34 if size == 'small' else 40):                     # single bricks
        if i % 3: p, a = on_heap(i, .98)
        else: a = rng.uniform(0, math.tau); p = Vector((math.cos(a) * X * rng.uniform(.6, .95), math.sin(a) * Y * rng.uniform(.6, .95), .10))
        a = rng.uniform(0, math.pi); lump(b, p + Vector((0, 0, .06)), (.36, .18, .14), a, rng.uniform(-.4, .4), rng.uniform(-.4, .4), 'brick_cap')
    for i in range(9):                                                 # floor joists and rafters, one end up
        p, a = on_heap(i, .5); d = Vector((math.cos(a), math.sin(a), 0)); l = rng.uniform(1.1, 1.9); b.beam(p - d * l + Vector((0, 0, -.30)), p + d * l + Vector((0, 0, rng.uniform(.15, .8))), .19, 'timber' if i % 3 else 'pine', bottom=True)
    b.verts = [(x, y, max(0, z)) for x, y, z in b.verts]                # what leans into the ground ends there


def sand_heap(kit, lod):
    """Tipped sand with a slumped foot and a shovel stuck in it."""
    b = kit.use(['sand', 'earth'], (), ['iron']); b.heap((0, 0, 0), 1.55, 1.5, 1.0, 'sand', 14 if not lod else 8, 5, 3 if not lod else 2); b.heap((.7, -.75, 0), .8, .72, .42, 'sand', 9 if not lod else 5, 8, 1)
    if not lod: b.beam((-.62, -.62, .42), (-.95, -.95, 1.22), .05, 'pine', True); b.beam((-1.06, -.84, 1.22), (-.84, -1.06, 1.22), .05, 'pine', True); b.sheet_both([(-.72, -.50, .50), (-.50, -.72, .50), (-.42, -.62, .24), (-.62, -.42, .24)], 'iron', .03)


def handcart(kit, lod):
    """Two-wheeled bricklayer's cart: boarded tray on an axle, two shafts, prop leg, load of bricks."""
    b = kit.use(['brick', 'deck'], (), ['iron', 'plank']); z = .72
    b.block((-.46, -1.15, z), (.46, .55, z + .07), 'deck', 'deck', True); [b.sheet_both([(s * .47, -1.15, z), (s * .47, .55, z), (s * .55, .61, z + .36), (s * .55, -1.21, z + .36)], 'plank', .03, True) for s in (-1, 1)]; [b.sheet_both([(-.485, y, z), (.485, y, z), (.565, y + o, z + .36), (-.565, y + o, z + .36)], 'plank', .03, True) for y, o in ((-1.15, -.05), (.55, .05))]
    for s in (-1, 1): b.beam((s * .34, -1.2, z - .05), (s * .34, .6, z - .05), .08, 'timber', False) if not lod else None; b.beam((s * .34, .6, z - .05), (s * .30, 1.62, z + .16), .07, 'timber'); b.wheel((s * .60, -.3, .55), 'x', .55, .08, 'plank', 8, 14, .09, .09) if not lod else b.bar((s * .56, -.3, .55), (s * .64, -.3, .55), 1.1, 'plank', 9, True)
    b.beam((-.62, -.3, .55), (.62, -.3, .55), .07, 'iron', False); b.beam((-.30, 1.5, z + .13), (.30, 1.5, z + .13), .05, 'timber'); b.beam((0, .5, z), (0, .62, 0), .06, 'timber', False) if not lod else None; [b.beam((s * .34, -.3, .55), (s * .34, -.3, z), .09, 'timber', False) for s in (-1, 1) if not lod]
    b.block((-.38, -1.0, z + .07), (.38, .38, z + .36), 'brick'); b.block((-.30, -.8, z + .36), (.34, .1, z + .52), 'brick') if not lod else None


def lorry(kit, lod):
    """Bonneted lorry of about 1960, front +Y: panelled cab, chrome grille, round headlamps with rim and lens, open wings, planked bed with the painted name of an invented haulier."""
    b = kit.use(['lorry_side', 'blocks', 'deck'], ['lorry_door', 'grille', 'headlamp'], ['lorry_paint', 'lorry_cream', 'tyre', 'steel', 'windscreen', 'iron', 'amber', 'red_paint']); P, C = 'lorry_paint', 'lorry_cream'
    def both(q, tex):                                                  # panel on the right side (+X) and its mirror image, lettering kept readable
        b.quad(q, tex); m = [(-x, y, z) for x, y, z in q]; b.quad([m[1], m[0], m[3], m[2]], tex)
    def disc(x, y, z, r, tex, s, n, axis='x'):
        q = [(x, y + math.cos(t) * r * s, z + math.sin(t) * r) if axis == 'x' else (x - math.cos(t) * r * s, y, z + math.sin(t) * r) for t in (math.tau * (i + .5) / n for i in range(n))]; b.quad(q, tex)
    n = 16 if not lod else 7
    for y, w in ((2.02, .28), (-1.75, .46)):
        for s in (-1, 1):
            x = s * .86; o = s * w / 2; b.bar((x - w / 2, y, .47), (x + w / 2, y, .47), .94, 'tyre', n, True)
            disc(x + o * 1.02, y, .47, .30 if not lod else .28, C, s, n if not lod else 6)
            if not lod: disc(x + o * 1.05, y, .47, .20, P, s, 12); b.bar((x + o, y, .47), (x + o + s * .07, y, .47), .20, 'steel', 8, True)
    if not lod: [b.block((s * .36 - .06, -2.95, .60), (s * .36 + .06, 2.9, .82), 'iron', bottom=True) for s in (-1, 1)]; [b.beam((-.86, y, .47), (.86, y, .47), .12, 'iron', False) for y in (2.02, -1.75)]; b.block((.52, -.55, .50), (1.0, .35, .86), 'iron', bottom=True); b.block((-1.0, -.25, .55), (-.52, .35, .88), 'steel', bottom=True)
    # cab: straight lower body, tapered glasshouse, cream roof with a rolled edge
    y0, y1, w0, w1, sill, belt, head = .72, 1.78, .98, .86, .70, 1.46, 2.10; f = 1.62
    both([(w0, y0, sill), (w0, y1, sill), (w0, y1, belt), (w0, y0, belt)], 'lorry_door'); b.quad([(-w0, y0, sill), (w0, y0, sill), (w0, y0, belt), (-w0, y0, belt)], P); b.quad([(w0, y1, sill), (-w0, y1, sill), (-w0, y1, belt), (w0, y1, belt)], P); b.quad([(-w0, y1, sill), (w0, y1, sill), (w0, y0, sill), (-w0, y0, sill)], 'iron') if not lod else None
    both([(w0, y0, belt), (w0, y1, belt), (w1, f, head), (w1, y0, head)], C); b.quad([(w0, y1, belt), (-w0, y1, belt), (-w1, f, head), (w1, f, head)], C); b.quad([(-w0, y0, belt), (w0, y0, belt), (w1, y0, head), (-w1, y0, head)], C)
    def on(q, u0, v0, u1, v1, lift):                  # a panel laid into the bilinear face q
        a, c, d, e = (Vector(v) for v in q); nrm = (c - a).cross(e - a).normalized() * lift; at = lambda u, v: tuple((a.lerp(c, u)).lerp(e.lerp(d, u), v) + nrm); return [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
    screen = [(w0, y1, belt), (-w0, y1, belt), (-w1, f, head), (w1, f, head)]; rear = [(-w0, y0, belt), (w0, y0, belt), (w1, y0, head), (-w1, y0, head)]; side = [(w0, y0, belt), (w0, y1, belt), (w1, f, head), (w1, y0, head)]
    for u0, u1 in ((.07, .485), (.515, .93)) if not lod else ((.07, .93),): b.quad(on(screen, u0, .12, u1, .88, .012), 'windscreen')
    b.quad(on(rear, .28, .25, .72, .8, .012), 'windscreen')
    for u0, u1 in ((.10, .66), (.71, .90)) if not lod else ((.10, .90),): both(on(side, u0, .10, u1, .86, .012), 'windscreen')
    ring = [(-w1 - .06, y0 - .06), (w1 + .06, y0 - .06), (w1 + .06, f + .16), (-w1 - .06, f + .16)]; top = [(x * .84, y0 + .06 if y < 1 else f - .02) for x, y in ring]
    for i in range(4): j = (i + 1) % 4; b.quad([(*ring[i], head), (*ring[j], head), (*ring[j], head + .05), (*ring[i], head + .05)], C); b.quad([(*ring[i], head + .05), (*ring[j], head + .05), (*top[j], head + .14), (*top[i], head + .14)], C)
    b.quad([(*p, head + .14) for p in top], C); b.quad([(*p, head) for p in ring[::-1]], 'iron') if not lod else None
    # bonnet: five flat panels narrowing to the grille
    def section(y, w, z, c): return [(w, y, .80), (w, y, z - c), (w - c * 1.2, y, z), (-w + c * 1.2, y, z), (-w, y, z - c), (-w, y, .80)]
    back, front = section(y1, .66, 1.45, .16), section(2.86, .47, 1.30, .13)
    for i in range(5): b.quad([back[i], front[i], front[i + 1], back[i + 1]], P)
    b.quad([front[0], front[5], front[4], front[1]], P); b.quad([front[1], front[4], front[3], front[2]], P); b.quad([(.40, 2.875, .74), (-.40, 2.875, .74), (-.40, 2.875, 1.20), (.40, 2.875, 1.20)], 'grille')
    if not lod:
        b.beam((0, y1, 1.465), (0, 2.88, 1.315), .035, 'steel')
        for s in (-1, 1): [b.beam((s * (.655 - .19 * t), y1 + 1.08 * t, 1.12), (s * (.655 - .19 * (t + .10)), y1 + 1.08 * (t + .10), 1.12), .04, 'iron', False, .16) for t in (.12, .28, .44)]   # louvres
    # wings: open arches over the front wheels, running board behind
    m = 7 if not lod else 3; A = [(2.02 - math.cos(math.pi * (i / m * .94 + .03)) * .62, .50 + math.sin(math.pi * (i / m * .94 + .03)) * .56) for i in range(m + 1)]; B = [(2.02 - math.cos(math.pi * (i / m * .94 + .03)) * .52, .50 + math.sin(math.pi * (i / m * .94 + .03)) * .46) for i in range(m + 1)]; inner, outer = .50, 1.04
    for i in range(m):
        (p, q), (r, t) = A[i], A[i + 1]; (e, g), (h, k) = B[i], B[i + 1]; both([(outer, p, q), (outer, r, t), (inner, r, t), (inner, p, q)], P); both([(outer, e, g), (outer, h, k), (outer, r, t), (outer, p, q)], P)
        if not lod: both([(outer, h, k), (outer, e, g), (inner, e, g), (inner, h, k)], 'iron')
    if not lod:
        both([(outer, B[-1][0], B[-1][1]), (inner, B[-1][0], B[-1][1]), (inner, *A[-1]), (outer, *A[-1])][::-1], P)
        for s in (-1, 1): b.block((min(s * .58, s * 1.02), .72, .48), (max(s * .58, s * 1.02), 1.44, .54), 'iron', bottom=True)
    for s in (-1, 1):                                                  # headlamps stand on the wings
        x, y, z, r = s * .76, 2.66, 1.02, .17
        if not lod: b.bar((x, y - .26, z), (x, y, z), r * 1.7, P, 12, taper=1.18); b.bar((x, y - .02, z), (x, y + .05, z), r * 2.12, 'steel', 14, True); disc(x, y + .056, z, r * .90, 'headlamp', 1, 14, 'y'); b.bar((x, y - .14, .92), (x, y - .14, .72), .09, P, 5); b.bar((s * .93, y - .18, .93), (s * .93, y - .08, .93), .09, 'amber', 6, True)
        else: b.block((x - .15, y - .2, z - .15), (x + .15, y, z + .15), P); disc(x, y + .01, z, r, 'headlamp', 1, 6, 'y')
    b.block((-1.02, 2.96, .50), (1.02, 3.05, .68), 'steel', bottom=not lod)
    if not lod: [b.block((s * .55 - .04, 2.80, .55), (s * .55 + .04, 2.97, .64), 'iron') for s in (-1, 1)]; b.quad([(.24, 3.056, .53), (-.24, 3.056, .53), (-.24, 3.056, .65), (.24, 3.056, .65)], C); [(b.beam((s * .97, 1.70, 1.56), (s * 1.17, 1.84, 1.62), .03, 'iron', False), b.block((s * 1.17 - .07, 1.82, 1.56), (s * 1.17 + .07, 1.86, 1.80), 'iron', bottom=True)) for s in (-1, 1)]
    # bed: planked floor, lettered drop sides with iron straps, headboard, blocks as load
    x, r0, r1, z, t = 1.13, -3.0, .58, .98, .06; h = .56
    b.block((-x, r0, z - .10), (x, r1, z), 'iron', 'deck', not lod); low, high = kit.sheet.row('lorry_side')
    for s in (-1, 1):
        a, c = (r0, r1) if s > 0 else (r1, r0); b.add([(s * x, a, z), (s * x, c, z), (s * x, c, z + h), (s * x, a, z + h)], [(0, low), (1, low), (1, high), (0, high)]); i = s * (x - t); b.strip([(i, c, z), (i, a, z), (i, a, z + h), (i, c, z + h)], 'deck', (0, .45)); b.quad([(min(s * x, i), r0, z + h), (max(s * x, i), r0, z + h), (max(s * x, i), r1, z + h), (min(s * x, i), r1, z + h)], P)
        if not lod: [b.block((min(s * x, s * (x + .025)), y - .03, z - .08), (max(s * x, s * (x + .025)), y + .03, z + h), 'iron') for y in (r0 + .05, r1 - .05)]
    b.block((-x, r0, z), (x, r0 + t, z + h), P, P); b.block((-x, r1 - t, z), (x, r1, z + .98), P, P)
    if not lod: [b.block((k - .03, r0 - .025, z - .08), (k + .03, r0, z + h), 'iron') for k in (-.7, 0, .7)]; [b.block((s * .92 - .08, r0 - .03, .78), (s * .92 + .08, r0 + .02, .88), 'red_paint', bottom=True) for s in (-1, 1)]; [b.beam((-x, r1 - .03, z + q), (x, r1 - .03, z + q), .07, 'steel') for q in (1.02,)]
    if lod: b.block((-.95, -2.8, z), (.95, .3, z + .72), 'blocks')
    else:
        for i, y in enumerate((-2.82, -1.98, -1.14, -.30)):
            for j, k in enumerate((-1.02, -.33, .36)): b.block((k, y, z), (k + .64, y + .78, z + (.74 if (i + j) % 3 else .50)), 'blocks')


# ---------- era buildings ----------
def box_house(b, X0, X1, Y0, Y1, z0, z1, skin, u0=0):
    for a, c in (((X0, Y0), (X1, Y0)), ((X1, Y0), (X1, Y1)), ((X1, Y1), (X0, Y1)), ((X0, Y1), (X0, Y0))): b.wall(a, c, z0, z1, skin, u0)


def flat_roof(b, X0, X1, Y0, Y1, z, parapet=.35, over=.25, skin='felt', edge='stonecap'):
    """Slab with overhang, coping and a gravelled deck set behind the parapet."""
    b.block((X0 - over, Y0 - over, z), (X1 + over, Y1 + over, z + parapet), edge, edge, True)
    if not b.lod: b.flat(X0 + .1, Y0 + .1, X1 - .1, Y1 - .1, z + parapet + .015, skin)
    else: b.flat(X0, Y0, X1, Y1, z + parapet + .03, skin)


def rhine_shop_1960(kit, lod):
    """Post-war corner shop: plate-glass front under a thin canopy, flat above with three wide windows, flat roof."""
    b = kit.use(['concrete', 'cream', 'felt', 'chalk'], ['shop', 'modern', 'glassdoor', 'door'], ['blue_paint', 'steel', 'iron', 'red_paint']); X, Y0, Y1, h = 5.5, -4.5, 4.7, 7.0; P = (-X, Y0 - .03), (X, Y0 - .03); F, R, B, L = ((-X, Y0), (X, Y0)), ((X, Y0), (X, Y1)), ((X, Y1), (-X, Y1)), ((-X, Y1), (-X, Y0))
    box_house(b, -X - .06, X + .06, Y0 - .06, Y1 + .06, 0, .45, 'concrete'); b.flat(-X - .06, Y0 - .06, X + .06, Y1 + .06, .45, 'concrete'); box_house(b, -X, X, Y0, Y1, .45, h, 'chalk'); b.wall((-X, Y0 - .03), (X, Y0 - .03), 3.6, h, 'cream')
    [b.opening(*F, 'shop', u, .6, 4.0, 2.4, frame='steel', depth=.07) for u in (-3.1, 3.1)]; b.opening(*F, 'glassdoor', 0, .12, 1.5, 2.75, frame='steel', depth=.08); b.block((-1.0, Y0 - .9, 0), (1.0, Y0 - .06, .12), 'concrete')
    b.block((-X - .15, Y0 - 1.15, 3.35), (X + .15, Y0, 3.55), 'stonecap', 'felt', True); b.block((-X + .5, Y0 - .16, 3.62), (X - .5, Y0, 4.15), 'blue_paint', bottom=True)
    [b.opening(*P, 'modern', u, 4.85, 1.9, 1.4) for u in (-3.4, 0, 3.4)]; [b.opening(*B, 'modern', u, z, 1.5, 1.3) for u in (-3.4, 0, 3.4) for z in ((4.85, 1.4) if u else (4.85,))]; b.opening(*B, 'door', 0, .45, 1.0, 2.1); [b.opening(*R, 'modern', u, 4.85, 1.5, 1.3) for u in (-2, 2)]; b.opening(*L, 'modern', 0, 4.85, 1.5, 1.3)
    flat_roof(b, -X, X, Y0, Y1, h, .3, .35); b.block((2.2, .6, h + .3), (3.0, 1.4, h + 1.2), 'chalk', 'stonecap'); b.bar((-X + .08, Y0 - .1, .4), (-X + .08, Y0 - .1, h), .1, 'steel', 6) if not lod else None


def rhine_shop_1990(kit, lod):
    """Edge-of-town supermarket: brick piers, glazed bays, low tiled roof and a gabled porch on two columns."""
    b = kit.use(['newbrick', 'chalk', 'redtile', 'concrete'], ['shop', 'glassdoor', 'modern', 'gate'], ['steel', 'red_paint', 'iron']); X, Y0, Y1, h = 9.0, -4.4, 4.6, 3.35; F, R, B, L = ((-X, Y0), (X, Y0)), ((X, Y0), (X, Y1)), ((X, Y1), (-X, Y1)), ((-X, Y1), (-X, Y0))
    box_house(b, -X, X, Y0, Y1, 0, .5, 'newbrick'); box_house(b, -X, X, Y0, Y1, .5, h, 'chalk')
    for Q, n, W in ((F, 5, 2 * X), (B, 5, 2 * X), (R, 2, Y1 - Y0), (L, 2, Y1 - Y0)):
        for i in range(n):
            u = (i + .5 - n / 2) * W / n
            if Q is F and i == 2: b.opening(*Q, 'glassdoor', -.2, .1, 2.2, 2.5, frame='steel', depth=.08); continue
            if Q is B: b.opening(*Q, 'gate' if i == 1 else 'modern', u, .1 if i == 1 else 1.5, 2.4 if i == 1 else 1.6, 2.6 if i == 1 else 1.0, frame='trim'); continue
            b.opening(*Q, 'shop', u, .55, W / n - .95, 2.25, frame='steel', depth=.07)
    for y, s in ((Y0, -1), (Y1, 1)): [b.block((x - .26, min(y, y + s * .14), 0), (x + .26, max(y, y + s * .14), h), 'newbrick') for x in np.linspace(-X + .26, X - .26, 6)]
    for x, s in ((-X, -1), (X, 1)): [b.block((min(x, x + s * .14), y - .26, 0), (max(x, x + s * .14), y + .26, h), 'newbrick') for y in (Y0 + .26, (Y0 + Y1) / 2, Y1 - .26)]
    b.roof((-X, Y0, 0), (X, Y1, h), 1.25, 'redtile', 'x', .45, .35, .18); [b.tri(*q, 'chalk') for q in (((-X, Y1, h), (-X, Y0, h), (-X, (Y0 + Y1) / 2, h + 1.25)), ((X, Y0, h), (X, Y1, h), (X, (Y0 + Y1) / 2, h + 1.25)))]
    x0, x1, y0 = -2.0, 1.6, Y0 - .95; [b.block((x - .16, y0, 0), (x + .16, y0 + .32, 2.75), 'newbrick', 'stonecap') for x in (x0 + .2, x1 - .2)]; b.beam((x0, y0 + .16, 2.85), (x1, y0 + .16, 2.85), .24, 'red_paint'); b.tri((x0, y0 + .05, 2.95), (x1, y0 + .05, 2.95), ((x0 + x1) / 2, y0 + .05, 3.95), 'chalk'); b.roof((x0, y0 + .05, 0), (x1, Y0 + 2.6, 2.95), 1.0, 'redtile', 'y', .2, .15, .12); b.block((x0, y0 - .1, 0), (x1, Y0 - .02, .1), 'concrete')
    [b.block((x, Y0 - .24, h - .75), (x + 3.2, Y0 - .15, h - .22), 'red_paint', bottom=True) for x in (-7.4, 4.2)] if not lod else None


def tyne_house_1990(kit, lod):
    """Pair of brick semis of a 1990s estate: white windows, tiled porches, concrete-tile roof, one stack."""
    b = kit.use(['newbrick', 'browntile', 'buffbrick', 'concrete'], ['modern', 'door', 'glassdoor'], ['iron', 'steel']); X, Y0, Y1, h = 5.45, -4.4, 4.4, 5.3
    front = [('modern', u, z, 1.7, 1.25) for u in (-3.6, 3.6) for z in (1.1, 3.75)] + [('modern', u, 3.85, .95, 1.1) for u in (-.9, .9)] + [('door', u, .15, .95, 2.1) for u in (-.9, .9)]; back = [('glassdoor', u, .15, 1.9, 2.15) for u in (-3.4, 3.4)] + [('modern', u, 1.25, 1.1, 1.1) for u in (-1.1, 1.1)] + [('modern', u, 3.75, 1.5, 1.25) for u in (-3.5, -1.1, 1.1, 3.5)]
    b.house((-X, Y0, 0), (X, Y1, h), 3.4, 'newbrick', 'browntile', 'newbrick', 'x', .15, {'front': front, 'back': back, 'left': [('modern', 1.4, 3.9, .7, 1.0)], 'right': [('modern', -1.4, 3.9, .7, 1.0)]}, corners=False, eave=.4, gable=.2, skirt=0)
    if not lod: b.block((-X - .03, Y0 - .03, 3.02), (X + .03, Y1 + .03, 3.32), 'buffbrick')
    b.strip([(-1.75, Y0 - 1.0, 2.45), (1.75, Y0 - 1.0, 2.45), (1.75, Y0, 3.05), (-1.75, Y0, 3.05)], 'browntile', (0, .44)); b.block((-1.75, Y0 - 1.0, 2.30), (1.75, Y0, 2.45), 'trim', bottom=True); [b.tri(*q, 'chalk' if False else 'newbrick') for q in (((-1.72, Y0, 2.45), (-1.72, Y0 - .95, 2.45), (-1.72, Y0, 3.02)), ((1.72, Y0 - .95, 2.45), (1.72, Y0, 2.45), (1.72, Y0, 3.02)))]; [b.beam((x, Y0 - .9, 0), (x, Y0 - .9, 2.3), .11, 'trim', False) for x in (-1.6, 1.6)]
    b.block((-1.9, Y0 - 1.05, 0), (1.9, Y0 - .1, .12), 'concrete'); b.chimney(0, .3, h + 2.4, h + 4.3, .85, 'newbrick'); [b.bar((x, Y0 - .08, .1), (x, Y0 - .08, h - .1), .09, 'iron', 6) for x in (-X + .2, X - .2)] if not lod else None


def tyne_shop_1960(kit, lod):
    """Shopping parade: five shops under a continuous concrete canopy, two floors of flats with panelled window bands."""
    b = kit.use(['buffbrick', 'concrete', 'felt', 'chalk'], ['shop', 'modern', 'glassdoor', 'door'], ['blue_paint', 'green_paint', 'red_paint', 'steel', 'iron']); X, Y0, Y1, h = 9.0, -4.6, 4.8, 8.35; F, R, B, L = ((-X, Y0), (X, Y0)), ((X, Y0), (X, Y1)), ((X, Y1), (-X, Y1)), ((-X, Y1), (-X, Y0)); W = 2 * X / 5
    box_house(b, -X, X, Y0, Y1, 0, h, 'buffbrick'); b.wall((-X + .25, Y0 - .04), (X - .25, Y0 - .04), 3.7, h - .15, 'chalk')
    for i in range(5):
        u = (i - 2) * W; b.opening(*F, 'shop', u - .55, .5, 2.05, 2.2, frame='steel', depth=.07); b.opening(*F, 'glassdoor', u + 1.05, .1, .9, 2.6, frame='steel', depth=.07); b.block((u - W / 2 + .2, Y0 - .15, 2.82), (u + W / 2 - .2, Y0, 3.2), ('blue_paint', 'red_paint', 'green_paint', 'trim', 'blue_paint')[i], bottom=True)
        for z in (4.35, 6.5): b.opening((-X, Y0 - .04), (X, Y0 - .04), 'modern', u, z, 2.3, 1.25, depth=.12); b.quad([(u - 1.15, Y0 - .07, z - .62), (u + 1.15, Y0 - .07, z - .62), (u + 1.15, Y0 - .07, z - .14), (u - 1.15, Y0 - .07, z - .14)], 'blue_paint')
        for z in (4.4, 6.55, 1.2): b.opening(*B, 'modern', -u, z, 1.5, 1.2) if z > 2 or i % 2 else b.opening(*B, 'door', -u, .1, 1.0, 2.1)
    for i in range(6): x = -X + .16 + (2 * X - .32) * i / 5; b.block((x - .16, Y0 - .2, 0), (x + .16, Y0, h - .1), 'concrete')
    b.block((-X - .1, Y0 - 1.35, 3.3), (X + .1, Y0, 3.5), 'concrete', 'felt', True); b.block((-X, Y0 - 1.3, 0), (X, Y0 - .2, .1), 'concrete'); [b.opening(*Q, 'modern', 0, z, 1.0, 1.2) for Q in (R, L) for z in (4.4, 6.55)]
    flat_roof(b, -X, X, Y0, Y1, h, .32, .2); b.block((-1.4, .4, h + .32), (1.4, 3.0, h + 1.9), 'buffbrick', 'felt')


def arizona_house_1960(kit, lod):
    """Ranch house: long low gable roof with deep eaves, picture window, stone facing beside the door, porch on slim posts."""
    b = kit.use(['rose', 'felt', 'rubble', 'concrete', 'chalk'], ['modern', 'shop', 'door'], ['steel', 'green_paint']); X, Y0, Y1, h = 5.7, -3.4, 4.6, 2.75; F, R, B, L = ((-X, Y0), (X, Y0)), ((X, Y0), (X, Y1)), ((X, Y1), (-X, Y1)), ((-X, Y1), (-X, Y0)); m = (Y0 + Y1) / 2
    b.block((-X - .1, Y0 - 1.5, 0), (X + .1, Y1 + .1, .16), 'concrete'); box_house(b, -X, X, Y0, Y1, .16, h, 'rose'); b.wall((-X - .04, Y0 - .05), (-1.0, Y0 - .05), .16, h, 'rubble'); b.wall((-1.0, Y0 - .05), (-1.0, Y0), .16, h, 'rubble'); b.wall((-X - .04, Y0), (-X - .04, Y0 - .05), .16, h, 'rubble')
    [b.tri(*q, 'chalk') for q in (((-X, Y1, h), (-X, Y0, h), (-X, m, h + 1.35)), ((X, Y0, h), (X, Y1, h), (X, m, h + 1.35)))]; b.roof((-X, Y0, 0), (X, Y1, h), 1.35, 'concrete', 'x', .55, .3, .16)
    k = 1.35 / (m - Y0); y, z = Y0 - 1.45, h + .16 - 1.45 * k; b.strip([(-1.1, y, z + .05), (X + .3, y, z + .05), (X + .3, Y0 - .3, h + .16 - .3 * k + .05), (-1.1, Y0 - .3, h + .16 - .3 * k + .05)], 'concrete', (0, .9)); b.strip([(X + .3, y, z - .05), (-1.1, y, z - .05), (-1.1, Y0, h - .02), (X + .3, Y0, h - .02)], 'timber', (0, .9)); b.beam((-1.1, y + .05, z - .06), (X + .3, y + .05, z - .06), .16, 'trim'); [b.beam((x, y + .1, .16), (x, y + .1, z - .1), .11, 'trim', False) for x in (-.95, 2.2, X + .1)]
    b.opening((-X, Y0 - .05), (X, Y0 - .05), 'shop', -3.3, .75, 2.9, 1.5, frame='trim'); b.opening(*F, 'door', .6, .2, 1.0, 2.1); b.opening(*F, 'modern', 3.4, 1.0, 1.7, 1.15); [b.opening(*B, 'modern', u, 1.05, 1.5, 1.1) for u in (-3.6, 0, 3.6)]; [b.opening(*Q, 'modern', u, 1.05, 1.3, 1.1) for Q in (R, L) for u in (-1.9, 1.9)]
    b.block((-3.9, m + .3, h + .7), (-2.9, m + 1.0, h + 2.0), 'rubble', 'stonecap'); b.block((1.2, m + 1.0, h + .6), (2.4, m + 2.0, h + 1.75), 'steel')


def norway_house_1990(kit, lod):
    """Timber house of the 1990s in the old manner: lap boarding, white casings, balcony on posts over the entrance."""
    b = kit.use(['sandlap', 'slate', 'concrete', 'deck'], ['window', 'door', 'glassdoor', 'modern'], ['iron', 'plank']); X, Y0, Y1, h = 5.4, -3.55, 4.15, 5.35; F = (-X, Y0), (X, Y0)
    b.house((-X, Y0, 0), (X, Y1, h), 3.6, 'sandlap', 'slate', 'concrete', 'x', .4, {'front': [('window', u, 1.3, 1.2, 1.3) for u in (-3.9, 1.2, 3.7)] + [('window', u, 3.75, 1.2, 1.25) for u in (-3.9, 3.9)] + [('door', -1.4, .4, 1.0, 2.1), ('glassdoor', .9, 3.05, 1.5, 2.0)], 'back': [('modern', -2.8, 1.2, 1.9, 1.3), ('window', .4, 1.3, 1.1, 1.3), ('window', 3.4, 1.3, 1.1, 1.3)] + [('window', u, 3.75, 1.1, 1.25) for u in (-3.6, 0, 3.6)], 'left': [('window', u, z, 1.0, 1.3) for u in (-1.9, 1.9) for z in (1.3, 3.75)] + [('window', 0, h + .55, .9, 1.1)], 'right': [('window', u, z, 1.0, 1.3) for u in (-1.9, 1.9) for z in (1.3, 3.75)] + [('window', 0, h + .55, .9, 1.1)]}, eave=.5, gable=.4, skirt=0)
    x0, x1, y = -2.2, 2.9, Y0 - 1.25; b.block((x0, y, 2.78), (x1, Y0 - .02, 2.98), 'trim', 'deck', True); [b.beam((x, y + .12, .12), (x, y + .12, 2.8), .16, 'trim', False) for x in (x0 + .12, .35, x1 - .12)]; b.block((x0, y, 0), (x1, Y0 - .1, .14), 'concrete')
    for a, c in (((x0 + .06, Y0 - .05), (x0 + .06, y + .06)), ((x0 + .06, y + .06), (x1 - .06, y + .06)), ((x1 - .06, y + .06), (x1 - .06, Y0 - .05))):
        A, C = Vector((*a, 2.98)), Vector((*c, 2.98)); b.beam(A + Vector((0, 0, .98)), C + Vector((0, 0, .98)), .1, 'trim'); b.beam(A + Vector((0, 0, .12)), C + Vector((0, 0, .12)), .07, 'trim', False); n = max(2, round((C - A).length / .32)) if not lod else 1; [b.beam(A.lerp(C, i / n) + Vector((0, 0, .1)), A.lerp(C, i / n) + Vector((0, 0, .95)), .05, 'trim', False) for i in range(n + 1)]
    b.block((-1.95, Y0 - .7, .14), (-.85, Y0 - .1, .28), 'concrete'); b.chimney(1.6, .7, h + 2.4, h + 4.6, .7, 'concrete')


def norway_shop_1930(kit, lod):
    """Functionalist shop with a rounded corner: plate glass below, ribbon windows above, thin canopy that follows the curve."""
    b = kit.use(['cream', 'concrete', 'felt'], ['shop', 'modern', 'glassdoor', 'door'], ['steel', 'iron', 'red_paint']); X, Y0, Y1, h, r = 9.0, -4.7, 4.9, 6.0, 2.6; n = 5 if not lod else 3
    arc = lambda q, o=0: [(X - r + math.sin(math.pi / 2 * i / q) * (r + o), Y0 + r - math.cos(math.pi / 2 * i / q) * (r + o)) for i in range(q + 1)]; ring = [(-X, Y0), *arc(n), (X, Y1), (-X, Y1)]; u = 0
    for a, c in zip(ring, ring[1:] + ring[:1]): b.wall(a, c, .4, h, 'cream', u); b.wall(a, c, 0, .4, 'concrete', u); u = (u + math.dist(a, c)) % 8
    def slab(o, z0, z1, top, y1=Y1):
        q = [(-X - o, Y0 - o), *arc(n, o), (X + o, y1 + o * (y1 == Y1)), (-X - o, y1 + o * (y1 == Y1))]
        for a, c in zip(q, q[1:] + q[:1]): b.quad([(*a, z0), (*c, z0), (*c, z1), (*a, z1)], 'stonecap')
        b.strip([(q[0][0], q[0][1], z1), (q[1][0], q[1][1], z1), (q[1][0], q[-1][1], z1), (q[-1][0], q[-1][1], z1)], top, (0, 1.9)); low, high = kit.sheet.row(top); uv = lambda p: (p[0] / 8 + 2, low + (high - low) * (.05 + .9 * (p[1] - Y0 + 1) / (Y1 - Y0 + 2))); [b.add([(*v, z1) for v in (q[i], q[i + 1], (q[1][0], q[-1][1]))], [uv(v) for v in (q[i], q[i + 1], (q[1][0], q[-1][1]))]) for i in range(1, len(q) - 2)]; [b.quad([(q[1][0], q[-1][1], z0), (*q[i + 1], z0), (*q[i], z0)], 'stonecap') for i in range(1, len(q) - 2)]; b.quad([(*q[-1], z0), (q[1][0], q[-1][1], z0), (*q[1], z0), (*q[0], z0)], 'stonecap')
    slab(.22, h, h + .32, 'felt'); slab(.95, 3.02, 3.2, 'felt', Y0 + r + 3.0)
    F = (-X, Y0), (X - r, Y0); L0 = 2 * X - r; at = lambda x: x + X - L0 / 2; [b.opening(*F, 'shop', at(x), .55, 2.7, 2.2, frame='steel', depth=.07) for x in (-7.2, -4.3, .8, 3.7)]; b.opening(*F, 'glassdoor', at(-2.2) + .5, .1, 1.4, 2.65, frame='steel', depth=.07); b.opening(*F, 'glassdoor', at(5.72), .1, 1.0, 2.65, frame='steel', depth=.07); [b.block((x - 1.1, Y0 - .7, 0), (x + 1.1, Y0 - .02, .12), 'concrete') for x in (-1.7, 5.72)]
    [b.opening(*F, 'shop', at(x), 3.95, 2.7, 1.25, frame='trim', depth=.07) for x in (-7.2, -4.3, -1.4, 1.5, 4.4)]
    for a, c in zip(arc(n), arc(n)[1:]): w = math.dist(a, c) - .1; b.opening(a, c, 'modern', 0, .55, w, 2.2, frame=None); b.opening(a, c, 'modern', 0, 3.95, w, 1.25, frame=None)
    R = (X, Y0 + r), (X, Y1); [b.opening(*R, 'shop', -1.9, z, 2.4, t, frame='trim', depth=.07) for z, t in ((.55, 2.2), (3.95, 1.25))]; b.opening(*R, 'modern', 1.4, 3.95, 1.5, 1.25); b.opening(*R, 'door', 1.4, .3, 1.1, 2.2); B = (X, Y1), (-X, Y1); [b.opening(*B, 'modern', u, z, 1.5, 1.2) for u in (-6.4, -2.2, 2.2, 6.4) for z in (1.3, 3.95)]; Q = (-X, Y1), (-X, Y0); [b.opening(*Q, 'modern', u, 3.95, 1.5, 1.2) for u in (-2.2, 2.2)]; b.chimney(-5.5, 2.4, h + .3, h + 1.7, .8, 'cream')


def balcony(b, x0, x1, y, z, deep=1.1, panel='chalk'):
    """Slab with solid parapet in front of a wall at y, on two brackets."""
    b.block((x0, y - deep, z - .16), (x1, y, z), 'stonecap', 'stonecap', True); t = .07
    for a, c in (((x0, y - deep), (x1, y - deep + t)), ((x0, y - deep + t), (x0 + t, y)), ((x1 - t, y - deep + t), (x1, y))): b.block((*a, z), (*c, z + .8), panel, 'steel')
    b.beam((x0, y - deep + .03, z + .95), (x1, y - deep + .03, z + .95), .06, 'steel', False) if not b.lod else None


def rhine_house_1960(kit, lod):
    """Three-storey block of flats: glazed stair well over the entrance, balconies with solid parapets, shallow tiled roof."""
    b = kit.use(['concrete', 'chalk', 'redtile', 'cream'], ['modern', 'door', 'glassdoor', 'factory'], ['steel', 'blue_paint', 'iron']); X, Y0, Y1, h = 5.4, -4.1, 4.3, 8.15; F = (-X, Y0), (X, Y0); zs = (.55, 3.05, 5.55)
    b.house((-X, Y0, 0), (X, Y1, h), 1.75, 'chalk', 'redtile', 'concrete', 'x', .45, {'back': [('modern', u, z + .95, 1.5, 1.25) for u in (-3.8, -1.3, 1.3, 3.8) for z in zs], 'left': [('modern', 0, z + .95, .9, 1.2) for z in zs[1:]], 'right': [('modern', 0, z + .95, .9, 1.2) for z in zs[1:]]}, corners=False, eave=.55, gable=.35, skirt=0)
    for z in zs: b.opening(*F, 'glassdoor', -2.9, z + .05, 1.7, 2.1); b.opening(*F, 'modern', -.85 - .1, z + .95, 1.1, 1.25); b.opening(*F, 'modern', 3.7, z + .95, 1.9, 1.25)
    b.wall((.35, Y0 - .03), (2.05, Y0 - .03), .45, h, 'cream'); [b.opening((.35, Y0 - .03), (2.05, Y0 - .03), 'factory', 0, z, 1.2, 1.9, frame='stonecap') for z in (3.2, 5.8)]; b.opening((.35, Y0 - .03), (2.05, Y0 - .03), 'door', 0, .16, 1.05, 2.2)
    [balcony(b, -4.1, -1.7, Y0, z + .05, 1.2, 'cream') for z in zs[1:]]; b.block((.1, Y0 - 1.1, 2.55), (2.3, Y0, 2.7), 'stonecap', 'stonecap', True); [b.beam((x, Y0 - 1.0, .16), (x, Y0 - 1.0, 2.55), .08, 'steel', False) for x in (.2, 2.2)]; b.block((.1, Y0 - 1.1, 0), (2.3, Y0 - .1, .16), 'concrete'); b.block((-4.1, Y0 - 1.2, 0), (-1.7, Y0 - .1, .3), 'concrete')
    b.chimney(1.6, 1.2, h + .8, h + 2.6, .75, 'chalk')


def tyne_house_1930(kit, lod):
    """Inter-war semis: brick below, render above, two-storey bays under front gables, paired doors in recessed porches."""
    b = kit.use(['newbrick', 'cream', 'redtile', 'concrete'], ['window', 'door', 'modern'], ['iron', 'green_paint']); X, Y0, Y1, h, m = 5.6, -3.4, 4.0, 5.4, 2.75; F, B = ((-X, Y0), (X, Y0)), ((X, Y1), (-X, Y1))
    box_house(b, -X, X, Y0, Y1, 0, m, 'newbrick'); box_house(b, -X, X, Y0, Y1, m, h, 'cream'); [b.tri(*q, 'cream') for q in (((-X, Y1, h), (-X, Y0, h), (-X, (Y0 + Y1) / 2, h + 3.0)), ((X, Y0, h), (X, Y1, h), (X, (Y0 + Y1) / 2, h + 3.0)))]; b.roof((-X, Y0, 0), (X, Y1, h), 3.0, 'redtile', 'x', .45, .3)
    for s in (-1, 1):
        c = s * 3.6; w, d = 1.45, .8; P = [(c - w, Y0), (c - w * .62, Y0 - d), (c + w * .62, Y0 - d), (c + w, Y0)]
        for i, (a, e) in enumerate(zip(P, P[1:])):
            b.wall(a, e, 0, m, 'newbrick'); b.wall(a, e, m, h - .1, 'cream'); [b.opening(a, e, 'window', 0, z, 1.45 if i == 1 else .62, 1.35, frame='trim', depth=.05) for z in (.85, 3.55)]
        b.quad([(*p, h - .1) for p in P], 'stonecap'); b.tri((c - w - .1, Y0 - d + .02, h - .12), (c + w + .1, Y0 - d + .02, h - .12), (c, Y0 - d + .02, h + 1.45), 'cream'); b.block((c - w - .1, Y0 - d + .04, h - .25), (c + w + .1, Y0, h - .1), 'trim', bottom=True); b.roof((c - w - .1, Y0 - d + .02, 0), (c + w + .1, Y0 + 2.0, h - .1), 1.5, 'redtile', 'y', .25, .25, .13)
        u = s * .75; b.opening(*F, 'dark', u, .16, 1.15, 2.2, frame='stonecap'); b.opening((-X, Y0 - .02), (X, Y0 - .02), 'door', u, .16, .85, 2.0, frame=None); b.opening(*F, 'window', s * 1.05, 3.75, .8, 1.0)
        [b.opening(*B, 'window', s * v, z, t, 1.25) for v, z, t in ((1.3, 3.6, 1.1), (3.9, 3.6, 1.5), (3.9, 1.1, 1.5))]; b.opening(*B, 'door', s * 1.4, .15, .9, 2.0)
        Q = ((X, Y0), (X, Y1)) if s > 0 else ((-X, Y1), (-X, Y0)); b.opening(*Q, 'window', .3 * s, 3.7, .7, 1.1)
    b.block((-1.6, Y0 - .8, 0), (1.6, Y0 - .02, .16), 'concrete'); b.block((-1.5, Y0 - .75, 2.45), (1.5, Y0, 2.6), 'trim', 'redtile', True); b.chimney(0, .3, h + 2.1, h + 4.2, 1.0, 'newbrick'); [b.bar((x, .3, h + 4.2), (x, .3, h + 4.65), .24, 'brick_cap' if False else 'iron', 7, taper=.8) for x in (-.26, .26)] if not lod else None


def arizona_house_1930(kit, lod):
    """Craftsman bungalow: wide gable to the street over a deep porch, tapered posts on stone piers, stone stack at the side."""
    b = kit.use(['cream', 'browntile', 'rubble', 'concrete', 'deck'], ['window', 'door', 'shutter'], ['plank', 'iron']); X, Y0, Y1, h, f = 5.0, -2.4, 4.7, 3.35, .45; yp = -4.75; F, B = ((-X, Y0), (X, Y0)), ((X, Y1), (-X, Y1))
    b.block((-X - .05, Y0, 0), (X + .05, Y1 + .05, f), 'rubble', 'concrete'); b.block((-X - .05, yp, 0), (X + .05, Y0, f), 'rubble', 'deck'); box_house(b, -X, X, Y0, Y1, f, h, 'cream'); b.tri((X, Y1, h), (-X, Y1, h), (0, Y1, h + 2.2), 'cream'); b.tri((-X, yp + .35, h), (X, yp + .35, h), (0, yp + .35, h + 2.2), 'cream'); b.tri((X, yp + .5, h), (-X, yp + .5, h), (0, yp + .5, h + 2.2), 'cream')
    b.roof((-X, yp + .35, 0), (X, Y1, h), 2.2, 'browntile', 'y', .7, .5, .16, edge='plank'); b.beam((-X, yp + .42, h - .14), (X, yp + .42, h - .14), .3, 'plank'); [b.beam((s * (X - .15), yp + .3, h - .14), (s * (X - .15), Y0, h - .14), .26, 'plank') for s in (-1, 1)]; b.opening((-X, yp + .35), (X, yp + .35), 'shutter', 0, h + .55, 1.3, .9)
    for x in (-X + .4, -1.7, 1.7, X - .4): b.block((x - .36, yp + .06, 0), (x + .36, yp + .78, 1.35), 'rubble', 'stonecap'); b.bar((x, yp + .42, 1.35), (x, yp + .42, h - .28), .46, 'trim', 4, taper=.68)
    [b.beam((a, yp + .42, 1.2), (c, yp + .42, 1.2), .1, 'trim') for a, c in ((-X + .7, -2.05), (2.05, X - .7))]; [b.beam((a + (c - a) * i / 7, yp + .42, f), (a + (c - a) * i / 7, yp + .42, 1.2), .05, 'trim', False) for a, c in ((-X + .7, -2.05), (2.05, X - .7)) for i in range(8)] if not lod else None
    b.block((-1.0, yp - .6, 0), (1.0, yp, .24), 'concrete'); b.opening(*F, 'door', 0, f, 1.05, 2.15); [b.opening(*F, 'window', u, 1.25, 1.7, 1.45) for u in (-2.9, 2.9)]; [b.opening(*B, 'window', u, 1.3, 1.2, 1.35) for u in (-3, 0, 3)]
    [b.opening(*Q, 'window', u, 1.3, 1.2, 1.35) for Q in (((X, Y0), (X, Y1)), ((-X, Y1), (-X, Y0))) for u in (-1.9, 1.9)]; b.block((X, .75, 0), (X + .75, 1.95, 2.6), 'rubble', 'stonecap'); b.block((X + .1, .95, 2.6), (X + .7, 1.75, h + 1.9), 'rubble', 'stonecap'); b.block((X + .2, 1.1, h + 1.9), (X + .6, 1.6, h + 2.1), 'rubble', 'dark')


def norway_house_1960(kit, lod):
    """Post-war house on a tall concrete cellar storey: red boarding above, garage door below, balcony on posts beside the entrance."""
    b = kit.use(['red', 'slate', 'concrete', 'deck'], ['window', 'door', 'modern', 'gate'], ['iron', 'steel']); X, Y0, Y1, h, m = 5.6, -4.4, 4.4, 5.3, 2.55; F = (-X, Y0), (X, Y0)
    box_house(b, -X + .08, X - .08, Y0 + .08, Y1 - .08, 0, m, 'concrete'); b.block((-X, Y0, m), (X, Y1, h), 'red', bottom=True); [b.tri(*q, 'red') for q in (((-X, Y1, h), (-X, Y0, h), (-X, 0, h + 1.9)), ((X, Y0, h), (X, Y1, h), (X, 0, h + 1.9)))]; b.roof((-X, Y0, 0), (X, Y1, h), 1.9, 'slate', 'x', .6, .45)
    if not lod: [b.block((x - .09, y - .09, m), (x + .09, y + .09, h), 'trim') for x in (-X, X) for y in (Y0, Y1)]
    C = (-X + .08, Y0 + .08), (X - .08, Y0 + .08); b.opening(*C, 'gate', -3.6, .02, 2.5, 2.1); b.opening(*C, 'modern', 3.6, 1.0, 1.5, 1.0); b.opening(*C, 'door', ENTRY, .12, 1.0, 2.1); [b.opening(*F, 'window', u, 3.45, 1.25, 1.3) for u in (-4.0, -1.6, 4.3)]; b.opening(*F, 'door', 1.9, m + .15, .9, 2.05)
    x0, x1, y = .7, 3.4, Y0 - 1.3; b.block((x0, y, m - .05), (x1, Y0, m + .12), 'trim', 'deck', True); [b.beam((x, y + .1, 0), (x, y + .1, m), .14, 'trim', False) for x in (x0 + .1, x1 - .1)]
    for a, c in (((x0 + .05, Y0), (x0 + .05, y + .05)), ((x0 + .05, y + .05), (x1 - .05, y + .05)), ((x1 - .05, y + .05), (x1 - .05, Y0))): b.beam((*a, m + 1.1), (*c, m + 1.1), .09, 'trim'); [b.beam((*a, m + q), (*c, m + q), .16 if False else .10, 'trim', False) for q in (.35, .6, .85)] if not lod else None
    b.block((ENTRY - .9, Y0 - .9, 0), (ENTRY + .9, Y0 + .05, .12), 'concrete'); b.chimney(.8, .5, h + 1.2, h + 2.9, .7, 'concrete'); B = (X, Y1), (-X, Y1); [b.opening(*B, 'window', u, 3.45, 1.25, 1.3) for u in (-3.8, -1.2, 1.4, 4.0)]; [b.opening((X - .08, Y1 - .08), (-X + .08, Y1 - .08), 'modern', u, 1.1, 1.2, .9) for u in (-3, 0, 3)]
    [b.opening(*Q, 'window', u, z, 1.1, 1.2) for Q in (((X, Y0), (X, Y1)), ((-X, Y1), (-X, Y0))) for u, z in ((-1.8, 3.5), (1.8, 3.5))]


ENTRY = -.75                                                          # matches the entrance empty of the spec
