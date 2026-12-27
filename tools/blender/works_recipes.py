"""Authored parts of the industry, railway yard and harbour models. One function per recipe: recipe(kit, lod, **options)."""
import math
import numpy as np
from mathutils import Vector


def cement_mixer(kit, lod):
    """Portable mixer of the 1930s: drum turns about its slanted axis on a two-wheeled frame."""
    b = kit.base; sides = 12 if not lod else 6
    for x in (-.52, .52): b.wheel((x, .1, .33), 'x', .33, .07, 'iron', 6 if not lod else 0, sides, .06, .06 if not lod else None)
    b.bar((-.52, .1, .33), (.52, .1, .33), .07, 'iron')
    if lod: b.bar((0, .1, .33), (0, .1, .95), .2, 'green')
    else:
        for x in (-.36, .36): b.bar((x, .1, .33), (x, .1, 1.0), .08, 'green'); b.bar((x, -.55, .08), (x, .1, .4), .07, 'green')
        b.bar((-.36, -.55, .08), (.36, -.55, .08), .07, 'green'); b.bar((-.36, .1, .98), (.36, .1, .98), .07, 'green'); b.box((-.22, .28, .42), (.22, .72, .86), 'green', True); b.bar((.12, .6, .86), (.12, .6, 1.12), .05, 'iron', 6, True); b.bar((0, .72, .45), (0, 1.35, .3), .06, 'iron')
        b.wheel((.46, .1, 1.0), 'x', .2, .04, 'iron', 4, 10, .04)
    centre = Vector((0, 0, 1.12)); axis = Vector((0, -.82, .57)).normalized(); drum = kit.part('spin_drum', centre, axis, 2.1); u = Vector((1, 0, 0)); v = axis.cross(u); rings = [(-.40, .20), (-.30, .36), (.06, .38), (.38, .20)] if not lod else [(-.38, .24), (0, .40), (.38, .20)]
    at = lambda t, s, r: centre + axis * s + (u * math.cos(t) + v * math.sin(t)) * r
    for (s0, r0), (s1, r1) in zip(rings, rings[1:]):
        for i in range(sides): t0, t1 = math.tau * i / sides, math.tau * (i + 1) / sides; drum.quad([at(t0, s0, r0), at(t1, s0, r0), at(t1, s1, r1), at(t0, s1, r1)], 'green' if i % 3 else 'steel')
    drum.quad([at(math.tau * i / sides, *rings[-1]) for i in range(sides)], 'dark' if not lod else 'iron'); drum.quad([at(-math.tau * i / sides, *rings[0]) for i in range(sides)], 'green')


# ---------- shared building blocks ----------
def rope_crane(kit, foot, reach, tip_height, post, prefix='', rate=.10, angle=1.1, luff=0, hoist=1.4, rope=3.2, boom='timber', width=.22, lod=0, lattice=False, start=0):
    """Slewing jib with boom, stretching rope and hook. foot = slewing axis at the height where the boom starts; it points to -Y (turned by start)."""
    foot = Vector(foot); turn = lambda v: Vector((v[0] * math.cos(start) - v[1] * math.sin(start), v[0] * math.sin(start) + v[1] * math.cos(start), v[2])); at = lambda x, y, z: foot + turn((x, y, z))
    slew = (foot, rate, angle); jib = kit.part(prefix + 'swing_jib' if not prefix else 'swing_jib_' + prefix, foot, (0, 0, 1), rate, angle); tip = at(0, -reach, tip_height); arm = jib; across = turn((1, 0, 0)); boom_foot = at(0, -.2, .1)
    if luff: arm = kit.part('swing_boom' + ('_' + prefix if prefix else ''), boom_foot, across, rate * 1.9, luff, 0, slew)
    if lattice:
        side = across * width * 1.6
        for s in (-1, 1): arm.bar(boom_foot + side * s, tip + side * s * .35, width * .45, boom, 4 if not lod else 3)
        if not lod:
            n = max(4, round(reach / 1.3))
            for i in range(n): a = boom_foot.lerp(tip, i / n); b = boom_foot.lerp(tip, (i + 1) / n); s = 1 if i % 2 else -1; arm.bar(a + side * s * (1 - .65 * i / n), b - side * s * (1 - .65 * (i + 1) / n), width * .28, boom, 3)
    else: arm.bar(boom_foot, tip, width, boom, 4, not lod, taper=.8)
    head = at(0, 0, post); jib.bar(foot, head, width * 1.1, boom, 4, not lod); ends = (jib.move, arm.move) if luff else None; jib.bar(head, tip, .05, 'rope', 3, ends=ends)
    if not lod: arm.bar(tip + across * -.12, tip + across * .12, .42, 'iron', 8, True)
    travel = Vector((0, 0, hoist)); arc = across.cross(tip - boom_foot) * luff if luff else Vector(); way = travel + arc; low = tip - Vector((0, 0, rope)); hook = kit.part('slide_hook' + ('_' + prefix if prefix else ''), low, way, rate * (1.9 if luff else 3.7), way.length, 0 if luff else .9, slew)
    jib.bar(tip, low, .05, 'rope', 3, ends=(arm.move, hook.move)); hook.bar(low - Vector((0, 0, .35)), low, .2, 'iron', 4, True)
    if not lod: hook.bar(low - Vector((0, 0, .35)), low - Vector((0, .12, .6)), .07, 'iron', 3); hook.bar(low - Vector((0, .12, .6)), low - Vector((0, -.08, .68)), .07, 'iron', 3)
    return jib, arm, hook, tip


def track(part, a, b, lod=0, gauge=1.0, z=0, sleepers=True, rail=.09):
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); side = Vector((-d.y, d.x, 0)) * gauge / 2; up = Vector((0, 0, z + .16))
    for s in (-1, 1): part.bar(a + side * s + up, b + side * s + up, rail, 'steel', 4 if not lod else 3)
    if sleepers and not lod:
        n = max(2, round((b - a).length / 1.1))
        for i in range(n + 1): c = a.lerp(b, i / n) + Vector((0, 0, z + .07)); part.bar(c - side * 1.6, c + side * 1.6, .16, 'timber')


def tub(part, c, along='x', load='coal', size=1.0, lod=0):
    x, y, z = c; l, w = (.95 * size, .6 * size) if along == 'x' else (.6 * size, .95 * size); part.box((x - l, y - w, z + .3 * size), (x + l, y + w, z + 1.05 * size), 'timber', not lod, load)
    if not lod:                                                      # wheels
        for s in (-1, 1):
            for t in (-1, 1): q = (x + s * l * .6, y + t * w * .8, z + .2 * size) if along == 'x' else (x + s * w * 0 + s * l * .8, y + t * w * .6, z + .2 * size); part.bar(Vector(q) - Vector((0, .05, 0) if along == 'x' else (.05, 0, 0)), Vector(q) + Vector((0, .05, 0) if along == 'x' else (.05, 0, 0)), .38 * size, 'iron', 6, True)


def chimney(part, c, radius, height, tex='brick', sides=8, lod=0, collar=True):
    c = Vector(c); n = 4 if not lod else 1
    for i in range(n): r0, r1 = radius * (1 - .38 * i / n), radius * (1 - .38 * (i + 1) / n); part.bar(c + Vector((0, 0, height * i / n)), c + Vector((0, 0, height * (i + 1) / n)), r0 * 2, tex, sides if not lod else 5, taper=r1 / r0)
    top = c + Vector((0, 0, height)); part.bar(top - Vector((0, 0, .8)), top, radius * 1.5, tex, sides if not lod else 5, True, 'dark') if collar else None
    return top + Vector((0, 0, .3))


def open_shed(part, low, high, ridge, roof, posts=3, lod=0, along='x'):
    x0, y0, z0 = low; x1, y1, z1 = high
    for i in range(posts if not lod else 2):
        f = i / ((posts if not lod else 2) - 1)
        for s in (0, 1): q = (x0 + (x1 - x0) * f, y0 if not s else y1) if along == 'x' else (x0 if not s else x1, y0 + (y1 - y0) * f); part.bar((*q, z0), (*q, z1), .22, 'timber')
    e = .5
    if along == 'x':
        ym = (y0 + y1) / 2; part.panel([(x0 - e, y0 - e, z1 - .1), (x1 + e, y0 - e, z1 - .1), (x1 + e, ym, z1 + ridge), (x0 - e, ym, z1 + ridge)], roof, 4 if not lod else 0); part.panel([(x1 + e, y1 + e, z1 - .1), (x0 - e, y1 + e, z1 - .1), (x0 - e, ym, z1 + ridge), (x1 + e, ym, z1 + ridge)], roof, 4 if not lod else 0)
        part.quad([(x1 + e, y0 - e, z1 - .15), (x0 - e, y0 - e, z1 - .15), (x0 - e, ym, z1 + ridge - .05), (x1 + e, ym, z1 + ridge - .05)], 'timber'); part.quad([(x0 - e, y1 + e, z1 - .15), (x1 + e, y1 + e, z1 - .15), (x1 + e, ym, z1 + ridge - .05), (x0 - e, ym, z1 + ridge - .05)], 'timber')
    else:
        xm = (x0 + x1) / 2; part.panel([(x0 - e, y1 + e, z1 - .1), (x0 - e, y0 - e, z1 - .1), (xm, y0 - e, z1 + ridge), (xm, y1 + e, z1 + ridge)], roof, 4 if not lod else 0); part.panel([(x1 + e, y0 - e, z1 - .1), (x1 + e, y1 + e, z1 - .1), (xm, y1 + e, z1 + ridge), (xm, y0 - e, z1 + ridge)], roof, 4 if not lod else 0)
        part.quad([(x0 - e, y0 - e, z1 - .15), (x0 - e, y1 + e, z1 - .15), (xm, y1 + e, z1 + ridge - .05), (xm, y0 - e, z1 + ridge - .05)], 'timber'); part.quad([(x1 + e, y1 + e, z1 - .15), (x1 + e, y0 - e, z1 - .15), (xm, y0 - e, z1 + ridge - .05), (xm, y1 + e, z1 + ridge - .05)], 'timber')


