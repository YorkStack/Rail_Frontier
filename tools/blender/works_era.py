"""Houses and shops of 1930 to 1990 that text-to-3D had left soft, drawn as real construction (works_arch.py). Front -Y, metres."""
import math
from mathutils import Vector
from works_house import course, faces, hipped, pots, quoins, slope, steps, walls, win


def gable_dormers(b, spots, y0, H, R, half, wall, roof, trim, w=1.25, h=1.2, kind='window', side=-1):
    """Dormers on the slope that starts at y0 with the ridge half a depth behind it; side -1 front, +1 back."""
    k = R / half; out = y0 - side * .9; z = H + .16 + .9 * k - .08; back = out - side * (h + .75) / k; lo, hi = min(out, back), max(out, back)
    for x in spots:
        f = ((x - w / 2, out), (x + w / 2, out)) if side < 0 else ((x + w / 2, out), (x - w / 2, out)); b.wall(*f, z - .25, z + h, wall); b.wall((x + w / 2, lo), (x + w / 2, hi), z - .25, z + h, wall); b.wall((x - w / 2, hi), (x - w / 2, lo), z - .25, z + h, wall); b.tri((*f[0], z + h), (*f[1], z + h), (x, out, z + h + w * .42), wall)
        b.opening(*f, kind, 0, z + .12, w * .66, h - .22, frame=trim, sill=False); b.roof((x - w / 2, lo, 0), (x + w / 2, hi, z + h), w * .42, roof, 'y', .16, .16, .09, trim)


def porch(b, x, y, floor, style, wall, roof, trim, w=2.0):
    """Entrance: 'hood' flat slab on brackets, 'gable' roof on two posts, 'arch' masonry loggia."""
    if style == 'hood': b.block((x - .85, y - .95, floor + 2.42), (x + .85, y, floor + 2.55), 'stonecap', bottom=True); [b.beam((x + s * .72, y - .85, floor + 2.42), (x + s * .72, y - .02, floor + 1.85), .08, trim, False) for s in (-1, 1) if not b.lod]
    elif style == 'gable':
        d = 1.35; z = floor + 2.4; b.block((x - w / 2, y - d, 0), (x + w / 2, y - .05, floor), 'stonecap'); [b.beam((x + s * (w / 2 - .12), y - d + .14, floor), (x + s * (w / 2 - .12), y - d + .14, z), .15, trim, False) for s in (-1, 1)]; b.beam((x - w / 2, y - d + .14, z + .06), (x + w / 2, y - d + .14, z + .06), .16, trim); b.tri((x - w / 2, y - d + .1, z + .12), (x + w / 2, y - d + .1, z + .12), (x, y - d + .1, z + .12 + w * .36), wall); b.roof((x - w / 2, y - d + .1, 0), (x + w / 2, y, z + .12), w * .36, roof, 'y', .22, .16, .10, trim)
        if not b.lod: [(b.beam((x + s * (w / 2 - .12), y - d + .14, floor + .82), (x + s * (w / 2 - .12), y, floor + .82), .07, trim, False), [b.beam((x + s * (w / 2 - .12), y - d + .14 + e, floor), (x + s * (w / 2 - .12), y - d + .14 + e, floor + .82), .045, trim, False) for e in (.3, .55, .8, 1.05)]) for s in (-1, 1)]
    steps(b, x, y - (1.35 if style == 'gable' else .06), min(w, 1.6), 3 if floor > .4 else 1, floor)


