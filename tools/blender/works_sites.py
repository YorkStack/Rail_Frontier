"""Industry, yard and harbour sites drawn as real buildings (works_arch.py). One function per recipe: recipe(kit, lod, **options).

Rules every site keeps: a machine has its power, feed and outlet; roofs rest on plates, posts or walls; every opening is framed;
walls and posts reach SKIRT below the floor; stock on `reveal` parts brings its rack along.
"""
import math
import numpy as np
from mathutils import Vector
from works_arch import SKIRT


def paddle_wheel(kit, c, radius, width, rate, spokes=8):
    """Wheel about X with paddles, two rims and an iron axle."""
    w = kit.part('spin_wheel', c, (1, 0, 0), rate); x, y, z = c; lod = kit.lod; n = 16 if not lod else 8
    if lod: w.wheel(c, 'x', radius, width, 'plank', 0, 8, .4); [w.beam((x, y - math.cos(t) * radius, z - math.sin(t) * radius), (x, y + math.cos(t) * radius, z + math.sin(t) * radius), .2, 'timber', False) for t in (0, 1.05, 2.1)]; return w
    at = lambda t, r, s: (x + s, y + math.cos(t) * r, z + math.sin(t) * r)
    for s in (-1, 1):
        for i in range(n): t0, t1 = math.tau * i / n, math.tau * (i + 1) / n; q = [at(t0, radius - .42, s * width / 2), at(t1, radius - .42, s * width / 2), at(t1, radius, s * width / 2), at(t0, radius, s * width / 2)]; w.sheet_both(q, 'plank', .09)
        for i in range(spokes // 2): t = math.pi * i / (spokes // 2); w.beam(at(t, radius - .2, s * (width / 2 - .1)), at(t + math.pi, radius - .2, s * (width / 2 - .1)), .16, 'timber', False)
    for i in range(n):
        t = math.tau * i / n; u = t + .22; q = [at(t, radius + .06, -width / 2), at(t, radius + .06, width / 2), at(u, radius - .55, width / 2), at(u, radius - .55, -width / 2)]; w.sheet_both(q, 'plank', .05)
    return w


def frame_saw(kit, c, side=1):
    """Vertical frame saw across the log (log runs along X): fixed gate posts with head beam, sash sliding inside, crank below."""
    x, y, z = c; b = kit.base; lod = kit.lod
    for s in (-1, 1): b.beam((x, y + s * 1.15, z), (x, y + s * 1.15, z + 3.0), .26)
    b.beam((x, y - 1.35, z + 3.0), (x, y + 1.35, z + 3.0), .28)
    if lod: return
    saw = kit.part(f'slide_sawframe{"" if side == 1 else "_2"}', (x, y, z + 1.5), (0, 0, 1), 5.5, .30)
    for h in (.62, 2.42): saw.beam((x, y - .98, z + h), (x, y + .98, z + h), .17, 'timber')
    for s in (-1, 1) if not lod else (): saw.beam((x, y + s * .9, z + .62), (x, y + s * .9, z + 2.42), .13, 'timber', False)
    for k in range(5) if not lod else (): q = -.44 + k * .22; saw.sheet_both([(x - .08, y + q, z + .7), (x + .08, y + q, z + .7), (x + .08, y + q, z + 2.36), (x - .08, y + q, z + 2.36)], 'steel', .02)


def carriage(kit, x0, x1, y, z, name='slide_carriage', travel=2.6, rate=.33, logw=.52):
    """Log on a timber carriage that runs through the saw on two sills."""
    if kit.lod: kit.base.log((x0 + 1, y, z + .6), (x1 - 1, y, z + .6), logw); return
    b = kit.base; mid = (x0 + x1) / 2; half = (x1 - x0) / 2 - travel
    for s in (-.55, .55): b.beam((x0, y + s, z + .09), (x1, y + s, z + .09), .16, 'timber')
    c = kit.part(name, (mid, y, z + .4), (1, 0, 0), rate, travel); c.block((mid - half, y - .45, z + .2), (mid + half, y + .45, z + .40), 'timber'); c.log((mid - half - .3, y, z + .40 + logw / 2), (mid + half + .3, y, z + .40 + logw / 2), logw)


def timber_stack(part, x0, x1, y0, y1, z, layers, tex='pine', board=.09, sticks=True):
    """Sawn boards in layers with sticks between them, on bearers."""
    for x in (x0 + .5, (x0 + x1) / 2, x1 - .5): part.beam((x, y0 - .05, z + .1), (x, y1 + .05, z + .1), .2, 'timber', False)
    n = layers if not part.lod else 1; h = .30
    for k in range(n):
        q = z + .2 + k * h; j = .05 * (k % 2); top = q + (h - .05 if not part.lod else h * layers)
        for a, b in (((x0 + j, y0), (x1 + j, y0)), ((x1 + j, y0), (x1 + j, y1)), ((x1 + j, y1), (x0 + j, y1)), ((x0 + j, y1), (x0 + j, y0))): part.quad([(*a, q), (*b, q), (*b, top), (*a, top)], 'boardend' if abs(a[1] - b[1]) > .1 else 'boardside')
        part.quad([(x0 + j, y0, top), (x1 + j, y0, top), (x1 + j, y1, top), (x0 + j, y1, top)], 'boardside')


# ---------- Norway: timber ----------
def norway_sawmill_1(kit, lod):
    """Water-powered frame-saw mill. A stone-banked leat brings water from the slope behind, falls on the wheel at axle height;
    the tailrace leaves at the front right. The axle runs through the foundation to the crank under the saw."""
    b = kit.use(['red', 'slate', 'rubble', 'turf'], ['window', 'door', 'gate'], ['bark', 'logend', 'iron', 'steel', 'sawdust', 'boardside', 'boardend', 'plank', 'bank'])
    x0, x1, y0, y1, f, h = -11.0, 7.0, -4.4, 4.4, .9, 5.0; e = .1
    # foundation with a skirt, floor and the open saw bay at the left
    for a, c in (((x0 - e, y0 - e), (x1 + e, y0 - e)), ((x1 + e, y0 - e), (x1 + e, y1 + e)), ((x1 + e, y1 + e), (x0 - e, y1 + e)), ((x0 - e, y1 + e), (x0 - e, y0 - e))): b.wall(a, c, -SKIRT, f, 'rubble')
    b.flat(x0 - e, y0 - e, x1 + e, y1 + e, f, 'timber'); bay = -1.2
    b.wall((bay, y0), (x1, y0), f, h, 'red'); b.wall((x1, y0), (x1, y1), f, h, 'red'); b.wall((x1, y1), (x0, y1), f, h, 'red'); b.wall((x0, y0), (bay, y0), f + 3.0, h, 'red'); b.wall((x0, y1), (x0, y0), f + 3.0, h, 'red')
    b.tri((x0, y1, h), (x0, y0, h), (x0, 0, h + 3.3), 'red'); b.tri((x1, y0, h), (x1, y1, h), (x1, 0, h + 3.3), 'red'); b.roof((x0, y0, 0), (x1, y1, h), 3.3, 'slate', 'x', .6, .55)
    # inside of the bay
    b.wall((x0, y1 - .1), (bay, y1 - .1), f, h, 'red'); b.wall((bay, y1), (bay, y0), f, h, 'red'); b.quad([(x0, y1, f + 3.0), (bay, y1, f + 3.0), (bay, y0, f + 3.0), (x0, y0, f + 3.0)], 'dark')
    b.beam((x0, y0, f + 2.9), (bay, y0, f + 2.9), .34); b.beam((x0, y0, f + 2.9), (x0, y1, f + 2.9), .34)
    for x, y in ((x0, y0), ((x0 + bay) / 2, y0), (bay, y0), (x0, y1), (x0, 0)):
        b.beam((x, y, f), (x, y, f + 2.8), .28)
        if not lod and y == y0: [b.beam((x, y, f + 1.9), (x + s * .85, y, f + 2.75), .16, caps=False) for s in (-1, 1) if x0 <= x + s * .85 <= bay]
    if not lod:
        for y in (y0, 0): b.beam((x0, y, f + 1.9), (x0, y + .85, f + 2.75), .16, caps=False)
        for x, y in ((x1, y0), (x1, y1)): b.block((x - .09, y - .09, f), (x + .09, y + .09, h), 'trim')
    frame_saw(kit, (-6.2, -.6, f)); carriage(kit, -10.7, -1.7, -.6, f, travel=1.5)
    F, R, B = ((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1))
    for u, kind, z, w, t in ((2.0, 'gate', f, 2.3, 2.6), (5.0, 'window', f + 1.0, 1.0, 1.4), (7.6, 'window', f + 1.0, 1.0, 1.4)): b.opening(*F, kind, u, z, w, t)
    for u in (-2.6, 2.6): b.opening(*R, 'window', u, f + 1.0, 1.0, 1.4)
    b.opening(*R, 'window', 0, h + .5, .9, 1.2); b.opening((x0, y1), (x0, y0), 'window', 0, h + .5, .9, 1.2)
    for u in (-6.6, -3.4, 2, 5.5): b.opening(*B, 'window', u, f + 1.0, 1.0, 1.4)
    b.block((-1.0, y0 - 1.6, -SKIRT), (2.0, y0 - e, f), 'rubble', 'timber'); b.stairs((2.0 + 1.7, y0 - .85, 0), (2.0, y0 - .85, f), 1.2, 3)
    top = b.chimney(3.6, 1.0, h + 1.6, h + 4.5, .75, 'rubble'); kit.empty('smoke_origin_1', top)
    # wheel pit: foundation wall on one side, bearing wall on the other, water between them
    wx, wy, wz, R1, W = 8.75, .4, 1.75, 2.45, 1.5; px0, px1, py0, py1 = x1 + e, 10.5, -3.2, 3.6
    paddle_wheel(kit, (wx, wy, wz), R1, W, -.55); w = kit.parts['spin_wheel']; w.bar((x1 - .3, wy, wz), (11.2, wy, wz), .32, 'iron', 8 if not lod else 4, True)
    b.block((px1, py0, -SKIRT), (px1 + .7, py1, 1.35), 'rubble', 'stonecap'); b.block((px1 - .05, wy - .45, 1.35), (px1 + .75, wy + .45, 1.62), 'timber'); b.block((px0, py1, -SKIRT), (px1 + .7, py1 + .6, 2.35), 'rubble', 'stonecap')
    # leat: banked channel from the back edge to the lip above the wheel
    lz, back = 2.72, 13.2; cx0, cx1 = wx - W / 2 - .05, wx + W / 2 + .05
    for x, s in ((cx0 - .5, 1), (cx1, 1)): b.block((x, py1 + .03, -SKIRT), (x + .5, back, lz + .32), 'rubble', 'stonecap')
    for (a, c) in (((cx1 + .5, py1 + .6), (cx1 + .5, back)), ((cx0 - .5, back), (cx0 - .5, py1 + .6))):   # turfed banks against the channel walls
        o = 1 if a[1] < c[1] else -1; q = [(a[0] + o * 2.6, a[1], -.9), (c[0] + o * 2.6, c[1], -.9), (c[0], c[1], lz), (a[0], a[1], lz)]; b.strip(q, 'turf', (0, abs(a[1] - c[1]) / 8))
        for y, sign in ((py1 + .6, -1), (back, 1)): T = [(a[0], y, -.9), (a[0] + o * 2.6, y, -.9), (a[0], y, lz)]; b.quad(T if o * sign < 0 else T[::-1], 'bank')
    b.block((cx0, py1 + .6, -SKIRT), (cx1, back, lz - .45), 'rubble', 'bank')   # clay bed: the channel is closed below and at its upper end
    race = kit.part('scroll_flume', (wx, (py1 + back) / 2, lz), (0, -1, 0), .16); race.water([(cx1, back, lz), (cx0, back, lz), (cx0, py1 - .55, lz), (cx1, py1 - .55, lz)], back - py1)
    b.block((cx0, py1 - .55, lz - .5), (cx1, py1 + .02, lz - .04), 'timber'); fall = kit.part('scroll_flume_2', (wx, py1 - .7, 2.0), (0, 0, -1), .5); fall.water([(cx1 - .1, py1 - .5, lz - .01), (cx0 + .1, py1 - .5, lz - .01), (cx0 + .1, wy + 1.95, 1.75), (cx1 - .1, wy + 1.95, 1.75)], 3)
    if not lod:                                                       # sluice gate over the lip
        for x in (cx0 - .12, cx1 + .12): b.beam((x, py1 + .75, lz - .3), (x, py1 + .75, lz + 1.7), .18)
        b.beam((cx0 - .4, py1 + .75, lz + 1.6), (cx1 + .4, py1 + .75, lz + 1.6), .2); b.block((cx0, py1 + .68, lz + .28), (cx1, py1 + .8, lz + 1.1), 'plank'); b.beam((wx, py1 + .74, lz + 1.1), (wx, py1 + .74, lz + 2.1), .1, 'timber')
    # pit water and tailrace to the front right corner, falling over a stone lip below ground level
    tz = .12; tail = kit.part('scroll_flume_3', (wx, -5, tz), (0, -1, 0), .22); tail.water([(px1, py1, tz), (px0, py1, tz), (px0, -9.2, tz), (px1, -9.2, tz)], 12); tail.water([(px1, -9.2, tz), (px0, -9.2, tz), (px0, -9.75, -1.0), (px1, -9.75, -1.0)], 2)
    b.block((px1, -9.4, -SKIRT), (px1 + .5, py0, .55), 'rubble', 'stonecap'); b.block((px0 - .4, -9.4, -SKIRT), (px0, y0 - e, .55), 'rubble', 'stonecap')
    for x, y in ((px0 + .2, -9.9), (px1 - .3, -10.0), (wx, -10.3)) if not lod else (): b.heap((x, y, -.3), .55, .5, .55, 'stonecap', 6, int(x * 10) % 9, 1)
    # log deck that rolls logs to the carriage, sawdust under the chute at the back
    for x in (-15.6, -12.4): b.beam((x, -7.6, 1.0), (x, -.9, 1.25), .3); [b.post(x, y, 1.0 + (y + 7.6) * .035, .26) for y in (-7.2, -4.2, -1.3)]
    for k in range(10 if not lod else 4): q = k if not lod else k * 2.4; b.log((-16.4, -7.0 + q * .62, 1.42 + q * .024), (-11.7, -7.0 + q * .62, 1.42 + q * .024), .55 if not lod else 1.0)
    for k in range(3) if not lod else (): b.log((-16.2, -6.7 + k * .62, 1.90 + k * .024), (-11.8, -6.7 + k * .62, 1.90 + k * .024), .52)
    b.heap((-6.0, y1 + 1.9, -.5), 1.9, 1.5, 1.7, 'sawdust', 9 if not lod else 5, 2); b.block((-6.5, y1, 1.7), (-5.5, y1 + 1.1, 2.3), 'plank')
    kit.empty('rail_side', (0, -11.5, 0)); kit.empty('worker_1', (-9.0, -6.2, 0)); kit.empty('worker_2', (4.6, -7.4, 0)); kit.empty('stream_in', (wx, back, lz)); kit.empty('stream_out', (wx, -9.6, 0))


def norway_sawmill_2(kit, lod):
    """Steam sawmill: boiler house with its chimney drives a line shaft; two frame saws stand in open bays, boards leave on a sorting table."""
    b = kit.use(['red', 'slate', 'rubble', 'brick', 'iron_roof'], ['window', 'gate', 'door'], ['bark', 'logend', 'iron', 'steel', 'sawdust', 'boardside', 'boardend', 'plank', 'coal'])
    x0, x1, y0, y1, f, h = -14.0, 14.0, -5.2, 5.2, .7, 5.4; e = .1
    for a, c in (((x0 - e, y0 - e), (x1 + e, y0 - e)), ((x1 + e, y0 - e), (x1 + e, y1 + e)), ((x1 + e, y1 + e), (x0 - e, y1 + e)), ((x0 - e, y1 + e), (x0 - e, y0 - e))): b.wall(a, c, -SKIRT, f, 'rubble')
    b.flat(x0 - e, y0 - e, x1 + e, y1 + e, f, 'timber'); bay = 3.6; H = f + 3.2
    b.wall((bay, y0), (x1, y0), f, h, 'red'); b.wall((x1, y0), (x1, y1), f, h, 'red'); b.wall((x1, y1), (x0, y1), f, h, 'red'); b.wall((x0, y0), (bay, y0), H, h, 'red'); b.wall((x0, y1), (x0, y0), H, h, 'red')
    b.tri((x0, y1, h), (x0, y0, h), (x0, 0, h + 3.7), 'red'); b.tri((x1, y0, h), (x1, y1, h), (x1, 0, h + 3.7), 'red'); b.roof((x0, y0, 0), (x1, y1, h), 3.7, 'slate', 'x', .6, .55)
    b.wall((x0, y1 - .1), (bay, y1 - .1), f, h, 'red'); b.wall((bay, y1), (bay, y0), f, h, 'red'); b.quad([(x0, y1, H), (bay, y1, H), (bay, y0, H), (x0, y0, H)], 'dark'); b.beam((x0, y0, H - .1), (bay, y0, H - .1), .36); b.beam((x0, y0, H - .1), (x0, y1, H - .1), .36)
    for x in (x0, x0 + 5.87, x0 + 11.73, bay):
        b.beam((x, y0, f), (x, y0, H - .2), .3)
        if not lod: [b.beam((x, y0, H - 1.2), (x + s, y0, H - .25), .17, caps=False) for s in (-1, 1) if x0 <= x + s <= bay]
    for y in (y1, 0): b.beam((x0, y, f), (x0, y, H - .2), .3)
    if not lod: b.block((x0 + 1, -1.2, h + 2.9), (x1 - 1, 1.2, h + 4.0), 'red'); b.roof((x0 + 1, -1.2, 0), (x1 - 1, 1.2, h + 4.0), .8, 'slate', 'x', .35, .3, thick=.1)   # ventilation ridge
    frame_saw(kit, (-10.6, -2.2, f)); carriage(kit, -16.6, -5.2, -2.2, f, travel=2.4); frame_saw(kit, (-3.4, 1.8, f), 2); carriage(kit, -9.0, 2.6, 1.8, f, 'slide_carriage_2', 2.2, .29)
    F, R, B = ((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1))
    b.opening(*F, 'gate', 6.2, f, 2.6, 2.8)
    for u in (9.0, 11.6): b.opening(*F, 'window', u, f + 1.0, 1.05, 1.45)
    b.opening(*R, 'gate', -2.6, f, 2.4, 2.8); b.opening(*R, 'window', 2.4, f + 1.0, 1.05, 1.45); b.opening(*R, 'window', 0, h + .7, 1.0, 1.3); b.opening((x0, y1), (x0, y0), 'window', 0, h + .7, 1.0, 1.3)
    for u in (-11.5, 0.6, 3.4, 9.6, 12): b.opening(*B, 'window', u, f + 1.0, 1.05, 1.45)
    # boiler and engine house at the back, chimney out of its roof end; the belt runs through the wall into the hall
    b.house((-9.5, y1 + .1, .2), (-1.5, y1 + 7.0, 4.2), 1.9, 'brick', 'iron_roof', 'rubble', 'y', .4, {'left': [('window', 0, 1.2, 1.1, 1.5)], 'right': [('door', 1.6, .1, 1.1, 2.1), ('window', -1.2, 1.2, 1.1, 1.5)], 'back': [('gate', -1.6, .1, 2.2, 2.5)]}, corners=False)
    top = b.chimney(-7.6, y1 + 5.4, 3.6, 16.5, 1.5, 'brick', sides=8); b.block((-8.6, y1 + 4.4, 3.6), (-6.6, y1 + 6.4, 5.6), 'brick', 'stonecap'); kit.empty('smoke_origin_1', top); b.heap((-3.2, y1 + 8.6, -.4), 2.0, 1.4, 1.5, 'coal', 8 if not lod else 5, 3); kit.empty('steam_origin_1', (-3.0, y1 + 3, 6.6)); b.bar((-3.0, y1 + 3, 5.2), (-3.0, y1 + 3, 6.5), .22, 'iron', 6)
    w = kit.part('spin_wheel', (-1.05, y1 + 2.6, 2.1), (1, 0, 0), 2.2); w.wheel((-1.05, y1 + 2.6, 2.1), 'x', 1.35, .24, 'iron', 6 if not lod else 3, 12 if not lod else 7, .16, .35); b.block((-.75, y1 + 2.2, -SKIRT), (-.35, y1 + 3.0, 2.0), 'brick', 'stonecap')
    # sorting table: boards travel from the hall gate past the stacks
    for s in (-.75, .75): b.beam((x1, -2.6 + s, f + .85), (24.4, -2.6 + s, f + .85), .2)
    t = kit.part('scroll_conveyor', (19, -2.6, f + .95), (1, 0, 0), .05); low, high = kit.sheet.row('belt'); t.add([(x1, -3.3, f + .93), (24.4, -3.3, f + .93), (24.4, -1.9, f + .93), (x1, -1.9, f + .93)], [(0, low), (2, low), (2, high), (0, high)])
    for k in range(4 if not lod else 2): x = x1 + 1.6 + k * (2.9 if not lod else 7); [b.post(x, -2.6 + s, f + .75, .2) for s in (-.75, .75)]
    for k in range(5) if not lod else (): b.block((x1 + .8 + k * 1.9, -3.1 + .1 * (k % 2), f + .97), (x1 + 2.4 + k * 1.9, -2.2, f + 1.03), 'boardside')
    for k, (sx, n) in enumerate(((15.6, 5), (20.4, 6))): timber_stack(b, sx, sx + 4.2, -7.4, -5.3, 0, n); timber_stack(b, sx, sx + 4.2, .2, 2.3, 0, n - 1) if not lod else None
    # log pond replaced by a skidway: logs roll down to the carriage at the left
    for x in (-21.4, -17.8): b.beam((x, -9.6, .95), (x, -1.6, 1.15), .3); [b.post(x, y, .95, .26) for y in (-9.2, -5.6, -2.0)]
    for k in range(9 if not lod else 3): b.log((-22.4, -9.0 + k * .74, 1.36 + k * .016), (-16.9, -9.0 + k * .74, 1.36 + k * .016), .6)
    for k in range(5) if not lod else (): b.log((-22.2, -8.6 + k * .74, 1.88 + k * .016), (-17.1, -8.6 + k * .74, 1.88 + k * .016), .56)
    b.heap((-11.5, y1 + 2.4, -.5), 2.2, 1.7, 2.0, 'sawdust', 9 if not lod else 5, 2); kit.empty('rail_side', (0, -14, 0)); kit.empty('worker_1', (-12.6, -6.6, 0)); kit.empty('worker_2', (8, -7.6, 0))


def forestry_camp(kit, lod):
    """Loggers' cabin with stove and woodpile, and a rollway where sledges are unloaded and logs wait for the wagon."""
    b = kit.use(['logs', 'turf', 'rubble'], ['window', 'door'], ['bark', 'logend', 'iron', 'steel', 'boardside', 'plank', 'woodpile'])
    x0, x1, y0, y1 = -4.6, 4.2, 1.0, 6.4; b.house((x0, y0, .1), (x1, y1, 3.0), 1.7, 'logs', 'turf', 'rubble', 'x', .35, {'front': [('door', -.2, .35, 1.0, 2.0), ('window', -2.7, 1.2, .9, 1.0), ('window', 2.4, 1.2, .9, 1.0)], 'right': [('window', 0, 1.2, .9, 1.0)], 'back': [('window', -2, 1.2, .9, 1.0), ('window', 2, 1.2, .9, 1.0)]}, trim='timber', frame='trim', eave=.7, gable=.7, corners=False)
    if not lod:
        for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)):              # notched corners: log ends stand proud
            for k in range(5): z = .62 + k * .5; b.bar((x + (.32 if x > 0 else -.32), y, z), (x, y, z), .27, 'bark', 6, True, 'logend'); b.bar((x, y + (.32 if y > 3 else -.32), z + .24), (x, y, z + .24), .27, 'bark', 6, True, 'logend')
    b.block((x1 - 1.6, y1 - 1.7, 3.0), (x1 - .7, y1 - .8, 5.4), 'rubble', 'dark'); b.block((x1 - 1.72, y1 - 1.82, 5.15), (x1 - .58, y1 - .68, 5.35), 'stonecap'); kit.empty('smoke_origin_1', (x1 - 1.15, y1 - 1.25, 5.7)); b.block((-.8, y0 - 1.0, -SKIRT), (.7, y0 - .1, .3), 'rubble', 'stonecap')
    # split firewood under a lean-to at the right gable
    for y in (y0 + .3, y1 - .3): b.post(x1 + 2.0, y, 2.0, .18)
    b.strip([(x1 + 2.5, y0 - .1, 1.95), (x1 + 2.5, y1 + .1, 1.95), (x1 - .02, y1 + .1, 2.85), (x1 - .02, y0 - .1, 2.85)], 'turf', (0, .7)); b.strip([(x1 + 2.5, y1 + .1, 1.87), (x1 + 2.5, y0 - .1, 1.87), (x1 - .02, y0 - .1, 2.77), (x1 - .02, y1 + .1, 2.77)], 'timber', (0, .7))
    for k in range(4 if not lod else 1): b.block((x1 + .25, y0 + .3 + k * 1.2, -.4), (x1 + 1.6, y0 + 1.4 + k * 1.2 + (0 if not lod else 3.6), 1.35 - .12 * (k % 2)), 'woodpile', 'bark')
    # rollway: heavy sills on cribs, logs on top, chocks at the wagon side
    for x in (-8.4, -4.0, .4, 4.8): b.beam((x, -7.6, .95), (x, -2.6, 1.1), .34, 'timber'); [b.post(x, y, .85, .32) for y in (-7.2, -3.1)]; b.beam((x, -7.5, 1.1), (x, -7.5, 1.7), .2) if not lod else None
    for y in (-7.2, -3.1): b.beam((-8.8, y, .72), (5.2, y, .72), .26)
    if not lod:
        for x in (-8.4, .4): b.beam((x, -7.2, -.2), (x + 4.4, -7.2, .7), .15, caps=False); b.beam((x + 4.4, -3.1, -.2), (x, -3.1, .7), .15, caps=False)
    for k in range(8 if not lod else 4): w = .54; b.log((-9.0 + .2 * (k % 3), -7.05 + k * .57, 1.42 + k * .017), (-1.6 + .2 * (k % 2), -7.05 + k * .57, 1.42 + k * .017), w); (b.log((-1.0 + .2 * (k % 2), -7.05 + k * .57, 1.42 + k * .017), (5.6 - .2 * (k % 3), -7.05 + k * .57, 1.42 + k * .017), w) if k < 5 else None)
    for k in range(4) if not lod else (): b.log((-8.7, -6.75 + k * .57, 1.93), (-1.9, -6.75 + k * .57, 1.93), .5)
    # chopping block and grindstone
    b.bar((6.6, -.4, -.8), (6.6, -.4, .5), .62, 'bark', 7 if not lod else 5, True, 'logend'); g = kit.part('spin_grindstone', (8.4, -1.0, .85), (0, 1, 0), 1.6); g.bar((8.4, -1.09, .85), (8.4, -.91, .85), .8, 'stonecap', 10 if not lod else 6, True)
    for s in (-.28, .28): b.beam((7.95, -1.0 + s, -.8), (8.4, -1.0 + s, .92), .1, caps=False); b.beam((8.85, -1.0 + s, -.8), (8.4, -1.0 + s, .92), .1, caps=False)
    kit.empty('rail_side', (0, -9.6, 0)); kit.empty('worker_1', (7.3, .4, 0)); kit.empty('worker_2', (6.9, -5.4, 0))