def conveyor(kit, a, b, width, lod=0, rate=.05, name='scroll_conveyor', row='belt', legs=3, frame='timber'):
    """Inclined trough on legs; the load moves from a to b."""
    a, b = Vector(a), Vector(b); belt = kit.part(name, (a + b) / 2, (b - a), rate); _a, _b, side = belt.belt(a, b, width, row); d = Vector((0, 0, .16))
    for s in (-1, 1): kit.base.bar(a + side * s + d * .4, b + side * s + d * .4, .22, frame, 4 if not lod else 3)
    kit.base.quad([a + side - d, b + side - d, b - side - d, a - side - d], frame)
    for i in range(1, legs + 1):
        c = a.lerp(b, i / (legs + .4))
        for s in (-1, 1) if not lod else (0,): kit.base.bar((c + side * s * 1.3).to_2d().to_3d(), c + side * s - d, .2, frame, 4 if not lod else 3)


def pile(kit, k, threshold, pivot): return kit.part(f'reveal_pile_{k}', pivot, (0, 0, 1), 0, threshold)


def log(part, a, b, width, lod=0): part.bar(a, b, width, 'bark', 6 if not lod else 4, not lod, 'logend', taper=.86)


# ---------- railway yard ----------
def signal_semaphore(kit, lod):
    b = kit.base; b.box((-.35, -.35, 0), (.35, .35, .25), 'concrete'); b.bar((0, 0, .2), (0, 0, 7.4), .26, 'white', 4, True, taper=.65); b.bar((0, 0, 7.4), (0, 0, 7.8), .16, 'red', 4, True, taper=.2)
    if not lod:
        for x in (-.17, .17): b.bar((x, .42, .1), (x, .16, 6.5), .035, 'iron', 3)
        for i in range(14): f = (i + .7) / 14.6; b.bar((-.17, .42 - .26 * f, 6.5 * f), (.17, .42 - .26 * f, 6.5 * f), .03, 'iron', 3)
        b.box((-.42, -.02, 6.05), (-.16, .22, 6.42), 'iron', True); b.bar((-.1, .1, .4), (-.1, .1, 6.2), .03, 'steel', 3)
    arm = kit.part('swing_arm', (0, -.18, 6.6), (0, 1, 0), 0, .785); arm.box((-.1, -.22, 6.45), (1.45, -.16, 6.75), 'red', True); arm.quad([(1.02, -.225, 6.45), (1.2, -.225, 6.45), (1.2, -.225, 6.75), (1.02, -.225, 6.75)], 'white')
    arm.bar((-.28, -.2, 6.42), (-.28, -.16, 6.42), .24, 'red', 6, True); arm.bar((-.46, -.2, 6.64), (-.46, -.16, 6.64), .24, 'green', 6, True); kit.empty('lamp', (-.29, -.05, 6.25))


def signal_light(kit, lod):
    b = kit.base; b.box((-.35, -.35, 0), (.35, .35, .3), 'concrete'); b.bar((0, 0, .3), (0, 0, 5.2), .15, 'steel', 6 if not lod else 4); b.box((-.32, -.12, 4.3), (.32, .1, 5.6), 'iron', True); b.box((-.42, -.13, 4.2), (.42, -.10, 5.7), 'dark', True)
    if not lod:
        for x in (-.17, .17): b.bar((x, .4, .1), (x, .14, 4.4), .035, 'steel', 3)
        for i in range(10): f = (i + .7) / 10.6; b.bar((-.17, .4 - .26 * f, 4.4 * f), (.17, .4 - .26 * f, 4.4 * f), .03, 'steel', 3)
    for i, (name, z, tex) in enumerate((('flicker_lamp_red', 5.3, 'red'), ('flicker_lamp_green', 4.62, 'green'))):
        lamp = kit.part(name, (0, -.2, z), (0, -1, 0), 0, 1, i); lamp.quad([(math.cos(t) * .15, -.145, z + math.sin(t) * .15) for t in [math.tau * k / (10 if not lod else 6) for k in range(10 if not lod else 6)]], tex)
        if not lod:
            for k in range(5): t0, t1 = math.pi * k / 5, math.pi * (k + 1) / 5; p = lambda t, y: (math.cos(t) * .19, y, z + math.sin(t) * .19); b.quad([p(t0, -.13), p(t1, -.13), p(t1, -.36), p(t0, -.36)], 'dark'); b.quad([p(t1, -.13), p(t0, -.13), p(t0, -.36), p(t1, -.36)], 'dark')


def switch_stand(kit, lod):
    b = kit.base; b.box((-.5, -.12, 0), (.5, .12, .12), 'timber'); b.box((-.14, -.12, .12), (.14, .12, .55), 'iron'); arm = kit.part('swing_arm', (0, 0, .55), (0, 0, 1), 0, 1.571); arm.bar((0, 0, .5), (0, 0, 1.25), .06, 'iron')
    arm.box((-.2, -.02, 1.2), (.2, .02, 1.6), 'white', True); arm.quad([(0, -.03, 1.15), (.24, -.03, 1.4), (0, -.03, 1.65), (-.24, -.03, 1.4)], 'red'); arm.quad([(0, .03, 1.15), (-.24, .03, 1.4), (0, .03, 1.65), (.24, .03, 1.4)], 'red')
    if not lod: b.bar((.14, 0, .4), (.62, 0, .62), .05, 'iron'); b.bar((.62, -.08, .62), (.62, .08, .62), .1, 'red', 6, True)


def buffer_stop(kit, lod):
    b = kit.base; track(b, (0, -1.5, 0), (0, 1.2, 0), lod, 1.435)
    for x in (-.72, .72): b.bar((x, .2, 0), (x, .2, 1.35), .26, 'timber', 4, True); b.bar((x, 1.4, .1), (x, .25, 1.1), .2, 'timber')
    b.box((-1.3, -.12, .85), (1.3, .1, 1.3), 'red', True)
    if not lod:
        for x in (-.88, .88): b.bar((x, -.12, 1.06), (x, -.42, 1.06), .2, 'iron', 6); b.bar((x, -.42, 1.06), (x, -.48, 1.06), .38, 'iron', 8, True)
        b.quad([(-.4, -.13, .85), (-.05, -.13, .85), (.35, -.13, 1.3), (0, -.13, 1.3)], 'white')
    b.heap((0, 1.05, 0), 1.35, .6, .6, 'gravel', 8 if not lod else 5, rings=1)


def yard_ramp(kit, lod):
    b = kit.base; h = 1.1; tile = 2.5 if not lod else 0
    b.panel([(-7, -2.5, 0), (2.2, -2.5, 0), (2.2, -2.5, h), (-1.0, -2.5, h)], 'stone'); b.panel([(2.2, -2.5, 0), (7, -2.5, 0), (7, -2.5, h), (2.2, -2.5, h)], 'stone', tile); b.panel([(7, -2.5, 0), (7, 2.5, 0), (7, 2.5, h), (7, -2.5, h)], 'stone', tile); b.panel([(7, 2.5, 0), (-7, 2.5, 0), (-1.0, 2.5, h), (7, 2.5, h)], 'stone')
    b.panel([(-7, -2.5, .01), (-1.0, -2.5, h), (-1.0, 2.5, h), (-7, 2.5, .01)], 'gravel', tile); b.panel([(-1.0, -2.5, h), (7, -2.5, h), (7, 2.5, h), (-1.0, 2.5, h)], 'planks', tile); b.bar((-1, -2.45, h), (7, -2.45, h), .22, 'timber'); b.bar((-1, 2.45, h), (7, 2.45, h), .22, 'timber')
    if not lod:
        for x in (1.0, 4.0, 6.8): b.bar((x, 2.4, h), (x, 2.4, h + 1), .12, 'timber', 4, True)
        b.bar((1, 2.4, h + .9), (6.8, 2.4, h + .9), .1, 'timber'); b.box((4.8, .4, h), (5.8, 1.4, h + .8), 'pine'); b.box((4.9, .5, h + .8), (5.6, 1.2, h + 1.4), 'pine'); b.bar((3.6, 1.0, h), (3.6, 1.0, h + .9), .6, 'pine', 8, True)


