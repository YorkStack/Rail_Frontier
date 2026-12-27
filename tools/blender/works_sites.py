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
    b.opening(*F, 'gate', 6.2, f, 2.6, 2.8); b.block((4.6, y0 - 1.8, -SKIRT), (7.8, y0 - e, f), 'rubble', 'timber'); b.stairs((9.3, y0 - .95, 0), (7.8, y0 - .95, f), 1.2, 2) if not lod else None   # cart dock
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
    b.heap((-11.5, y1 + 2.4, -.5), 2.2, 1.7, 2.0, 'sawdust', 9 if not lod else 5, 2); b.block((-12.0, y1, 1.9), (-11.0, y1 + 1.3, 2.5), 'plank', bottom=True) if not lod else None; kit.empty('rail_side', (0, -14, 0)); kit.empty('worker_1', (-12.6, -6.6, 0)); kit.empty('worker_2', (8, -7.6, 0))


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


def heap(part, x, y, rx, ry, h, tex, seed=1): part.heap((x, y, -.7), rx, ry, h + .7, tex, 10 if not part.lod else 6, seed, 2 if not part.lod else 1)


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
    b.block((-1.7, y0 - .12, h - .2), (1.7, y0 + 2.4, h + 1.85), 'yellow_brick'); b.tri((-1.7, y0 - .12, h + 1.85), (1.7, y0 - .12, h + 1.85), (0, y0 - .12, h + 2.95), 'yellow_brick'); b.roof((-1.7, y0 - .12, 0), (1.7, y0 + 3.25, h + 1.85), 1.1, 'slate', 'y', .35, .75, .12)
    L = (-1.7, y0 - .12), (1.7, y0 - .12); b.opening(*L, 'door', 0, h + .3, 1.2, 1.9); [b.opening(*F, 'door', 0, z, 1.3, 2.1) for z in (4.1, 7.0)]; swing_gate(kit, *F, 0, f, 2.0, 2.4); [b.opening(*F, 'gate', u, f, 2.0, 2.4) for u in (-6.6, 6.6)]
    beam = Vector((0, y0 - 1.35, h + 2.62)); b.beam((0, y0 + .2, beam.z), beam - Vector((0, .15, 0)), .24, 'timber'); low = Vector((0, y0 - 1.35, 5.2)); s = kit.part('slide_hook', low, (0, 0, 1), .5, 2.7); b.bar(beam, low + Vector((0, 0, .7)), .06, 'rope', 3, ends=(kit.still, s.move))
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
            for t in (-1, 1): b.beam((o, m + t * 4.1, h + .2), (o, m + t * 2.55, h + 2.1), .16, caps=False); b.beam((o, m + t * 1.9, h + 2.3), (o, m + t * .15, h + 4.1), .15, caps=False)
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
    b = kit.use(['plaster', 'grey', 'browntile', 'rubble'], ['window', 'gate', 'door'], ['straw', 'dung', 'iron', 'plank'])
    b.house((-13.2, -5.0, 0), (-4.4, 9.4, 5.0), 4.4, 'grey', 'browntile', 'rubble', 'y', .6, {'right': [('gate', -2.6, .3, 3.4, 3.6), ('gate', 3.0, .3, 2.4, 2.8)], 'front': [('gate', 0, .3, 2.6, 3.0), ('door', 0, 6.0, 1.2, 1.5)], 'left': [('gate', 2.6, .3, 3.4, 3.6)]})
    b.house((-4.3, 3.6, 0), (4.6, 9.2, 3.2), 2.5, 'plaster', 'browntile', 'rubble', 'x', .5, {'front': [('door', -2.6, .4, 1.1, 2.1), ('window', -.4, 1.3, .8, .9), ('door', 2.0, .4, 1.1, 2.1), ('window', 3.7, 1.3, .8, .9)], 'back': [('window', u, 1.4, .8, .9) for u in (-3, 0, 3)]}, corners=False)
    b.house((4.7, -2.6, 0), (12.6, 9.4, 5.6), 3.7, 'plaster', 'browntile', 'rubble', 'y', .5, {'left': [('door', 3.0, .5, 1.05, 2.1)] + [('window', u, 1.3, .95, 1.3) for u in (-4.4, -.8, 1.2)] + [('window', u, 3.9, .95, 1.25) for u in (1.2, 3.2)], 'front': [('window', u, z, .95, 1.3) for u in (-2, 2) for z in (1.3, 3.9)] + [('window', 0, 6.2, .85, 1.1)], 'right': [('window', u, z, .95, 1.3) for u in (-4, 0, 4) for z in (1.3, 3.9)], 'back': [('window', u, 3.9, .95, 1.3) for u in (-2, 2)]}, corners=False)
    top = b.chimney(8.65, 5.6, 8.2, 10.9, .75, 'rubble'); kit.empty('smoke_origin_1', top)
    b.block((-2.8, -.6, -SKIRT), (1.2, 2.2, .5), 'rubble', 'dung'); heap(b, -.8, .8, 1.7, 1.1, 1.3, 'dung', 5)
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
        for i in range(3) if not lod else (): p0, p1 = y1 - (y1 - y0) * i / 3, y1 - (y1 - y0) * (i + 1) / 3; b.quad([(a - .02, p0, h), (a - .02, p1, h), (m - .02, p1, q), (m - .02, p0, q)], 'factory')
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
def cliff(b, x0, x1, y, depth, height, seed=1, tex='rock', benches=1, cols=9, jag=.7, top='turf'):
    """Worked rock face looking to -Y at the foot of a grassed slope that falls to the ground at the back and both sides."""
    rng = np.random.default_rng(seed); n = cols if not b.lod else max(4, cols // 2); xs = np.linspace(x0, x1, n + 1); xs[1:-1] += rng.uniform(-.25, .25, n - 1) * (x1 - x0) / n; low = -SKIRT - .3
    crown = lambda t: height * (1 - abs(2 * t - 1) ** 3.2 * .82); steps = benches + 1; levels = []
    for k in range(steps * 2 + 1):                                     # face, bench, face ... from the foot to the crest
        level = (k + 1) // 2; back = (k // 2) * depth * .16; levels.append([(x, y + back + rng.uniform(-jag, jag) * (0 if k == 0 else 1) * (.4 if k % 2 == 0 else 1), low if k == 0 else crown((x - x0) / (x1 - x0)) * min(1, level / steps) * rng.uniform(.94, 1.05)) for x in xs])
    for k in range(steps * 2 - 1 + 1 - 1):
        for i in range(n): q = [levels[k][i], levels[k][i + 1], levels[k + 1][i + 1], levels[k + 1][i]]; b.strip(q, tex if k % 2 == 0 else ('gravel_row' if False else tex), (xs[i] / 8, xs[i + 1] / 8), rise=3.2)
    crest = levels[steps * 2 - 1]; mids = [(q[0], y + depth * .62, q[2] * .80 + rng.uniform(-.2, .2)) for q in crest]
    for i in range(n):
        p, q = crest[i], crest[i + 1]; b.strip([p, q, mids[i + 1], mids[i]], top, (xs[i] / 8, xs[i + 1] / 8)); b.strip([mids[i], mids[i + 1], (q[0], y + depth, low), (p[0], y + depth, low)], top, (xs[i] / 8, xs[i + 1] / 8))
    for i, sign in ((0, -1), (n, 1)):
        p = crest[i]; m = mids[i]; o = p[0] + sign * depth * .30; q = [(o, y + depth * .1, low), (o, y + depth * .8, low), m, p]; b.strip(q if sign > 0 else [q[1], q[0], q[3], q[2]], top, (0, depth / 10)); side = [levels[k][i] for k in range(steps * 2)]; corner = (o, y + depth * .1, low); v0, v1 = b.kit.sheet.row(tex)
        for a, c in zip(side, side[1:]): T = [a, corner, c]; b.add(T if sign > 0 else [T[1], T[0], T[2]], [(q[1] / 8 % 1, v0 + (v1 - v0) * min(1, max(0, (q[2] - low) / (height + 2)))) for q in (T if sign > 0 else [T[1], T[0], T[2]])])   # closes the stepped edge of the benches
        T = [(o, y + depth * .8, low), (p[0], y + depth, low), m]; b.add(T if sign > 0 else [T[1], T[0], T[2]], [(0, b.kit.sheet.row(top)[0]), (.3, b.kit.sheet.row(top)[0]), (.15, b.kit.sheet.row(top)[1])])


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
    Needs rising ground behind the portal; the grassed rock knoll reaches 2 m below the floor."""
    b = kit.use(['slatestone', 'tar', 'slate', 'darkrock', 'turf'], ['window', 'door', 'gate'], ['iron', 'steel', 'ore', 'plank', 'char']); cliff(b, -11.0, 11.0, .3, 11.5, 9.0, 4, 'darkrock', 1, 11)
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


def quarry(kit, lod):
    """Benched face, a braced derrick that reaches from the lower bench to the tub line, and a crusher fed by the incline.
    Crushed stone leaves over the loading bin into wagons. Needs rising ground behind."""
    b = kit.use(['rock', 'turf', 'iron_roof', 'slate', 'rubble'], ['window', 'gate', 'door'], ['iron', 'steel', 'gravel', 'plank', 'rope', 'char']); cliff(b, -23.0, 12.0, 4.0, 15.0, 13.0, 9, 'rock', 2, 15, 1.0)
    rng = np.random.default_rng(3)
    for k in range(12 if not lod else 4): x = -20 + k * (2.7 if not lod else 8); r = rng.uniform(.5, 1.0); b.heap((x, 2.6 + rng.uniform(-1, 1), -.5), r, r * .8, .5 + r * .8, 'gravel', 6, k + 1, 1)
    # derrick: mast between two raking stiff legs tied to sleepers
    dx, dy = -13.0, -3.0; b.block((dx - 1.0, dy - 1.0, -SKIRT), (dx + 1.0, dy + 1.0, .4), 'rubble', 'stonecap'); b.beam((dx, dy, .4), (dx, dy, 10.6), .46)
    for ex, ey in ((dx - 6.0, dy + 5.2), (dx + 6.0, dy + 5.2)): b.beam((ex, ey, -.9), (dx, dy, 10.2), .3, caps=False); b.beam((dx, dy, .25), (ex, ey, .0), .3, caps=False)
    slew = ((dx, dy, 0), .09, 1.15); foot = Vector((dx, dy - .45, 1.3)); tip = Vector((dx, dy - 8.2, 8.6)); jib = kit.part('swing_jib', (dx, dy, 1.2), (0, 0, 1), .09, 1.15); boom = kit.part('swing_boom', foot, (1, 0, 0), .17, .07, 0, slew); jib.bar((dx, dy, .9), (dx, dy, 1.5), .95, 'iron', 8 if not lod else 5, True); boom.beam(foot, tip, .32)
    arc = Vector((1, 0, 0)).cross(tip - foot) * .07; way = arc + Vector((0, 0, 1.7)); low = tip - Vector((0, 0, 4.9)); hook = kit.part('slide_hook', low, way, .17, way.length, 0, slew); jib.bar((dx, dy, 10.4), tip, .06, 'rope', 3, ends=(jib.move, boom.move)); jib.bar(tip, low, .06, 'rope', 3, ends=(boom.move, hook.move)); hook.bar(low - Vector((0, 0, .3)), low, .22, 'iron', 5, True); hook.block((low.x - .7, low.y - .5, low.z - 1.3), (low.x + .7, low.y + .5, low.z - .4), 'gravel', bottom=True); [hook.bar((low.x + s * .65, low.y, low.z - .42), low, .05, 'iron', 3) for s in (-1, 1)]
    b.bar((dx - .7, dy + .9, .75), (dx + .7, dy + .9, .75), .5, 'rope', 7, True); [b.beam((dx + s * .75, dy + .9, .3), (dx + s * .75, dy + .9, 1.1), .16, 'timber', False) for s in (-1, 1)]
    b.track((-22, -10.6), (4.5, -10.6), 0, .7); cart = kit.part('slide_carriage', (-9, -10.6, .2), (1, 0, 0), .18, 6.0); tubs(cart, [(-10.2, -10.6, .1), (-7.9, -10.6, .1)], 'gravel', 'x', 1.1)
    # crusher house on a masonry base, engine shed with stack, incline in, bin out
    cx0, cx1, cy0, cy1 = 12.6, 19.6, -11.0, -4.0; b.house((cx0, cy0, 0), (cx1, cy1, 7.4), 2.2, 'iron_roof', 'slate', 'rubble', 'y', 2.4, {'right': [('window', 0, 4.4, 1.0, 1.4)], 'front': [('window', 0, 5.0, 1.0, 1.4)], 'left': [('dark', -1.2, 5.0, 1.5, 1.5)]}, corners=False, frame='timber'); conveyor(kit, (4.6, -8.7, .9), (12.7, -8.7, 5.5), 1.0, legs=3); b.block((4.0, -9.7, -SKIRT), (5.2, -7.7, .8), 'rubble', 'plank')
    b.house((14.0, -3.9, 0), (19.4, .4, 3.2), 1.4, 'iron_roof', 'slate', 'rubble', 'x', .4, {'right': [('gate', 0, .3, 1.9, 2.3)]}, corners=False); kit.empty('smoke_origin_1', b.chimney(15.6, -1.4, 3.6, 9.4, .85, 'rubble', sides=7)); fw = Vector((20.1, -5.4, 1.9)); w = kit.part('spin_wheel', fw, (1, 0, 0), 1.7); w.wheel(tuple(fw), 'x', 1.35, .24, 'iron', 6 if not lod else 3, 12 if not lod else 7, .17, .6); b.block((20.5, -5.9, -SKIRT), (20.95, -4.9, 1.8), 'rubble', 'stonecap')
    for x in (13.6, 18.6): [b.post(x, y, 3.3, .3) for y in (-14.6, -11.4)]
    b.block((13.2, -14.9, 3.2), (19.0, -11.1, 5.2), 'plank', 'gravel', True); q = [(15.4, -14.85, 3.5), (16.8, -14.85, 3.5), (16.7, -16.2, 2.65), (15.5, -16.2, 2.65)]; b.sheet_both(q[::-1], 'iron', .06); b.track((2.0, -16.6), (22.5, -16.6), 0, 1.435); wagon(b, 16.1, -16.6, .12, 'gravel')
    kit.empty('rail_side', (0, -20, 0)); kit.empty('worker_1', (-16.4, -8.4, 0)); kit.empty('worker_2', (3.0, -8.8, 0))


def dome(part, x, y, z0, z1, r, tex, sides=12, cap=.45):
    """Upright plated cylinder with a domed head."""
    n = sides if not part.lod else 6; low, high = part.kit.sheet.row(tex); rows = max(1, round((z1 - z0) / 3.6)) if not part.lod else 1
    ring = [(r, z0 + (z1 - z0) * k / rows) for k in range(rows + 1)] + ([(r * .72, z1 + r * cap * .72), (r * .25, z1 + r * cap)] if not part.lod else [(r * .3, z1 + r * cap)])
    lathe(part, x, y, ring, tex, n)


def lathe(part, x, y, ring, tex, n, u=.12):
    """Rings of (radius, height) from bottom to top; closed on top."""
    low, high = part.kit.sheet.row(tex)
    for (r0, q0), (r1, q1) in zip(ring, ring[1:]):
        for i in range(n): t0, t1 = math.tau * i / n, math.tau * (i + 1) / n; part.add([(x + math.cos(t0) * r0, y + math.sin(t0) * r0, q0), (x + math.cos(t1) * r0, y + math.sin(t1) * r0, q0), (x + math.cos(t1) * r1, y + math.sin(t1) * r1, q1), (x + math.cos(t0) * r1, y + math.sin(t0) * r1, q1)], [(i * u, low), ((i + 1) * u, low), ((i + 1) * u, high), (i * u, high)])
    r, q = ring[-1]; part.quad([(x + math.cos(math.tau * i / n) * r, y + math.sin(math.tau * i / n) * r, q) for i in range(n)], 'iron')


def pipe(part, points, w, tex='iron', sides=7):
    for p, q in zip(points, points[1:]): part.bar(p, q, w, tex, sides if not part.lod else 4)
    for p in points[1:-1] if not part.lod else (): d = Vector((0, 0, w * .52)); part.bar(Vector(p) - d, Vector(p) + d, w * 1.1, tex, sides, True)


def steelworks(kit, lod):
    """Blast furnace: skip hoist lifts ore and coke from the stock bins to the bell; stoves heat the blast; iron is tapped into
    the open cast house. Blowing engines and boilers stand behind with their stack. The rolling mill is a separate model."""
    b = kit.use(['brown_brick', 'plate', 'iron_roof', 'ashlar'], ['arched', 'gate', 'door'], ['iron', 'steel', 'fire', 'ore', 'char', 'plank', 'limestone']); fx, fy, top = 0.0, 2.0, 25.0; n = 14 if not lod else 7
    b.bar((fx, fy, -SKIRT), (fx, fy, 1.0), 12.5, 'stonecap', n, True); lathe(b, fx, fy, [(4.3, 1.0), (4.2, 4.6)], 'brown_brick', n); lathe(b, fx, fy, [(3.5, 4.6), (4.5, 8.6), (4.4, 10.0)] + ([(3.9, 13.6), (3.4, 17.6)] if not lod else []) + [(2.8, 22.0), (2.8, 23.0)], 'plate', n)
    for i in range(6 if not lod else 0): t = math.tau * (i + .5) / 6; b.bar((fx + math.cos(t) * 4.95, fy + math.sin(t) * 4.95, 1.0), (fx + math.cos(t) * 4.95, fy + math.sin(t) * 4.95, 9.2), .55, 'iron', 7, False)
    b.bar((fx, fy, 9.2), (fx, fy, 9.7), 11.0, 'iron', n, True); b.bar((fx, fy, 4.9), (fx, fy, 5.5), 9.8, 'iron', n) if not lod else None   # mantle ring and bustle pipe
    b.block((fx - 4.6, fy - 4.6, 23.0), (fx + 4.6, fy + 4.6, 23.3), 'iron', 'plank', True); [b.railing(p, q, 23.3, 4) for p, q in (((-4.5, -2.5), (4.5, -2.5)), ((4.5, -2.5), (4.5, 6.5)), ((4.5, 6.5), (-4.5, 6.5)))]; lathe(b, fx, fy, [(1.9, 23.3), (1.9, 24.6), (.9, 25.8)], 'plate', 9 if not lod else 6); kit.empty('smoke_origin_1', (fx, fy, 26.4))
    # stock bins and the skip hoist at the right
    foot, head = Vector((22.0, 2.0, -.6)), Vector((3.2, 2.0, 25.6)); d = (head - foot).normalized()
    for s in (-.9, .9): b.beam(foot + Vector((0, s, 0)), head + Vector((0, s, 0)), .36, 'iron', False); [b.beam((foot.lerp(head, f).x, 2.0 + s * 1.25, -SKIRT), tuple(foot.lerp(head, f) + Vector((0, s, -.2))), .3, 'iron', False) for f in ((.3, .52, .74) if not lod else ())]
    if not lod:
        for k in range(15): f = (k + .5) / 15; p = foot.lerp(head, f); b.beam(p + Vector((0, -.9, 0)), p + Vector((0, .9, 0)), .14, 'iron', False)
        for f in (.3, .52, .74): p = foot.lerp(head, f); b.beam((p.x, .75, 1.0), (p.x, 3.1, p.z * .7), .14, 'iron', False)
    [b.wheel((head.x + .1, 2.0 + s, head.z + .75), 'y', .7, .14, 'iron', 5 if not lod else 2, 10 if not lod else 5, .12) for s in (-.45, .45) if not lod]; [b.beam((head.x + .1, 2.0 + s, 23.3), (head.x + .1, 2.0 + s, head.z + .8), .22, 'iron', False) for s in (-1.1, 1.1) if not lod]
    mid = foot.lerp(head, .5); skip = kit.part('slide_carriage', mid, d, .17, 11.5); q = d.cross(Vector((0, 1, 0))); q = q if q.z > 0 else -q; o = mid + q * .75; skip.bar(o - d * 1.0, o + d * 1.0, 1.5, 'iron', 4, True, 'ore')
    for k, load in enumerate(('ore', 'char', 'limestone')): y = -10.5 + k * 6.6; b.block((22.6, y, -SKIRT), (31.0, y + .5, 3.2), 'brown_brick', 'stonecap'); b.block((30.6, y + .5, -SKIRT), (31.0, y + 6.6, 3.2), 'brown_brick', 'stonecap'); heap(b, 26.7, y + 3.6, 3.6, 2.6, 2.7, load, k + 2)
    b.block((22.6, 9.3, -SKIRT), (31.0, 9.8, 3.2), 'brown_brick', 'stonecap'); b.track((23.2, -9.6), (23.2, 9.0), 0, .8)
    # three stoves with cold and hot blast mains, dust catcher on the downcomer
    for k in range(3): x = -11.5 - k * 6.2; b.bar((x, 4.0, -SKIRT), (x, 4.0, .6), 5.6, 'stonecap', 8, True) if not lod else None; dome(b, x, 4.0, .6 if not lod else -.5, 17.5, 2.35, 'plate'); b.bar((x, 1.6, 2.2), (x, 0.2, 2.2), .8, 'iron', 7) if not lod else None
    pipe(b, [(-25.0, .2, 2.2), (-6.2, .2, 2.2), (-4.9, 1.0, 5.2)], 1.15); pipe(b, [(-1.8, 3.4, 23.6), (-3.2, 8.0, 26.0), (-5.5, 12.4, 13.0)], 1.25); lathe(b, -5.5, 12.4, [(.5, 1.6), (2.2, 4.4), (2.2, 10.2), (.8, 13.0)], 'plate', 10 if not lod else 6); [b.beam((-5.5 + sx * 1.8, 12.4 + sy * 1.8, -SKIRT), (-5.5 + sx * 1.8, 12.4 + sy * 1.8, 5.2), .3, 'iron', False) for sx in (-1, 1) for sy in (-1, 1) if not lod]
    # cast house: open gables, glowing runner down the pig bed
    x0, x1, y0, y1 = -7.0, 7.0, -21.0, -3.4
    for x in (x0, x1):
        for k in range(5 if not lod else 2): y = y0 + (y1 - y0) * k / (4 if not lod else 1); b.beam((x, y, -SKIRT), (x, y, 7.2), .42, 'iron', False)
        b.beam((x, y0, 7.1), (x, y1, 7.1), .4, 'iron', False); b.wall(*(((x, y1), (x, y0)) if x < 0 else ((x, y0), (x, y1))), -SKIRT, 1.3, 'brown_brick'); b.wall(*(((x + .02, y0), (x + .02, y1)) if x < 0 else ((x - .02, y1), (x - .02, y0))), 0, 1.3, 'brown_brick')
    b.roof((x0, y0, 0), (x1, y1, 7.3), 3.6, 'iron_roof', 'y', .7, .5, edge='iron'); b.tri((x0, y0, 7.3), (x1, y0, 7.3), (0, y0, 10.9), 'iron_roof'); b.tri((x1, y0 + .05, 7.3), (x0, y0 + .05, 7.3), (0, y0 + .05, 10.9), 'iron_roof'); b.block((-1.6, y0 + 2, 10.2), (1.6, y1 - 2, 11.8), 'iron_roof'); b.roof((-1.6, y0 + 2, 0), (1.6, y1 - 2, 11.8), .9, 'iron_roof', 'y', .3, .3, .1, edge='iron'); b.beam((x0, y0, 7.1), (x1, y0, 7.1), .34, 'iron', False)
    b.block((x0 + .3, y0 + .2, -SKIRT), (x1 - .3, y1, .25), 'ashlar', 'char'); glow = kit.part('flicker_furnace', (0, -2.4, 1.8), (0, -1, 0), 2.3, .5); glow.quad([(-.7, -2.34, 1.05), (.7, -2.34, 1.05), (.55, -2.34, 2.3), (-.55, -2.34, 2.3)], 'fire'); b.block((-1.5, -2.6, .2), (-.75, -1.8, 2.9), 'brown_brick'); b.block((.75, -2.6, .2), (1.5, -1.8, 2.9), 'brown_brick'); b.block((-1.5, -2.6, 2.4), (1.5, -1.8, 3.0), 'brown_brick', 'stonecap')
    run = kit.part('flicker_furnace_2', (0, -11, .3), (0, 0, 1), 1.7, .4, 1.3); run.quad([(-.3, -18.5, .31), (.3, -18.5, .31), (.3, -2.4, .33), (-.3, -2.4, .33)], 'fire')
    for k in range(5 if not lod else 2): y = -17.6 + k * (2.6 if not lod else 7); run.quad([(-5.4, y, .32), (5.4, y, .32), (5.4, y + .35, .32), (-5.4, y + .35, .32)], 'fire')
    # blowing engine house and boilers with the stack
    b.house((8.0, 11.0, 0), (24.0, 20.5, 8.4), 3.4, 'brown_brick', 'iron_roof', 'ashlar', 'x', .6, {'front': [('arched', u, 1.6, 1.5, 4.2) for u in (-6, -3, 3, 6)] + [('gate', 0, .6, 2.6, 3.4)], 'back': [('arched', u, 1.6, 1.5, 4.2) for u in (-6, -3, 0, 3, 6)], 'right': [('arched', u, 1.6, 1.5, 4.2) for u in (-2.6, 2.6)]}, corners=False, frame='stonecap'); b.house((-9.0 + 2, 15.0, 0), (7.9, 21.0, 4.6), 2.0, 'brown_brick', 'iron_roof', 'ashlar', 'x', .4, {'back': [('gate', u, .3, 2.0, 2.6) for u in (-4.5, 0, 4.5)]}, corners=False)
    b.block((-12.4, 16.0, -SKIRT), (-7.0, 20.8, 4.4), 'brown_brick', 'stonecap'); kit.empty('smoke_origin_2', b.chimney(-9.7, 18.4, 4.4, 36.0, 3.6, 'brown_brick', sides=10)); pipe(b, [(8.0, 13.0, 6.0), (-24.4, 9.4, 6.0), (-24.4, 4.0, 3.0)], 1.0) if False else None; pipe(b, [(-25.0, .2, 2.2), (-27.4, .2, 2.2), (-27.4, 13.0, 2.2), (-12.4, 17.0, 2.2)], 1.1); kit.empty('smoke_origin_3', (0, -5.9, 13.1)); b.bar((20.0, 15.75, 11.0), (20.0, 15.75, 13.0), .34, 'iron', 7 if not lod else 4, not lod, 'dark'); kit.empty('steam_origin_1', (20.0, 15.75, 13.1))
    # hot metal ladles leave the cast house on standard gauge
    b.track((-14, -23.0), (30, -23.0), 0, 1.435); cart = kit.part('slide_carriage_2', (10, -23.0, .3), (1, 0, 0), .10, 7.0)
    for x in (6.0, 11.0) if not lod else (8.0,): cart.block((x - 1.7, -23.9, .75), (x + 1.7, -22.1, 1.05), 'iron', bottom=True); cart.bar((x, -23.0, 1.0), (x, -23.0, 2.6), 1.75, 'iron', 9 if not lod else 6, True, 'fire', taper=1.18); [cart.bar((x + s, -23.8, .55), (x + s, -22.2, .55), .75, 'iron', 7) for s in (-1, 1) if not lod]
    kit.empty('rail_side', (0, -27, 0)); kit.empty('worker_1', (-3.6, -19.6, .25)); kit.empty('worker_2', (19.8, -4.0, 0))


def rolling_mill(kit, lod):
    """Rolling mill hall that belongs to the blast furnace: reheating furnaces with stacks along the back, glowing bay ends, bar stocks."""
    b = kit.use(['brown_brick', 'iron_roof', 'ashlar'], ['arched', 'gate', 'factory'], ['fire', 'iron', 'steel', 'char', 'plank']); x0, x1, y0, y1, h = -26.0, 26.0, -11.0, 8.0, 8.6
    F, B = ((x0, y0), (x1, y0)), ((x1, y1), (x0, y1)); us = [-22, -16.5, -11, -5.5, 5.5, 11, 16.5, 22]
    b.house((x0, y0, 0), (x1, y1, h), 5.2, 'brown_brick', 'iron_roof', 'ashlar', 'x', .8, {'front': [('arched', u, 2.2, 2.1, 4.8) for u in us], 'right': [('gate', 0, .3, 4.0, 5.2), ('arched', -6, 2.2, 1.8, 4.2), ('arched', 6, 2.2, 1.8, 4.2)], 'left': [('dark', 0, .3, 5.0, 5.6), ('arched', -6, 2.2, 1.8, 4.2), ('arched', 6, 2.2, 1.8, 4.2)]}, corners=False, frame='stonecap', eave=.7); b.opening(*F, 'gate', 0, .3, 3.6, 4.8, frame='stonecap'); m = (y0 + y1) / 2
    b.block((x0 + 3, m - 2.4, h + 4.0), (x1 - 3, m + 2.4, h + 6.4), 'iron_roof'); b.roof((x0 + 3, m - 2.4, 0), (x1 - 3, m + 2.4, h + 6.4), 1.2, 'iron_roof', 'x', .4, .4, .12, edge='iron'); [b.block((x - .3, y0 - .18, .8), (x + .3, y0 + .1, h - .1), 'brown_brick', 'stonecap') for x in np.arange(-24.75, 26, 5.5)] if not lod else None
    b.block((x0 - 5.2, m - .8, -SKIRT), (x0 + .1, m + .8, .62), 'ashlar', 'iron'); [b.bar((x0 - 4.8 + i * .8, m - .75, .66), (x0 - 4.8 + i * .8, m + .75, .66), .22, 'steel', 6) for i in range(7 if not lod else 0)]; glow = kit.part('flicker_furnace', (x0 - 2, m, .9), (0, 0, 1), 2.6, .5); [glow.beam((x0 - 4.4 + i * .5, m + s, .86), (x0 + .05, m + s, .86), .20, 'fire') for i, s in enumerate((-.4, .05, .45))]   # red-hot bars run out on the roller table
    for k, x in enumerate((-15.0, 0.0, 15.0)): b.house((x - 4.0, y1 + .1, 0), (x + 4.0, y1 + 5.0, 3.8), 1.6, 'brown_brick', 'iron_roof', 'ashlar', 'x', .3, {'back': [('gate', 0, .3, 1.8, 2.3)]}, corners=False); b.block((x - 1.5, y1 + 1.6, 3.0), (x + 1.5, y1 + 4.4, 5.4), 'brown_brick', 'stonecap'); kit.empty(f'smoke_origin_{k + 1}', b.chimney(x, y1 + 3.0, 5.4, 30.0 - 2 * k, 2.4, 'brown_brick', sides=9))
    for k in range(3): [b.beam((-20 + k * 14, y0 - 3.4 + i * .5, .12 + (.24 if i % 2 else 0)), (-11 + k * 14, y0 - 3.4 + i * .5, .12 + (.24 if i % 2 else 0)), .22, 'steel', False) for i in range(6 if not lod else 0)]; b.block((-20 + k * 14, y0 - 3.7, -.4), (-11 + k * 14, y0 - .7, .1), 'plank') if not lod else b.block((-20 + k * 14, y0 - 3.7, -.4), (-11 + k * 14, y0 - .7, .5), 'steel')
    kit.empty('rail_side', (0, y0 - 6, 0)); kit.empty('worker_1', (3.4, y0 - 2.6, 0))


def cement_works(kit, lod):
    """1930: crushed stone and coal climb to the kiln tops, clinker is ground in the mill house, cement waits in silos above the rail."""
    b = kit.use(['concrete', 'iron_roof', 'brick', 'sheeting', 'loose'], ['factory', 'gate', 'door'], ['limestone', 'char', 'steel', 'iron', 'cement', 'plank']); n = 14 if not lod else 12                          # fewer sides read as dents in the big shafts
    b.block((-17.0, -2.6, -SKIRT), (4.0, 6.4, 4.2), 'concrete', 'stonecap'); F = (-17.0, -2.6), (4.0, -2.6); [b.opening(*F, 'gate', u, .1, 2.2, 2.7, frame='stonecap') for u in (-7, 0, 7)]
    for k in range(3): x = -13.5 + k * 7.0; lathe(b, x, 1.9, [(2.9, 4.2), (2.75, 11.0), (2.6, 21.0), (2.6, 22.0)] if not lod else [(2.9, 4.2), (2.6, 22.0)], 'concrete', n); [b.bar((x, 1.9, z), (x, 1.9, z + .28), 2 * r + .14, 'iron', n, True, spin=-math.pi / n) for z, r in ((8.0, 2.815), (13.0, 2.72), (18.0, 2.645)) if not lod]; lathe(b, x, 1.9, [(1.6, 24.2), (1.0, 25.4), (.85, 28.0)], 'sheeting', 8 if not lod else 5); kit.empty(f'smoke_origin_{k + 1}', (x, 1.9, 28.4)) if k < 2 else None
    b.block((-17.0, -.9, 22.0), (3.6, 4.7, 22.3), 'iron', 'stonecap', True); b.block((-16.8, -.7, 22.3), (3.4, 4.5, 24.8), 'sheeting', 'iron_roof'); G = (-16.8, -.7), (3.4, -.7); [b.opening(*G, 'factory', u, 22.9, 2.0, 1.3, frame='stonecap') for u in (-7.5, -2.5, 2.5, 7.5)]
    # charging conveyor in a covered gantry from the stone store to the kiln tops
    conveyor(kit, (-37.0, 1.9, 1.0), (-17.0, 1.9, 23.0), 1.4, legs=4, frame='iron', rate=.05); b.block((-39.4, -.6, -SKIRT), (-36.4, 4.4, 1.2), 'concrete', 'plank')
    b.block((-41.0, 5.4, -SKIRT), (-29.0, 5.9, 2.6), 'concrete', 'stonecap'); b.block((-41.4, -7.6, -SKIRT), (-41.0, 5.9, 2.6), 'concrete', 'stonecap'); heap(b, -36.4, -4.6, 4.6, 3.4, 3.8, 'loose', 3); heap(b, -27.4, -6.0, 3.6, 2.8, 2.6, 'char', 6)
    # mill house with north light and the ball mill visible through its open bay
    x0, x1, y0, y1, h = 5.0, 21.0, -3.6, 8.4, 9.0; b.house((x0, y0, 0), (x1, y1, h), 2.6, 'brick', 'iron_roof', 'concrete', 'x', .6, {'front': [('factory', u, 4.6, 2.2, 3.0) for u in (-5.6, -2.0, 1.6, 5.2)] + [('dark', 1.8, .6, 7.6, 3.2)] + [('gate', -5.0, .4, 2.6, 3.2)], 'back': [('factory', u, 1.8, 2.2, 4.4) for u in (-5.6, -1.9, 1.9, 5.6)], 'right': [('factory', -2.6, 4.6, 2.2, 3.0), ('factory', 2.6, 4.6, 2.2, 3.0)]}, corners=False, frame='stonecap')
    mill = kit.part('spin_drum', (14.8, y0 - 1.5, 2.3), (1, 0, 0), .8); mill.bar((11.4, y0 - 1.5, 2.3), (18.2, y0 - 1.5, 2.3), 2.5, 'steel', 12 if not lod else 7, True, 'iron'); [mill.bar((x, y0 - 1.5, 2.3), (x + .4, y0 - 1.5, 2.3), 2.9, 'iron', 12 if not lod else 7, True) for x in (12.2, 17.0)]; [b.block((x - .7, y0 - 2.6, -SKIRT), (x + .7, y0 - .4, .95), 'concrete') for x in (11.3, 18.3)]; b.beam((18.2, y0 - 1.5, 2.3), (19.6, y0 - 1.5, 2.3), .4, 'iron'); b.beam((10.4, y0 - 1.5, 3.4), (10.4, y0 + .1, 5.0), .8, 'iron'); b.beam((10.4, y0 - 1.5, 3.4), (11.4, y0 - 1.5, 2.4), .7, 'iron')
    # silos over the loading track with the packing shed
    for k in range(3): x = 25.4 + k * 5.4; lathe(b, x, 1.0, [(.7, 4.0), (2.5, 6.4), (2.5, 17.0), (2.3, 17.6)], 'concrete', n if not lod else 10); [b.beam((x + sx * 2.0, 1.0 + sy * 2.0, -SKIRT), (x + sx * 2.0, 1.0 + sy * 2.0, 7.0), .55, 'stonecap', False) for sx in (-1, 1) for sy in (-1, 1)]
    b.block((23.0, -.4, 17.6), (38.6, 2.4, 20.0), 'sheeting', 'iron_roof'); b.beam((21.0, 1.0, 11.0), (23.2, 1.0, 18.4), .9, 'iron'); b.house((22.6, -9.6, 0), (38.8, -3.0, 4.6), 1.8, 'sheeting', 'iron_roof', 'concrete', 'x', 1.1, {'front': [('gate', u, 1.1, 2.4, 2.7) for u in (-4.6, 0, 4.6)], 'right': [('factory', 0, 2.2, 1.8, 1.6)]}, corners=False, frame='stonecap'); b.block((22.4, -12.0, -SKIRT), (39.0, -9.7, 1.05), 'concrete', 'stonecap'); [crate(b, 25 + k * 1.3, -11.4, 1.05, .1) if False else b.block((25.6 + k * 1.5, -11.5, 1.05), (26.8 + k * 1.5, -10.5, 1.75), 'cement') for k in range(3)]
    b.track((-24, -15.0), (40, -15.0), 0, 1.435); kit.empty('rail_side', (0, -19, 0)); kit.empty('worker_1', (31.8, -11.0, 1.05))


# ---------- waterside: z = 0 is the bed, water lies at +Y ----------
def slewing_crane(kit, foot, reach, tip_height, mast, name='', rate=.10, angle=1.1, luff=0, hoist=1.2, rope=3.2, tex='timber', w=.26, start=0, lattice=False):
    """Braced slewing crane: mast and jib turn together, the tie holds the boom, rope and hook follow the tip."""
    b = kit.base; lod = kit.lod; foot = Vector(foot); turn = lambda v: Vector((v[0] * math.cos(start) - v[1] * math.sin(start), v[0] * math.sin(start) + v[1] * math.cos(start), v[2])); at = lambda x, y, z: foot + turn((x, y, z)); slew = (foot, rate, angle); jib = kit.part('swing_jib' + name, foot, (0, 0, 1), rate, angle); across = turn((1, 0, 0)); base, tip = at(0, -.25, .25), at(0, -reach, tip_height); arm = kit.part('swing_boom' + name, base, across, rate * 1.9, luff, 0, slew) if luff else jib
    if lattice and not lod:
        side = across * w * 1.5; n = max(5, round(reach / 1.2))
        for s in (-1, 1): arm.beam(base + side * s, tip + side * s * .35, w * .5, tex, False)
        for i in range(n): p, q = base.lerp(tip, i / n), base.lerp(tip, (i + 1) / n); s = 1 if i % 2 else -1; arm.beam(p + side * s * (1 - .65 * i / n), q - side * s * (1 - .65 * (i + 1) / n), w * .28, tex, False)
    else: arm.beam(base, tip, w, tex)
    head = at(0, 0, mast); jib.beam(foot, head, w * 1.25, tex); ends = (jib.move, arm.move) if luff else None; [jib.bar(head + across * s, tip + across * s * .5, .06, 'iron', 3, ends=ends) for s in ((-.14, .14) if not lod else (0,))]
    if not luff and not lod: jib.beam(at(0, 0, mast * .82), base.lerp(tip, .55), w * .7, tex, False)
    if not lod: arm.bar(tip - across * .14, tip + across * .14, .44, 'iron', 9, True)
    arc = across.cross(tip - base) * luff if luff else Vector(); way = Vector((0, 0, hoist)) + arc; low = tip - Vector((0, 0, rope)); hook = kit.part('slide_hook' + name, low, way, rate * (1.9 if luff else 3.7), way.length, 0 if luff else .9, slew); jib.bar(tip, low, .05, 'iron', 3, ends=(arm.move, hook.move)); hook.bar(low - Vector((0, 0, .35)), low, .24, 'iron', 6 if not lod else 4, True); hook.bar(low - Vector((0, 0, .35)), low - Vector((0, .12, .62)), .08, 'iron', 4)
    return jib, arm, hook, tip, at


def coal_staith(kit, lod):
    """Timber coal drops: wagons come over the land end, tip through the deck doors into chutes that reach out over a ship's hatch."""
    b = kit.use(['deck', 'tar', 'slate', 'hull'], ['window', 'door'], ['iron', 'steel', 'coal', 'plank', 'rope']); D, half, L = 12.5, 5.0, 30.0; bays = 12 if not lod else 5; step = 2 * (L - 1) / bays
    for i in range(bays + 1):
        x = -L + 1 + i * step
        for y in (-4.4, 0, 4.4) if not lod else (-4.4, 4.4): b.beam((x, y * 1.16, 0), (x, y, D - .5), .44, 'timber', False)
        b.beam((x, -5.1, D - .35), (x, 5.1, D - .35), .42, 'timber', not lod); b.beam((x, -5.0, 5.4), (x, 5.0, 5.4), .3, 'timber', False)
        if not lod: b.beam((x, -4.95, 5.4), (x, 4.6, D - .9), .22, 'timber', False); b.beam((x, 4.95, 5.4), (x, -4.6, D - .9), .22, 'timber', False)
        if i < bays and not lod: [(b.beam((x, y * 1.06, 5.4), (x + step, y, D - .7), .2, 'timber', False) if i % 2 else b.beam((x, y, D - .7), (x + step, y * 1.06, 5.4), .2, 'timber', False)) for y in (-4.6, 4.6)]
    for y in (-4.75, 4.75): b.beam((-L, y, 5.4), (L, y, 5.4), .28, 'timber', False); b.beam((-L, y, D - .15), (L, y, D - .15), .34)
    b.flat(-L, -half, L, half, D, 'deck'); b.strip([(-L, half, D - .12), (L, half, D - .12), (L, -half, D - .12), (-L, -half, D - .12)], 'timber', (0, 7)); b.railing((-L, -4.8), (L, -4.8), D, 16); [b.railing((p, 4.8), (q, 4.8), D, 4) for p, q in ((-L, -19.4), (-14.6, -2.4), (2.4, 14.6), (19.4, L))]
    for y in (-2.3, 2.0): b.track((-L, y), (L - 1.4, y), D - .05, 1.435, True); b.block((L - 1.5, y - 1.2, D), (L - 1.0, y + 1.2, D + 1.1), 'timber', bottom=False)
    for k, x in enumerate((-17.0, 0.0, 17.0)):
        for s in (-1.7, 1.7): b.beam((x + s, 4.75, D - .4), (x + s, 4.75, D + 4.8), .32, 'timber', False); b.beam((x + s, 2.9, D), (x + s, 2.9, D + 4.8), .28, 'timber', False) if False else None
        if not lod: [b.beam((x + s * 1.7, 4.75, D + 3.6), (x + s * .6, 4.75, D + 4.7), .18, 'timber', False) for s in (-1, 1)]
        b.block((x - 2.0, 3.1, D + 4.8), (x + 2.0, 5.5, D + 7.0), 'tar', bottom=True); b.tri((x - 2.0, 5.5 - 2.4, D + 7.0), (x + 2.0, 3.1, D + 7.0), (x, 3.1, D + 8.0), 'tar'); b.tri((x + 2.0, 5.5, D + 7.0), (x - 2.0, 5.5, D + 7.0), (x, 5.5, D + 8.0), 'tar'); b.roof((x - 2.0, 3.1, 0), (x + 2.0, 5.5, D + 7.0), 1.0, 'slate', 'y', .3, .3, .1); b.opening((x - 2.0, 3.1), (x + 2.0, 3.1), 'window', 0, D + 5.4, 1.0, 1.1); b.stairs((x + 3.6, 3.4, D), (x + 1.8, 3.4, D + 4.8), .8, 8); [b.beam((x + s, 3.2, D), (x + s, 3.2, D + 4.8), .28, 'timber', False) for s in (-1.8, 1.8)]
        hinge = Vector((x, 5.0, D - .25)); chute = kit.part('swing_arm' + ('' if k == 0 else f'_{k + 1}'), hinge, (1, 0, 0), .16, .20, k * 1.9); tip = hinge + Vector((0, 7.0, -3.7)); w = 1.05
        chute.sheet_both([tuple(hinge + Vector((-w, 0, 0))), tuple(hinge + Vector((w, 0, 0))), tuple(tip + Vector((w * .7, 0, 0))), tuple(tip + Vector((-w * .7, 0, 0)))], 'iron', .08)
        for s in (-1, 1): chute.sheet_both([tuple(hinge + Vector((s * w, 0, 0))), tuple(tip + Vector((s * w * .7, 0, 0))), tuple(tip + Vector((s * w * .7, 0, .75))), tuple(hinge + Vector((s * w, 0, 1.0)))], 'iron', .07)
        [b.bar((x + s, 5.4, D + 5.0), tuple(tip + Vector((s * .6, -.3, .7))), .07, 'rope', 3, ends=(kit.still, chute.move)) for s in (-.8, .8)]; b.quad([(x - .9, 1.3, D + .03), (x + .9, 1.3, D + .03), (x + .9, 2.7, D + .03), (x - .9, 2.7, D + .03)], 'dark')
    train = kit.part('slide_carriage', (-6, 2.0, D + .5), (1, 0, 0), .10, 8.0); [wagon(train, -14 + k * 5.6, 2.0, D + .12, 'coal') for k in range(4 if not lod else 2)]
    kit.empty('rail_side', (-L, 0, D)); kit.empty('waterline', (0, 0, 6.5)); kit.empty('berth_1', (0, 15, 6.5)); kit.empty('worker_1', (9, -3.6, D)); kit.empty('worker_2', (-23, 3.8, D))


def harbour_crane(kit, lod):
    """Steam crane on a wide-gauge truck: boiler cab as counterweight behind, lattice jib with tie ropes to the A-frame."""
    b = kit.use(['iron_roof', 'plate'], ['window', 'door'], ['iron', 'steel', 'rope', 'char', 'green_paint', 'plank']); b.block((-2.5, -2.0, .85), (2.5, 2.0, 1.35), 'green_paint', 'iron', True)
    for x in (-1.6, 1.6): [b.bar((x, y - .1, .62), (x, y + .1, .62), .84, 'iron', 9 if not lod else 5, True) for y in (-1.5, 1.5)]
    b.bar((0, 0, 1.35), (0, 0, 1.75), 2.7, 'iron', 12 if not lod else 7, True); jib, _boom, _hook, _tip, _at = slewing_crane(kit, (0, 0, 1.75), 9.4, 9.8, 5.2, rate=.09, angle=1.25, luff=.10, hoist=2.4, rope=6.4, tex='iron', w=.36, lattice=True)
    jib.block((-1.75, -1.5, 1.78), (1.75, 3.9, 2.05), 'iron', 'plank', True); jib.block((-1.55, .5, 2.05), (1.55, 3.3, 4.5), 'iron_roof'); jib.tri((-1.55, .5, 4.5), (1.55, .5, 4.5), (0, .5, 5.3), 'iron_roof'); jib.tri((1.55, 3.3, 4.5), (-1.55, 3.3, 4.5), (0, 3.3, 5.3), 'iron_roof'); jib.roof((-1.55, .5, 0), (1.55, 3.3, 4.5), .8, 'iron_roof', 'y', .3, .3, .1, edge='iron'); jib.opening((-1.55, .5), (1.55, .5), 'window', -.75, 3.0, .9, 1.0); jib.opening((-1.55, .5), (1.55, .5), 'door', .75, 2.1, .85, 1.95); [jib.opening((1.55, .5), (1.55, 3.3), 'window', 0, 3.0, 1.0, 1.0), jib.opening((-1.55, 3.3), (-1.55, .5), 'window', 0, 3.0, 1.0, 1.0)]
    jib.bar((0, 2.4, 4.6), (0, 2.4, 6.9), .5, 'iron', 8 if not lod else 5, True, 'dark'); jib.block((-1.5, 3.4, 2.05), (1.5, 3.9, 3.1), 'iron')
    if not lod: [jib.beam((s, -.2, 2.05), (s * .3, 0, 6.6), .17, 'iron', False) for s in (-1.1, 1.1)]; jib.bar((-.6, -.85, 2.75), (.6, -.85, 2.75), .75, 'rope', 9, True); jib.wheel((.78, -.85, 2.75), 'x', .55, .09, 'iron', 6, 12, .09); [jib.beam((s, -.85, 2.05), (s, -.85, 2.8), .18, 'iron', False) for s in (-.95, 1.05)]
    kit.empty('steam_origin_1', (0, 2.4, 7.2)); kit.empty('worker_1', (2.8, 3.6, 0))


def quay(kit, lod):
    """Stone quay with rail and crane track. Wall faces the water at +Y; transit shed, lamps, bollards, fender piles, ladders."""
    b = kit.use(['ashlar', 'brick', 'slate', 'cobble'], ['gate', 'window', 'door'], ['iron', 'steel', 'boardside', 'sack', 'plank', 'lamp']); T = 6.0; X, Y0, Y1 = 60.0, -12.5, 12.5
    for a, c in (((-X, Y0), (X, Y0)), ((X, Y0), (X, Y1)), ((X, Y1), (-X, Y1)), ((-X, Y1), (-X, Y0))): b.wall(a, c, 0, T, 'ashlar')
    b.flat(-X, Y0, X, Y1 - .9, T, 'cobble'); b.block((-X, Y1 - .9, T - .05), (X, Y1 + .18, T + .26), 'stonecap')
    for y in (5.9, 8.9): b.bar((-X + 1, y, T + .05), (X - 1, y, T + .05), .12, 'steel', 4)
    for y in (-10.3, -8.87): b.bar((-X, y, T + .05), (X, y, T + .05), .1, 'steel', 4)
    for k in range(10) if not lod else (): x = -54 + k * 12; b.bar((x, 12.0, T + .26), (x, 12.0, T + .85), .42, 'iron', 8, True, taper=.8); b.bar((x, 12.0, T + .85), (x, 12.0, T + .98), .5, 'iron', 8, True); b.beam((x + 6, 12.72, 0), (x + 6, 12.72, T + .1), .38, 'timber')
    for x in (-33, 27) if not lod else (): [b.beam((x + s, 12.62, 2.4), (x + s, 12.62, T + .2), .09, 'iron', False) for s in (-.25, .25)]; [b.beam((x - .25, 12.62, 2.6 + i * .42), (x + .25, 12.62, 2.6 + i * .42), .06, 'iron', False) for i in range(8)]
    for k in range(4): x = -45 + k * 30; b.bar((x, -6.2, T), (x, -6.2, T + 5.0), .2, 'iron', 6 if not lod else 3, taper=.6); b.block((x - .24, -6.44, T + 5.0), (x + .24, -5.96, T + 5.55), 'lamp', 'iron', True); kit.empty(f'lamp_{k + 1}', (x, -6.2, T + 5.3))
    x0, x1, y0, y1, h = -47.0, -11.0, -5.6, 3.4, T + 5.2; us = (-13.5, -8.1, -2.7, 2.7, 8.1, 13.5); b.house((x0, y0, T), (x1, y1, h), 2.9, 'brick', 'slate', 'ashlar', 'x', .5, {'front': [('gate', u, .5, 2.8, 3.2) for u in us], 'left': [('window', u, 1.8, 1.2, 1.6) for u in (-2.4, 2.4)], 'right': [('door', 2.4, .5, 1.1, 2.2), ('window', -1.6, 1.6, 1.2, 1.6)], 'back': [('gate', u, .5, 2.8, 3.2) for u in us[1:]]}, corners=False, frame='stonecap', eave=1.1, skirt=.1)
    swing_gate(kit, (x1, y1), (x0, y1), us[0], T + .5, 2.8, 3.2, frame='stonecap'); [b.block((x - .24, y - .14, T + .5), (x + .24, y + .1, h - .1), 'brick', 'stonecap') for x in np.linspace(x0 + .2, x1 - .2, 7) for y in (y0, y1 + .04)] if not lod else None; b.chimney(x1 - 2.6, .6, h + 1.4, h + 4.2, .75, 'brick')
    rng = np.random.default_rng(5)
    for k, x in enumerate((0.5, 8.5, 16.5, 24.5)):
        r = kit.part(f'reveal_pile_{k + 1}', (x, 0, T), (0, 0, 1), 0, (.03, .28, .53, .78)[k])
        if lod: r.block((x - 2.6, -2, T), (x + 2.6, 2.4, T + 1.9), 'boardside'); continue
        if k % 2 == 0:
            for i in range(4):
                for j in range(2): s = rng.uniform(.95, 1.25); px, py = x - 2.6 + i * 1.35, -1.8 + j * 2.0; r.block((px, py, T), (px + s, py + s * 1.2, T + s), 'boardside'); (r.block((px + .1, py + .1, T + s), (px + s * .8, py + s, T + s * 1.75), 'boardside') if (i + j) % 2 else None)
        else:
            r.block((x - 2.5, -1.9, T), (x + 2.5, 2.1, T + .16), 'plank')
            for i in range(5): [barrel(r, (x - 2.0 + i * 1.0, -1.2 + j * 1.5, T + .16 + .62), .46, 1.24, 'z') for j in range(2 if i < 3 else 1)]
            for i in range(4): r.bar((x + .9 + (i % 2) * .8, .7 + (i // 2) * .7, T + .16), (x + .95 + (i % 2) * .8, .72 + (i // 2) * .7, T + .98), .6, 'sack', 6, True, taper=.78)
    kit.empty('rail_side', (0, -9.6, T)); kit.empty('waterline', (0, 0, 3.6)); kit.empty('crane_1', (0, 7.4, T - .09)); kit.empty('crane_2', (38, 7.4, T - .09)); kit.empty('berth_1', (0, 17.5, 3.6)); kit.empty('worker_1', (5, 4, T)); kit.empty('worker_2', (-14, 5.0, T)); kit.empty('worker_3', (34, 2, T))


def pier(b, x0, y0, x1, y1, z, nx, ny):
    """Timber deck on driven piles with caps, stringers and cross bracing."""
    lod = b.lod; b.flat(x0, y0, x1, y1, z, 'deck'); b.strip([(x0, y1, z - .14), (x1, y1, z - .14), (x1, y0, z - .14), (x0, y0, z - .14)], 'timber', (0, (x1 - x0) / 8))
    for y in (y0 + .12, y1 - .12): b.beam((x0, y, z - .2), (x1, y, z - .2), .3, 'timber')
    for x in (x0 + .12, x1 - .12): b.beam((x, y0, z - .2), (x, y1, z - .2), .3, 'timber')
    nx, ny = (nx, ny) if not lod else (max(2, nx // 3), 2)
    for i in range(nx):
        x = x0 + .5 + (x1 - x0 - 1) * i / (nx - 1); ys = [y0 + .5 + (y1 - y0 - 1) * j / (ny - 1) for j in range(ny)]
        for y in ys: b.bar((x, y, 0), (x, y, z - .3), .42, 'bark', 6 if not lod else 3)
        if not lod: b.beam((x, y0 + .1, z - .42), (x, y1 - .1, z - .42), .28, 'timber', False); b.beam((x, ys[0], 1.2), (x, ys[-1], z - .7), .16, 'timber', False)


def norway_fishing_harbour(kit, lod):
    """Rorbu-style sheds on a piled wharf: landing stage with hand crane, stockfish racks in the wind, salting shed with a stove."""
    b = kit.use(['red', 'slate', 'deck', 'ochre'], ['window', 'door', 'gate'], ['bark', 'fish', 'boardside', 'iron', 'rope', 'plank', 'net', 'logend']); Z = 4.6
    pier(b, -24, -7, 24, 5, Z, 10, 3); pier(b, 6, 5.0, 11, 22, Z, 2, 5); [b.bar((x, 4.6, Z), (x, 4.6, Z + .75), .32, 'timber', 6, True, 'logend') for x in range(-22, 24, 9)] if not lod else None; [b.bar((x, y, Z), (x, y, Z + .75), .3, 'timber', 6, True, 'logend') for x in (6.4, 10.6) for y in (12, 21.4)] if not lod else None
    b.house((9.0, -5.8, Z), (22.6, 1.6, Z + 4.2), 2.5, 'red', 'slate', 'deck', 'x', .15, {'front': [('gate', -2.6, .15, 2.3, 2.5), ('window', 1.0, 1.1, 1.0, 1.3), ('window', 4.2, 1.1, 1.0, 1.3)], 'back': [('gate', 1.0, .15, 2.3, 2.5), ('window', -3.6, 1.1, 1.0, 1.3), ('window', 4.6, 1.1, 1.0, 1.3)], 'right': [('window', 0, 1.1, 1.0, 1.3), ('window', 0, 4.4, .8, 1.0)], 'left': [('door', 0, 4.1, 1.1, 1.7)]}, skirt=.05)
    b.beam((8.9, -2.1, Z + 6.3), (7.4, -2.1, Z + 6.3), .2)
    b.house((-3.4, -5.4, Z), (4.6, 1.0, Z + 3.4), 2.2, 'ochre', 'slate', 'deck', 'y', .15, {'back': [('gate', 0, .15, 2.1, 2.3)], 'front': [('door', -1.8, .15, 1.0, 2.1), ('window', 1.6, 1.1, 1.0, 1.2)], 'left': [('window', 0, 1.1, 1.0, 1.2)], 'right': [('window', 1.0, 1.1, 1.0, 1.2)]}, skirt=.05); kit.empty('smoke_origin_1', b.chimney(2.2, -3.4, Z + 3.6, Z + 7.0, .65, 'brick' if False else 'deck') if False else (2.2, -3.4, Z + 7.2)); b.bar((2.2, -3.4, Z + 3.8), (2.2, -3.4, Z + 6.7), .34, 'iron', 7 if not lod else 4); b.bar((2.2, -3.4, Z + 6.7), (2.2, -3.4, Z + 6.95), .6, 'iron', 7 if not lod else 4, True, taper=.3)
    for k in range(3):                                                 # stockfish racks: A-frames with rails, fish hung in pairs
        x = -22.4 + k * 6.0
        for s in (0, 2.3, 4.6) if not lod else (0, 4.6): b.beam((x + s, -3.9, Z), (x + s, -2.05, Z + 3.7), .15, 'timber', False); b.beam((x + s, -.1, Z), (x + s, -1.95, Z + 3.7), .15, 'timber', False); b.beam((x + s, -3.2, Z + 1.35), (x + s, -.8, Z + 1.35), .11, 'timber', False)
        for h, y in ((3.55, -2.0), (2.35, -2.68), (2.35, -1.32)): b.beam((x - .3, y, Z + h), (x + 4.9, y, Z + h), .12, 'timber', False); [b.sheet_both([(x + .12 + f * .42, y, Z + h - .82), (x + .38 + f * .42, y, Z + h - .82), (x + .34 + f * .42, y, Z + h - .05), (x + .16 + f * .42, y, Z + h - .05)], 'fish', .06) for f in range(11 if not lod else 0)]; b.sheet_both([(x, y, Z + h - .8), (x + 4.6, y, Z + h - .8), (x + 4.6, y, Z + h - .05), (x, y, Z + h - .05)], 'fish', .08) if lod else None
    b.bar((10.1, 20.3, Z), (10.1, 20.3, Z + .5), .8, 'timber', 7 if not lod else 5, True, 'logend'); slewing_crane(kit, (10.1, 20.3, Z + .5), 3.5, 2.9, 2.6, rate=.13, angle=1.0, hoist=1.0, rope=2.6, w=.2, start=math.pi)
    for k in range(6 if not lod else 2): crate(b, 6.4 + (k % 2) * 1.1, 13.5 + (k // 2) * 1.0, Z, .9, .45); b.flat(6.45 + (k % 2) * 1.1, 13.55 + (k // 2) * 1.0, 7.25 + (k % 2) * 1.1, 14.17 + (k // 2) * 1.0, Z + .47, 'fish')
    [barrel(b, (5.6, 2.0 + k * .9, Z + .5), .36, 1.0, 'z') for k in range(3)]; b.heap((-14.5, 2.9, Z), 1.7, 1.0, .6, 'net', 8 if not lod else 5, 3)
    kit.empty('rail_side', (0, -10, Z)); kit.empty('waterline', (0, 0, 2.6)); kit.empty('berth_1', (3.2, 15, 2.6)); kit.empty('berth_2', (14, 15, 2.6)); kit.empty('worker_1', (-8.4, 2.6, Z)); kit.empty('worker_2', (8.8, 11, Z))


def tyne_fish_quay(kit, lod):
    """Fish market hall open to the quay on iron columns, kippering smokehouse with roof louvres, slipway for the cobles."""
    b = kit.use(['ashlar', 'brick', 'slate', 'cobble', 'tar'], ['gate', 'arched', 'door'], ['iron', 'fish', 'boardside', 'steel', 'sack']); T = 5.0; x0, x1, y0, y1 = -30.0, 22.0, -9.0, 9.5
    for a, c in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))): b.wall(a, c, 0, T, 'ashlar')
    b.flat(x0, y0, x1, y1 - .8, T, 'cobble'); b.block((x0, y1 - .8, T - .05), (x1, y1 + .15, T + .24), 'stonecap')
    # slipway: side walls close it down to the bed
    e = x1 + 15.0; s0, s1 = y0 + .0, -1.0; b.strip([(x1, s0, T), (e, s0, 1.2), (e, s1, 1.2), (x1, s1, T)], 'cobble', (0, 2)); 
    for y, o in ((s0, 1), (s1, -1)): q = [(x1, y, 0), (e, y, 0), (e, y, 1.2), (x1, y, T)]; b.strip(q if o > 0 else [q[1], q[0], q[3], q[2]], 'ashlar', (0, 1.9))
    b.wall((e, s0), (e, s1), 0, 1.2, 'ashlar'); [b.bar((x1 + .2, y, T + .05), (e, y, 1.28), .16, 'steel', 4) for y in (-3.6, -6.4)]
    # market hall
    hx0, hx1, hy0, hy1, h = -27.0, 8.0, -6.6, 3.0, T + 4.8; F = (hx0, hy0), (hx1, hy0); b.wall(*F, T, h, 'brick'); b.wall((hx1, hy0), (hx1, hy1), T, h, 'brick'); b.wall((hx0, hy1), (hx0, hy0), T, h, 'brick'); b.wall((hx1, hy0 + .1), (hx0, hy0 + .1), T, h, 'brick'); m = (hy0 + hy1) / 2
    for x, a, c in ((hx0, (hx0, hy1), (hx0, hy0)), (hx1, (hx1, hy0), (hx1, hy1))): b.tri((*a, h), (*c, h), (x, m, h + 3.0), 'brick'); b.opening(a, c, 'arched', 0, T + 1.4, 1.4, 2.4, frame='stonecap'); b.wall((a[0] + (.1 if x < 0 else -.1), c[1]), (a[0] + (.1 if x < 0 else -.1), a[1]), T, h, 'brick')
    b.roof((hx0, hy0, 0), (hx1, hy1, h), 3.0, 'slate', 'x', .6, .4); [b.opening(*F, 'gate' if k in (1, 5) else 'arched', -14.7 + k * 4.9, T + (.1 if k in (1, 5) else 1.3), 2.3 if k in (1, 5) else 1.3, 2.9 if k in (1, 5) else 2.3, frame='stonecap') for k in range(7)]
    b.beam((hx0, hy1, h - .2), (hx1, hy1, h - .2), .4, 'iron')
    for k in range(9 if not lod else 4): x = hx0 + .3 + (hx1 - hx0 - .6) * k / (8 if not lod else 3); b.bar((x, hy1, T), (x, hy1, h - .3), .26, 'iron', 7 if not lod else 4); [b.beam((x, hy1, h - 1.2), (x + s * .9, hy1, h - .35), .12, 'iron', False) for s in (-1, 1) if hx0 < x + s * .9 < hx1] if not lod else None
    for k in range(6 if not lod else 3): x = -24.5 + k * (5.4 if not lod else 11); b.block((x, -1.6, T), (x + 3.4, .6, T + .85), 'boardside', 'fish')
    # smokehouse against the hall end: tall tarred louvres on the ridge let the smoke out
    b.house((8.1, -6.6, T), (17.0, 1.4, T + 5.4), 3.4, 'brick', 'slate', 'ashlar', 'x', .4, {'front': [('door', -2.4, .1, 1.1, 2.1), ('door', 0, .1, 1.1, 2.1), ('door', 2.4, .1, 1.1, 2.1)], 'back': [('gate', 0, .1, 2.0, 2.4)], 'right': [('arched', 0, 1.4, 1.1, 1.8)]}, corners=False, frame='stonecap', skirt=.05)
    for k in range(3): x = 9.8 + k * 2.75; b.block((x - .7, -3.3, T + 8.0), (x + .7, -1.9, T + 9.9), 'tar', bottom=False); b.roof((x - .7, -3.3, 0), (x + .7, -1.9, T + 9.9), .55, 'slate', 'x', .25, .2, .08); kit.empty(f'smoke_origin_{k + 1}', (x, -2.6, T + 10.8))
    b.bar((18.6, 7.0, T), (18.6, 7.0, T + .7), .9, 'iron', 8 if not lod else 5, True); slewing_crane(kit, (18.6, 7.0, T + .7), 4.2, 3.6, 3.2, rate=.12, angle=1.0, hoist=1.4, rope=3.0, tex='iron', w=.22, start=math.pi); [b.bar((-26 + k * 10.6, 9.0, T + .2), (-26 + k * 10.6, 9.0, T + .85), .42, 'iron', 8, True) for k in range(5)] if not lod else None
    for k in range(9 if not lod else 2): x, y = -8 + (k % 5) * 1.25, 5.2 + (k // 5) * 1.15; crate(b, x, y, T, 1.0, .5); b.flat(x + .06, y + .05, x + .94, y + .75, T + .52, 'fish')
    kit.empty('rail_side', (-4, -12, T)); kit.empty('waterline', (0, 0, 3.0)); kit.empty('berth_1', (-10, 13, 3.0)); kit.empty('worker_1', (2.4, 6.6, T)); kit.empty('worker_2', (-18, 6.2, T))


# ---------- hulls ----------
def hull(part, sections, bands, deck=None, deck_tex='deck', lod=0):
    """Loft along Y through sections (y, half beam at sheer, sheer z, keel z, half beam at bilge). bands: (from, to, tex) as height fractions."""
    def rib(s, f):                                                  # full amidships, sharp at the ends
        y, w, top, keel, bilge = s; r = min(.985, max(.45, bilge / max(w, .01))); p = math.log(1 - r) / math.log(.58); return Vector((w * (1 - (1 - f) ** p), y, keel + (top - keel) * f))
    L = 0
    for p, q in zip(sections, sections[1:]):
        step = (Vector((0, q[0], 0)) - Vector((0, p[0], 0))).length / 8
        for f0, f1, tex in bands:
            cuts = [f0, f1] if f1 - f0 < .2 else [f0, f0 + (f1 - f0) * (.22 if f0 == 0 else .5), f1] if lod or f0 > 0 else [0, .05, .16, f1]
            for g0, g1 in zip(cuts, cuts[1:]):
                a, b_, c, d = rib(p, g0), rib(q, g0), rib(q, g1), rib(p, g1); part.strip([a, b_, c, d], tex, (L, L + step), rise=9); m = [Vector((-v.x, v.y, v.z)) for v in (a, b_, c, d)]; part.strip([m[1], m[0], m[3], m[2]], tex, (L + step, L), rise=9)
        L += step
        if deck is not None: za, zb = p[2] - deck, q[2] - deck; wide = lambda s: min(s[1] * .93, abs(rib(s, max(.05, 1 - deck / (s[2] - s[3]))).x) * .97); part.strip([(-wide(p), p[0], za), (wide(p), p[0], za), (wide(q), q[0], zb), (-wide(q), q[0], zb)], deck_tex, (0, p[1] / 4), rise=9)


def steam_coaster(kit, lod):
    """45 m steam coaster: raised forecastle and poop, two hatches with coamings, bridge before the funnel, masts with derricks."""
    kit.use(['hull', 'bottom', 'deck', 'whitewood'], ['window', 'door'], ['iron', 'plank', 'rope', 'canvas', 'red_paint', 'brass', 'steel', 'char']); wl = 2.9; s = kit.part('bob_hull', (0, 0, wl), (0, 1, 0), .8, .16); lodn = kit.lod
    S = [(-22.4, 1.5, 7.0, 4.9, 1.2), (-21.6, 2.7, 6.85, 3.7, 1.9), (-20.0, 3.6, 6.6, 1.2, 1.9), (-17.0, 4.5, 6.3, .15, 3.2), (-12.0, 4.95, 5.95, 0, 4.3), (-4, 5.05, 5.8, 0, 4.7), (5, 5.05, 5.8, 0, 4.7), (11.5, 4.7, 6.1, 0, 3.8), (16, 3.7, 6.7, .05, 2.3), (19.4, 2.1, 7.4, .25, 1.0), (21.6, .7, 7.95, .9, .33), (22.5, .08, 8.2, 2.2, .04)]
    if lodn: S = [S[i] for i in (0, 2, 4, 6, 8, 11)]
    hull(s, S, [(0, .47, 'bottom'), (.47, 1.0, 'hull')], .95, 'deck', lodn); s.quad([(-1.5, -22.4, 7.0), (-1.3, -22.4, 5.7), (-.5, -22.4, 4.95), (.5, -22.4, 4.95), (1.3, -22.4, 5.7), (1.5, -22.4, 7.0)], 'char')
    [s.strip([(sx * (p[1] * .97), p[0], p[2] - .95), (sx * (q[1] * .97), q[0], q[2] - .95), (sx * q[1] * .985, q[0], q[2]), (sx * p[1] * .985, p[0], p[2])][:: -1 if sx > 0 else 1] if False else ([(sx * (q[1] - .16) * .93, q[0], q[2] - .95), (sx * (p[1] - .16) * .93, p[0], p[2] - .95), (sx * (p[1] - .12), p[0], p[2]), (sx * (q[1] - .12), q[0], q[2])] if sx > 0 else [(sx * (p[1] - .16) * .93, p[0], p[2] - .95), (sx * (q[1] - .16) * .93, q[0], q[2] - .95), (sx * (q[1] - .12), q[0], q[2]), (sx * (p[1] - .12), p[0], p[2])]), 'whitewood', (0, 1), rise=9) for p, q in ((tuple([v[0], max(v[1], .19), *v[2:]]) for v in pair) for pair in zip(S, S[1:])) for sx in (-1, 1)]   # inner bulwarks from stem to stern
    if not lodn: [s.beam((sx * p[1], p[0], p[2] + .04), (sx * q[1], q[0], q[2] + .04), .16, 'timber', False) for p, q in zip(S, S[1:]) for sx in (-1, 1)]
    s.sheet_both([(0, -21.9, .3), (0, -20.4, .3), (0, -20.4, 3.6), (0, -21.7, 3.6)], 'red_paint', .16); s.bar((0, -20.15, 1.5), (0, -19.8, 1.5), .5, 'brass', 6, True); [s.sheet_both([(0, -20.0, 1.5), (math.cos(t) * .3 - math.sin(t) * 1.3, -20.05, 1.5 + math.sin(t) * .3 + math.cos(t) * 1.3), (-math.cos(t) * .3 - math.sin(t) * 1.3, -19.9, 1.5 - math.sin(t) * .3 + math.cos(t) * 1.3)], 'brass', .06) for t in (0, 2.09, 4.19)] if not lodn else None
    # forecastle, poop, hatches
    s.block((-2.6, 15.6, 5.2), (2.6, 16.0, 7.1), 'whitewood'); s.strip([(-2.9, 15.8, 7.1), (2.9, 15.8, 7.1), (.5, 21.6, 7.5), (-.5, 21.6, 7.5)], 'deck', (0, .7), rise=9); s.opening((-2.6, 15.6), (2.6, 15.6), 'door', 0, 5.3, .8, 1.7); s.bar((-.9, 18.0, 7.6), (.9, 18.0, 7.6), .6, 'iron', 8, True) if not lodn else None
    for y0, y1 in ((5.4, 12.6), (-15.6, -9.4)): s.block((-2.0, y0, 4.8), (2.0, y1, 5.75), 'iron', 'canvas'); [s.beam((-2.1, y, 5.8), (2.1, y, 5.8), .14, 'timber', False) for y in np.linspace(y0 + .8, y1 - .8, 4)] if not lodn else None
    # bridge and engine casing with funnel, ventilators, boats
    s.block((-3.4, -7.6, 4.8), (3.4, 3.4, 7.1), 'whitewood', 'deck'); s.block((-2.5, .2, 7.1), (2.5, 3.0, 9.4), 'whitewood', 'deck'); s.block((-3.7, -.1, 9.4), (3.7, 3.2, 9.55), 'plank', 'deck', True)
    A, R, L = ((2.5, 3.0), (-2.5, 3.0)), ((3.4, -7.6), (3.4, 3.4)), ((-3.4, 3.4), (-3.4, -7.6)); [s.opening(*A, 'window', u, 8.0, .8, .9, sill=False) for u in (-1.7, -.57, .57, 1.7)]; [s.opening(*Q, 'window', u, 5.6, .6, .7, sill=False) for Q in (R, L) for u in (-3.6, -1.8, 1.4, 3.4)]; [s.opening(*Q, 'door', 0, 4.9, .8, 1.8) for Q in (R, L)]
    if not lodn: [s.beam((sx * 3.6, y, 9.5), (sx * 3.6, y, 10.5), .08, 'timber', False) for sx in (-1, 1) for y in (0, 1.6, 3.1)]; [s.beam((sx * 3.6, 0, 10.5), (sx * 3.6, 3.1, 10.5), .09, 'timber', False) for sx in (-1, 1)]; s.sheet_both([(-3.6, 3.12, 9.55), (3.6, 3.12, 9.55), (3.6, 3.12, 10.5), (-3.6, 3.12, 10.5)], 'canvas', .06)
    s.bar((0, -3.0, 7.1), (0, -3.25, 13.4), 1.75, 'iron', 12 if not lodn else 7, True, 'dark'); s.bar((0, -3.13, 10.6), (0, -3.17, 11.6), 1.8, 'red_paint', 12 if not lodn else 7); s.block((-1.7, -5.4, 7.1), (1.7, -1.4, 7.9), 'whitewood', 'deck')
    for sx in (-1, 1):
        if not lodn: s.bar((sx * 1.9, -.6, 7.1), (sx * 1.9, -.6, 8.6), .34, 'brass', 7); s.bar((sx * 1.9, -.75, 8.6), (sx * 1.9, -.2, 8.9), .6, 'brass', 7, True, 'dark'); hull_boat(s, sx * 2.75, -5.0, 7.5); [s.beam((sx * 2.75, y, 7.1), (sx * 2.75, y, 7.55), .16, 'timber', False) for y in (-6.0, -4.0)]
    # masts with derrick booms stowed over the hatches, stays to the bulwark
    for y, sign, z in ((13.6, -1, 18.0), (-8.6, -1, 16.5)):
        s.bar((0, y, 4.8), (0, y, z), .38, 'plank', 8 if not lodn else 4, True, taper=.6); tip = Vector((0, y + sign * 6.6 if y > 0 else y - 6.6, 9.4)); s.bar((0, y + .25 * sign, 6.6), tip, .22, 'plank', 6 if not lodn else 3, True, taper=.8); s.bar((0, y, z - 1.6), tip, .05, 'rope', 3); s.bar(tip, tip - Vector((0, 0, 2.6)), .05, 'rope', 3)
        if not lodn: [s.bar((0, y, z - .8), (sx * 4.5, y - 1.0, 6.0), .045, 'rope', 3) for sx in (-1, 1)]
    if not lodn: s.bar((0, 13.6, 17.6), (0, 22.0, 8.2), .045, 'rope', 3); s.bar((0, 13.6, 17.6), (0, -8.6, 16.2), .045, 'rope', 3); s.bar((0, -8.6, 16.2), (0, -21.6, 7.0), .045, 'rope', 3)
    kit.empty('waterline', (0, 0, wl)); kit.empty('smoke_origin_1', (0, -3.25, 13.8))


def hull_boat(part, x, y, z):
    """Ship's boat under a canvas cover."""
    pts = [(-1.7, .12, .30), (-.9, .62, .05), (.9, .62, .05), (1.7, .10, .30)]
    for p, q in zip(pts, pts[1:]):
        for s in (-1, 1): c = [(x + s * p[1] * .4, y + p[0], z + p[2]), (x + s * q[1] * .4, y + q[0], z + q[2]), (x + s * q[1], y + q[0], z + .62), (x + s * p[1], y + p[0], z + .62)]; part.quad(c if s > 0 else [c[1], c[0], c[3], c[2]], 'plank')
        part.quad([(x - p[1], y + p[0], z + .64), (x + p[1], y + p[0], z + .64), (x + q[1], y + q[0], z + .64), (x - q[1], y + q[0], z + .64)], 'canvas')


def fishing_boat(kit, lod):
    """Decked clinker boat of about 11 m with wheel shelter aft, mast with furled sail, net bed and fish crates."""
    kit.use(['hullwood', 'whitewood', 'deck', 'tar'], ['window', 'door'], ['rope', 'canvas', 'net', 'iron', 'plank', 'fish', 'boardside', 'red_paint']); wl = .95; s = kit.part('bob_hull', (0, 0, wl), (0, 1, 0), 1.25, .12)
    S = [(-5.45, .10, 2.75, .8, .05), (-5.0, .72, 2.55, .4, .38), (-4.1, 1.40, 2.25, .15, .85), (-2.4, 1.90, 2.0, .03, 1.45), (.4, 2.0, 1.95, 0, 1.65), (2.6, 1.72, 2.12, .04, 1.25), (4.1, 1.10, 2.45, .2, .62), (5.0, .48, 2.8, .5, .24), (5.55, .06, 3.1, 1.0, .03)]
    if lod: S = [S[i] for i in (0, 2, 4, 6, 8)]
    hull(s, S, [(0, .38, 'tar'), (.38, .86, 'hullwood'), (.86, 1.0, 'whitewood')], .5, 'deck', lod)
    if not lod: [s.beam((sx * p[1], p[0], p[2] + .03), (sx * q[1], q[0], q[2] + .03), .11, 'timber', False) for p, q in zip(S, S[1:]) for sx in (-1, 1)]
    [s.strip(([(sx * (q[1] - .1) * .93, q[0], q[2] - .5), (sx * (p[1] - .1) * .93, p[0], p[2] - .5), (sx * (p[1] - .06), p[0], p[2]), (sx * (q[1] - .06), q[0], q[2])] if sx > 0 else [(sx * (p[1] - .1) * .93, p[0], p[2] - .5), (sx * (q[1] - .1) * .93, q[0], q[2] - .5), (sx * (q[1] - .06), q[0], q[2]), (sx * (p[1] - .06), p[0], p[2])]), 'hullwood', (0, .4), rise=9) for p, q in ((tuple([v[0], max(v[1], .13), *v[2:]]) for v in pair) for pair in zip(S, S[1:])) for sx in (-1, 1)]
    s.beam((0, 5.45, .7), (0, 5.62, 3.35), .16, 'timber'); s.beam((0, -5.35, .5), (0, -5.5, 3.0), .16, 'timber'); s.sheet_both([(0, -6.0, .5), (0, -5.45, .4), (0, -5.5, 2.3), (0, -5.85, 2.3)], 'plank', .08)
    s.block((-.85, -3.9, 1.5), (.85, -2.1, 3.35), 'whitewood', 'tar'); s.block((-1.0, -4.05, 3.35), (1.0, -1.95, 3.45), 'plank', 'tar', True); F = (.85, -2.1), (-.85, -2.1); s.opening(*F, 'window', -.42, 2.45, .5, .6, sill=False); s.opening(*F, 'window', .42, 2.45, .5, .6, sill=False); [s.opening(*Q, 'window', 0, 2.45, .7, .6, sill=False) for Q in (((.85, -3.9), (.85, -2.1)), ((-.85, -2.1), (-.85, -3.9)))]; s.opening((-.85, -3.9), (.85, -3.9), 'door', 0, 1.6, .6, 1.5)
    s.bar((0, 1.2, 1.5), (0, 1.2, 8.6), .20, 'plank', 7 if not lod else 4, True, taper=.6); s.bar((0, 1.05, 3.6), (0, -3.6, 4.2), .13, 'plank', 6 if not lod else 3, True); s.bar((0, .9, 3.8), (0, -3.3, 4.38), .27, 'canvas', 7 if not lod else 4, True, taper=.8)
    if not lod: [s.bar((0, 1.2, 8.2), (sx * 1.85, .6, 2.0), .035, 'rope', 3) for sx in (-1, 1)]; s.bar((0, 1.2, 8.3), (0, 5.5, 3.2), .035, 'rope', 3); s.bar((0, 1.2, 8.3), (0, -5.4, 3.0), .035, 'rope', 3)
    s.heap((-.5, 3.0, 1.6), .8, .9, .5, 'net', 7 if not lod else 5, 3); [s.block((.25, 2.3 + k * .75, 1.6), (1.0, 2.9 + k * .75, 1.95), 'boardside', 'fish') for k in range(2)]; s.bar((-.9, -.6, 1.75), (.9, -.6, 1.75), .3, 'iron', 7 if not lod else 4, True)
    kit.empty('waterline', (0, 0, wl))


# ---------- yard pieces and stocks (each stands on its own piece of ground) ----------
STEPS = (.03, .28, .53, .78)


def layer(kit, k, pivot, steps=STEPS): return kit.part(f'reveal_pile_{k + 1}', pivot, (0, 0, 1), 0, steps[k])


def log_pile(kit, lod):
    """Pyramid of logs on two bearers with chocks. The bearers belong to the first layer: no stock, no frame."""
    kit.use(['rubble'], (), ['bark', 'logend']); w = .46; rng = np.random.default_rng(4)
    for k, n in enumerate((8, 7, 6, 5)):
        p = layer(kit, k, (0, 0, -.2)); z = .26 + w / 2 + k * w * .87
        if k == 0:
            for x in (-2.3, 2.3): p.beam((x, -2.2, .0), (x, 2.2, .0), .5, 'timber', True, .52); [p.beam((x - .3, y, .36), (x + .3, y, .36), .3, 'timber') for y in (-2.0, 2.0)]
        if lod: p.strip([(-3.5, -n * w / 2, z + w * .4), (3.5, -n * w / 2, z + w * .4), (3.5, n * w / 2, z + w * .4), (-3.5, n * w / 2, z + w * .4)], 'timber', (0, .9)); p.block((-3.5, -n * w / 2, z - w / 2), (3.5, n * w / 2, z + w * .38), 'bark'); continue
        for i in range(n): y = (i - (n - 1) / 2) * w; s = rng.uniform(-.25, .25); p.bar((-3.5 + s, y, z), (3.5 + s, y, z), w * rng.uniform(.92, 1.03), 'bark', 6, True, 'logend', taper=.9)


def lumber_stack(kit, lod):
    """Sawn boards in stickered packs, two abreast, on stone-pad bearers that come with the first pack; a tilted cover tops the full stack."""
    kit.use(['deck'], (), ['boardside', 'boardend'])
    for k in range(4):
        p = layer(kit, k, (0, 0, -.2)); z = .30 + k * .54
        if k == 0: [p.beam((x, -1.45, .1), (x, 1.45, .1), .32, 'timber', True, .4) for x in (-2.2, 0, 2.2)]; [p.block((x - .24, y - .2, -.9), (x + .24, y + .2, -.06), 'stonecap') for x in (-2.2, 0, 2.2) for y in (-1.1, 1.1)] if not lod else None
        for y in (-.74, .74):
            for j in range(1 if lod else 2):
                q, h, o = z + j * .27, (.5 if lod else .22), .06 * ((j + k) % 2); a, c, d, e = -2.95 + o, 2.95 + o * .5, y - .62, y + .62
                for m, n in (((a, d), (c, d)), ((c, d), (c, e)), ((c, e), (a, e)), ((a, e), (a, d))): p.quad([(*m, q), (*n, q), (*n, q + h), (*m, q + h)], 'boardend' if m[0] == n[0] else 'boardside')
                p.quad([(a, d, q + h), (c, d, q + h), (c, e, q + h), (a, e, q + h)], 'boardside'); [p.beam((x, d - .05, q + h + .025), (x, e + .05, q + h + .025), .05, 'timber', False) for x in (-2.2, 2.2)] if not lod and j else None
        if k == 3:                                                     # weather boards nailed to three bearers, higher at the back
            top = z + .27 + (.5 if lod else .22); [p.beam((-3.0, y, top + h / 2), (3.0, y, top + h / 2), .14, 'timber', True, h) for y, h in ((-1.15, .06), (0, .16), (1.15, .26))] if not lod else None
            low, high = (top + .05, top + .31) if not lod else (top - .03, top + .02); T = [(-3.2, -1.55, low), (3.2, -1.55, low), (3.2, 1.55, high), (-3.2, 1.55, high)]; up = Vector((0, 0, .07)); U = [Vector(v) + up for v in T]; p.strip(U, 'deck', (0, .8)); p.strip([T[1], T[0], T[3], T[2]], 'deck', (0, .8))
            for i in range(4): j = (i + 1) % 4; p.strip([T[i], T[j], U[j], U[i]], 'timber', (0, .8 if i % 2 == 0 else .4))


def stockpile_bulk(kit, lod):
    """Three-sided bunker of sleepers between posts; four heaps fill it. Neutral grey, tinted per cargo."""
    b = kit.use(['deck', 'loose'])
    def side(a, c, n):
        a, c = Vector(a), Vector(c); d = (c - a).normalized(); s = Vector((-d.y, d.x, 0)); L = (c - a).length
        b.block((min(a.x, c.x) - .09, min(a.y, c.y) - .09, -1.2), (max(a.x, c.x) + .09, max(a.y, c.y) + .09, 1.55), 'deck', 'timber'); [b.beam(a + d * L * i / n + s * .2 + Vector((0, 0, -1.4)), a + d * L * i / n + s * .2 + Vector((0, 0, 1.85)), .24, 'timber') for i in range(n + 1)] if not lod else None
    side((-5.8, 3.8, 0), (5.8, 3.8, 0), 5); side((-5.8, -2.0, 0), (-5.8, 3.8, 0), 3); side((5.8, 3.8, 0), (5.8, -2.0, 0), 3)
    for k, (x, y, rx, ry, h) in enumerate(((-3.0, .9, 2.9, 2.8, 1.8), (3.0, .9, 2.9, 2.8, 1.9), (0, .8, 3.7, 3.0, 2.5), (.1, -.9, 4.6, 2.5, 1.7))): layer(kit, k, (x, y, -.6)).heap((x, y, -.6), rx, ry, h + .6, 'loose', 12 if not lod else 7, k + 1, 2 if not lod else 1)


def sheaves(kit, lod):
    """Shocks of corn: sheaves set up in two leaning rows, bound at the waist, ears up."""
    kit.use(['rubble'], (), ['sheaf']); rng = np.random.default_rng(8); spots = [(x, y) for x in (-2.0, 1.6) for y in (-2.3, 0, 2.3)]; order = (0, 3, 4, 1, 2, 5)
    for k in range(3):
        p = layer(kit, k, (0, 0, -.2), (.03, .36, .7))
        for index in order[k * 2:k * 2 + 2]:
            x, y = spots[index]; c = Vector((x + rng.uniform(-.25, .25), y + rng.uniform(-.2, .2), 0)); yaw = rng.uniform(-.35, .35); u, v = Vector((math.cos(yaw), math.sin(yaw), 0)), Vector((-math.sin(yaw), math.cos(yaw), 0))
            for i in range(2 if not lod else 1):
                for s in (-1, 1) if not lod else (0,):
                    o = c + u * ((i - .5) * .52 if not lod else 0); foot = o + v * s * (.52 + rng.uniform(-.05, .05)) - Vector((0, 0, .32)); waist = o + v * s * .20 + Vector((0, 0, .82)); ears = o + v * s * .04 + u * rng.uniform(-.08, .08) + Vector((0, 0, 1.38 + rng.uniform(-.08, .08))); w = .60 if not lod else 1.5; sp = rng.uniform(0, .7)
                    p.bar(foot, waist, w, 'sheaf', 5 if not lod else 4, taper=.52, spin=sp if not lod else 0); p.bar(waist, ears, w * .52, 'sheaf', 5 if not lod else 4, True, taper=1.55, spin=sp if not lod else 0)


def fish_crates(kit, lod):
    """Fish boxes on a pallet, ice on top; pallet and salt barrels arrive with the first layer."""
    kit.use(['deck'], (), ['boardside', 'fish', 'plank', 'iron', 'foam']); rng = np.random.default_rng(2)
    for k in range(3):
        p = layer(kit, k, (0, 0, 0), (.03, .36, .7)); z = .17 + k * .40
        if k == 0: p.block((-2.2, -1.1, -.3), (2.2, 1.1, .16), 'deck', 'deck'); [barrel(p, (2.75, y, .5), .36, 1.0, 'z') for y in (-.5, .4)]
        if lod: p.block((-2.0 + k * .4, -.95, z), (2.0 - k * .4, .95, z + .38), 'boardside', 'fish'); continue
        for i in range(5 - k):
            for j in range(2): x, y = -1.68 + i * .84 + k * .42 + rng.uniform(-.03, .03), -.48 + j * .96; p.block((x - .39, y - .44, z), (x + .39, y + .44, z + .36), 'boardside'); p.quad([(x - .33, y - .38, z + .37), (x + .33, y - .38, z + .37), (x + .33, y + .38, z + .37), (x - .33, y + .38, z + .37)], 'fish' if (i + j) % 3 else 'foam')


def forestry_stumps(kit, lod):
    """Felled patch: stumps with root flare, brash heaps, a split butt log."""
    b = kit.use(['rubble'], (), ['bark', 'logend', 'bank']); rng = np.random.default_rng(6); spots = []
    logs, brash = ((-1.4, 1.6, .3), (1.8, -2.4, 1.1)), ((-2.2, -2.9), (3.1, 1.2), (-.6, 3.6))
    clear = lambda x, y: all(abs((x - a) * -math.sin(t) + (y - c) * math.cos(t)) > .85 or abs((x - a) * math.cos(t) + (y - c) * math.sin(t)) > 2.7 for a, c, t in logs) and all(math.hypot(x - a, y - c) > 1.25 for a, c in brash)
    while len(spots) < 12:
        x, y = rng.uniform(-4.6, 4.6, 2)
        if all(math.hypot(x - p[0], y - p[1]) > 1.6 for p in spots) and clear(x, y): spots.append((x, y))
    for x, y in spots if not lod else spots[:7]: r, h = rng.uniform(.34, .56), rng.uniform(.32, .6); b.bar((x, y, -.7), (x, y, .12), r * 1.9, 'bark', 7 if not lod else 4, taper=.66); b.bar((x, y, .12), (x, y, h), r * 1.25, 'bark', 7 if not lod else 4, True, 'logend', taper=.94)
    for k in range(3 if not lod else 0):
        cx, cy = brash[k]
        for _ in range(9): t = rng.uniform(0, math.pi); d = Vector((math.cos(t), math.sin(t), rng.uniform(-.1, .25))) * rng.uniform(.5, .95); c = Vector((cx + rng.uniform(-.5, .5), cy + rng.uniform(-.5, .5), rng.uniform(.05, .45))); b.bar(c - d, c + d, .10, 'bark' if rng.random() < .4 else 'bank', 3)
    for x, y, t in logs: d = Vector((math.cos(t), math.sin(t), 0)) * 2.0; b.log(Vector((x, y, .2)) - d, Vector((x, y, .2)) + d, .46) if not lod or x < 0 else None


def yard_ramp(kit, lod):
    """End-loading dock: stone retaining walls, cobbled ramp, timber kerb and a buffer face at wagon height."""
    b = kit.use(['rubble', 'cobble', 'deck'], (), ['iron', 'boardside', 'plank']); h, m = 1.1, -1.0
    for y, o in ((-2.5, 1), (2.5, -1)):
        q = [(-7, y, -SKIRT), (m, y, -SKIRT), (m, y, h), (-7, y, .02)]; b.strip(q if o > 0 else [q[1], q[0], q[3], q[2]], 'rubble', (0, .75)); b.wall(*(((m, y), (7, y)) if o > 0 else ((7, y), (m, y))), -SKIRT, h, 'rubble')
    b.wall((7, -2.5), (7, 2.5), -SKIRT, h, 'rubble'); b.wall((-7, 2.5), (-7, -2.5), -SKIRT, .02, 'rubble'); b.strip([(-7, -2.5, .02), (m, -2.5, h), (m, 2.5, h), (-7, 2.5, .02)], 'cobble', (0, .75)); b.flat(m, -2.5, 7, 2.5, h, 'deck')
    for y in (-2.38, 2.38): b.beam((m, y, h + .1), (7, y, h + .1), .22)
    b.beam((7.02, -2.4, h - .2), (7.02, 2.4, h - .2), .26); b.railing((m + .2, 2.4), (6.8, 2.4), h, 5); crate(b, 4.6, .3, h, 1.1); crate(b, 4.7, .4, h + .88, .8); barrel(b, (3.4, 1.0, h + .5), .36, 1.0, 'z'); barrel(b, (2.5, 1.1, h + .5), .36, 1.0, 'z')


def yard_crane(kit, lod):
    """Hand crane on a masonry pillar: iron post, braced jib, hand winch with counterweight on the turning part."""
    b = kit.use(['ashlar'], (), ['iron', 'rope', 'green_paint', 'steel']); b.block((-1.4, -1.4, -SKIRT), (1.4, 1.4, .95), 'ashlar', 'stonecap'); b.bar((0, 0, .95), (0, 0, 1.45), 1.3, 'iron', 10 if not lod else 6, True); jib, *_ = slewing_crane(kit, (0, 0, 1.45), 4.3, 4.3, 3.5, luff=0, hoist=1.0, rope=3.3, tex='green_paint', w=.26)
    jib.block((-.5, .5, 1.55), (.5, 1.3, 2.4), 'iron'); jib.block((-.42, -.1, 1.5), (.42, 1.2, 1.62), 'green_paint', bottom=True); jib.bar((-.45, .28, 2.65), (.45, .28, 2.65), .4, 'rope', 9 if not lod else 5, True)
    if not lod: [jib.beam((s, .28, 1.6), (s, .28, 2.75), .12, 'green_paint', False) for s in (-.5, .5)]; jib.wheel((.64, .28, 2.65), 'x', .42, .07, 'iron', 5, 12, .07); jib.bar((.64, .28, 3.0), (.9, .28, 3.0), .07, 'steel', 5, True)


def buffer_stop(kit, lod):
    """Timber buffer beam on raked posts behind the rail ends, ballast against its feet."""
    b = kit.use(['rubble'], (), ['red_paint', 'iron', 'steel', 'gravel']); b.track((0, -1.6), (0, 1.0), 0, 1.435)
    for x in (-.72, .72): b.beam((x, .2, -.7), (x, .2, 1.36), .28); b.beam((x, 2.05, -.75), (x, .3, 1.1), .24); b.beam((x, .2, .1), (x, 2.3, .1), .2, 'timber')
    b.block((-1.35, -.16, .84), (1.35, .06, 1.28), 'red_paint', bottom=True)
    for x in (-.875, .875): b.bar((x, -.16, 1.06), (x, -.44, 1.06), .2, 'iron', 7 if not lod else 4); b.bar((x, -.44, 1.06), (x, -.50, 1.06), .40, 'iron', 10 if not lod else 5, True)
    b.quad([(-.16, -.17, .86), (.16, -.17, .86), (.16, -.17, 1.26), (-.16, -.17, 1.26)], 'trim'); b.heap((0, 1.75, -.5), 1.5, 1.0, .85, 'gravel', 9 if not lod else 5, 2, 1)


def ladder(b, x, y0, z0, y1, z1, n, w=.36, tex='iron'):
    if b.lod: return
    for s in (-w / 2, w / 2): b.beam((x + s, y0, z0), (x + s, y1, z1), .045, tex, False)
    for i in range(n): f = (i + .7) / (n + .3); b.beam((x - w / 2, y0 + (y1 - y0) * f, z0 + (z1 - z0) * f), (x + w / 2, y0 + (y1 - y0) * f, z0 + (z1 - z0) * f), .035, tex, False)


def signal_semaphore(kit, lod):
    """Semaphore: tapered post with finial, arm with spectacle in front of the lamp, counterweight lever and pull rod at the foot."""
    b = kit.use(['rubble'], (), ['red_paint', 'green_paint', 'iron', 'fire']); b.block((-.36, -.36, -.9), (.36, .36, .22), 'stonecap'); b.beam((0, 0, .2), (0, 0, 7.4), .24, 'trim', True); b.bar((0, 0, 7.4), (0, 0, 7.55), .34, 'iron', 8 if not lod else 4, True); b.bar((0, 0, 7.55), (0, 0, 7.95), .18, 'iron', 6 if not lod else 3, taper=.1); ladder(b, 0, .62, .1, .2, 6.5, 17)
    b.block((-.44, .0, 6.02), (-.16, .26, 6.42), 'iron', bottom=True); b.bar((-.30, .0, 6.24), (-.30, -.05, 6.24), .16, 'fire', 7 if not lod else 4, True); b.block((-.6, .12, 5.86), (.3, .9, 5.92), 'iron', bottom=True) if not lod else None
    a = kit.part('swing_arm', (0, -.16, 6.62), (0, 1, 0), 0, .785); a.block((-.06, -.21, 6.48), (1.42, -.16, 6.76), 'red_paint', bottom=True); a.quad([(1.0, -.215, 6.48), (1.18, -.215, 6.48), (1.18, -.215, 6.76), (1.0, -.215, 6.76)], 'trim'); a.bar((-.30, -.20, 6.24), (-.30, -.15, 6.24), .25, 'red_paint', 8 if not lod else 5, True); a.bar((-.52, -.20, 6.44), (-.52, -.15, 6.44), .25, 'green_paint', 8 if not lod else 5, True); a.beam((-.02, -.17, 6.62), (-.5, -.17, 6.34), .1, 'iron', False)
    if not lod: b.beam((-.16, -.14, .7), (-.16, -.14, 6.3), .035, 'iron', False); b.beam((-.5, -.14, .72), (.1, -.14, .72), .07, 'iron', False); b.bar((-.55, -.2, .72), (-.55, -.08, .72), .22, 'iron', 7, True)
    kit.empty('lamp', (-.30, -.1, 6.24))


def signal_light(kit, lod):
    """Two-aspect colour light: steel post, backing board, hooded lenses, ladder and maintenance step."""
    b = kit.use(['rubble'], (), ['iron', 'steel', 'red_lens', 'green_lens', 'char']); b.block((-.36, -.36, -.9), (.36, .36, .25), 'stonecap'); b.bar((0, 0, .25), (0, 0, 5.1), .16, 'steel', 8 if not lod else 4); b.block((-.24, -.12, 4.34), (.24, .16, 5.6), 'char', bottom=True); b.block((-.40, -.15, 4.2), (.40, -.12, 5.74), 'char', bottom=True); ladder(b, 0, .5, .1, .22, 4.6, 12, tex='steel'); b.block((-.4, .16, 4.02), (.4, .62, 4.07), 'iron', bottom=True) if not lod else None
    for i, (name, z, tex) in enumerate((('flicker_lamp_red', 5.3, 'red_lens'), ('flicker_lamp_green', 4.64, 'green_lens'))):
        n = 10 if not lod else 6; p = kit.part(name, (0, -.2, z), (0, -1, 0), 0, 1, i); p.quad([(math.cos(math.tau * k / n) * .15, -.165, z + math.sin(math.tau * k / n) * .15) for k in range(n)], tex)
        for k in range(6) if not lod else (): t0, t1 = math.pi * k / 6, math.pi * (k + 1) / 6; q = lambda t, y, r: (math.cos(t) * r, y, z + math.sin(t) * r); b.quad([q(t1, -.13, .20), q(t0, -.13, .20), q(t0, -.40, .20), q(t1, -.40, .20)], 'char'); b.quad([q(t0, -.13, .18), q(t1, -.13, .18), q(t1, -.40, .18), q(t0, -.40, .18)], 'char')


def switch_stand(kit, lod):
    """Point lever on two long sleepers with a weighted handle; the target disc turns a quarter with the blades."""
    b = kit.use(['rubble'], (), ['iron', 'red_paint', 'steel']); [b.beam((-.9, y, .02), (.7, y, .02), .22, 'timber') for y in (-.24, .24)]; b.block((-.18, -.2, .12), (.18, .2, .5), 'iron'); b.beam((-.18, 0, .2), (-.95, 0, .2), .06, 'steel', False); a = kit.part('swing_arm', (0, 0, .5), (0, 0, 1), 0, 1.571); a.bar((0, 0, .5), (0, 0, 1.3), .07, 'iron', 6 if not lod else 3)
    for s in (-1, 1): n = 10 if not lod else 6; a.quad([(math.cos(math.tau * i / n * -s) * .22, s * .025, 1.42 + math.sin(math.tau * i / n * -s) * .22) for i in range(n)], 'red_paint'); a.quad([(-.15, s * .032, 1.38), (.15, s * .032, 1.38), (.15, s * .032, 1.46), (-.15, s * .032, 1.46)][:: 1 if s < 0 else -1], 'trim')
    b.beam((.18, .12, .32), (.72, .12, .74), .06, 'iron', False); b.bar((.60, .02, .66), (.60, .22, .66), .26, 'iron', 8 if not lod else 5, True)


def mill_race(kit, lod):
    """Feeder for the water mill: a culvert from the stream uphill pours into a small dammed pond, and a braced flume carries the
    water 12 m downhill to the leat. Earth banks close the pond, so it reads as a dam even where the slope behind is slight."""
    b = kit.use(['rubble', 'turf'], (), ['plank', 'iron', 'stonecap', 'bank']); hi, lo = 3.6, 2.72; y0, y1, y2, P, w = -8.0, 4.0, 8.4, 3.0, .8
    [b.beam((s * (w + .06), y0, lo + .10), (s * (w + .06), y1, hi + .10), .12, 'timber', True, .62) for s in (-1, 1)]; b.strip([(-w, y0, lo - .17), (w, y0, lo - .17), (w, y1, hi - .17), (-w, y1, hi - .17)], 'timber', (0, .2)); b.strip([(-w, y1, hi - .2), (w, y1, hi - .2), (w, y0, lo - .2), (-w, y0, lo - .2)], 'timber', (0, .2)); race = kit.part('scroll_flume', (0, -2, 3), (0, -1, -.07), .2); race.water([(w, y1 + .5, hi + .13), (-w, y1 + .5, hi + .13), (-w, y0, lo + .12), (w, y0, lo + .12)], 12)
    for k in range(4 if not lod else 2):
        y = y0 + .8 + k * (3.4 if not lod else 9); z = lo + (hi - lo) * (y - y0) / (y1 - y0) - .32; [b.beam((s * 1.5, y, -SKIRT), (s * .85, y, z), .24, 'timber', False) for s in (-1, 1)]; b.beam((-1.15, y, z), (1.15, y, z), .24, 'timber'); b.beam((-1.05, y, z + .82), (1.05, y, z + .82), .1, 'timber', bottom=False)
        if not lod: b.beam((-1.35, y, .5), (.95, y, z - .3), .14, 'timber', False); b.beam((1.35, y, .5), (-.95, y, z - .3), .14, 'timber', False)
    # dam wall with the grated outlet, side walls, culvert headwall behind
    for a, c in ((-P - .6, -w), (w, P + .6)): b.block((a, y1, -SKIRT), (c, y1 + .9, hi + .5), 'rubble', 'stonecap')
    b.block((-w, y1, -SKIRT), (w, y1 + .9, hi - .1), 'rubble', 'plank'); [b.beam((-w + .15 + i * .26, y1 + 1.0, hi - .3), (-w + .15 + i * .26, y1 + .7, hi + .9), .05, 'iron', False) for i in range(6 if not lod else 0)]; b.beam((-w - .1, y1 + .7, hi + .9), (w + .1, y1 + .7, hi + .9), .14, 'timber')
    for s in (-1, 1): b.block((min(s * P, s * (P + .6)), y1 + .9, -SKIRT), (max(s * P, s * (P + .6)), y2 + .7, hi + .5), 'rubble', 'stonecap'); b.block((min(s * 1.5, s * P), y2, hi - .2), (max(s * 1.5, s * P), y2 + .7, hi + .5), 'rubble', 'stonecap')
    b.block((-1.5, y2 - .1, hi - .2), (1.5, y2 + .9, hi + 2.0), 'rubble', 'stonecap'); n = 8 if not lod else 4; b.quad([(-.62, y2 - .13, hi + .35), (.62, y2 - .13, hi + .35)] + [(math.cos(math.pi * i / n) * .62, y2 - .13, hi + .95 + math.sin(math.pi * i / n) * .62) for i in range(n + 1)], 'dark'); b.block((-.8, y2 - .3, hi + .2), (.8, y2 - .1, hi + .36), 'stonecap')
    pond = kit.part('scroll_flume_2', (0, 7, hi), (0, -1, 0), .05); pond.water([(P, y2, hi + .13), (-P, y2, hi + .13), (-P, y1 + .5, hi + .13), (P, y1 + .5, hi + .13)], 4)
    fall = kit.part('scroll_flume_3', (0, y2, hi + .4), (0, -.4, -1), .4); fall.water([(.5, y2 - .12, hi + .55), (-.5, y2 - .12, hi + .55), (-.52, y2 - .42, hi + .46), (.52, y2 - .42, hi + .46)], 5); fall.water([(.52, y2 - .42, hi + .46), (-.52, y2 - .42, hi + .46), (-.6, y2 - .62, hi + .12), (.6, y2 - .62, hi + .12)], 5)
    # earth banks at both sides and behind
    t, g, X, B = hi + .3, -.9, P + .6, y2 + .7; run = 2.6; F = y1 + .6
    b.strip([(X + run, F, g), (X + run, B + run, g), (X, B, t), (X, F, t)], 'turf', (0, 1)); b.strip([(-X - run, B + run, g), (-X - run, F, g), (-X, F, t), (-X, B, t)], 'turf', (0, 1)); b.strip([(X + run, B + run, g), (-X - run, B + run, g), (-X, B, t), (X, B, t)], 'turf', (0, 1.4))
    b.quad([(X, F, g), (X + run, F, g), (X, F, t)], 'bank'); b.quad([(-X - run, F, g), (-X, F, g), (-X, F, t)], 'bank')
    kit.empty('stream_out', (0, y0, lo)); kit.empty('stream_in', (0, B, hi + .5))