# ---------- shared pieces ----------
def swing_gate(kit, a, b, u, z, w, h, name='swing_door', tex='gate', frame='trim'):
    """Doorway with a dark interior and a leaf on its hinge; closed as drawn, opened by state."""
    base = kit.base; base.opening(a, b, 'dark', u, z, w, h, frame=frame, sill=False); p, q = Vector((*a, 0)), Vector((*b, 0)); d = (q - p).normalized(); n = Vector((d.y, -d.x, 0)); hinge = (p + q) / 2 + d * (u - w / 2) + n * .06 + Vector((0, 0, z)); leaf = kit.part(name, hinge, (0, 0, 1), 0, -1.8); c = [hinge, hinge + d * w, hinge + d * w + Vector((0, 0, h)), hinge + Vector((0, 0, h))]; leaf.sheet_both(c, tex, .07)


def heap(part, x, y, rx, ry, h, tex, seed=1): part.heap((x, y, -.7), rx, ry, h + .7, tex, 10 if not part.lod else 6, seed)


def barrel(part, c, r, length, axis='y', tex='plank'):
    x, y, z = c; d = Vector((0, length / 2, 0)) if axis == 'y' else Vector((length / 2, 0, 0)) if axis == 'x' else Vector((0, 0, length / 2)); c = Vector(c); n = 9 if not part.lod else 5
    if part.lod: part.bar(c - d, c + d, r * 2, tex, n, True); return
    part.bar(c - d, c, r * 1.76, tex, n, True, taper=1.14); part.bar(c, c + d, r * 2, tex, n, True, taper=.88)
    for f in (-.55, .55): part.bar(c + d * f - d * .05, c + d * f + d * .05, r * 2.02, 'iron', n)