def yard_crane(kit, lod):
    b = kit.base; b.box((-1.5, -1.5, 0), (1.5, 1.5, .9), 'stone', tile=1.5 if not lod else 0, top='concrete'); b.bar((0, 0, .9), (0, 0, 1.6), 1.0, 'iron', 8 if not lod else 5, True)
    jib, _arm, _hook, _tip = rope_crane(kit, (0, 0, 1.6), 4.3, 4.4, 3.4, luff=0, hoist=1.0, rope=3.3, boom='iron', width=.26, lod=lod)
    if not lod: jib.bar((-.55, .35, 2.5), (.55, .35, 2.5), .4, 'rope', 8, True); jib.wheel((.62, .35, 2.5), 'x', .42, .06, 'iron', 4, 10, .06); jib.box((-.35, .5, 1.75), (.35, 1.2, 2.5), 'iron', True); jib.bar((0, -.1, 3.6), (0, -2.6, 4.4), .12, 'iron')


# ---------- stockpiles ----------
def log_pile(kit, lod):
    b = kit.base; width = .44; rng = np.random.default_rng(4)
    for x in (-2.4, 2.4): b.bar((x, -1.95, .09), (x, 1.95, .09), .18, 'timber'); [b.bar((x, y, 0), (x, y * 1.08, 2.0), .14, 'timber') for y in (-1.95, 1.95)]
    for k, n in enumerate((8, 7, 6, 5)):
        layer = pile(kit, k + 1, (.03, .28, .53, .78)[k], (0, 0, .1)); z = .18 + width / 2 + k * width * .87
        if lod: layer.box((-3.6, -n * width / 2, z - width / 2), (3.6, n * width / 2, z + width / 2), 'bark'); continue
        for i in range(n): y = (i - (n - 1) / 2) * width; s = rng.uniform(-.25, .25); log(layer, (-3.55 + s, y, z), (3.55 + s, y, z), width * rng.uniform(.9, 1.02), lod)


def lumber_stack(kit, lod):
    b = kit.base
    for x in (-2, 0, 2): b.bar((x, -1.4, .1), (x, 1.4, .1), .2, 'timber')
    for k in range(4):
        layer = pile(kit, k + 1, (.03, .28, .53, .78)[k], (0, 0, .2)); z = .2 + k * .52
        for y in (-.75, .75):
            if lod: layer.box((-2.9, y - .6, z), (2.9, y + .6, z + .48), 'planks'); continue
            for j in range(2): layer.box((-2.95 + j * .12, y - .6, z + j * .25), (2.95 - (1 - j) * .1, y + .6, z + j * .25 + .2), 'planks' if (j + k) % 2 else 'pine')
            for x in (-2, 0, 2): layer.bar((x, y - .62, z + .47), (x, y + .62, z + .47), .06, 'timber')


def stockpile_bulk(kit, lod):
    b = kit.base; n = 12 if not lod else 7
    for y, x0, x1 in ((3.9, -5.9, 5.9),):
        b.box((x0, y - .12, 0), (x1, y + .12, 1.5), 'timber', top='timber', tile=0 if lod else 3)
    for x in (-5.9, 5.9): b.box((x - .12, -1.5, 0), (x + .12, 3.9, 1.5), 'timber', tile=0 if lod else 3)
    for k, (x, y, rx, ry, h) in enumerate(((-2.6, .9, 3.0, 2.7, 1.9), (2.7, 1.0, 2.9, 2.6, 2.1), (0, .7, 3.2, 2.8, 2.9), (0.2, -1.2, 3.4, 2.4, 1.8))): pile(kit, k + 1, (.03, .28, .53, .78)[k], (x, y, 0)).heap((x, y, 0), rx, ry, h, 'gravel', n, k + 1, 2 if not lod else 1)


def sheaves(kit, lod):
    rng = np.random.default_rng(8); spots = [(x, y) for x in (-2, 0, 2) for y in (-2, 0, 2)]
    for k in range(3):
        part = pile(kit, k + 1, (.03, .36, .7)[k], (0, 0, 0))
        for x, y in spots[k::3]:
            c = Vector((x + rng.uniform(-.3, .3), y + rng.uniform(-.3, .3), 0)); count = 3 if not lod else 1
            for i in range(count):
                t = math.tau * i / count + .4; foot = c + Vector((math.cos(t), math.sin(t), 0)) * (.42 if not lod else 0) + Vector((0, 0, .1)); top = c + Vector((math.cos(t), math.sin(t), 0)) * .08 + Vector((0, 0, 1.0)); w = .42 if not lod else 1.1; part.bar(foot, top, w, 'straw', 4, taper=.55); part.bar(top, top + Vector((math.cos(t) * .16, math.sin(t) * .16, .42)), w * .55, 'straw', 4, not lod, taper=1.7)


def fish_crates(kit, lod):
    b = kit.base; b.box((-2.2, -1.2, 0), (2.2, 1.2, .1), 'planks'); rng = np.random.default_rng(2)
    for k in range(3):
        part = pile(kit, k + 1, (.03, .36, .7)[k], (0, 0, .1)); z = .1 + k * .36
        if lod: part.box((-1.9 + k * .4, -.9, z), (1.9 - k * .3, .9, z + .34), 'pine', top='fish'); continue
        for i in range(5 - k):
            for j in range(2):
                x, y = -1.6 + i * .82 + k * .3, -.45 + j * .9; r = rng.uniform(-.05, .05); part.box((x - .37 + r, y - .4, z), (x + .37 + r, y + .4, z + .32), 'pine'); part.quad([(x - .33 + r, y - .36, z + .325), (x + .33 + r, y - .36, z + .325), (x + .33 + r, y + .36, z + .325), (x - .33 + r, y + .36, z + .325)], 'fish')
    if not lod:
        for x, y in ((2.7, -.5), (2.8, .4)): b.bar((x, y, 0), (x, y, .9), .62, 'timber', 8, True)


def forestry_stumps(kit, lod):
    b = kit.base; rng = np.random.default_rng(6); spots = []
    while len(spots) < 13:
        x, y = rng.uniform(-4.6, 4.6, 2)
        if all(math.hypot(x - p[0], y - p[1]) > 1.9 for p in spots): spots.append((x, y))
    for x, y in spots if not lod else spots[:11]: r = rng.uniform(.32, .56); h = rng.uniform(.3, .6); b.bar((x, y, 0), (x, y, h), r * 1.35, 'bark', 7 if not lod else 4, True, 'logend', taper=.78)
    for _ in range(26 if not lod else 0): x, y = rng.uniform(-4.4, 4.4, 2); t = rng.uniform(0, math.pi); d = Vector((math.cos(t), math.sin(t), rng.uniform(.02, .3))) * rng.uniform(.5, 1.1); c = Vector((x, y, .12 + abs(d.z))); b.bar(c - d, c + d, .09, 'timber' if rng.random() < .5 else 'green', 3)
    for x, y, t in ((-1.4, 2.2, .3), (2.0, -2.6, 1.1)): d = Vector((math.cos(t), math.sin(t), 0)) * 2.1; c = Vector((x, y, .24)); log(b, c - d, c + d, .44, lod)


# ---------- forestry and timber ----------
def water_wheel(kit, c, radius, width, lod, rate=-.55):
    w = kit.part('spin_wheel', c, (1, 0, 0), rate); x, y, z = c; n = 12 if not lod else 8
    if lod: w.wheel(c, 'x', radius, width, 'timber', 3, 7, .5); return
    for s in (-1, 1): w.wheel((x + s * width / 2, y, z), 'x', radius, .12, 'timber', 6, n, .3)
    for i in range(n): t = math.tau * i / n; d = Vector((0, math.cos(t), math.sin(t))); a = Vector(c) + d * (radius - .55); b = Vector(c) + d * radius; h = Vector((width / 2, 0, 0)); w.quad([a - h, a + h, b + h, b - h], 'timber'); w.quad([b - h, b + h, a + h, a - h], 'timber')
    w.bar((x - width / 2 - .5, y, z), (x + width / 2 + .5, y, z), .34, 'iron', 6, True)


def flume(kit, a, b, width, lod, posts=3): conveyor(kit, a, b, width, lod, .09, 'scroll_flume', 'water', posts)


def frame_saw(kit, c, lod):
    """Log in a vertical frame saw; the sash travels, the posts stand."""
    x, y, z = c; b = kit.base
    for s in (-1, 1): b.bar((x, y + s * 1.0, z), (x, y + s * 1.0, z + 3.3), .24, 'timber', 4, not lod)
    b.bar((x, y - 1.2, z + 3.3), (x, y + 1.2, z + 3.3), .26, 'timber', 4, not lod); saw = kit.part('slide_sawframe', (x, y, z + 1.6), (0, 0, 1), 5.5, .32)
    if lod: saw.box((x - .05, y - .8, z + .7), (x + .05, y + .8, z + 2.5), 'steel'); return
    for h in (.75, 2.45): saw.bar((x, y - .85, z + h), (x, y + .85, z + h), .16, 'iron')
    for k in range(5): q = -.5 + k * .25; saw.box((x - .05, y + q - .015, z + .8), (x + .05, y + q + .015, z + 2.4), 'steel')