def later_house(kit, lod, X=5.1, Y0=-3.9, Y1=3.9, H=5.6, R=2.8, along='x', hip=False, wall='cream', lower=None, roof='slate', base='concrete', trim='trim', kind='window', cols=3, door=0.0, entry='hood', shutters=None, dormers=(), back_dormers=(), stack='brick', stacks=((1.2, .3),), corners=False, sides=2, wide=1.1, floor=.45, attic=1, quoin=False, bands=False, second=None):
    """Two-storey house: rows of cased windows on a grid, entrance with hood or porch, gabled or hipped roof, optional dormers."""
    b = kit.use(list(dict.fromkeys([wall, lower or wall, roof, base, stack])), list(dict.fromkeys([kind, 'window', 'door', *(['shutter'] if shutters else [])])), ['clay', 'iron', trim]); F = faces(-X, Y0, X, Y1); M = floor + (H - floor) * .5
    walls(b, -X - .06, Y0 - .06, X + .06, Y1 + .06, 0, floor, base); b.flat(-X - .06, Y0 - .06, X + .06, Y1 + .06, floor, base)
    if lower: walls(b, -X, Y0, X, Y1, floor, M, lower); walls(b, -X, Y0, X, Y1, M, H, wall)
    else: walls(b, -X, Y0, X, Y1, floor, H, wall)
    if hip: hipped(b, -X, Y0, X, Y1, H, R, roof, .5, trim)
    else:
        m = (Y0 + Y1) / 2; [b.tri(*q, wall) for q in ((((X, Y0, H), (X, Y1, H), (X, m, H + R)), ((-X, Y1, H), (-X, Y0, H), (-X, m, H + R))) if along == 'x' else (((-X, Y0, H), (X, Y0, H), (0, Y0, H + R)), ((X, Y1, H), (-X, Y1, H), (0, Y1, H + R))))]; b.roof((-X, Y0, 0), (X, Y1, H), R, roof, along, .45, .32, .16, trim)
        for g in (('left', 'right') if along == 'x' else ('front', 'back')): [win(b, F[g], u, H + .35, .85, 1.1, kind, trim) for u in ((0,) if attic == 1 else (-.8, .8))]
    if corners and not lod: [b.block((x - .08, y - .08, floor), (x + .08, y + .08, H), trim) for x in (-X, X) for y in (Y0, Y1)]
    if quoin: quoins(b, -X, Y0, X, Y1, floor, H - .05, 'stonecap')
    if bands and not lod: course(b, -X, Y0, X, Y1, M - .08, .05, .16, trim); course(b, -X, Y0, X, Y1, H - .22, .05, .2, trim)
    grid = lambda n, L: [(i - (n - 1) / 2) * 2 * L / n * .96 for i in range(n)]; h = 1.35; z0, z1 = floor + .8, M + .72; side = (Y1 - Y0) / 2
    for u in grid(cols, X):
        win(b, F['front'], u, z1, wide, h, kind, trim, shutters)
        if abs(u - door) > .95 and (second is None or abs(u - second) > .95): win(b, F['front'], u, z0, wide, h, kind, trim, shutters)
        win(b, F['back'], u, z1, wide, h, kind, trim)
        if abs(u) > .9: win(b, F['back'], u, z0, wide, h, kind, trim)
    for g in ('left', 'right'):
        for u in grid(sides, side): [win(b, F[g], u, z, wide * .9, h, kind, trim, shutters) for z in (z0, z1)]
    for u in (door, *(() if second is None else (second,))): win(b, F['front'], u, floor, 1.05, 2.15, 'door', trim); porch(b, u, Y0, floor, entry, wall, roof, trim)
    win(b, F['back'], 0, floor, 1.0, 2.1, 'door', trim); half = side
    if along == 'x' and not hip: gable_dormers(b, dormers, Y0, H, R, half, wall, roof, trim, kind=kind); gable_dormers(b, back_dormers, Y1, H, R, half, wall, roof, trim, kind=kind, side=1)
    elif hip: gable_dormers(b, dormers, Y0, H, R, min(X, half) + .5, wall, roof, trim, kind=kind)
    elif dormers:                                                      # ridge along Y: dormers look out of the long sides
        k = R / X; w, dh = 1.25, 1.15
        for s in (-1, 1):
            out = s * (X - .9); z = H + .16 + .9 * k - .08; back = out - s * (dh + .75) / k; lo, hi = min(out, back), max(out, back)
            for y in dormers: f = ((out, y - w / 2), (out, y + w / 2)) if s > 0 else ((out, y + w / 2), (out, y - w / 2)); b.wall(*f, z - .25, z + dh, wall); b.wall((lo, y - w / 2), (hi, y - w / 2), z - .25, z + dh, wall); b.wall((hi, y + w / 2), (lo, y + w / 2), z - .25, z + dh, wall); b.tri((*f[0], z + dh), (*f[1], z + dh), (out, y, z + dh + .6), wall); b.opening(*f, kind, 0, z + .1, .85, .95, frame=trim, sill=False); b.roof((lo, y - w / 2, 0), (hi, y + w / 2, z + dh), .6, roof, 'x', .16, .16, .09, trim)
    for x, y in stacks: b.chimney(x, y, H + R * .4, H + R + .95, .72, stack); pots(b, x, y, H + R + 1.0, 1)
    if not lod and not hip:
        for y, s in (((Y0, -1), (Y1, 1)) if along == 'x' else ()): z = H - .45 * R / half + .06; b.bar((-X - .25, y + s * .52, z), (X + .25, y + s * .52, z), .14, 'iron', 5); b.bar((X - .2, y + s * .07, .1), (X - .2, y + s * .07, H - .1), .09, 'iron', 6)