def crate(part, x, y, z, s, h=None): part.block((x, y, z), (x + s, y + s * .8, z + (h or s * .8)), 'boardside')


def conveyor(kit, a, b, width, name='scroll_conveyor', rate=.05, legs=3, cover=False, frame='timber'):
    """Troughed belt on braced trestles; the load moves from a to b."""
    a, b = Vector(a), Vector(b); d = b - a; s = Vector((-d.y, d.x, 0)).normalized() * width / 2; up = Vector((0, 0, 1)); low, high = kit.sheet.row('belt'); belt = kit.part(name, (a + b) / 2, d, rate); n = max(1, round(d.length / 8)); belt.add([a + s, a - s, b - s, b + s], [(0, high), (0, low), (n, low), (n, high)]); base = kit.base
    for q in (-1, 1): base.beam(a + s * q * 1.12 + up * .04, b + s * q * 1.12 + up * .04, .14, frame, caps=False, h=.42)
    base.strip([tuple(a - s - up * .2), tuple(a + s - up * .2), tuple(b + s - up * .2), tuple(b - s - up * .2)], 'timber', (0, .2))
    for i in range(legs) if not kit.lod else range(1, legs, 2):
        c = a.lerp(b, (i + .5) / legs) if legs > 1 else a.lerp(b, .55); h = c.z - .25
        for q in (-1, 1): base.beam((c.x + s.x * q * 1.5, c.y + s.y * q * 1.5, -SKIRT), (c + s * q - up * .22), .2, frame, caps=False)
        if not kit.lod and h > 1.6: base.beam((c.x - s.x * 1.4, c.y - s.y * 1.4, h * .25), (c.x + s.x * 1.1, c.y + s.y * 1.1, h * .85), .13, frame, caps=False); base.beam((c.x - s.x * 1.25, c.y - s.y * 1.25, h * .5), (c.x + s.x * 1.25, c.y + s.y * 1.25, h * .5), .13, frame, caps=False)


def tubs(part, items, load, along='x', size=1.0):
    """Small mine tubs: tapered body, load, wheels on the rail."""
    for x, y, z in items:
        l, w = (.85 * size, .52 * size) if along == 'x' else (.52 * size, .85 * size); part.block((x - l, y - w, z + .42 * size), (x + l, y + w, z + 1.05 * size), 'iron', load)
        if not part.lod:
            for s in (-1, 1): p, q = ((x + s * l * .6, y - w * .95, z + .36 * size), (x + s * l * .6, y + w * .95, z + .36 * size)) if along == 'x' else ((x - l * .95, y + s * w * .6, z + .36 * size), (x + l * .95, y + s * w * .6, z + .36 * size)); part.bar(p, q, .40 * size, 'iron', 7, True)