def norway_sawmill_small(kit, lod):
    b = kit.base; water_wheel(kit, (12.0, 2.5, 2.7), 2.6, 1.3, lod); flume(kit, (12.0, 13.5, 6.0), (12.0, 3.1, 5.55), 1.1, lod); b.box((9.9, 1.6, 0), (11.2, 3.4, 2.3), 'stone'); b.box((13.0, 1.6, 0), (13.6, 3.4, 2.3), 'stone')
    open_shed(b, (-13.5, -10.5, 0), (-3.5, -5.6, 3.9), 1.5, 'slate', 3, lod); frame_saw(kit, (-7.5, -8.0, 0), lod); log(b, (-13.2, -8.0, 1.25), (-3.9, -8.0, 1.25), .55, lod)
    for x in (-12.4, -9.8, -5.2): b.box((x - .15, -8.6, 0), (x + .15, -7.4, .95), 'timber')
    for k in range(3): y = -11.8 - .0; b.bar((1.0 + k * .0, -8.2 - k * .55, .28), (8.0, -8.2 - k * .55, .28), .5, 'bark', 6 if not lod else 4, True, 'logend')
    for k in range(2 if not lod else 0): b.bar((1.2, -8.47 - k * .55, .74), (7.9, -8.47 - k * .55, .74), .5, 'bark', 6 if not lod else 4, True, 'logend')
    b.heap((-7.4, -11.2, 0), 1.5, 1.0, .8, 'pine', 7 if not lod else 5, rings=1); kit.empty('rail_side', (0, -13, 0)); kit.empty('worker_1', (-9.6, -11.4, 0)); kit.empty('worker_2', (4, -10.6, 0))


def norway_sawmill_large(kit, lod):
    b = kit.base; water_wheel(kit, (21.4, 1.0, 3.1), 3.0, 1.5, lod); flume(kit, (21.4, 14.0, 6.9), (21.4, 1.7, 6.35), 1.2, lod); b.box((19.3, 0, 0), (20.4, 2, 2.6), 'stone')
    frame_saw(kit, (-6, -7.4, 0), lod); track(b, (-19, -7.4, 0), (17, -7.4, 0), lod, 1.1, sleepers=not lod); c = kit.part('slide_carriage', (-6, -7.4, .5), (1, 0, 0), .35, 5.0); c.box((-10, -8.0, .3), (-2, -6.8, .62), 'timber', True); log(c, (-10.8, -7.4, .95), (-1.2, -7.4, .95), .62, lod)
    conveyor(kit, (8, -8.6, .8), (16.5, -11.8, 3.6), .9, lod, .06, 'scroll_conveyor', 'belt', 2); b.heap((17.3, -12.2, 0), 1.9, 1.7, 2.0, 'pine', 8 if not lod else 5, 3)
    top = chimney(b, (-14.5, 7.6, 0), .95, 17, 'brick', 8, lod); kit.empty('smoke_origin_1', top); b.gable((-18, 5.6, 0), (-11, 9.8, 3.6), 1.7, 'red', 'slate', 'x', .35)
    for k in range(4 if not lod else 1): b.box((-17 + k * 4.6, -12.6, .15), (-13 + k * 4.6 + (0 if not lod else 13), -10.9, 1.7 - .3 * (k % 2)), 'planks' if 'planks' in kit.slots else 'pine')
    kit.empty('rail_side', (0, -14.5, 0)); kit.empty('worker_1', (-3, -9.4, 0)); kit.empty('worker_2', (6, -9.6, 0))


def forestry_camp(kit, lod):
    b = kit.base; h = 1.5
    for i in range(6 if not lod else 3): x = -8.6 + i * (3.2 if not lod else 8); [b.bar((x, y, 0), (x, y, h), .3, 'bark', 5 if not lod else 3) for y in (-7.6, -4.4)]; b.bar((x, -7.9, h), (x, -4.1, h), .3, 'bark', 5 if not lod else 3, not lod, 'logend')
    for k in range(7 if not lod else 2): y = -7.5 + k * (.5 if not lod else 1.6); b.bar((-9.2, y, h + .3), (8.2, y, h + .3), .44 if not lod else 1.3, 'bark', 5 if not lod else 4, True, 'logend')
    for k in range(3): log(b, (-7.5 + k * .2, -7.0 + k * .55, h + .75), (-.8 + k * .3, -7.0 + k * .55, h + .75), .5, lod)
    b.bar((8.2, -7.4, h + .2), (11.4, -7.4, .15), .4, 'bark', 5 if not lod else 3); b.bar((8.2, -4.8, h + .2), (11.4, -4.8, .15), .4, 'bark', 5 if not lod else 3)
    b.bar((6.4, -.6, 0), (6.4, -.6, .55), .6, 'bark', 7 if not lod else 5, True, 'logend'); b.box((8.0, 2.2, 0), (10.6, 3.4, 1.5), 'logend'); kit.empty('rail_side', (0, -9.6, 0)); kit.empty('worker_1', (7.2, -1.2, 0)); kit.empty('worker_2', (9.6, -6, 0))


# ---------- farming ----------
def dairy(kit, lod):
    b = kit.base; door = kit.part('swing_door', (2.6, -4.1, 0), (0, 0, 1), 0, 1.9); door.box((2.6, -4.22, .4), (4.0, -4.1, 2.7), 'green', True); b.box((-9.2, -9.4, 0), (-3.0, -7.6, .9), 'timber')
    for k in range(6 if not lod else 2): b.bar((-8.6 + k * (.9 if not lod else 3), -8.5, .9), (-8.6 + k * (.9 if not lod else 3), -8.5, 1.75), .5, 'steel', 7 if not lod else 5, True, taper=.75)
    b.box((8.6, 1.0, 0), (12.0, 6.0, 3.2), 'white', top='slate'); top = chimney(b, (10.8, 4.8, 0), .55, 11.5, 'brick', 8, lod); kit.empty('smoke_origin_1', top); kit.empty('rail_side', (0, -10.5, 0)); kit.empty('worker_1', (-2, -9, 0))