def later_shop(kit, lod, H=6.2, R=2.6, floors=2, wall='cream', lower=None, roof='slate', base='concrete', trim='trim', door=0.0, bays=4, kind='window', upper=8, canopy='slab', shape='gable', dormers=(), front='steel', stack=None, piers=None, name=None, centre=None, frame='trim', Y0=-4.3, Y1=4.4, fascia=None):
    """Shop of the 18 x 10 m class: a run of plate-glass bays with a door at `door`, canopy, one or two floors, gabled or flat roof."""
    X = 9.0; plain = [p for p in (trim, front, frame, fascia, 'steel', 'iron', 'clay') if p]; b = kit.use(list(dict.fromkeys([wall, lower or wall, roof, base, *([stack] if stack else []), *([piers] if piers else [])]))[:5], list(dict.fromkeys(['shop', kind, 'glassdoor', 'door', *([name] if name else [])])), list(dict.fromkeys(plain))); F = faces(-X, Y0, X, Y1); M = 3.45 if floors > 1 else H; m = (Y0 + Y1) / 2; half = (Y1 - Y0) / 2; P = ((-X, Y0 - .02), (X, Y0 - .02))
    walls(b, -X - .05, Y0 - .05, X + .05, Y1 + .05, 0, .42, base); b.flat(-X - .05, Y0 - .05, X + .05, Y1 + .05, .42, base); walls(b, -X, Y0, X, Y1, .42, M, lower or wall); walls(b, -X, Y0, X, Y1, M, H, wall) if floors > 1 else None
    if shape == 'gable':
        [b.tri(*q, wall) for q in (((X, Y0, H), (X, Y1, H), (X, m, H + R)), ((-X, Y1, H), (-X, Y0, H), (-X, m, H + R)))]; b.roof((-X, Y0, 0), (X, Y1, H), R, roof, 'x', .42, .18 if not stack else .02, .16, trim); gable_dormers(b, dormers, Y0, H, R, half, wall, roof, trim)
    else:                                                              # flat roof behind a coped parapet
        p = H + R; walls(b, -X, Y0, X, Y1, H, p, wall); t = .3; i = [(-X + t, Y0 + t), (X - t, Y0 + t), (X - t, Y1 - t), (-X + t, Y1 - t)]; o = [(-X - .08, Y0 - .08), (X + .08, Y0 - .08), (X + .08, Y1 + .08), (-X - .08, Y1 + .08)]; b.flat(-X + t, Y0 + t, X - t, Y1 - t, H + .05, roof)
        for k in range(4): j = (k + 1) % 4; b.quad([(*o[k], p), (*o[j], p), (*o[j], p + .16), (*o[k], p + .16)], trim); b.quad([(*o[k], p + .16), (*o[j], p + .16), (*i[j], p + .16), (*i[k], p + .16)], trim); b.wall(i[j], i[k], H + .05, p + .16, wall)
        if not lod: b.block((3.2, 1.2, H + .05), (4.6, 2.4, H + 1.0), 'steel'); b.bar((-4, 1.6, H + .05), (-4, 1.6, H + .9), .35, 'iron', 8, True)
    # ground floor front: bays left and right of the door, sized to fill the wall
    for a, e in ((-X + .45, door - 1.0), (door + 1.0, X - .45)):
        L = e - a; n = max(1, round(bays * L / (2 * X))) if L > 1.2 else 0
        for i in range(n): b.opening(*P, 'shop', a + (i + .5) * L / n, .62, L / n - .42, 2.15 if floors > 1 else min(2.15, H - 1.2), frame=front, depth=.07)
        if piers: [b.block((a + i * L / n - .17, Y0 - .16, 0), (a + i * L / n + .17, Y0, M - .1), piers, 'stonecap') for i in range(n + 1)]
    b.opening(*P, 'glassdoor', door, .12, 1.55, 2.6, frame=front, depth=.08); b.block((door - 1.1, Y0 - .75, 0), (door + 1.1, Y0 - .06, .12), 'stonecap')
    if fascia: b.block((-X + .25, Y0 - .16, 2.88), (X - .25, Y0, 3.32), fascia, bottom=True)
    if name: x0, z0 = (door, 2.90) if floors > 1 else (door, H - .52); b.block((x0 - 1.45, Y0 - .26, z0 - .02), (x0 + 1.45, Y0 - .02, z0 + .48), 'iron', bottom=True); b.quad([(x0 - 1.42, Y0 - .27, z0), (x0 + 1.42, Y0 - .27, z0), (x0 + 1.42, Y0 - .27, z0 + .46), (x0 - 1.42, Y0 - .27, z0 + .46)], name)
    z = 3.36 if floors > 1 else H - .62
    if canopy == 'slab': b.block((-X + .1, Y0 - 1.05, z), (X - .1, Y0, z + .16), 'stonecap', roof if shape == 'flat' else 'stonecap', True); b.block((-X + .06, Y0 - 1.10, z - .04), (X - .06, Y0 - 1.04, z + .22), trim, bottom=True)
    elif canopy in ('tile', 'posts'):
        d = .85 if canopy == 'tile' else 1.15; lo = z - .38; q = [(-X + .1, Y0 - d, lo), (X - .1, Y0 - d, lo), (X - .1, Y0, z + .25), (-X + .1, Y0, z + .25)]; slope(b, *q, roof if shape == 'gable' else 'redtile' if 'redtile' in kit.sheet.skins else roof); r = [(x, y, v - .10) for x, y, v in q]; b.strip([r[1], r[0], r[3], r[2]], 'timber', (0, 2.2)); b.beam((-X + .1, Y0 - d, lo - .06), (X - .1, Y0 - d, lo - .06), .12, trim, h=.2)
        for i in range(bays + 1 if canopy == 'posts' else 0): x = -X + .35 + (2 * X - .7) * i / bays; b.block((x - .17, Y0 - d + .02, 0), (x + .17, Y0 - d + .36, .7), base, 'stonecap') if not lod else None; b.beam((x, Y0 - d + .18, .7 if not lod else 0), (x, Y0 - d + .18, lo - .1), .18, trim, False)
    if floors > 1:
        for i in range(upper): win(b, F['front'], (i - (upper - 1) / 2) * 2 * X / upper * .97, M + .72, 1.05 if kind != 'modern' else 1.35, 1.35, kind, frame)
        [win(b, F['back'], (i - 2.5) * 2.9, M + .72, 1.05, 1.3, kind, frame) for i in range(6)]
    [win(b, F['back'], u, 1.2, 1.2, 1.3, kind, frame) for u in (-6.8, -4.0, 4.0, 6.8)]; win(b, F['back'], 0, .12, 1.8, 2.4, 'door', frame); [win(b, F[g], u, zz, 1.05, 1.35, kind, frame) for g in ('left', 'right') for u in (-2.1, 2.1) for zz in ((1.2, M + .72) if floors > 1 else (1.2,))]
    if stack:                                                          # raised party gables with stacks
        for s in (-1, 1): x = s * (X - .3); b.block((x - .32, m - .85, H + R - .5), (x + .32, m + .85, H + R + 1.0), stack, 'stonecap'); pots(b, x, m, H + R + 1.0, 4, 'y')
    if centre == 'gable':                                              # cross gable over the entrance
        w, r = 2.1, 1.7; y = Y0 - .10; back = Y0 + (r + .4) * half / R + .4; b.wall((door - w, y), (door + w, y), M if floors > 1 else H - .5, H + .3, wall); b.tri((door - w, y, H + .3), (door + w, y, H + .3), (door, y, H + .3 + r), wall); [b.wall(p, q, H - .5, H + .3, wall) for p, q in (((door + w, y), (door + w, back)), ((door - w, back), (door - w, y)))]; b.roof((door - w, y, 0), (door + w, min(back, m), H + .3), r, roof, 'y', .28, .25, .13, trim)
        if floors > 1: win(b, ((door - w, y), (door + w, y)), 0, M + .75, 1.5, 1.35, kind, frame)
    elif centre == 'tower':                                            # stepped pylon of the picture-palace years
        for w, top, y in ((2.5, H + R + .55, .28), (1.7, H + R + 1.15, .42), (.85, H + R + 1.7, .56)): b.block((door - w, Y0 - y, 3.6), (door + w, Y0 + .6, top), wall, trim, not lod)
        [b.quad([(door + u - .13, Y0 - .57, 4.2), (door + u + .13, Y0 - .57, 4.2), (door + u + .13, Y0 - .57, H + R + 1.2), (door + u - .13, Y0 - .57, H + R + 1.2)], fascia or trim) for u in (-.5, 0, .5)]
    elif centre == 'block': b.block((door - 2.3, Y0 - .35, z + .3), (door + 2.3, Y0 + 5.2, H + R + .9), wall, roof); course(b, door - 2.3, Y0 - .35, door + 2.3, Y0 + 5.2, H + R + .74, .10, .18, trim)