def wagon(part, x, y, z, load='coal', length=5.0, along='x'):
    """Open mineral wagon on standard gauge, wheels on the rail at z."""
    l, w = length / 2, 1.15; part.block((x - l, y - w, z + 1.0), (x + l, y + w, z + 2.2), 'plank', load, True); part.block((x - l - .15, y - .9, z + .72), (x + l + .15, y + .9, z + 1.0), 'iron', bottom=True)
    if not part.lod:
        for s in (-1, 1):
            for q in (-.76, .76): part.bar((x + s * l * .55, y + q - .06, z + .46), (x + s * l * .55, y + q + .06, z + .46), .92, 'iron', 9, True)
        for s in (-1, 1): part.beam((x + s * l * .98, y - w - .03, z + 1.6), (x + s * l * .98, y + w + .03, z + 1.6), .1, 'iron', False) if False else None


# ---------- Norway: dairy, goods shed ----------
def norway_dairy(kit, lod):
    """Dairy cooperative: milk arrives on carts at the canopied platform, the boiler house at the end steams the creamery."""
    b = kit.use(['white', 'redtile', 'rubble', 'brick'], ['window', 'gate', 'door'], ['steel', 'iron', 'plank', 'boardside', 'char'])
    x0, x1, y0, y1, f, h = -8.6, 5.6, -3.4, 4.2, .95, 5.4
    b.house((x0, y0, 0), (x1, y1, h), 3.0, 'white', 'redtile', 'rubble', 'x', f, {'front': [('door', -5.9, f, 1.0, 2.1), ('window', 5.6, f + .8, 1.05, 1.5)], 'left': [('window', -2, f + .8, 1.05, 1.5), ('window', 2, f + .8, 1.05, 1.5), ('window', 0, h + .4, 1.0, 1.3)], 'right': [('window', 0, h + .4, 1.0, 1.3)], 'back': [('window', u, f + .8, 1.05, 1.5) for u in (-5.4, -2.6, .4, 3.2, 5.8)]})
    swing_gate(kit, (x0, y0), (x1, y0), -2.2, f, 2.1, 2.5); b.opening((x0, y0), (x1, y0), 'gate', 2.2, f, 2.1, 2.5)
    b.block((-6.6, y0 - 2.6, -SKIRT), (4.0, y0 - .1, f - .08), 'rubble', 'timber'); b.stairs((-6.6 - 1.9, y0 - 1.0, 0), (-6.6, y0 - 1.0, f - .08), 1.2, 3); L = Vector((0, 0, 0))
    for x in (-6.3, -2.9, .4, 3.7) if not lod else (-6.3, 3.7): b.beam((x, y0 - 2.3, f - .1), (x, y0 - 2.3, 3.7), .18, 'timber', False); b.beam((x, y0 - 2.3, 3.72), (x, y0, 4.45), .15, 'timber', False)
    b.beam((-6.8, y0 - 2.3, 3.72), (4.2, y0 - 2.3, 3.72), .2); b.strip([(-7.0, y0 - 2.75, 3.72), (4.4, y0 - 2.75, 3.72), (4.4, y0, 4.62), (-7.0, y0, 4.62)], 'redtile', (0, 1.42)); b.strip([(4.4, y0 - 2.75, 3.66), (-7.0, y0 - 2.75, 3.66), (-7.0, y0, 4.56), (4.4, y0, 4.56)], 'timber', (0, 1.42)) if not lod else None
    for k in range(9 if not lod else 3): x = -1.0 + (k % 5) * .62; y = y0 - 1.9 + (k // 5) * .6; b.bar((x, y, f - .08), (x, y, f + .55), .44, 'steel', 8 if not lod else 5, False, taper=.86); b.bar((x, y, f + .55), (x, y, f + .78), .26, 'steel', 7 if not lod else 4, True)
    b.house((x1 + .1, -2.4, 0), (x1 + 4.7, 3.4, 3.6), 1.5, 'brick', 'redtile', 'rubble', 'y', .3, {'front': [('gate', 0, .3, 2.0, 2.4)], 'right': [('window', -1.4, 1.3, 1.0, 1.3), ('window', 1.4, 1.3, 1.0, 1.3)]}, corners=False)
    top = b.chimney(x1 + 3.4, 2.2, 3.4, 12.6, 1.1, 'brick', sides=8); b.block((x1 + 2.6, 1.4, 3.0), (x1 + 4.2, 3.0, 5.4), 'brick', 'stonecap'); kit.empty('smoke_origin_1', top); heap(b, x1 + 2.6, -4.6, 1.5, 1.0, .9, 'char', 3); b.block((-1.0, .2, h + 2.4), (.4, 1.4, h + 4.2), 'white', 'dark'); b.roof((-1.0, .2, 0), (.4, 1.4, h + 4.1), .5, 'redtile', 'x', .2, .2, .08)
    kit.empty('rail_side', (0, -9.2, 0)); kit.empty('worker_1', (-4.4, y0 - 1.4, f - .08))


def goods_shed(kit, lod, wall='red', roof='slate', base='rubble', length=18.0, depth=6.4, gates=2, office=True, high=4.3, arched=False):
    """Railway goods shed: platform at wagon-floor height on the rail side, cart dock at the back, canopy on brackets."""
    masonry = wall in ('brick', 'brown_brick'); b = kit.use([wall, roof, base], ['window', 'arched', 'gate', 'door'], ['plank', 'boardside', 'iron', 'sack']); f = 1.05; x0, x1, y0, y1 = -length / 2 + .5, length / 2 - .5, -depth / 2 + .9, depth / 2 + .9; win = 'arched' if arched else 'window'
    n = gates; us = [(-(n - 1) / 2 + k) * 4.6 - (1.6 if office else 0) for k in range(n)]; op = {'front': [], 'back': [('gate', -u, f, 2.4, 2.7) for u in us], 'left': [(win, 0, f + 1.1, 1.0, 1.4)], 'right': [(win, -1.4, f + 1.0, 1.0, 1.5), (win, 1.4, f + 1.0, 1.0, 1.5)]}
    if office: op['front'] += [('door', x1 - 3.4, f, 1.0, 2.1), (win, x1 - 1.4, f + .9, 1.0, 1.5)]; op['back'] += [(win, -(x1 - 2.2), f + .9, 1.0, 1.5)]
    b.house((x0, y0, 0), (x1, y1, high + .1), 2.3, wall, roof, base, 'x', f, op, corners=not masonry, eave=.5)
    swing_gate(kit, (x0, y0), (x1, y0), us[0], f, 2.4, 2.7); [b.opening((x0, y0), (x1, y0), 'gate', u, f, 2.4, 2.7) for u in us[1:]]
    if masonry and not lod:                                          # pilasters between the bays
        for x in [x0 + .1, *[(p + q) / 2 for p, q in zip(us, us[1:])], us[0] - 2.3, us[-1] + 2.3, x1 - .1]: [b.block((x - .22, y - .12, f), (x + .22, y + .12, high), wall, 'stonecap') for y in (y0, y1)]
    p0 = y0 - 2.5; b.block((x0 - .4, p0, f - .22), (x1 + .4, y0 - .1, f), 'timber', 'timber', True)
    for x in np.linspace(x0, x1, 6 if not lod else 3): b.block((x - .22, p0 + .1, -SKIRT), (x + .22, p0 + .54, f - .22), base) if masonry else b.post(x, p0 + .3, f - .2, .28)
    if not lod: b.beam((x0 - .4, p0 - .06, f - .12), (x1 + .4, p0 - .06, f - .12), .14)
    b.stairs((x1 + 2.2, p0 + 1.2, 0), (x1 + .4, p0 + 1.2, f), 1.2, 3)
    # canopy from wall brackets, well above a wagon roof edge
    z = high - .15; b.strip([(x0 - .3, p0 + .1, z - .5), (x1 + .3, p0 + .1, z - .5), (x1 + .3, y0, z + .12), (x0 - .3, y0, z + .12)], roof, (0, length / 8)); b.strip([(x1 + .3, p0 + .1, z - .58), (x0 - .3, p0 + .1, z - .58), (x0 - .3, y0, z + .04), (x1 + .3, y0, z + .04)], 'timber', (0, length / 8)) if not lod else None
    if not lod:
        b.quad([(x0 - .3, p0 + .1, z - .66), (x1 + .3, p0 + .1, z - .66), (x1 + .3, p0 + .1, z - .46), (x0 - .3, p0 + .1, z - .46)], 'trim')
        for x in np.linspace(x0 + .1, x1 - .1, 7): b.beam((x, y0, z - 1.25), (x, p0 + .6, z - .50), .15, caps=False); b.beam((x, y0, z - .06), (x, p0 + .2, z - .60), .13, caps=False)
    crate(b, us[-1] + 2.0, p0 + .5, f, 1.0); crate(b, us[-1] + 2.2, p0 + .6, f + .8, .7); crate(b, us[-1] + 3.2, p0 + .7, f, .8)
    for k in range(4) if not lod else (): b.bar((us[0] - 2.6 + k * .5, p0 + .8, f), (us[0] - 2.6 + k * .5 + .08, p0 + 1.0, f + .8), .48, 'sack', 6, True, taper=.8)
    if office: top = b.chimney(x1 - 2.0, (y0 + y1) / 2 + .6, high + 1.4, high + 3.7, .62, 'brick' if masonry else base); kit.empty('smoke_origin_1', top)
    kit.empty('worker_1', (us[-1] + .4, p0 + 1.3, f)); kit.empty('rail_side', (0, p0 - 1.6, 0))


# ---------- cooperatives, farm, workshop ----------
def grain_store(kit, lod):
    """Three-storey granary: carts load at the platform, the hoist under the gabled lucarne lifts sacks to doors on every floor."""
    b = kit.use(['yellow_brick', 'slate', 'ashlar'], ['arched', 'door', 'gate'], ['iron', 'rope', 'sack', 'plank']); x0, x1, y0, y1, f, h = -12.4, 12.4, -3.3, 5.0, 1.0, 9.6; us = (-10.4, -7.8, -5.2, 5.2, 7.8, 10.4)
    rows = lambda us, zs: [('arched', u, z, .95, 1.45) for u in us for z in zs]; op = {'front': rows(us, (4.3, 7.2)) + rows((-10.4, 10.4), (1.6,)) + rows((-2.6, 2.6), (4.3, 7.2)), 'back': rows((-10.4, -6.9, -3.5, 0, 3.5, 6.9, 10.4), (1.6, 4.3, 7.2)), 'left': rows((-2, 2), (1.6, 4.3, 7.2)) + [('arched', 0, h + .5, .95, 1.4)], 'right': rows((-2, 2), (4.3, 7.2)) + [('door', 0, f, 1.1, 2.2), ('arched', 0, h + .5, .95, 1.4)]}
    if lod: op = {k: [(o[0], o[1], o[2], o[3], o[4]) for o in v][:: 2 if len(v) > 8 else 1] for k, v in op.items()}
    b.house((x0, y0, 0), (x1, y1, h), 3.2, 'yellow_brick', 'slate', 'ashlar', 'x', f, op, corners=False, eave=.5); F = (x0, y0), (x1, y0)
    if not lod:
        for z in (3.7, 6.7): b.block((x0 - .07, y0 - .07, z), (x1 + .07, y1 + .07, z + .18), 'stonecap')
    # lucarne on the wall line with its own gable, hoist beam and the loading doors below it
    b.block((-1.7, y0 - .12, h - .2), (1.7, y0 + 3.4, h + 2.6), 'yellow_brick'); b.tri((-1.7, y0 - .12, h + 2.6), (1.7, y0 - .12, h + 2.6), (0, y0 - .12, h + 3.9), 'yellow_brick'); b.roof((-1.7, y0 - .12, 0), (1.7, y0 + 4.6, h + 2.6), 1.3, 'slate', 'y', .35, .75, .12)
    L = (-1.7, y0 - .12), (1.7, y0 - .12); b.opening(*L, 'door', 0, h + .3, 1.3, 2.0); [b.opening(*F, 'door', 0, z, 1.3, 2.1) for z in (4.1, 7.0)]; swing_gate(kit, *F, 0, f, 2.0, 2.4); [b.opening(*F, 'gate', u, f, 2.0, 2.4) for u in (-6.6, 6.6)]
    beam = Vector((0, y0 - 1.35, h + 2.75)); b.beam((0, y0 + .2, beam.z), beam - Vector((0, .15, 0)), .24, 'timber'); low = Vector((0, y0 - 1.35, 5.2)); s = kit.part('slide_hook', low, (0, 0, 1), .5, 2.7); b.bar(beam, low + Vector((0, 0, .7)), .06, 'rope', 3, ends=(kit.still, s.move))
    for x in (-.26, .26): s.bar(low + Vector((x, 0, -.45)), low + Vector((x * .8, 0, .4)), .5, 'sack', 6 if not lod else 4, True, taper=.75)
    s.bar(low + Vector((0, 0, .35)), low + Vector((0, 0, .75)), .1, 'iron', 4)
    b.block((x0 + 2.2, y0 - 2.3, -SKIRT), (x1 - 2.2, y0 - .1, f), 'ashlar', 'timber'); b.stairs((x0 + .3, y0 - 1.2, 0), (x0 + 2.2, y0 - 1.2, f), 1.2, 3)
    for k in range(11 if not lod else 3): x = 3.0 + (k % 4) * .56; b.bar((x, y0 - .9 - (k // 4) * .5, f), (x + .05, y0 - .85 - (k // 4) * .5, f + .82), .5, 'sack', 6 if not lod else 4, True, taper=.78)
    kit.empty('rail_side', (0, -8.0, 0)); kit.empty('worker_1', (1.9, y0 - 1.4, f)); kit.empty('worker_2', (-6.5, y0 - 1.3, f)); kit.empty('smoke_origin_1', b.chimney(9.2, 1.9, h + 2.0, h + 4.4, .7, 'yellow_brick'))


def rhine_winery(kit, lod):
    """Wine cooperative: grapes are pressed under the lean-to, casks roll through the arched cellar gate, stores lie under the steep roof."""
    b = kit.use(['slatestone', 'plaster', 'slate'], ['window', 'gate', 'door'], ['plank', 'iron', 'rope', 'boardside', 'red_paint']); x0, x1, y0, y1, h = -8.0, 8.0, -4.4, 5.4, 6.2
    b.house((x0, y0, 0), (x1, y1, h), 6.2, 'slatestone', 'slate', 'slatestone', 'x', .4, {'front': [('gate', 0, .4, 2.9, 3.0), ('window', -4.4, 1.5, 1.0, 1.4), ('window', 4.4, 1.5, 1.0, 1.4)] + [('window', u, 4.0, 1.0, 1.4) for u in (-5.8, -2.6, 2.6, 5.8)], 'back': [('window', u, z, 1.0, 1.4) for u in (-5, 0, 5) for z in (1.5, 4.0)], 'left': [('window', u, 4.0, 1.0, 1.4) for u in (-2.4, 2.4)], 'right': [('door', 2.6, .4, 1.1, 2.2), ('window', -2, 1.5, 1.0, 1.4), ('window', -2, 4.0, 1.0, 1.4), ('door', 2.6, 3.7, 1.1, 2.0)]}, gable_wall='plaster', corners=False, trim='timber', frame='stonecap', eave=.6, gable=.5)
    m = (y0 + y1) / 2; half = (y1 - y0) / 2
    for x, s in ((x0, -1), (x1, 1)):                                 # timber framing on the plastered gables
        o = x + s * .05
        if not lod:
            for z in (h + .1, h + 2.2, h + 4.2): r = half * (1 - (z - h) / 6.2) - .1; b.beam((o, m - r, z), (o, m + r, z), .2, caps=False)
            for t in (-2.4, 0, 2.4): zz = h + 6.2 * (1 - abs(t) / half) - .3; b.beam((o, m + t, h), (o, m + t, zz), .19, caps=False)
            for t in (-1, 1): b.beam((o, m + t * 2.3, h + .2), (o, m + t * 1.0, h + 2.1), .16, caps=False)
        a, c = ((x, y1), (x, y0)) if s < 0 else ((x, y0), (x, y1)); [b.opening(a, c, 'window', u, h + .55, .85, 1.2, frame='timber') for u in (-1.2, 1.2)]
    for x in (-4.0, 4.0):                                              # dormers sit on the rafters
        z, d = h + .5, y0 + .2; b.block((x - .8, d, z - .4), (x + .8, d + 2.2, z + 1.3), 'plaster'); b.tri((x - .8, d, z + 1.3), (x + .8, d, z + 1.3), (x, d, z + 2.1), 'plaster'); b.roof((x - .8, d, 0), (x + .8, d + 3.0, z + 1.3), .8, 'slate', 'y', .22, .25, .1); b.opening((x - .8, d), (x + .8, d), 'window', 0, z + .1, .8, 1.0, frame='timber')
    top = b.chimney(-5.2, m + .8, h + 4.0, h + 7.4, .8, 'slatestone'); kit.empty('smoke_origin_1', top)
    # press lean-to on the left gable
    X = x0 - 4.0; [b.post(X + .2, y, 3.0, .26) for y in (y0 + .3, m, y1 - .8)]; b.beam((X + .2, y0, 3.0), (X + .2, y1 - .5, 3.0), .26); b.strip([(X - .3, y1 - .2, 2.95), (X - .3, y0 - .3, 2.95), (x0, y0 - .3, 4.5), (x0, y1 - .2, 4.5)], 'slate', (0, 1.2)); b.strip([(X - .3, y0 - .3, 2.87), (X - .3, y1 - .2, 2.87), (x0, y1 - .2, 4.42), (x0, y0 - .3, 4.42)], 'timber', (0, 1.2))
    px, py = x0 - 2.0, y0 + 2.4; b.block((px - 1.3, py - 1.3, -SKIRT), (px + 1.3, py + 1.3, .35), 'slatestone', 'stonecap'); b.bar((px, py, .35), (px, py, 1.45), 1.7, 'plank', 10 if not lod else 6, True, 'red_paint'); [b.bar((px, py, z), (px, py, z + .08), 1.76, 'iron', 10) for z in (.55, 1.15) if not lod]
    s = kit.part('spin_screw', (px, py, 2.2), (0, 0, 1), .45); s.bar((px, py, 1.4), (px, py, 2.75), .2, 'iron', 6); s.beam((px - 1.35, py, 2.5), (px + 1.35, py, 2.5), .13, 'timber')
    # casks on a cradle and a hoist over the upper door
    for y in (y0 - 3.4, y0 - 2.2): b.beam((4.0, y, .0), (9.2, y, .0), .26)
    for k in range(7 if not lod else 3): i, j = (k, 0) if k < 4 else (k - 4, 1); barrel(b, (4.7 + i * 1.12 + j * .56, y0 - 2.8, .68 + j * .95), .54, 1.5)
    kit.empty('rail_side', (0, -11.0, 0)); kit.empty('worker_1', (2.6, y0 - 2.4, 0))
    beam = Vector((x1 + 1.3, 3.1, 6.05)); b.beam((x1 - .2, 3.1, 6.05), beam + Vector((.15, 0, 0)), .22); b.beam((x1, 3.1, 5.2), beam - Vector((.3, 0, 0)), .14, caps=False); low = Vector((x1 + 1.3, 3.1, 2.6)); g = kit.part('slide_hook', low, (0, 0, 1), .55, 1.5); b.bar(beam, low + Vector((0, 0, .55)), .05, 'rope', 3, ends=(kit.still, g.move)); barrel(g, low, .45, 1.2)


def farmstead(kit, lod):
    """Three-sided farm: dwelling house, big barn with threshing doors, stable between them; dung heap and hand pump in the yard."""
    b = kit.use(['plaster', 'grey', 'browntile', 'rubble'], ['window', 'gate', 'door'], ['straw', 'char', 'iron', 'plank']); 
    b.house((-13.2, -5.0, 0), (-4.4, 9.4, 5.0), 4.4, 'grey', 'browntile', 'rubble', 'y', .6, {'right': [('gate', -2.6, .3, 3.4, 3.6), ('gate', 3.0, .3, 2.4, 2.8)], 'front': [('gate', 0, .3, 2.6, 3.0), ('door', 0, 6.0, 1.2, 1.5)], 'left': [('gate', 2.6, .3, 3.4, 3.6)]})
    b.house((-4.3, 3.6, 0), (4.6, 9.2, 3.2), 2.5, 'plaster', 'browntile', 'rubble', 'x', .5, {'front': [('door', -2.6, .4, 1.1, 2.1), ('window', -.4, 1.3, .8, .9), ('door', 2.0, .4, 1.1, 2.1), ('window', 3.7, 1.3, .8, .9)], 'back': [('window', u, 1.4, .8, .9) for u in (-3, 0, 3)]}, corners=False)
    b.house((4.7, -2.6, 0), (12.6, 9.4, 5.6), 3.7, 'plaster', 'browntile', 'rubble', 'y', .5, {'left': [('door', 3.0, .5, 1.05, 2.1)] + [('window', u, 1.3, .95, 1.3) for u in (-4.4, -.8, 1.2)] + [('window', u, 3.9, .95, 1.25) for u in (1.2, 3.2)], 'front': [('window', u, z, .95, 1.3) for u in (-2, 2) for z in (1.3, 3.9)] + [('window', 0, 6.2, .85, 1.1)], 'right': [('window', u, z, .95, 1.3) for u in (-4, 0, 4) for z in (1.3, 3.9)], 'back': [('window', u, 3.9, .95, 1.3) for u in (-2, 2)]}, corners=False)
    top = b.chimney(8.65, 5.6, 8.2, 10.9, .75, 'rubble'); kit.empty('smoke_origin_1', top)
    b.block((-2.8, -.6, -SKIRT), (1.2, 2.2, .5), 'rubble', 'char'); heap(b, -.8, .8, 1.7, 1.1, 1.3, 'char', 5); 
    # hay wagon in front of the threshing door
    wx, wy = -1.4, -4.4; b.block((wx - 2.0, wy - .9, .75), (wx + 2.0, wy + .9, .95), 'plank', bottom=True); [b.beam((wx - 2.1, wy + s * .95, 1.35), (wx + 2.1, wy + s * 1.05, 1.35), .1, caps=False) for s in (-1, 1)]; b.heap((wx, wy, .95), 2.1, 1.05, 1.35, 'straw', 9 if not lod else 5, 4)
    for x in (-1.4, 1.4): [b.wheel((wx + x, wy + s * 1.05, .55), 'y', .55, .1, 'plank', 6, 10, .1) for s in (-1, 1)] if not lod else None
    b.beam((3.0, 1.2, -SKIRT), (3.0, 1.2, 1.7), .26); b.block((2.5, -.6, -SKIRT), (3.5, .8, .55), 'rubble', 'stonecap'); p = kit.part('swing_arm', (3.0, 1.2, 1.55), (1, 0, 0), 1.3, .28); p.bar((3.0, 1.2, 1.55), (3.0, 2.2, 1.15), .07, 'iron', 4, True)
    kit.empty('rail_side', (0, -9.5, 0)); kit.empty('worker_1', (3.4, -1.6, 0))


def workshop(kit, lod):
    """Machine shop with north-light roof; the boiler house drives a flywheel whose belt enters the hall; smithy glow behind its door."""
    b = kit.use(['brick', 'slate', 'ashlar', 'iron_roof'], ['factory', 'gate', 'door'], ['fire', 'iron', 'steel', 'plank', 'char', 'rope']); x0, x1, y0, y1, h, f = -13.0, 8.6, -4.6, 6.2, 4.6, .4; e = .1; F, R, B, L = ((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))
    for a, c in F, R, B, L: d = Vector((c[0] - a[0], c[1] - a[1], 0)).normalized(); n = Vector((d.y, -d.x, 0)) * e; g = d * e; b.wall((a[0] + n.x - g.x, a[1] + n.y - g.y), (c[0] + n.x + g.x, c[1] + n.y + g.y), -SKIRT, f, 'ashlar'); b.wall(a, c, f, h, 'brick')
    teeth = 4; w = (x1 - x0) / teeth
    for k in range(teeth):                                             # each tooth: glazed face to the left, slate slope to the right
        a, c = x0 + k * w, x0 + (k + 1) * w; q = h + 2.5; m = a + .5
        b.quad([(a, y1, h), (a, y0, h), (m, y0, q), (m, y1, q)], 'factory') if lod else None
        for i in range(3) if not lod else (): p0, p1 = y1 - (y1 - y0) * i / 3, y1 - (y1 - y0) * (i + 1) / 3; b.quad([(a - .02, p0, h + .15), (a - .02, p1, h + .15), (m - .02, p1, q), (m - .02, p0, q)], 'factory')
        b.strip([(c + .02, y0 - .25, h + .05), (c + .02, y1 + .25, h + .05), (m, y1 + .25, q + .06), (m, y0 - .25, q + .06)], 'slate', (0, 1.4))
        for y, o in ((y0, 1), (y1, -1)): t = [(a, y, h), (c, y, h), (m, y, q)]; b.tri(*(t if o > 0 else [t[1], t[0], t[2]]), 'brick')
        if not lod: [b.beam((m, y, q + .1), (c, y, h + .1), .14, 'timber', False) for y in (y0 - .2, y1 + .2)]
    for u in (-9.2, -5.6, 2.2, 6.0, 9.0): b.opening(*F, 'factory', u - .0, 1.3, 2.0, 2.4, frame='stonecap'); b.opening(*B, 'factory', u, 1.3, 2.0, 2.4, frame='stonecap')
    swing_gate(kit, *F, -1.7, f, 2.7, 3.1, frame='stonecap'); [b.opening(*L, 'factory', u, 1.3, 2.0, 2.4, frame='stonecap') for u in (-2.8, 2.8)]
    if not lod: [b.block((x - .22, y0 - .12, f), (x + .22, y0 + .1, h), 'brick', 'stonecap') for x in (x0 + .2, -9.7, -5.7, -2.3, 2.6, 5.4, x1 - .2)]
    # boiler and engine house against the right gable, chimney out of it
    b.house((x1 + .1, -1.6, 0), (x1 + 5.6, 5.8, 3.8), 1.6, 'brick', 'iron_roof', 'ashlar', 'y', .4, {'right': [('factory', 1.6, 1.2, 1.5, 1.7)], 'front': [('gate', 0, .4, 2.2, 2.6)]}, corners=False); top = b.chimney(x1 + 4.2, 4.6, 3.2, 16.0, 1.45, 'brick', sides=8); b.block((x1 + 3.2, 3.6, 3.2), (x1 + 5.2, 5.6, 5.4), 'brick', 'stonecap'); kit.empty('smoke_origin_1', top); heap(b, x1 + 4.0, -4.4, 1.7, 1.2, 1.0, 'char', 2)
    fw = Vector((x1 + 6.2, 1.0, 2.0)); b.block((x1 + 6.5, .5, -SKIRT), (x1 + 6.95, 1.5, 1.9), 'brick', 'stonecap'); w = kit.part('spin_wheel', fw, (1, 0, 0), 2.4); w.wheel(tuple(fw), 'x', 1.35, .24, 'iron', 6 if not lod else 3, 14 if not lod else 7, .17, .5); b.opening((x1 + 5.6, -1.6), (x1 + 5.6, 5.8), 'dark', 1.0 - 2.1, 2.0, .5, .5, frame='stonecap', sill=False)
    # smithy door at the left front, glow inside
    g = kit.part('flicker_forge', (x0 + 1.4, y0 - .05, 1.2), (0, -1, 0), 3.1, .5); b.block((x0 - 3.2, -3.4, -SKIRT), (x0, 2.0, 2.9), 'brick'); b.strip([(x0 - 3.5, 2.3, 2.8), (x0 - 3.5, -3.7, 2.8), (x0, -3.7, 4.0), (x0, 2.3, 4.0)], 'iron_roof', (0, .75)); b.opening((x0 - 3.2, -3.4), (x0, -3.4), 'dark', 0, .1, 1.7, 2.2, frame='stonecap', sill=False); g.quad([(x0 - 2.1, -3.45, .7), (x0 - 1.1, -3.45, .7), (x0 - 1.1, -3.45, 1.4), (x0 - 2.1, -3.45, 1.4)], 'fire'); kit.empty('smoke_origin_2', b.chimney(x0 - 2.5, 1.2, 2.6, 5.8, .7, 'brick'))
    for k in range(5) if not lod else (): b.beam((-6.5, y0 - 3.4 + k * .28, .1), (-1.6, y0 - 3.4 + k * .28, .1), .16, 'timber' if False else 'pine')
    [b.bar((3.4 + k * .5, y0 - 3.6, .28), (3.4 + k * .5, y0 - 2.2, .28), .44, 'steel', 7 if not lod else 5, True) for k in range(4)]; b.block((6.2, y0 - 3.6, -.3), (8.2, y0 - 2.4, .9), 'plank'); kit.empty('rail_side', (0, -10.5, 0)); kit.empty('worker_1', (1.6, y0 - 2.4, 0))


# ---------- clay, coal, ore ----------
def octagon(x0, x1, y0, y1, r): return [(x0 + r, y0), (x1 - r, y0), (x1, y0 + r), (x1, y1 - r), (x1 - r, y1), (x0 + r, y1), (x0, y1 - r), (x0, y0 + r)]


def brickworks(kit, lod):
    """Ring kiln: wickets all round for setting and drawing, firing floor under the roof with coal hoist, flue to the stack behind.
    Clay comes up the incline to the press house; green bricks dry in the open sheds in front."""
    b = kit.use(['brick', 'redtile', 'tar', 'rubble'], ['door', 'window', 'gate'], ['clay', 'char', 'iron', 'steel', 'plank', 'brick_cap']); P = octagon(-17, 13, -1.8, 10.2, 3.6); H = 3.5; c = (-2, 4.2); bat = .5
    for a, d in zip(P, P[1:] + P[:1]):                                 # battered kiln wall with skirt
        t = lambda p: (p[0] - math.copysign(bat, p[0] - c[0]), p[1] - math.copysign(bat, p[1] - c[1])); u = math.dist(a, d) / 8; b.wall(a, d, -SKIRT, .2, 'rubble'); b.strip([(*a, .2), (*d, .2), (*t(d), H), (*t(a), H)], 'brick', (0, u))
    top = [(p[0] - math.copysign(bat, p[0] - c[0]), p[1] - math.copysign(bat, p[1] - c[1]), H) for p in P]; b.quad(top, 'brick_cap')
    n = 9 if not lod else 5; F = (P[0], P[1]); B = (P[4], P[5])
    for (a, d), sign in ((F, 1), (B, -1)):
        for k in range(n):                                             # wickets, some bricked up for firing, one being drawn
            u = (k - (n - 1) / 2) * (2.42 if not lod else 4.8); x = (a[0] + d[0]) / 2 + sign * u; y = a[1] + sign * .13; w = .62; q = [(x - sign * w, y, .1), (x + sign * w, y, .1), (x + sign * w, y + sign * .2, 1.6), (x + sign * w * .5, y + sign * .25, 2.05), (x - sign * w * .5, y + sign * .25, 2.05), (x - sign * w, y + sign * .2, 1.6)]
            o = Vector((0, -sign * .20, 0)); b.quad([Vector(v) + o for v in q], 'dark' if k % 3 else 'brick_cap')
            if not lod: b.beam((x - w - .12, y - sign * .24, .1), (x - w - .12, y - sign * .02, 1.7), .2, 'stonecap', False); b.beam((x + w + .12, y - sign * .24, .1), (x + w + .12, y - sign * .02, 1.7), .2, 'stonecap', False); b.beam((x - w - .2, y - sign * .02, 1.95), (x + w + .2, y - sign * .02, 1.95), .24, 'stonecap', False, .3)
    # firing floor: posts stand on the kiln, boarded parapet, wide tiled roof, louvred ridge
    x0, x1, y0, y1 = -15.6, 11.6, -.6, 9.0; m = 7 if not lod else 3
    for y in (y0, y1):
        b.beam((x0 - .3, y, H + 2.5), (x1 + .3, y, H + 2.5), .28)
        for i in range(m + 1): x = x0 + (x1 - x0) * i / m; b.beam((x, y, H), (x, y, H + 2.5), .26, 'timber', False); [b.beam((x, y, H + 1.6), (x + s * .8, y, H + 2.4), .15, 'timber', False) for s in (-1, 1) if x0 <= x + s * .8 <= x1 and not lod]
        b.wall(*(((x0, y), (x1, y)) if y == y0 else ((x1, y), (x0, y))), H, H + 1.05, 'tar'); b.wall(*(((x1, y + .06), (x0, y + .06)) if y == y0 else ((x0, y - .06), (x1, y - .06))), H, H + 1.05, 'tar')
    for x, a, d in ((x0, (x0, y1), (x0, y0)), (x1, (x1, y0), (x1, y1))): b.wall(a, d, H, H + 1.05, 'tar'); b.tri((*a, H + 2.6), (*d, H + 2.6), (x, (y0 + y1) / 2, H + 5.6), 'tar'); b.beam((x, y0, H + 2.5), (x, y1, H + 2.5), .28, 'timber', False)
    b.roof((x0, y0, 0), (x1, y1, H + 2.65), 3.0, 'redtile', 'x', .9, .7, edge='timber')
    if not lod: b.block((-11, 3.3, H + 5.2), (7, 5.1, H + 6.1), 'tar'); b.roof((-11, 3.3, 0), (7, 5.1, H + 6.1), .6, 'redtile', 'x', .3, .3, .1, edge='timber')
    # stack at the back, joined to the kiln by its flue; coal store with a hoist to the firing floor at the right end
    b.block((-3.4, 10.0, -SKIRT), (-.6, 13.2, 1.9), 'brick', 'stonecap'); b.block((-3.9, 12.6, -SKIRT), (-.1, 16.4, 3.2), 'brick', 'stonecap'); kit.empty('smoke_origin_1', b.chimney(-2.0, 14.5, 3.2, 31.0, 2.9, 'brick', sides=10))
    b.block((14.6, 4.8, -SKIRT), (20.4, 5.1, 1.7), 'rubble', 'stonecap'); b.block((20.1, .4, -SKIRT), (20.4, 4.8, 1.7), 'rubble', 'stonecap'); heap(b, 17.4, 2.9, 2.6, 2.0, 1.9, 'char', 5)
    low, beam = Vector((13.9, 3.0, 1.6)), Vector((13.9, 3.0, H + 2.4)); b.beam((x1 - .1, 3.0, H + 2.4), beam + Vector((.3, 0, 0)), .24); b.beam((x1, 3.0, H + 1.2), beam - Vector((.4, 0, .1)), .15, 'timber', False); s = kit.part('slide_hook', low, (0, 0, 1), .45, 1.1); b.bar(beam, low + Vector((0, 0, .7)), .06, 'iron', 3, ends=(kit.still, s.move)); s.bar(low - Vector((0, 0, .4)), low + Vector((0, 0, .35)), .85, 'iron', 7 if not lod else 5, True, 'char', taper=1.15); b.stairs((-19.6, 1.8, 0), (-15.9, 1.8, H), 1.1, 11)
    # press house with the clay incline
    b.house((17.6, -13.0, 0), (24.4, -5.6, 4.8), 2.4, 'brick', 'redtile', 'rubble', 'y', .4, {'left': [('gate', .6, .4, 2.4, 2.7)], 'front': [('window', -1.7, 1.4, 1.0, 1.4), ('window', 1.7, 1.4, 1.0, 1.4)], 'back': [('dark', 0, 4.1, 1.5, 1.4)]}, corners=False)
    conveyor(kit, (21.0, 7.0, .7), (21.0, -5.9, 4.6), 1.1, legs=3); heap(b, 21.2, 8.6, 3.8, 2.8, 2.6, 'clay', 3)
    # drying shed with racks of green bricks, tub track from the press to the kiln
    for k, x in enumerate((-17.5, -1.2)): b.frame_shed((x, -13.0, 0), (x + 14.6, -8.2, 2.7), 1.5, 'redtile', 5, eave=.8); [b.block((x + .8 + i * 2.8, -12.3, .1), (x + 2.9 + i * 2.8, -8.9, 1.9), 'plank', 'clay') for i in range(5 if not lod else 0)]; b.block((x + .8, -12.3, .1), (x + 14, -8.9, 1.9), 'plank', 'clay') if lod else None
    b.track((-18.5, -5.2), (16.8, -5.2), 0, .7); cart = kit.part('slide_carriage', (-1, -5.2, .3), (1, 0, 0), .20, 8.0); tubs(cart, [(-1, -5.2, .1), (1.9, -5.2, .1)], 'clay')
    for k in range(4):                                                 # finished bricks for the wagon
        x = -16.6 + k * 2.9; r = kit.part(f'reveal_pile_{k + 1}', (x, -16.4, -.2), (0, 0, 1), 0, (.03, .28, .53, .78)[k]); r.block((x - 1.1, -17.3, -.7), (x + 1.1, -15.5, 1.35), 'brick', 'brick_cap'); r.block((x - .9, -17.1, 1.35), (x + .5, -15.9, 1.75), 'brick', 'brick_cap') if not lod else None
    kit.empty('rail_side', (0, -19.5, 0)); kit.empty('worker_1', (-6.2, -6.6, 0)); kit.empty('worker_2', (-3.4, -15.6, 0))


def headframe(kit, x, y, floor, top, back=1.0, span=3.6, radius=1.9):
    """Four raking legs, cross bracing and sheave platform; two sheaves turn opposite ways. Returns the sheave axle height."""
    b = kit.base; lod = kit.lod
    for sx in (-1, 1):
        for sy in (-1, 1): b.beam((x + sx * span, y + sy * span, -SKIRT if floor <= 0 else floor), (x + sx * 1.5, y + sy * 1.35, top), .42, 'timber', False)
        b.beam((x + sx * 1.9, y + back * 11.0, -SKIRT), (x + sx * 1.4, y + back * 1.4, top - .4), .46, 'timber', False)
    n = 4 if not lod else 2
    for k in range(1, n + 1):
        at = lambda f: (span + (1.5 - span) * f, span + (1.35 - span) * f, floor + (top - floor) * f); a, d, z = at(k / (n + .3)); a0, d0, z0 = at((k - 1) / (n + .3))
        for s in (-1, 1):
            b.beam((x - a, y + s * d, z), (x + a, y + s * d, z), .24, 'timber', False); b.beam((x + s * a, y - d, z), (x + s * a, y + d, z), .24, 'timber', False)
            if not lod: b.beam((x - a0, y + s * d0, z0 + .1), (x + a, y + s * d, z), .17, 'timber', False); b.beam((x + a0, y + s * d0, z0 + .1), (x - a, y + s * d, z), .17, 'timber', False); b.beam((x + s * a0, y - d0, z0 + .1), (x + s * a, y + d, z), .17, 'timber', False); b.beam((x + s * a0, y + d0, z0 + .1), (x + s * a, y - d, z), .17, 'timber', False)
    b.block((x - 2.3, y - 2.1, top), (x + 2.3, y + 2.1, top + .2), 'timber', bottom=True); b.railing((x - 2.2, y - 2.0), (x + 2.2, y - 2.0), top + .2, 3); axle = top + .5 + radius
    for i, sx in enumerate((-.85, .85)):
        p = Vector((x + sx, y, axle)); w = kit.part('spin_headframe_wheel' + ('' if i == 0 else '_2'), p, (1, 0, 0), 1.5 if i == 0 else -1.5); w.wheel(tuple(p), 'x', radius, .22, 'iron', 8 if not lod else 3, 16 if not lod else 8, .16, .42)
        for s in (-.42, .42) if not lod else (0,): b.beam((x + sx + s, y - 1.3, top + .2), (x + sx + s, y, axle), .15, 'timber', False); b.beam((x + sx + s, y + 1.3, top + .2), (x + sx + s, y, axle), .15, 'timber', False)
    return axle


def colliery(kit, lod):
    """Pit: cages rise in the headframe on the heapstead; ropes run over the sheaves into the winding house behind. Tubs cross the
    gangway to the screens, whose chutes end above the wagons. The stack stands on the boiler house beside the engine."""
    b = kit.use(['brown_brick', 'slate', 'ashlar', 'iron_roof', 'tar'], ['arched', 'gate', 'door'], ['iron', 'steel', 'coal', 'plank', 'rope']); hx, hy, deck, top = 0.0, -7.0, 5.4, 21.0
    b.block((hx - 5.0, hy - 4.6, -SKIRT), (hx + 5.0, hy + 4.6, deck), 'brown_brick', 'timber'); S = (hx - 5.0, hy - 4.6), (hx + 5.0, hy - 4.6); b.opening(*S, 'gate', 0, .1, 2.6, 3.0, frame='stonecap'); [b.opening(*S, 'arched', u, 1.4, 1.1, 1.9, frame='stonecap') for u in (-3.3, 3.3)]; [b.opening((hx + 5.0, hy - 4.6), (hx + 5.0, hy + 4.6), 'arched', u, 1.4, 1.1, 1.9, frame='stonecap') for u in (-2.4, 2.4)]
    b.railing((hx - 4.8, hy - 4.4), (hx + 4.8, hy - 4.4), deck, 6); b.railing((hx + 4.8, hy - 4.4), (hx + 4.8, hy + 4.4), deck, 6); axle = headframe(kit, hx, hy, deck, top); b.stairs((hx + 5.6, hy + 9.0 - .4, 0), (hx + 5.6, hy + 2.6, deck), 1.0, 12)
    for sx in (-.85, .85): b.bar((hx + sx, hy - 1.88, axle), (hx + sx, hy - 1.88 * .5, deck + 2.4), .06, 'iron', 3)
    cage = kit.part('slide_cage', (hx, hy, deck + 1.2), (0, 0, 1), .35, 1.0); cage.block((hx - 1.5, hy - 1.4, deck + .3), (hx - .2, hy + 1.0, deck + 2.5), 'iron', 'iron')
    # winding engine house: two rope slots high in the gable that faces the shaft
    wy = hy + 17.5; b.house((-5.2, wy, 0), (5.2, wy + 12.0, 8.2), 3.4, 'brown_brick', 'slate', 'ashlar', 'y', .6, {'front': [('gate', 0, .6, 2.2, 2.9)] + [('arched', u, 1.6, 1.2, 2.6) for u in (-3.3, 3.3)], 'right': [('arched', u, 1.6, 1.3, 3.0) for u in (-4, 0, 4)], 'left': [('arched', u, 1.6, 1.3, 3.0) for u in (0, 4)], 'back': [('arched', u, 1.6, 1.3, 3.0) for u in (-2.6, 2.6)]}, corners=False, frame='stonecap')
    for sx in (-.85, .85): b.opening((-5.2, wy), (5.2, wy), 'dark', sx, 7.4, .5, 1.5, frame='stonecap'); b.bar((hx + sx, hy + 1.0, axle + 1.62), (hx + sx, wy + .1, 8.2), .06, 'iron', 3)
    # boiler house with its stack
    b.house((-17.0, wy + .6, 0), (-5.3, wy + 9.6, 4.4), 2.4, 'brown_brick', 'iron_roof', 'ashlar', 'x', .5, {'front': [('gate', u, .3, 1.9, 2.6) for u in (-3.2, 0, 3.2)], 'left': [('arched', 0, 1.4, 1.1, 1.8)]}, corners=False, frame='stonecap'); b.block((-17.2, wy + 9.4, -SKIRT), (-13.2, wy + 13.4, 5.2), 'brown_brick', 'stonecap'); kit.empty('smoke_origin_1', b.chimney(-15.2, wy + 11.4, 5.2, 30.0, 3.0, 'brown_brick', sides=10)); kit.empty('steam_origin_1', (-3.6, wy + 3.0, 12.2)); b.bar((-3.6, wy + 3.0, 9.0), (-3.6, wy + 3.0, 12.0), .28, 'iron', 6); heap(b, -11.2, wy - 1.9, 3.4, 1.5, 1.6, 'coal', 4)
    # gangway to the screens, which stand on posts over the siding
    sx0, sx1, sy0, sy1 = -20.0, -11.4, -14.6, -7.4
    for y in (-7.9, -10.6): b.beam((hx - 5.0, y, deck - .2), (sx1, y, deck - .2), .3, 'timber', False)
    b.strip([(sx1, -10.7, deck), (hx - 5.0, -10.7, deck), (hx - 5.0, -7.8, deck), (sx1, -7.8, deck)], 'timber', (0, .8)); b.railing((sx1, -10.7), (hx - 5.0, -10.7), deck, 3); [b.beam((-8.2, y, -SKIRT), (-8.2, y, deck - .3), .3, 'timber', False) for y in (-7.9, -10.6)]; b.track((sx1, -9.2), (hx - 1.6, -9.2), deck, .7, True); t = kit.part('slide_carriage', (-6, -9.2, deck), (1, 0, 0), .3, 2.6); tubs(t, [(-7.2, -9.2, deck), (-5.2, -9.2, deck)], 'coal', 'x', .8)
    for x in (sx0 + .3, (sx0 + sx1) / 2, sx1 - .3): [b.beam((x, y, -SKIRT), (x, y, deck - .5), .36, 'timber', False) for y in (sy0 + .3, sy1 - .3)]; b.beam((x, sy0 + .3, 1.2), (x, sy1 - .3, deck - .8), .18, 'timber', False) if x != sx0 + .3 and False else None
    b.block((sx0, sy0, deck - .5), (sx1, sy1, deck + 3.0), 'iron_roof', bottom=True); b.tri((sx0, sy1, deck + 3.0), (sx0, sy0, deck + 3.0), (sx0, (sy0 + sy1) / 2, deck + 4.9), 'iron_roof'); b.tri((sx1, sy0, deck + 3.0), (sx1, sy1, deck + 3.0), (sx1, (sy0 + sy1) / 2, deck + 4.9), 'iron_roof'); b.roof((sx0, sy0, 0), (sx1, sy1, deck + 3.0), 1.9, 'slate', 'x', .4, .4); G = (sx0, sy0), (sx1, sy0)
    [b.opening(*G, 'arched', u, deck + .9, 1.1, 1.5, frame=None) for u in (-2.8, 0, 2.8)]; b.opening((sx1, sy0), (sx1, sy1), 'dark', 1.8, deck, 2.2, 2.3, frame='timber', sill=False)
    for u in (-17.9, -13.5):                                           # chutes through the front, lips above the wagons
        q = [(u - .7, sy0 + .1, deck - .3), (u + .7, sy0 + .1, deck - .3), (u + .5, sy0 - 2.0, 3.3), (u - .5, sy0 - 2.0, 3.3)]; b.sheet_both(q[::-1], 'iron', .06); [b.sheet_both([q[i], q[j], tuple(Vector(q[j]) + Vector((0, 0, .5))), tuple(Vector(q[i]) + Vector((0, 0, .6)))], 'iron', .05) for i, j in ((0, 3), (1, 2))]; c = kit.part('scroll_conveyor' + ('' if u < -15 else '_2'), (u, sy0 - 1, 4), (0, -1, -.5), .12); low, high = kit.sheet.row('belt'); c.add([(u - .6, sy0, deck - .22), (u - .45, sy0 - 1.95, 3.38), (u + .45, sy0 - 1.95, 3.38), (u + .6, sy0, deck - .22)], [(0, low), (1, low), (1, high), (0, high)])
    b.track((-24.0, sy0 - 2.3), (20.0, sy0 - 2.3), 0, 1.435); [wagon(b, x, sy0 - 2.3, .12, 'coal') for x in (-18.4, -12.8) + ((-6.8,) if not lod else ())]
    kit.empty('rail_side', (0, -21.0, 0)); kit.empty('worker_1', (6.4, -14.4, 0)); kit.empty('worker_2', (-8.8, -14.2, 0))


def rhine_mine(kit, lod):
    """Adit into the hillside: tubs come out of the portal, tip into the breaker house on posts; the chute fills the wagon below.
    Needs rising ground behind the portal; the rock mass reaches 2 m below the floor."""
    b = kit.use(['slatestone', 'tar', 'slate'], ['window', 'door', 'gate'], ['iron', 'steel', 'ore', 'plank', 'char'], facade=2)
    b.block((-3.0, -1.6, -SKIRT), (3.0, .6, 4.6), 'slatestone', 'stonecap'); [b.block((x0, -1.4, -SKIRT), (x1, .4, z), 'slatestone', 'stonecap') for x0, x1, z in ((-6.0, -3.0, 3.0), (3.0, 6.0, 3.0), (-8.4, -6.0, 1.6), (6.0, 8.4, 1.6))]; b.quad([(-1.35, -1.64, 0), (1.35, -1.64, 0), (1.35, -1.64, 2.7), (-1.35, -1.64, 2.7)], 'dark')
    for x in (-1.5, 1.5): b.beam((x, -1.75, -.4), (x * .92, -1.75, 2.8), .32)
    b.beam((-1.8, -1.75, 2.95), (1.8, -1.75, 2.95), .36); deck = 4.2
    # track leaves the adit level, then the load rides an incline to the tipping floor
    b.track((0, -1.7), (0, -14.6), 0, .7); cart = kit.part('slide_carriage', (0, -7, .2), (0, 1, 0), .24, 3.6); tubs(cart, [(0, -5.4, .1), (0, -7.6, .1)], 'ore', 'y'); conveyor(kit, (-1.4, -11.4, .8), (-7.2, -11.4, deck + 1.3), .9, legs=2); b.block((-1.7, -12.3, -SKIRT), (-.75, -10.5, .75), 'slatestone', 'plank')
    x0, x1, y0, y1 = -13.6, -7.0, -14.6, -8.4
    for x in (x0 + .25, x1 - .25): [b.beam((x, y, -SKIRT), (x, y, deck), .34, 'timber', False) for y in (y0 + .25, y1 - .25)]
    if not lod: b.beam((x0 + .25, y0 + .25, .8), (x0 + .25, y1 - .25, deck - .3), .2, 'timber', False); b.beam((x1 - .25, y1 - .25, .8), (x1 - .25, y0 + .25, deck - .3), .2, 'timber', False); b.beam((x0 + .25, y1 - .25, .8), (x1 - .25, y1 - .25, deck - .3), .2, 'timber', False)
    b.block((x0, y0, deck), (x1, y1, deck + 3.0), 'tar', bottom=True); [b.tri(*q, 'tar') for q in (((x0, y1, deck + 3.0), (x0, y0, deck + 3.0), (x0, -11.5, deck + 5.0)), ((x1, y0, deck + 3.0), (x1, y1, deck + 3.0), (x1, -11.5, deck + 5.0)))]; b.roof((x0, y0, 0), (x1, y1, deck + 3.0), 2.0, 'slate', 'x', .4, .4); b.opening((x1, y0), (x1, y1), 'dark', 0, deck + .4, 1.5, 1.7, frame='timber', sill=False); [b.opening((x0, y0), (x1, y0), 'window', u, deck + 1.1, .9, 1.2, frame='timber') for u in (-1.9, 1.9)]
    q = [(-11.0, y0 + .1, deck - .1), (-9.6, y0 + .1, deck - .1), (-9.8, y0 - 2.0, 2.75), (-10.8, y0 - 2.0, 2.75)]; b.sheet_both(q[::-1], 'iron', .06); [b.sheet_both([q[i], q[j], tuple(Vector(q[j]) + Vector((0, 0, .5))), tuple(Vector(q[i]) + Vector((0, 0, .6)))], 'iron', .05) for i, j in ((0, 3), (1, 2))]; wagon(b, -10.3, y0 - 2.4, .12, 'ore'); b.track((-14.5, y0 - 2.4), (13.5, y0 - 2.4), 0, 1.435)
    # smithy and mine office beside the track
    b.house((5.4, -11.6, 0), (12.8, -5.6, 3.6), 2.6, 'slatestone', 'slate', 'slatestone', 'x', .4, {'front': [('door', -2.0, .3, 1.05, 2.1), ('window', .4, 1.2, 1.0, 1.3), ('window', 2.4, 1.2, 1.0, 1.3)], 'left': [('gate', 0, .3, 2.0, 2.4)], 'back': [('window', 0, 1.2, 1.0, 1.3)]}, corners=False, trim='timber', frame='stonecap'); kit.empty('smoke_origin_1', b.chimney(11.4, -8.0, 4.6, 7.6, .7, 'slatestone')); heap(b, 3.4, -13.4, 1.7, 1.2, .9, 'char', 4)
    kit.empty('rail_side', (0, -19.5, 0)); kit.empty('worker_1', (2.4, -4.6, 0)); kit.empty('worker_2', (-5.4, -15.4, 0))