def grain_store(kit, lod):
    b = kit.base; low = Vector((0, -5.5, 3.2)); beam = Vector((0, -5.5, 10.2)); b.bar((0, -3.6, 10.2), beam, .3, 'timber', 4, True); sling = kit.part('slide_hook', low, (0, 0, 1), .55, 2.6); b.bar(beam, low + Vector((0, 0, .8)), .06, 'rope', 3, ends=(kit.still, sling.move))
    for x in (-.35, .35): sling.bar(low + Vector((x, 0, -.5)), low + Vector((x * .8, 0, .5)), .6, 'canvas', 6 if not lod else 4, True, taper=.7)
    sling.bar(low + Vector((0, 0, .4)), low + Vector((0, 0, .85)), .12, 'iron', 4); door = kit.part('swing_door', (-5.4, -4.35, 0), (0, 0, 1), 0, 1.9); door.box((-5.4, -4.47, 1.0), (-3.8, -4.35, 3.4), 'green', True)
    b.box((-9, -7.2, 0), (9, -4.4, .95), 'stone', top='timber'); rng = np.random.default_rng(3)
    for k in range(9 if not lod else 3): x = 3.5 + (k % 3) * .9; y = -6.4 + (k // 3) * .6; b.bar((x, y, .95), (x + rng.uniform(-.1, .1), y, 1.85), .6, 'canvas', 5 if not lod else 4, True, taper=.75)
    kit.empty('rail_side', (0, -9.0, 0)); kit.empty('worker_1', (2.4, -6.2, .95)); kit.empty('worker_2', (-6.5, -6, .95))


# ---------- goods sheds ----------
def goods_shed(kit, lod, door=(-2.4, -2.2, 1.1, 2.4, 2.6), tex='timber', crates=(4.2, -3.0, 1.1), rail=-6.5):
    b = kit.base; x, y, z, w, h = door; part = kit.part('swing_door', (x, y, z), (0, 0, 1), 0, 1.75); part.box((x, y - .1, z), (x + w, y, z + h), tex, True)
    cx, cy, cz = crates
    for i, (dx, dy, dz, s) in enumerate(((0, 0, 0, .9), (1.0, .1, 0, .8), (.4, 0, .9, .7), (2.1, 0, 0, .7))[:4 if not lod else 1]): b.box((cx + dx, cy + dy, cz + dz), (cx + dx + s, cy + dy + s * .8, cz + dz + s), 'pine')
    if not lod:
        for k in range(3): b.bar((cx - 1.6 + k * .55, cy + .4, cz), (cx - 1.6 + k * .55, cy + .4, cz + .8), .5, 'timber', 7, True)
    kit.empty('worker_1', (cx - 2.5, cy + .2, cz)); kit.empty('rail_side', (0, rail, 0))


# ---------- clay, stone and cement ----------
def brickworks(kit, lod):
    b = kit.base; top = chimney(b, (0, 10.5, 0), 1.75, 31, 'brick', 8, lod); kit.empty('smoke_origin_1', top)
    for k, x in enumerate((-15.5, -1.5)): open_shed(b, (x, -17.5, 0), (x + 11.5, -12.5, 2.6), 1.5, 'redtile', 4, lod); b.box((x + .7, -16.6, .1), (x + 10.8, -13.4, 1.9), 'brick')
    b.gable((13.5, -17, 0), (20, -11, 4.4), 2.0, 'brick', 'redtile', 'y', .4); conveyor(kit, (27.5, -4.0, .5), (17.2, -10.8, 5.2), 1.0, lod, .05, 'scroll_conveyor', 'belt', 2)
    b.heap((27.8, -2.6, 0), 4.4, 3.8, 2.6, 'ore', 10 if not lod else 6, 3); b.heap((23.6, 3.6, 0), 3.4, 3.0, 1.9, 'ore', 9 if not lod else 5, 5); track(b, (-19, -10.2, 0), (12.8, -10.2, 0), lod, .8); cart = kit.part('slide_carriage', (-2, -10.2, .3), (1, 0, 0), .22, 8.5); tub(cart, (-2, -10.2, .16), 'x', 'brick', 1.0, lod)
    for k in range(4):
        part = pile(kit, k + 1, (.03, .28, .53, .78)[k], (-18.6 + k * 2.6, -21.3, 0)); x = -18.6 + k * 2.6; part.box((x - 1.0, -22.2, 0), (x + 1.0, -20.4, 1.5), 'brick')
        if not lod: part.box((x - .8, -22.0, 1.5), (x + .6, -20.8, 1.95), 'brick')
    kit.empty('rail_side', (0, -24.5, 0)); kit.empty('worker_1', (-9, -19.6, 0)); kit.empty('worker_2', (14.5, -19, 0))


def quarry(kit, lod):
    b = kit.base; rope_crane(kit, (-9, -6, 6.4), 9.5, 5.0, 5.2, luff=.08, hoist=2.2, rope=8.2, boom='timber', width=.34, lod=lod, rate=.08, angle=1.0); b.bar((-9, -6, 0), (-9, -6, 6.4), .5, 'timber', 6, True)
    for t in (.5, 2.4, 4.4): b.bar((-9 + math.cos(t) * 4.2, -6 + math.sin(t) * 4.2, .12), (-9, -6, 5.9), .22, 'timber', 4 if not lod else 3)
    b.gable((9, -9, 0), (17, -3, 7.0), 2.2, 'corrugated', 'slate', 'x', .4); b.box((10.5, -12.4, 0), (15.5, -9, 2.6), 'timber'); w = kit.part('spin_wheel', (8.6, -6, 3.4), (1, 0, 0), 1.7); w.wheel((8.6, -6, 3.4), 'x', 1.7, .22, 'iron', 6 if not lod else 3, 14 if not lod else 8, .22, .3)
    b.bar((8.4, -4.4, 3.4), (8.4, .2, 2.0), .1, 'rope', 3); b.box((8.0, 0, 0), (9.6, 2.2, 2.6), 'corrugated'); conveyor(kit, (3.0, -10.4, .8), (10.2, -7.2, 6.4), .9, lod, .05, 'scroll_conveyor', 'belt', 2); conveyor(kit, (15.8, -9.6, 3.2), (22.5, -13.2, 6.2), .8, lod, .05, 'scroll_conveyor_2', 'belt', 2)
    b.heap((23.4, -13.8, 0), 4.2, 3.8, 4.6, 'gravel', 10 if not lod else 6, 2); b.heap((2.0, -11, 0), 2.4, 2.0, 1.5, 'gravel', 8 if not lod else 5, 4); track(b, (-24, -14.5, 0), (19, -14.5, 0), lod, .8); cart = kit.part('slide_carriage', (-8, -14.5, .2), (1, 0, 0), .18, 9.0); tub(cart, (-8, -14.5, .16), 'x', 'gravel', 1.15, lod); tub(cart, (-5.3, -14.5, .16), 'x', 'gravel', 1.15, lod)
    kit.empty('rail_side', (0, -20, 0)); kit.empty('worker_1', (-14, -11, 0)); kit.empty('worker_2', (5, -12.8, 0))


def cement_works(kit, lod, chimney_at=None):
    b = kit.base; conveyor(kit, (-34, -13, 1.0), (-15, -7.5, 13.5), 1.4, lod, .05, 'scroll_conveyor', 'belt', 4, 'steel'); b.heap((-35, -13.4, 0), 6.0, 5.0, 4.4, 'gravel', 11 if not lod else 6, 2); b.heap((-34, 1, 0), 5.0, 4.4, 3.4, 'coal', 10 if not lod else 6, 6)
    b.gable((20, -16, 0), (34, -7, 5.2), 2.4, 'concrete', 'corrugated', 'x', .5); b.box((20.6, -18.2, 0), (33.4, -16, 1.1), 'concrete'); mill = kit.part('spin_drum', (27, 3.0, 3.2), (1, 0, 0), .5); n = 12 if not lod else 7
    for i in range(n): t0, t1 = math.tau * i / n, math.tau * (i + 1) / n; p = lambda x, t: (x, 3.0 + math.cos(t) * 1.7, 3.2 + math.sin(t) * 1.7); mill.quad([p(21, t0), p(33, t0), p(33, t1), p(21, t1)][::-1], 'steel' if i % 4 else 'iron')
    mill.quad([(33, 3.0 + math.cos(math.tau * i / n) * 1.7, 3.2 + math.sin(math.tau * i / n) * 1.7) for i in range(n)], 'iron'); mill.quad([(21, 3.0 + math.cos(-math.tau * i / n) * 1.7, 3.2 + math.sin(-math.tau * i / n) * 1.7) for i in range(n)], 'iron')
    for x in (22.6, 31.4): b.box((x - .7, 1.0, 0), (x + .7, 5.0, 1.9), 'concrete')
    kit.empty('rail_side', (0, -22, 0)); kit.empty('worker_1', (18, -17.4, 0))


# ---------- mines ----------
def headframe(kit, c, height, lod, back=1, wheels=2, radius=2.1, span=4.6):
    """Timber headframe; ropes run from the wheels to `back` (+Y side)."""
    b = kit.base; x, y, _z = c; top = height
    for sx in (-1, 1):
        for sy in (-1, 1): b.bar((x + sx * span, y + sy * span, 0), (x + sx * 1.9, y + sy * 1.7, top), .46, 'timber', 4)
        b.bar((x + sx * 2.6, y + back * 13.5, .2), (x + sx * 1.7, y + back * 1.6, top - .6), .5, 'timber', 4)
    for k in range(1, 5 if not lod else 3):
        f = k / (4.4 if not lod else 2.4); a, d = span + (1.9 - span) * f, span + (1.7 - span) * f; z = top * f
        for sy in (-1, 1): b.bar((x - a, y + sy * d, z), (x + a, y + sy * d, z), .26, 'timber', 4 if not lod else 3)
        for sx in (-1, 1): b.bar((x + sx * a, y - d, z), (x + sx * a, y + d, z), .26, 'timber', 4 if not lod else 3)
        if not lod:
            g = (k - 1) / 4.4; a0, d0 = span + (1.9 - span) * g, span + (1.7 - span) * g
            for sy in (-1, 1): b.bar((x - a0, y + sy * d0, top * g + .2), (x + a, y + sy * d, z), .18, 'timber', 3); b.bar((x + a0, y + sy * d0, top * g + .2), (x - a, y + sy * d, z), .18, 'timber', 3)
            for sx in (-1, 1): b.bar((x + sx * a0, y - d0, top * g + .2), (x + sx * a, y + d, z), .18, 'timber', 3)
    b.box((x - 2.5, y - 2.4, top), (x + 2.5, y + 2.4, top + .22), 'timber', True)
    for i in range(wheels):
        wx = x + (-1.0 if i == 0 else 1.0); axle = Vector((wx, y, top + .4 + radius)); name = 'spin_headframe_wheel' + ('' if i == 0 else f'_{i + 1}'); w = kit.part(name, axle, (1, 0, 0), 1.5 * (1 if i == 0 else -1)); w.wheel(axle, 'x', radius, .24, 'iron', 8 if not lod else 4, 16 if not lod else 8, .2, .5)
        for s in (-.55, .55) if not lod else (0,): b.bar((wx + s, y - 1.2, top + .2), (wx + s, y, top + .4 + radius), .16, 'iron', 3); b.bar((wx + s, y + 1.2, top + .2), (wx + s, y, top + .4 + radius), .16, 'iron', 3)
        b.bar((wx, y - radius, top + .4 + radius), (wx, y - radius * .2, .5), .07, 'iron', 3); b.bar((wx, y + back * radius * .5, top + .4 + radius * 1.85), (wx, y + back * 21, 7.5), .07, 'iron', 3)


def colliery(kit, lod):
    b = kit.base; headframe(kit, (0, -13, 0), 19, lod); top = chimney(b, (17.5, 13, 0), 1.7, 30, 'brick', 8, lod); kit.empty('smoke_origin_1', top); kit.empty('steam_origin_1', (-6, 6, 13.5))
    b.box((-3.6, -16.4, 0), (3.6, -9.6, 3.2), 'brick', top='timber'); b.gable((-22, -20, 3.6), (-11, -13, 8.0), 2.2, 'corrugated', 'slate', 'x', .4)
    for x in (-21, -16.5, -12): [b.bar((x, y, 0), (x, y, 3.6), .4, 'timber', 4) for y in (-19.4, -13.6)]
    b.panel([(-22, -20, 3.55), (-22, -13, 3.55), (-11, -13, 3.55), (-11, -20, 3.55)], 'timber'); b.bar((-10.8, -14.6, 4.6), (-3.6, -13.4, 3.6), .25, 'timber'); b.bar((-10.8, -16.4, 4.6), (-3.6, -15.2, 3.6), .25, 'timber'); b.quad([(-10.8, -16.4, 4.7), (-3.6, -15.2, 3.7), (-3.6, -13.4, 3.7), (-10.8, -14.6, 4.7)], 'timber')
    conveyor(kit, (-16, -20.4, 4.0), (-16, -24.6, 2.2), 1.6, lod, .07, 'scroll_conveyor', 'belt', 1); b.heap((14, -17, 0), 7.5, 5.5, 5.2, 'coal', 12 if not lod else 7, 7); track(b, (-24, -26.0, 0), (24, -26.0, 0), lod, 1.435); cart = kit.part('slide_carriage', (-6, -26.0, .3), (1, 0, 0), .16, 7.0)
    for k in range(4 if not lod else 2): tub(cart, (-13 + k * 3.4, -26.0, .16), 'x', 'coal', 1.35, lod)
    kit.empty('rail_side', (0, -30, 0)); kit.empty('worker_1', (6, -22, 0)); kit.empty('worker_2', (-8, -22, 0))


def rhine_mine(kit, lod):
    b = kit.base; b.box((-3.4, -3.4, 0), (3.4, -1.6, 5.2), 'stone', top='timber'); b.quad([(-1.4, -3.45, 0), (1.4, -3.45, 0), (1.4, -3.45, 2.7), (-1.4, -3.45, 2.7)], 'dark'); b.box((-1.75, -3.8, 0), (-1.4, -3.4, 2.9), 'timber'); b.box((1.4, -3.8, 0), (1.75, -3.4, 2.9), 'timber'); b.box((-2.0, -3.85, 2.8), (2.0, -3.4, 3.2), 'timber')
    track(b, (0, -3.6, 0), (0, -15.5, 0), lod, .8); cart = kit.part('slide_carriage', (0, -9.6, .2), (0, 1, 0), .24, 5.0); [tub(cart, (0, -8.2 - k * 2.3, .16), 'y', 'ore', 1.0, lod) for k in range(2)]
    b.gable((5.5, -14, 0), (13, -8, 4.4), 2.0, 'brick', 'slate', 'x', .4); b.gable((-13.5, -15, 4.2), (-6.5, -10, 7.4), 1.7, 'timber', 'slate', 'y', .4)
    for x in (-13.2, -10, -6.8): [b.bar((x, y, 0), (x, y, 4.2), .34, 'timber', 4) for y in (-14.7, -10.3)]
    b.panel([(-13.5, -15, 4.15), (-13.5, -10, 4.15), (-6.5, -10, 4.15), (-6.5, -15, 4.15)], 'timber'); conveyor(kit, (-1.2, -14.4, .7), (-8, -12.8, 6.2), 1.0, lod, .05, 'scroll_conveyor', 'belt', 2); b.heap((-10, -18.6, 0), 3.4, 2.2, 2.4, 'ore', 9 if not lod else 5, 3); b.bar((-10, -15, 4.3), (-10, -17.6, 2.4), 1.0, 'iron', 4, True)
    if not lod: top = chimney(b, (11.6, -9, 5), .4, 5.4, 'brick', 6, lod)
    kit.empty('smoke_origin_1', (11.6, -9, 10.8)); kit.empty('rail_side', (0, -21.5, 0)); kit.empty('worker_1', (3, -12, 0)); kit.empty('worker_2', (-4, -18, 0))


# ---------- steel ----------
def steelworks(kit, lod):
    b = kit.base; foot, head = Vector((-8.5, -17.5, 1.0)), Vector((-19.2, -1.5, 29.5)); d = head - foot; side = Vector((-d.y, d.x, 0)).normalized() * .9
    for s in (-1, 1): b.bar(foot + side * s, head + side * s, .42, 'iron', 4); [b.bar(((foot.lerp(head, f) + side * s).x, (foot.lerp(head, f) + side * s).y, 0), foot.lerp(head, f) + side * s, .3, 'iron', 4 if not lod else 3) for f in ((.3, .55, .78) if not lod else (.55,))]
    if not lod:
        for k in range(12): f = k / 12; b.bar(foot.lerp(head, f) - side, foot.lerp(head, f + .08) + side, .14, 'iron', 3)
    mid = foot.lerp(head, .46); skip = kit.part('slide_carriage', mid, d, .17, d.length * .42); up = Vector((0, 0, 1)); u = d.normalized(); skip.bar(mid - u * 1.3 + up * .7, mid + u * 1.3 + up * .7, 1.7, 'iron', 4, True, 'ore')
    glow = kit.part('flicker_furnace', (-21, -14.5, 1.5), (0, -1, 0), 2.3, .55); glow.box((-22.6, -15.6, .3), (-19.4, -14.6, 2.6), 'fire'); b.box((-23.2, -15.5, 0), (-22.6, -13, 3.4), 'brick'); b.box((-19.4, -15.5, 0), (-18.8, -13, 3.4), 'brick'); b.box((-23.2, -15.5, 2.6), (-18.8, -13, 3.4), 'brick')
    run = kit.part('flicker_furnace_2', (-21, -20, .2), (0, 0, 1), 1.7, .45, 1.3); run.panel([(-21.4, -25, .22), (-20.6, -25, .22), (-20.6, -15.6, .3), (-21.4, -15.6, .3)], 'fire'); run.panel([(-28, -27.0, .2), (-14, -27.0, .2), (-14, -25, .2), (-28, -25, .2)], 'fire')
    for k in range(9 if not lod else 3): b.box((-28 + k * (1.55 if not lod else 5), -27.1, 0), (-27.2 + k * (1.55 if not lod else 5), -24.9, .42), 'iron')
    hall = kit.part('flicker_furnace_3', (3.2, 8, 4), (-1, 0, 0), 2.9, .6, 2.1); hall.quad([(2.6, 12.5, .3), (2.6, 3.5, .3), (2.6, 3.5, 7.5), (2.6, 12.5, 7.5)], 'fire'); tops = [chimney(b, (12 + k * 17, 27, 0), 1.7, 34 - k * 2, 'brick', 8, lod) for k in range(3)]
    for k, t in enumerate(tops[:2]): kit.empty(f'smoke_origin_{k + 2}', t)
    kit.empty('smoke_origin_1', (-21, 0, 34.5)); kit.empty('steam_origin_1', (-40, 4, 18)); b.heap((-2, -24, 0), 7.5, 5.5, 5.0, 'ore', 12 if not lod else 7, 2); b.heap((14, -24, 0), 7.5, 5.5, 4.6, 'coal', 12 if not lod else 7, 5); b.box((22, -28, 0), (22.8, -17, 2.6), 'brick'); b.box((-10.4, -29.8, 0), (22.8, -29.2, 1.6), 'brick')
    track(b, (24, -24, 0), (62, -24, 0), lod, 1.435); cart = kit.part('slide_carriage_2', (42, -24, .3), (1, 0, 0), .12, 9.0)
    for k in range(3 if not lod else 1): cart.box((36 + k * 4.4, -25, .7), (39.6 + k * 4.4 + (0 if not lod else 8.8), -23, 1.1), 'iron', True); cart.bar((37.8 + k * 4.4, -24, 1.0), (37.8 + k * 4.4, -24, 2.5), 1.7, 'iron', 7 if not lod else 5, True, 'fire', taper=1.2)
    kit.empty('rail_side', (20, -34, 0)); kit.empty('worker_1', (-16, -21, 0)); kit.empty('worker_2', (28, -20, 0))


def coal_staith(kit, lod):
    """Timber coal drops: rails on a trestle at the river, chutes on the water side (+Y). z = 0 is the river bed; the node waterline gives the surface."""
    b = kit.base; deck, half = 12.5, 5.0; bays = 13 if not lod else 5; step = 58 / bays
    for i in range(bays + 1):
        x = -29 + i * step
        for y in (-4.4, 0, 4.4) if not lod else (-4.4, 4.4): b.bar((x, y * 1.18, 0), (x, y, deck - .5), .42, 'timber', 4 if not lod else 3)
        b.bar((x, -5.0, deck - .3), (x, 5.0, deck - .3), .4, 'timber', 4 if not lod else 3)
        if not lod: b.bar((x, -4.9, 5.2), (x, 4.6, deck - 1), .2, 'timber', 3); b.bar((x, 4.9, 5.2), (x, -4.6, deck - 1), .2, 'timber', 3); b.bar((x, -4.8, 5.2), (x, 4.8, 5.2), .26, 'timber', 3)
        if i < bays:
            for y in (-4.7, 4.7) if not lod else (): b.bar((x, y, 6 if i % 2 else deck - 1), (x + step, y, deck - 1 if i % 2 else 6), .2, 'timber', 3)
    b.panel([(-30, -half, deck), (30, -half, deck), (30, half, deck), (-30, half, deck)], 'planks', 5 if not lod else 0); b.panel([(-30, half, deck - .15), (30, half, deck - .15), (30, -half, deck - .15), (-30, -half, deck - .15)], 'timber')
    for y in (-half, half): b.panel([(-30, y, deck - .15), (30, y, deck - .15), (30, y, deck), (-30, y, deck)][:: 1 if y < 0 else -1], 'timber')
    for y in (-2.3, 1.9): track(b, (-29.5, y, 0), (29.5, y, 0), lod, 1.435, deck, not lod)
    for k, x in enumerate((-17, 0, 17)):
        for s in (-1, 1): b.bar((x + s * 1.7, 4.8, deck), (x + s * 1.7, 4.8, deck + 5.2), .32, 'timber', 4)
        b.box((x - 2.0, 4.0, deck + 5.0), (x + 2.0, 5.6, deck + 5.3), 'timber', True); b.gable((x - 1.6, 2.9, deck + 5.3), (x + 1.6, 5.5, deck + 7.0), .9, 'boards', 'slate', 'x', .25) if not lod else None
        hinge = Vector((x, 5.0, deck - .2)); chute = kit.part('swing_arm' + ('' if k == 0 else f'_{k + 1}'), hinge, (1, 0, 0), .16, .22, k * 1.9 if k else 0); tip = hinge + Vector((0, 6.4, -3.4)); w = 1.0
        chute.quad([hinge + Vector((-w, 0, 0)), hinge + Vector((w, 0, 0)), tip + Vector((w * .7, 0, 0)), tip + Vector((-w * .7, 0, 0))], 'coalheap'); chute.quad([tip + Vector((-w * .7, 0, -.1)), tip + Vector((w * .7, 0, -.1)), hinge + Vector((w, 0, -.1)), hinge + Vector((-w, 0, -.1))], 'iron')
        for s in (-1, 1): c = [hinge + Vector((s * w, 0, 0)), tip + Vector((s * w * .7, 0, 0)), tip + Vector((s * w * .7, 0, .7)), hinge + Vector((s * w, 0, .9))]; chute.quad(c, 'iron'); chute.quad(c[::-1], 'iron')
        b.bar((x, 4.9, deck + 4.9), tip + Vector((0, -.4, .5)), .07, 'rope', 3, ends=(kit.still, chute.move))
    cart = kit.part('slide_carriage', (-6, 1.9, deck + .5), (1, 0, 0), .10, 9.0)
    for k in range(4 if not lod else 2): x = -14 + k * 5.0; cart.box((x - 2.1, .9, deck + .75), (x + 2.1, 2.9, deck + 2.3), 'timber', not lod, 'coalheap'); [cart.bar((x + s * 1.3, .95, deck + .55), (x + s * 1.3, 2.85, deck + .55), .85, 'iron', 7, True) for s in (-1, 1) if not lod]
    kit.empty('rail_side', (-30, 0, deck)); kit.empty('waterline', (0, 0, 6.5)); kit.empty('berth_1', (0, 15, 6.5)); kit.empty('worker_1', (9, -3.8, deck)); kit.empty('worker_2', (-22, 3.8, deck))


# ---------- harbour ----------
def harbour_crane(kit, lod):
    """Steam crane on rails: slewing cab with boiler, luffing lattice boom, hoist."""
    b = kit.base; track(b, (-4.2, 0, 0), (4.2, 0, 0), lod, 3.0, 0, not lod); b.box((-2.4, -2.0, .75), (2.4, 2.0, 1.25), 'iron', True)
    for x in (-1.6, 1.6):
        for y in (-1.5, 1.5): b.bar((x, y - .1, .55), (x, y + .1, .55), .8, 'iron', 8 if not lod else 5, True)
    b.bar((0, 0, 1.25), (0, 0, 1.7), 2.4, 'iron', 10 if not lod else 6, True)
    jib, boom, _hook, _tip = rope_crane(kit, (0, 0, 1.7), 9.4, 9.8, 4.4, luff=.10, hoist=2.4, rope=6.4, boom='iron', width=.34, lod=lod, lattice=True, rate=.09, angle=1.25)
    jib.box((-1.7, -1.4, 1.7), (1.7, 3.4, 2.0), 'iron', True); jib.gable((-1.6, .2, 2.0), (1.6, 3.3, 4.3), .7, 'corrugated', 'slate', 'y', .25); jib.bar((0, 2.5, 4.4), (0, 2.5, 6.5), .5, 'iron', 7 if not lod else 5, True, 'dark'); jib.box((-1.5, 3.4, 1.9), (1.5, 4.1, 3.0), 'iron', True)
    if not lod: jib.bar((-.7, -.6, 2.6), (.7, -.6, 2.6), .7, 'rope', 8, True); jib.wheel((.85, -.6, 2.6), 'x', .6, .08, 'iron', 5, 12, .09)
    kit.empty('steam_origin_1', (0, 2.5, 6.8)); kit.empty('worker_1', (2.6, 3.6, 0))


def quay(kit, lod):
    """120 x 25 m stone quay. z = 0 is the harbour floor, the wall faces the water at +Y, rails and road lie at -Y."""
    b = kit.base; top = 6.0; tile = 6 if not lod else 0
    b.panel([(60, 12.5, 0), (-60, 12.5, 0), (-60, 12.5, top), (60, 12.5, top)], 'stone', tile if tile else 20); b.panel([(-60, 12.5, 0), (-60, -12.5, 0), (-60, -12.5, top), (-60, 12.5, top)], 'stone', tile); b.panel([(60, -12.5, 0), (60, 12.5, 0), (60, 12.5, top), (60, -12.5, top)], 'stone', tile); b.panel([(-60, -12.5, 0), (60, -12.5, 0), (60, -12.5, top), (-60, -12.5, top)], 'stone', 0 if lod else 12)
    b.panel([(-60, -12.5, top), (60, -12.5, top), (60, 11.7, top), (-60, 11.7, top)], 'concrete' if 'concrete' in kit.slots else 'stone', 12 if not lod else 0); b.box((-60, 11.7, top - .02), (60, 12.7, top + .28), 'stone', tile=0 if lod else 10)
    for y in (6.6, 9.6): b.bar((-58, y, top + .04), (58, y, top + .04), .1, 'steel', 4 if not lod else 3)
    track(b, (-59, -9.6, 0), (59, -9.6, 0), 1, 1.435, top - .1, False)
    for k in range(9 if not lod else 0): x = -54 + k * 13.5; b.bar((x, 12.2, top + .28), (x, 12.2, top + .9), .42, 'iron', 7, True); b.bar((x + 5, 12.75, .4), (x + 5, 12.75, top), .36, 'timber', 4)
    for k in range(4 if not lod else 0): x = -45 + k * 30; b.bar((x, -6.6, top), (x, -6.6, top + 5.2), .16, 'iron', 5, taper=.7); b.box((x - .22, -6.82, top + 5.2), (x + .22, -6.38, top + 5.75), 'lamp', True); kit.empty(f'lamp_{k + 1}', (x, -6.6, top + 5.5))
    door = kit.part('swing_door', (-27.6, 4.5, top + .5), (0, 0, 1), 0, 1.9); door.box((-27.6, 4.5, top + .5), (-24.6, 4.62, top + 3.7), 'green', True)
    for k, x in enumerate((8.5, 15.5, 22.5, 29.5)):
        part = pile(kit, k + 1, (.03, .28, .53, .78)[k], (x, 1.0, top)); rng = np.random.default_rng(k + 1)
        if lod: part.box((x - 2.6, -1.2, top), (x + 2.6, 3.2, top + 2.0), 'pine'); continue
        for i in range(4):
            for j in range(2):
                px, py = x - 2.3 + i * 1.2, -.9 + j * 2.0
                if k % 2: part.box((px, py, top), (px + 1.05, py + 1.5, top + rng.uniform(1.0, 1.9)), 'pine')
                else: part.bar((px + .5, py + .2, top + .5), (px + .5, py + 1.7, top + .5), 1.0, 'timber', 7, True); part.bar((px + 1.0, py + .2, top + 1.35), (px + 1.0, py + 1.7, top + 1.35), .95, 'canvas', 6, True) if i < 3 else None
    kit.empty('rail_side', (0, -9.6, top)); kit.empty('waterline', (0, 0, 3.6)); kit.empty('crane_1', (0, 8.1, top)); kit.empty('crane_2', (38, 8.1, top)); kit.empty('berth_1', (0, 17.5, 3.6)); kit.empty('worker_1', (5, 4, top)); kit.empty('worker_2', (-14, 6, top)); kit.empty('worker_3', (34, 2, top))


def fishing_harbour(kit, lod):
    """Pier on piles with drying racks. z = 0 is the sea bed; water lies at +Y."""
    b = kit.base; deck = 4.6
    def platform(x0, y0, x1, y1, nx, ny):
        b.box((x0, y0, deck - .25), (x1, y1, deck), 'planks', True, tile=0 if lod else 6)
        for i in range(nx if not lod else 2):
            for j in range(ny if not lod else 2): x = x0 + .5 + (x1 - x0 - 1) * i / ((nx if not lod else 2) - 1); y = y0 + .5 + (y1 - y0 - 1) * j / ((ny if not lod else 2) - 1); b.bar((x, y, 0), (x, y, deck - .2), .4, 'bark', 5 if not lod else 3)
    platform(-24, -7, 24, 5, 10, 3); platform(6, 5, 11, 22, 2, 5)
    for x in range(-22, 25, 11) if not lod else (): b.bar((x, 4.7, deck), (x, 4.7, deck + .7), .3, 'timber', 6, True)
    for k in range(3):                                               # stockfish racks
        x = -21 + k * 5.4
        for s in (0, 4.2): b.bar((x + s, -3.0, deck), (x + s, -1.6, deck + 3.4), .14, 'timber', 3); b.bar((x + s, -.2, deck), (x + s, -1.6, deck + 3.4), .14, 'timber', 3)
        for h, y in ((3.3, -1.6), (2.2, -2.05), (2.2, -1.15)):
            b.bar((x - .3, y, deck + h), (x + 4.5, y, deck + h), .1, 'timber', 3); q = [(x, y, deck + h - .85), (x + 4.2, y, deck + h - .85), (x + 4.2, y, deck + h - .05), (x, y, deck + h - .05)]
            for f in range(7 if not lod else 1):
                a, c = (x + .1 + f * .6, x + .1 + f * .6 + .3) if not lod else (x, x + 4.2); q = [(a, y, deck + h - .8), (c, y, deck + h - .8), (c, y, deck + h - .05), (a, y, deck + h - .05)]; b.quad(q, 'fish'); b.quad(q[::-1], 'fish')
    rope_crane(kit, (10.2, 20.5, deck + .6), 3.4, 2.6, 2.4, luff=0, hoist=1.0, rope=2.4, boom='timber', width=.2, lod=lod, start=math.pi, rate=.13, angle=1.0); b.bar((10.2, 20.5, deck), (10.2, 20.5, deck + .6), .6, 'timber', 6, True)
    for k in range(4 if not lod else 1): b.box((-3 + k * 1.1, -5.8, deck), (-2.1 + k * 1.1, -4.9, deck + .6 + .3 * (k % 2)), 'pine', top='fish')
    kit.empty('rail_side', (0, -10, deck)); kit.empty('waterline', (0, 0, 2.6)); kit.empty('berth_1', (3.2, 15, 2.6)); kit.empty('berth_2', (14, 15, 2.6)); kit.empty('worker_1', (-16, 1.6, deck)); kit.empty('worker_2', (8, 12, deck))


def fish_quay(kit, lod):
    b = kit.base; top = 5.0; tile = 6 if not lod else 0; x0, x1, y0, y1 = -30, 22, -9, 9.5
    b.panel([(x1, y1, 0), (x0, y1, 0), (x0, y1, top), (x1, y1, top)], 'stone', tile if tile else 18); b.panel([(x0, y1, 0), (x0, y0, 0), (x0, y0, top), (x0, y1, top)], 'stone', tile); b.panel([(x0, y0, 0), (x1, y0, 0), (x1, y0, top), (x0, y0, top)], 'stone', 0 if lod else 13); b.panel([(x1, y0, 0), (x1, y1, 0), (x1, y1, top), (x1, y0, top)], 'stone', tile); b.panel([(x0, y0, top), (x1, y0, top), (x1, y1, top), (x0, y1, top)], 'concrete', 9 if not lod else 0)
    b.panel([(x1, y0, top), (x1, -1, top), (x1 + 15, -1, .3), (x1 + 15, y0, .3)][::-1], 'stone', tile); b.panel([(x1, y0, 0), (x1 + 15, y0, 0), (x1 + 15, y0, .3), (x1, y0, top)], 'stone'); b.panel([(x1 + 15, -1, 0), (x1, -1, 0), (x1, -1, top), (x1 + 15, -1, .3)], 'stone')
    for s in (-3.6, -6.4): b.bar((x1 + .2, s, top + .05), (x1 + 14.8, s, .45), .16, 'steel', 3)
    for k in range(5 if not lod else 0): b.bar((-26 + k * 11, 9.0, top), (-26 + k * 11, 9.0, top + .7), .42, 'iron', 7, True)
    rope_crane(kit, (18, 7.4, top + .8), 4.2, 3.4, 3.0, luff=0, hoist=1.4, rope=3.0, boom='iron', width=.22, lod=lod, start=math.pi, rate=.12, angle=1.0); b.bar((18, 7.4, top), (18, 7.4, top + .8), .8, 'iron', 7, True)
    for k in range(10 if not lod else 2): i, j = k % 5, k // 5; b.box((-8 + i * 1.25 + (0 if not lod else i * 3), 6.4 + j * 1.0, top), (-7.0 + i * 1.25 + (0 if not lod else 3), 7.2 + j * 1.0, top + .45 + .4 * ((i + j) % 2)), 'pine', top='fish')
    chimney(b, (9.4, -.4, top), .75, 12, 'brick', 8, lod)
    kit.empty('rail_side', (-4, -12, top)); kit.empty('waterline', (0, 0, 3.0)); kit.empty('berth_1', (-10, 13, 3.0)); kit.empty('worker_1', (2, 7, top)); kit.empty('worker_2', (-18, 7.6, top))


# ---------- workshop, winery, farm ----------
def workshop(kit, lod):
    b = kit.base; top = chimney(b, (15.5, 5.0, 0), .8, 16, 'brick', 8, lod); kit.empty('smoke_origin_1', top); door = kit.part('swing_door', (-3.9, -4.0, 0), (0, 0, 1), 0, 1.9); door.box((-3.9, -4.12, .1), (-1.6, -4.0, 3.2), 'green', True)
    w = kit.part('spin_wheel', (14.0, -2.0, 2.6), (1, 0, 0), 2.4); w.wheel((14.0, -2.0, 2.6), 'x', 1.5, .3, 'iron', 6 if not lod else 3, 14 if not lod else 7, .2, .4); b.box((13.5, -3.0, 0), (13.8, -1.0, 2.6), 'brick'); b.bar((14.0, -3.45, 2.6), (14.0, -3.8, 5.4), .12, 'rope', 3)
    glow = kit.part('flicker_forge', (6.4, -4.1, 2.4), (0, -1, 0), 3.1, .5); glow.quad([(5.5, -4.12, 1.7), (7.3, -4.12, 1.7), (7.3, -4.12, 3.2), (5.5, -4.12, 3.2)], 'fire'); b.box((-6, -10.6, 0), (-2.4, -9.2, 1.1), 'steel'); b.box((-1.6, -10.4, 0), (.4, -9.0, 1.4), 'pine'); b.box((8.4, -10.4, 0), (11.4, -9.2, .9), 'pine')
    kit.empty('rail_side', (0, -12.5, 0)); kit.empty('worker_1', (3, -9.6, 0))


def winery(kit, lod):
    b = kit.base; low, beam = Vector((5.6, -8.3, 2.2)), Vector((5.6, -8.3, 6.6)); b.bar((5.6, -5.6, 6.6), beam, .26, 'timber', 4, True); sling = kit.part('slide_hook', low, (0, 0, 1), .6, 1.4); b.bar(beam, low + Vector((0, 0, .6)), .05, 'rope', 3, ends=(kit.still, sling.move)); sling.bar(low - Vector((.6, 0, 0)), low + Vector((.6, 0, 0)), 1.0, 'timber', 9 if not lod else 5, True)
    for k in range(9 if not lod else 3): i, j = k % 5, k // 5; x = -10.5 + i * 1.15 + j * .57; b.bar((x, -9.6, .5 + j * .88), (x, -8.2, .5 + j * .88), 1.05, 'timber', 9 if not lod else 5, True, 'pine')
    press = kit.part('spin_screw', (0, -9.6, 2.4), (0, 0, 1), .5); press.bar((0, -9.6, 1.6), (0, -9.6, 3.0), .22, 'iron', 6); press.bar((-1.4, -9.6, 2.9), (1.4, -9.6, 2.9), .12, 'timber', 4, True); b.bar((0, -9.6, .15), (0, -9.6, 1.5), 1.7, 'timber', 10 if not lod else 6, True, 'red'); b.box((-1.2, -10.8, 0), (1.2, -8.4, .18), 'stone')
    kit.empty('smoke_origin_1', (-5.0, 1.2, 13.0)); kit.empty('rail_side', (0, -12.5, 0)); kit.empty('worker_1', (2.2, -10.4, 0))


def farmstead(kit, lod):
    b = kit.base; b.heap((9.5, -9.5, 0), 2.0, 1.8, 2.1, 'straw', 8 if not lod else 5, 3); b.heap((6.4, -11.2, 0), 1.6, 1.4, 1.2, 'timber', 7 if not lod else 5, 5)
    pump = kit.part('swing_arm', (-6.0, -9.0, 1.35), (1, 0, 0), 1.3, .3); b.bar((-6, -9.0, 0), (-6, -9.0, 1.5), .22, 'iron', 6, True); pump.bar((-6, -9.0, 1.35), (-6, -10.1, 1.15), .07, 'iron', 4, True); b.box((-6.5, -8.6, 0), (-5.5, -7.0, .5), 'stone')
    b.box((-1.4, -10.6, .6), (1.8, -9.2, 1.2), 'timber', True, 'straw'); w = b
    for x in (-.8, 1.2):
        for y in (-10.75, -9.05): w.wheel((x, y, .5), 'y', .5, .08, 'timber', 6, 10, .08) if not lod else None
    for k in range(6 if not lod else 2): x = -11 + k * (2.2 if not lod else 11); b.bar((x, -13, 0), (x, -13, 1.2), .14, 'timber', 4)
    for z in (.5, 1.0): b.bar((-11, -13, z), (0, -13, z), .09, 'timber', 3)
    kit.empty('rail_side', (0, -15, 0)); kit.empty('worker_1', (-5, -10.6, 0)); kit.empty('smoke_origin_1', chimney(b, (8.5, 5.2, 5.5), .4, 4.3, 'brick', 6, lod))