def mission_house(kit, lod):
    """Arizona, 1990: stuccoed two-storey house, low hipped pantile roofs, arched porch at the door, garage wing."""
    b = kit.use(['adobe', 'pantile', 'concrete'], ['modern', 'door', 'gate', 'arched'], ['iron', 'oak', 'clay']); W, R = 'adobe', 'pantile'; T = 'stonecap'; G = faces(-4.5, -4.6, 4.5, 5.6); U = faces(-4.5, -2.4, 2.6, 5.6)
    walls(b, -4.5, -4.6, 4.5, 5.6, 0, 3.0, W); course(b, -4.5, -4.6, 4.5, 5.6, 0, .05, .22, 'stonecap'); hipped(b, -4.5, -4.6, 4.5, 5.6, 2.95, 1.35, R, .42, 'oak'); walls(b, -4.5, -2.4, 2.6, 5.6, 2.9, 6.1, W); hipped(b, -4.5, -2.4, 2.6, 5.6, 6.05, 1.55, R, .48, 'oak')
    win(b, G['front'], -2.6, .06, 2.7, 2.25, 'gate', T); win(b, G['front'], 1.4, .16, 1.1, 2.2, 'door', T); win(b, G['front'], 3.55, .95, 1.1, 1.35, 'modern', T); y = -4.6
    for x in (.35, 2.45): b.block((x - .24, y - 1.5, 0), (x + .24, y - 1.02, 2.35), W, T)
    b.block((.11, y - 1.5, 2.35), (2.69, y - 1.02, 3.0), W, bottom=True); n = 6 if not lod else 3                              # arch infill under the beam
    for i in range(n):
        a, e = math.pi * i / n, math.pi * (i + 1) / n; p, q = [(1.4 - math.cos(t) * .81, 1.78 + math.sin(t) * .55) for t in (a, e)]; b.strip([(p[0], y - 1.5, p[1]), (q[0], y - 1.5, q[1]), (q[0], y - 1.5, 2.36), (p[0], y - 1.5, 2.36)], W, (0, .05)); b.strip([(q[0], y - 1.02, q[1]), (p[0], y - 1.02, p[1]), (p[0], y - 1.02, 2.36), (q[0], y - 1.02, 2.36)], W, (0, .05)); b.strip([(p[0], y - 1.02, p[1]), (q[0], y - 1.02, q[1]), (q[0], y - 1.5, q[1]), (p[0], y - 1.5, p[1])], W, (0, .05))
    slope(b, (-.05, y - 1.62, 3.0), (2.85, y - 1.62, 3.0), (2.85, y + .2, 3.55), (-.05, y + .2, 3.55), R); b.strip([(2.85, y - 1.62, 2.94), (-.05, y - 1.62, 2.94), (-.05, y + .2, 3.0), (2.85, y + .2, 3.0)], 'timber', (0, .36)); [b.tri(*q, W) for q in (((2.69, y - 1.5, 3.0), (2.69, y, 3.0), (2.69, y, 3.46)), ((.11, y, 3.0), (.11, y - 1.5, 3.0), (.11, y, 3.46)))]; b.block((.1, y - 1.5, 0), (2.7, y, .14), 'concrete')
    for u in (-1.9, 1.5): win(b, U['front'], u, 4.35, 1.5, 1.2, 'modern', T)
    [win(b, U[g], u, 4.35, 1.2, 1.15, 'modern', T) for g in ('left', 'back') for u in (-2.1, 1.8)]; win(b, U['right'], 1.4, 4.7, .9, .9, 'modern', T); [win(b, G[g], u, 1.0, 1.2, 1.3, 'modern', T) for g in ('left', 'right') for u in (-1.6, 2.4)]; win(b, G['back'], 1.6, .12, 2.0, 2.2, 'modern', T); win(b, G['back'], -2.0, 1.0, 1.4, 1.2, 'modern', T); b.chimney(-3.0, 4.4, 6.2, 8.1, .8, W)
    if not lod: [b.bar((x, -4.62, 2.62), (x, -4.98, 2.62), .15, 'oak', 6, True) for x in (-3.9, -3.2, -2.5, -1.8, -1.1)]
