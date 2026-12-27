"""Arizona's buildings of 1900 and the plain yard, field and river models of Rhine and Tyne, drawn as real construction (works_arch.py).

Source axes: front -Y, metres, ground z = 0; carts, trucks and barges point to +Y.
"""
import math
from mathutils import Vector
from works_house import faces, hipped, slope, steps, walls, win, course, pots, quoins
from works_sites import lathe


def verandah(b, x0, x1, y0, y1, floor, z, posts, trim, roof, rise=.75, rail=True, deck='deck'):
    """Boarded porch y0 .. y1 (house wall) on piers with turned posts, rails, a shallow roof and steps in the middle."""
    b.block((x0, y0, floor - .16), (x1, y1, floor), 'timber', deck, not b.lod); [b.block((x - .16, y0 + .06, 0), (x + .16, y0 + .38, floor - .16), 'rubble' if 'rubble' in b.kit.sheet.skins else 'timber') for x in posts]
    for x in posts: b.beam((x, y0 + .2, floor), (x, y0 + .2, z), .15, trim, False); [b.beam((x, y0 + .2, z - .55), (x + s * .45, y0 + .2, z - .05), .07, trim, False) for s in (-1, 1) if x0 < x + s * .5 < x1 and not b.lod]
    b.beam((x0 + .02, y0 + .2, z + .08), (x1 - .02, y0 + .2, z + .08), .18, trim); q = [(x0 - .25, y0 - .28, z + .12), (x1 + .25, y0 - .28, z + .12), (x1 + .25, y1, z + .12 + rise), (x0 - .25, y1, z + .12 + rise)]; slope(b, *q, roof); r = [(x, y, v - .09) for x, y, v in q]; b.strip([r[1], r[0], r[3], r[2]], 'timber', (0, (x1 - x0) / 8)); b.quad([r[0], r[1], q[1], q[0]], trim)
    for e, s in ((x0, -1), (x1, 1)): t = [(e, y0 + .1, z + .16), (e, y1, z + .16), (e, y1, z + .10 + rise)]; b.quad(t if s > 0 else [t[1], t[0], t[2]], trim)
    if rail and not b.lod:
        for a, c in zip(posts, posts[1:]):
            if a < 0 < c: continue
            [b.beam((a, y0 + .2, floor + h), (c, y0 + .2, floor + h), .07, trim, False) for h in (.12, .85)]; n = max(2, round((c - a) / .26)); [b.beam((a + (c - a) * i / n, y0 + .2, floor + .12), (a + (c - a) * i / n, y0 + .2, floor + .85), .045, trim, False) for i in range(1, n)]
    steps(b, 0, y0 - .02, 1.6, 3, floor, 'plank')


def ranch_house(kit, lod, wall='sagelap', roof='shingle', trim='trim', X=4.4, Y0=-3.9, Y1=4.0, deep=1.9, H=5.3, R=2.9, cross=True, hip=False, stack='brick', base='rubble', floor=.55):
    """Two-storey frame or brick farmhouse behind a full verandah: cased sashes, corner boards, front gable or hipped roof."""
    b = kit.use(list(dict.fromkeys([wall, roof, base, stack, 'deck'])), ['window', 'door'], ['clay', 'iron', 'plank', trim]); F = faces(-X, Y0, X, Y1); lap = 'lap' in wall; up = H - 1.95
    if hip: walls(b, -X - .06, Y0 - .06, X + .06, Y1 + .06, 0, floor, base); walls(b, -X, Y0, X, Y1, floor, H, wall); hipped(b, -X, Y0, X, Y1, H, R, roof, .5, trim)
    else: b.house((-X, Y0, 0), (X, Y1, H), R, wall, roof, base, 'x', floor, {}, trim=trim, corners=False, eave=.45, gable=.38, skirt=0)
    if lap and not lod: [b.block((x - .08, y - .08, floor), (x + .08, y + .08, H), trim) for x in (-X, X) for y in (Y0, Y1)]; course(b, -X, Y0, X, Y1, H - .26, .05, .24, trim)
    if cross:                                                          # gabled wing over the middle of the front
        w, r = 1.75, 1.95; k = R / ((Y1 - Y0) / 2 if not hip else min(X, (Y1 - Y0) / 2) + .5); y = Y0 - .06; back = Y0 + (r + .1) / k + .3; b.wall((-w, y), (w, y), H - .7, H + .25, wall); b.tri((-w, y, H + .25), (w, y, H + .25), (0, y, H + .25 + r), wall); b.roof((-w, y, 0), (w, back, H + .25), r, roof, 'y', .3, .3, .13, trim); b.opening((-w, y), (w, y), 'window', 0, H + .28, .8, 1.05)
        [b.wall(a, c, H - .7, H + .25, wall) for a, c in (((w, y), (w, back)), ((-w, back), (-w, y)))]
    for u in (-X * .62, X * .62): win(b, F['front'], u, 1.25, 1.05, 1.65); win(b, F['front'], u, up, 1.0, 1.4)
    win(b, F['front'], 0, floor, 1.05, 2.15, 'door'); win(b, F['front'], 0, up, 1.0, 1.4); L = (Y1 - Y0) / 2
    for f in ('left', 'right'):
        for u in (-L * .55, L * .55): win(b, F[f], u, 1.25, 1.0, 1.6); win(b, F[f], u, up, 1.0, 1.4)
        if not hip: win(b, F[f], 0, H + .45, .8, 1.0)
    [win(b, F['back'], u, z, 1.0, 1.4) for u in (-X * .62, X * .62) for z in (1.25, up)]; win(b, F['back'], 0, floor, 1.0, 2.05, 'door'); win(b, F['back'], 0, up, .8, 1.2)
    verandah(b, -X, X, Y0 - deep, Y0, floor, 2.95, [-X + .12, -X * .38, X * .38, X - .12], trim, roof, .55); b.chimney(X * .45, Y1 * .35, H + R * .3, H + R + .95, .75, stack); pots(b, X * .45, Y1 * .35, H + R + 1.0, 1)


def adobe_house(kit, lod):
    """Pueblo house: two stepped blocks with thick battered walls, vigas, deep openings with painted lintels, ladder to the roof."""
    b = kit.use(['adobe', 'deck'], ['window', 'door', 'shutter'], ['oak', 'plank', 'blue_paint', 'clay'])
    def mass(x0, y0, x1, y1, z0, h):
        t = .22; low, top = [(x0 - t, y0 - t), (x1 + t, y0 - t), (x1 + t, y1 + t), (x0 - t, y1 + t)], [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]; i = .34; rim = [(x0 + i, y0 + i), (x1 - i, y0 + i), (x1 - i, y1 - i), (x0 + i, y1 - i)]
        for k in range(4):
            j = (k + 1) % 4; L = math.dist(low[k], low[j]) / 8; b.strip([(*low[k], z0), (*low[j], z0), (*top[j], h), (*top[k], h)], 'adobe', (0, L)); b.strip([(*top[k], h), (*top[j], h), (*rim[j], h), (*rim[k], h)], 'adobe', (0, L)); b.strip([(*rim[j], h - .4), (*rim[k], h - .4), (*rim[k], h), (*rim[j], h)], 'adobe', (0, L))
        b.flat(x0 + i, y0 + i, x1 - i, y1 - i, h - .4, 'adobe')
    mass(-5.3, -4.2, 5.3, 4.4, 0, 4.0); mass(-5.0, -.6, 2.0, 4.2, 3.6, 7.2)
    for x0, x1, y, z in ((-4.6, 4.8, -4.2, 3.25), (-4.4, 1.5, -.6, 6.45)):
        n = 9 if x1 > 3 else 6
        for i in range(n if not lod else n // 2): x = x0 + (x1 - x0) * i / ((n if not lod else n // 2) - 1); b.bar((x, y + .1, z), (x, y - .62, z), .20, 'oak', 7 if not lod else 4, True)
    P = ((-5.3, -4.42), (5.3, -4.42)); Q = ((-5.0, -.80), (2.0, -.80))
    def hole(face, u, z, w, h, kind='window'): b.opening(*face, kind, u, z, w, h, frame='blue_paint', sill=kind == 'window')
    hole(P, 2.4, .05, 1.05, 2.1, 'door'); [hole(P, u, 1.15, .95, 1.15) for u in (-3.2, -.6, 4.3)]; hole(Q, 1.6, 4.0, .95, 2.0, 'door'); hole(Q, -1.4, 4.75, .9, 1.1)
    for f, z0 in ((((5.5, -4.2), (5.5, 4.4)), 0), (((-5.5, 4.4), (-5.5, -4.2)), 0), (((5.3, 4.6), (-5.3, 4.6)), 0)): [hole(f, u, 1.2, .9, 1.1) for u in (-2.3, 2.0)]
    hole(((2.2, -.6), (2.2, 4.2)), .3, 4.8, .9, 1.1)
    a, c = Vector((-3.9, -5.6, 0)), Vector((-3.9, -4.1, 4.9))           # ladder
    if not lod:
        [b.beam(a + Vector((s, 0, 0)), c + Vector((s, 0, 0)), .08, 'timber') for s in (-.28, .28)]; [b.beam(a.lerp(c, i / 12) - Vector((.28, 0, 0)), a.lerp(c, i / 12) + Vector((.28, 0, 0)), .055, 'timber', False) for i in range(1, 12)]
        for x, y, r in ((1.0, -4.75, .26), (1.55, -4.7, .19), (3.6, -4.7, .22)): b.bar((x, y, 0), (x, y, r * 1.3), r * 1.5, 'clay', 9, False, taper=1.35); b.bar((x, y, r * 1.3), (x, y, r * 2.4), r * 2.02, 'clay', 9, True, 'dark', taper=.6)
    b.beam((-4.9, -4.55, 2.45), (-2.0, -4.55, 2.45), .01, 'oak') if False else None


def false_front(kit, lod, wall='red', roof='shingle', trim='trim', flat=False, sign='sign_stores', X=5.6, Y0=-6.3, Y1=6.9, deep=3.0, H=4.9, R=2.9, top=8.4):
    """Western store: gabled shed behind a tall boarded front with cornice and name board, shop windows under a boardwalk awning."""
    b = kit.use(list(dict.fromkeys([wall, roof, 'deck', 'timberwall' if False else 'rubble'])), ['shop', 'window', 'glassdoor', 'door', sign], ['plank', 'iron', 'sack', trim]); F = faces(-X, Y0, X, Y1); f = .35
    if flat: walls(b, -X - .05, Y0, X + .05, Y1 + .05, 0, f, 'rubble'); walls(b, -X, Y0, X, Y1, f, H + .5, wall); b.flat(-X, Y0, X, Y1, H + .1, roof); [b.quad(q, trim) for q in ([(X, Y0, H + .5), (X, Y1, H + .5), (X - .25, Y1 - .25, H + .5), (X - .25, Y0, H + .5)], [(-X, Y1, H + .5), (-X, Y0, H + .5), (-X + .25, Y0, H + .5), (-X + .25, Y1 - .25, H + .5)], [(X, Y1, H + .5), (-X, Y1, H + .5), (-X + .25, Y1 - .25, H + .5), (X - .25, Y1 - .25, H + .5)])]; walls(b, X - .25, Y0, -X + .25, Y1 - .25, H + .1, H + .5, wall) if False else [b.wall(a, c, H + .1, H + .5, wall) for a, c in (((X - .25, Y1 - .25), (X - .25, Y0)), ((-X + .25, Y1 - .25), (X - .25, Y1 - .25)), ((-X + .25, Y0), (-X + .25, Y1 - .25)))]
    else: b.house((-X, Y0 + .1, 0), (X, Y1, H), R, wall, roof, 'rubble', 'y', f, {}, trim=trim, corners=False, eave=.35, gable=.25, skirt=0)
    y = Y0 - .06; b.block((-X - .12, y, f), (X + .12, y + .30, top - .9), wall, trim); b.block((-X * .62, y, top - .9), (X * .62, y + .30, top - .2), wall, trim); [b.block((x0, y - .22, z), (x1, y + .42, z + .22), trim, bottom=True) for x0, x1, z in ((-X * .62 - .15, X * .62 + .15, top - .2), (-X - .28, -X * .62, top - .9), (X * .62, X + .28, top - .9))]
    if not lod: [b.block((x - .09, y - .16, top - .5), (x + .09, y, top - .2), trim, bottom=True) for x in (-3.1, -1.55, 0, 1.55, 3.1)]
    b.quad([(-2.3, y - .05, top - 2.35), (2.3, y - .05, top - 2.35), (2.3, y - .05, top - 1.35), (-2.3, y - .05, top - 1.35)], sign); P = ((-X, y), (X, y)); [b.opening(*P, 'shop', s * 3.3, .85, 3.3, 1.95, frame=trim) for s in (-1, 1)]; b.opening(*P, 'glassdoor', 0, f, 1.5, 2.35, frame=trim)
    [win(b, P, s * 4.35, top - 2.45, .9, 1.2, frame=trim) for s in (-1, 1)] if not flat else None
    b.block((-X - .1, y - deep, .15), (X + .1, y, f), 'timber', 'deck'); posts = (-X + .1, -X * .36, X * .36, X - .1); z = 3.35
    for x in posts: b.beam((x, y - deep + .18, f), (x, y - deep + .18, z), .17, trim, False); [b.beam((x, y - deep + .18, z - .6), (x + s * .5, y - deep + .18, z - .04), .08, trim, False) for s in (-1, 1) if abs(x + s * .5) < X and not lod]
    b.beam((-X, y - deep + .18, z + .08), (X, y - deep + .18, z + .08), .20, trim); q = [(-X - .25, y - deep - .15, z + .10), (X + .25, y - deep - .15, z + .10), (X + .25, y, z + .85), (-X - .25, y, z + .85)]; slope(b, *q, roof); r = [(u, v, w - .10) for u, v, w in q]; b.strip([r[1], r[0], r[3], r[2]], 'timber', (0, 1.4)); b.quad([r[0], r[1], q[1], q[0]], trim)
    for s in (-1, 1): t = [(s * (X + .2), y - deep, z + .10), (s * (X + .2), y, z + .10), (s * (X + .2), y, z + .8)]; b.quad(t if s > 0 else [t[1], t[0], t[2]], trim)
    for g in ('left', 'right'): [win(b, F[g], u, 1.35, 1.05, 1.6, frame=trim) for u in (-3.6, 0, 3.6)]
    [win(b, F['back'], u, 1.4, 1.0, 1.4, frame=trim) for u in (-3.4, 3.4)]; win(b, F['back'], 0, f, 1.4, 2.3, 'door', trim); steps(b, 0, y - deep, 2.2, 1, .2, 'plank'); b.bar((X * .5, 2.5, H + (.3 if flat else 1.4)), (X * .5, 2.5, H + (1.8 if flat else R + .7)), .28, 'iron', 8 if not lod else 5, True, 'dark')
    if not lod: b.block((-4.9, y - .85, f), (-3.7, y - .35, f + .5), 'plank'); [b.bar((x, y - .6, f), (x, y - .6, f + .85), .56, 'plank', 9, True, taper=.92) for x in (4.6, 5.15)]; [b.bar((x, y - .55, f), (x, y - .55, f + .6), .44, 'sack', 7, True, taper=.75) for x in (1.45, 1.95)]


def depot(kit, lod, wall='yellowlap', roof='shingle', trim='trim_dark'):
    """Western depot along the line: boarded walls, wide bracketed eaves, bay window for the agent, freight doors, plank platform."""
    b = kit.use([wall, roof, 'deck', 'rubble'], ['window', 'door', 'gate', 'poster', 'sign_depot'], ['plank', 'iron', 'sack', trim]); X, Y0, Y1, H, R, f = 3.7, -12.4, 9.6, 4.5, 3.0, .85; b.block((-6.0, -14.6, 0), (6.0, 12.2, f), 'timber', 'deck'); F = faces(-X, Y0, X, Y1); m = (Y0 + Y1) / 2
    walls(b, -X, Y0, X, Y1, f, f + H - .4, wall); h = f + H - .4; [b.tri(*q, wall) for q in (((-X, Y0, h), (X, Y0, h), (0, Y0, h + R)), ((X, Y1, h), (-X, Y1, h), (0, Y1, h + R)))]; b.roof((-X, Y0, 0), (X, Y1, h), R, roof, 'y', 1.35, 1.2, .18, trim)
    if not lod:
        [b.block((x - .09, y - .09, f), (x + .09, y + .09, h), trim) for x in (-X, X) for y in (Y0, Y1)]; course(b, -X, Y0, X, Y1, f + 1.0, .05, .14, trim); k = R / X
        for s in (-1, 1):
            for i in range(9): y = Y0 + .4 + (Y1 - Y0 - .8) * i / 8; b.beam((s * X, y, h - 1.0), (s * (X + 1.15), y, h - 1.15 * k + .02), .12, trim, False); b.beam((s * X, y, h - 1.15 * k + .0), (s * (X + 1.2), y, h - 1.15 * k + .0), .10, trim, False)
    for f_, s in (('right', 1), ('left', -1)):
        for u in (-8.8, -6.2, 3.6): win(b, F[f_], u, f + .85, 1.1, 1.75, frame=trim)
        win(b, F[f_], -3.6, f, 1.15, 2.35, 'door', trim); [win(b, F[f_], u, f + .02, 2.4, 2.75, 'gate', trim) for u in ((6.3, 9.3) if s > 0 else (6.3, 9.3))]
        y = m; w = 1.25; b.block((min(s * X, s * (X + .85)), y - w, f), (max(s * X, s * (X + .85)), y + w, f + 2.9), wall, trim) if s > 0 else None
        if s > 0: b.opening((X + .85, y - w), (X + .85, y + w), 'window', 0, f + .85, 1.7, 1.75, frame=trim); [b.opening(a, c, 'window', 0, f + .85, .55, 1.75, frame=trim) for a, c in (((X, y - w), (X + .85, y - w)), ((X + .85, y + w), (X, y + w)))]
    win(b, F['front'], 0, f, 1.3, 2.4, 'door', trim); [win(b, F['front'], u, f + .85, 1.0, 1.7, frame=trim) for u in (-2.3, 2.3)]; [win(b, F[g], 0, h + .5, 1.1, 1.3, frame=trim) for g in ('front', 'back')]; win(b, F['back'], 0, f, 2.4, 2.75, 'gate', trim)
    for y, s in ((Y0 - .03, -1), (Y1 + .03, 1)): b.quad([(-s * -1.5, y, f + 2.75), (-s * 1.5, y, f + 2.75), (-s * 1.5, y, f + 3.4), (-s * -1.5, y, f + 3.4)], 'sign_depot')
    b.chimney(0, m + 3, h + R - .8, h + R + 1.0, .7, 'rubble'); steps(b, 0, -14.6, 2.2, 3, f, 'plank')
    if not lod: [b.block((4.3, y, f), (5.2, y + w, f + q), 'plank') for y, w, q in ((4.0, 1.0, .8), (5.2, .8, .7), (-9.6, .9, .75))]; [b.bar((4.7, y, f), (4.7, y, f + .65), .46, 'sack', 7, True, taper=.75) for y in (-8.2, -7.6)]; b.block((3.76, -10.9, f + 1.0), (3.82, -10.2, f + 2.0), 'iron') if False else None


def freight_shed(kit, lod, wall='grey', roof='shingle', trim='plank'):
    """Freight house on piers: board and batten hall, plank docks on both sides with ramps, sliding doors, patched shingle roof."""
    b = kit.use([wall, roof, 'deck'], ['gate', 'window'], ['plank', 'iron', 'sack', 'trim_stone']); X, Y0, Y1, f, H, R = 5.2, -11.2, 10.4, 1.05, 5.6, 3.7; F = faces(-X, Y0, X, Y1); n = 8 if not lod else 3
    for i in range(n + 1): y = Y0 + .3 + (Y1 - Y0 - .6) * i / n; [b.block((x - .18, y - .18, 0), (x + .18, y + .18, f - .22), 'timber') for x in (-7.3, -X + .2, X - .2, 7.3)]
    b.block((-7.6, Y0, f - .24), (7.6, Y1, f), 'timber', 'deck', True); b.block((-7.6, Y0 - 2.4, f - .24), (7.6, Y0, f), 'timber', 'deck', True); [b.block((x - .18, Y0 - 2.1, 0), (x + .18, Y0 - 1.75, f - .24), 'timber') for x in (-7.2, -2.5, 2.5, 7.2)]
    walls(b, -X, Y0, X, Y1, f, H, wall); [b.tri(*q, wall) for q in (((-X, Y0, H), (X, Y0, H), (0, Y0, H + R)), ((X, Y1, H), (-X, Y1, H), (0, Y1, H + R)))]; b.roof((-X, Y0, 0), (X, Y1, H), R, roof, 'y', 1.3, .7, .18, trim)
    for g in ('left', 'right'):
        for u in (-7.4, 0, 7.4): win(b, F[g], u, f + .02, 2.6, 2.9, 'gate', trim)
        for u in (-3.7, 3.7): win(b, F[g], u, f + 1.5, 1.2, 1.1, frame=trim)
        s = 1 if g == 'right' else -1
        if not lod: b.beam((s * (X + .08), Y0 + .6, f + 3.05), (s * (X + .08), Y1 - .6, f + 3.05), .09, 'iron', h=.14); [b.beam((s * X, y, H - .85), (s * (X + 1.1), y, H - .72), .13, 'timber', False) for y in (Y0 + .5, -5.6, -.4, 4.8, Y1 - .5)]
    win(b, F['front'], 0, f, 3.2, 3.2, 'gate', trim); win(b, F['back'], 0, f, 3.2, 3.2, 'gate', trim); [win(b, F[g], 0, H + .8, 1.2, 1.2, frame=trim) for g in ('front', 'back')]
    b.strip([(-1.7, -15.0 + 1.3, .03), (1.7, -15.0 + 1.3, .03), (1.7, Y0 - 2.4, f), (-1.7, Y0 - 2.4, f)], 'deck', (0, .42)) if Y0 - 2.4 > -13.7 else None
    if not lod: [b.block((x, y, f), (x + w, y + w, f + w * .9), 'plank') for x, y, w in ((5.9, 2.6, 1.0), (5.9, 3.8, .8), (6.0, -4.8, .9), (-6.9, -2.2, 1.0))]; [b.bar((6.3, y, f), (6.3, y, f + .7), .48, 'sack', 7, True, taper=.75) for y in (-9.4, -8.8, -8.2)]; [b.bar((-6.4, y, f), (-6.4, y, f + .9), .62, 'plank', 10, True, taper=.92) for y in (5.0, 5.8, 6.6)]


def tank(kit, lod, base=6.4, r=3.4, h=5.6, hat=2.4, roof='shingle', legs=3.0, pipe=True, stave='tar'):
    """Water tank: staves with iron hoops on a braced timber tower, conical roof, spout and ladder."""
    b = kit.use([stave, roof, 'deck'], (), ['iron', 'plank']); n = 16 if not lod else 8; L = legs
    for sx in (-1, 1):
        for sy in (-1, 1): b.beam((sx * L, sy * L, 0), (sx * L * .78, sy * L * .78, base - .3), .34, 'timber', False); b.block((sx * L - .32, sy * L - .32, 0), (sx * L + .32, sy * L + .32, .25), 'stonecap')
    q = lambda z: L * (1 - .22 * z / (base - .3))
    for z0, z1 in ((.6, base * .5), (base * .5, base - .5)):
        for i in range(4):
            c = ((-1, -1), (1, -1), (1, 1), (-1, 1)); a, e = c[i], c[(i + 1) % 4]; p, t = q(z0), q(z1); b.beam((a[0] * t, a[1] * t, z1), (e[0] * t, e[1] * t, z1), .20, 'timber', False)
            if not lod: b.beam((a[0] * p, a[1] * p, z0), (e[0] * t, e[1] * t, z1), .15, 'timber', False); b.beam((e[0] * p, e[1] * p, z0), (a[0] * t, a[1] * t, z1), .15, 'timber', False)
    if not lod: b.beam((0, 0, 0), (0, 0, base), .30, 'iron', False); [b.beam((x, -L * .95, base - .12), (x, L * .95, base - .12), .24, 'timber', h=.30) for x in (-L * .8, -L * .4, 0, L * .4, L * .8)]
    b.bar((0, 0, base), (0, 0, base + .16), r * 2 + .5, 'plank', n, True); lathe(b, 0, 0, [(r, base + .16), (r * .96, base + h)], stave, n, .10)
    for i in range(5 if not lod else 2): z = base + .5 + (h - 1.0) * i / (4 if not lod else 1); f = r * (1 - .04 * (z - base) / h); b.bar((0, 0, z), (0, 0, z + .12), f * 2 + .10, 'iron', n)
    if hat: lathe(b, 0, 0, [(r + .45, base + h - .02), (.02, base + h + hat)], roof, n, .16); b.bar((0, 0, base + h - .06), (0, 0, base + h - .02), (r + .44) * 2, 'plank', n, True); b.bar((0, 0, base + h + hat - .15), (0, 0, base + h + hat + .45), .16, 'iron', 6, True)
    else: b.quad([(math.cos(math.tau * i / n) * r * .95, math.sin(math.tau * i / n) * r * .95, base + h - .25) for i in range(n)], 'plank')
    if pipe: b.beam((r * .9, 0, base + .5), (r + .25, 0, base + .5), .26, 'iron'); b.beam((r + .15, 0, base + .5), (r + .65, 0, base - 2.3), .22, 'iron'); b.bar((r + .1, .35, base + h * .6), (r + .1, .35, base - 1.6), .04, 'iron', 3) if not lod else None
    if not lod: [b.beam((s, -r - .12, .2), (s, -r - .12, base + h), .07, 'iron', False) for s in (-.24, .24)]; [b.beam((-.24, -r - .12, .5 + i * .42), (.24, -r - .12, .5 + i * .42), .045, 'iron', False) for i in range(int((base + h - .6) / .42))]


def water_tower(kit, lod): tank(kit, lod, 6.7, 2.95, 3.1, 0, 'deck', 2.35, True, 'hullwood')


def pithead(kit, lod, top=17.0, span=2.7, shift=0.0, house=None, wall='grey', roof='rust_iron'):
    """Timber headframe with braced legs, back stays, two open sheaves, ropes and a hoist house; house = (x0, y0, x1, y1, h, ridge, along)."""
    b = kit.use([wall, roof, 'deck', 'rubble'], ['window', 'gate', 'door'], ['iron', 'steel', 'plank', 'ore']); W = .40; t = 1.15; z1 = top - 1.9; y = shift; q = lambda z: span + (t - span) * z / z1; C = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    for sx, sy in C: b.beam((sx * span, y + sy * span, 0), (sx * t, y + sy * t, z1), W, 'timber', False)
    n = 5 if not lod else 3
    for k in range(n):
        a, e = z1 * k / n + .35, z1 * (k + 1) / n
        for i in range(4):
            (p, r), (u, v) = C[i], C[(i + 1) % 4]; o, s = q(a), q(e); b.beam((p * s, y + r * s, e), (u * s, y + v * s, e), .24, 'timber', False); b.beam((p * o, y + r * o, a), (u * s, y + v * s, e), .18, 'timber', False)
            if not lod: b.beam((u * o, y + v * o, a), (p * s, y + r * s, e), .18, 'timber', False)
    b.block((-t - .7, y - t - .7, z1), (t + .7, y + t + .7, z1 + .16), 'timber', 'deck', True); b.railing((-t - .6, y - t - .6), (t + .6, y - t - .6), z1 + .16, 3); b.railing((-t - .6, y + t + .6), (t + .6, y + t + .6), z1 + .16, 3); ax = z1 + 1.15; along = 'x' if house and house[6] == 'x' else 'y'
    for s in (-.55, .55):
        c = (0, y + s, ax) if along == 'x' else (s, y, ax); b.wheel(c, 'y' if along == 'x' else 'x', .95, .16, 'iron', 6 if not lod else 3, 16 if not lod else 9, .13, .18 if not lod else None)
        for e in (-.28, .28): p = Vector(c) + (Vector((0, e, 0)) if along == 'x' else Vector((e, 0, 0))); b.beam((p.x, p.y, z1 + .16), tuple(p), .16, 'timber', False)
    b.block((-1.3, y - 1.3, 0), (1.3, y + 1.3, .5), 'rubble', 'deck'); [b.beam((s, y, .5), (s, y, z1), .12, 'timber', False) for s in (-.7, .7) if not lod]; b.block((-.6, y - .5, 2.2), (.6, y + .5, 4.3), 'iron', bottom=not lod)
    if house:
        x0, y0, x1, y1, h, r, al = house; F = faces(x0, y0, x1, y1); m = Vector(((x0 + x1) / 2, (y0 + y1) / 2, 0)); d = Vector((0, y, 0)) - m; b.house((x0, y0, 0), (x1, y1, h), r, wall, roof, 'rubble', al, .4, {}, corners=False, eave=.35, gable=.3, skirt=0, trim='plank')
        for g in F: L = math.dist(*F[g]); [win(b, F[g], u, 1.3, 1.0, 1.4, frame='plank') for u in ((-L * .3, L * .3) if L > 4 else (0,))]
        win(b, F['front'], 0, .1, 1.7 if x1 - x0 > 5 else 1.2, 2.4, 'gate', 'plank'); g = (m + d.normalized() * (abs(x1 - x0) if along == 'x' else abs(y1 - y0)) * .38); [b.bar((0, y + s, ax + .95) if along == 'x' else (s, y, ax + .95), (g.x, g.y + s, h * .75) if along == 'x' else (g.x + s, g.y, h * .75), .05, 'iron', 3) for s in (-.55, .55)]
        for s in (-1, 1): foot = Vector((0, y, 0)) - d.normalized() * -0 + (m - Vector((0, y, 0))).normalized() * (span + 1.9); side = Vector((-d.y, d.x, 0)).normalized() * s; b.beam(foot + side * span * .8, Vector((0, y, z1 - .3)) + side * t - d.normalized() * t, W, 'timber', False)
        if al == 'x' or True: b.bar((x1 - .8, y1 - .8, h), (x1 - .8, y1 - .8, h + r + 1.6), .34, 'iron', 8 if not lod else 5, True, 'dark')
    b.heap((span + .2, y - span * .8, 0), 1.35, 1.1, .8, 'ore' if False else 'rubble', 8 if not lod else 5, 4, 1) if not lod else None


def barn(kit, lod, wall='red', roof='browntile', trim='trim'):
    """Boarded barn on a rubble footing: braced double doors on both gables, side lean-to, louvred loft openings."""
    b = kit.use([wall, roof, 'rubble', 'deck'], ['gate', 'window', 'shutter'], [trim, 'iron', 'straw']); X, Y, H, R = 4.1, 6.0, 4.1, 3.7; F = faces(-X, -Y, X, Y)
    b.house((-X, -Y, 0), (X, Y, H), R, wall, roof, 'rubble', 'y', .5, {}, trim=trim, eave=.45, gable=.38, skirt=0)
    for g in ('front', 'back'): win(b, F[g], 0, .08, 3.0, 3.0, 'gate', trim); win(b, F[g], 0, H + .7, 1.2, 1.5, 'shutter', trim)
    for g in ('left', 'right'): [win(b, F[g], u, 1.9, .8, 1.0, frame=trim) for u in (-4.2, -1.4, 1.4, 4.2)]
    if not lod: course(b, -X, -Y, X, Y, H - .2, .05, .18, trim); b.beam((0, -Y + .1, H + 2.75), (0, -Y - 1.0, H + 2.75), .18, 'timber'); b.bar((0, -Y - .85, H + 2.7), (0, -Y - .85, H + 1.7), .05, 'iron', 4); [b.bar((X + .55, y, .55), (X + .55, y + 1.0, .55), 1.1, 'straw', 10, True) for y in (2.2, 3.4)]


def church(kit, lod, wall='chalk', dress='trim_stone', roof='slate', base='ashlar', quoin=True):
    """Village church: buttressed nave with tall arched windows, polygonal light choir, west tower with belfry, clock and spire."""
    b = kit.use(list(dict.fromkeys([wall, roof, base])), ['arched', 'door', 'clock', 'shutter'], [dress, 'iron', 'brass']); X, Y0, Y1, H, R = 3.75, -5.2, 6.0, 6.1, 4.6; F = faces(-X, Y0, X, Y1)
    b.house((-X, Y0, 0), (X, Y1, H), R, wall, roof, base, 'y', .6, {}, corners=False, eave=.35, gable=.10, skirt=0, trim=dress); course(b, -X, Y0, X, Y1, H - .3, .12, .22, dress) if not lod else None
    for s, g in ((1, 'right'), (-1, 'left')):
        for u in (-3.7, 0, 3.7): win(b, F[g], u, 1.7, 1.15, 3.3, 'arched', dress)
        for y in (Y0 + .35, -1.45, 2.25, Y1 - .35):                    # buttresses with sloped heads
            x0, x1 = sorted((s * X, s * (X + .62))); b.block((x0, y - .3, 0), (x1, y + .3, 4.2), wall, dress); q = [(s * (X + .62), y - .3, 4.2), (s * (X + .62), y + .3, 4.2), (s * X, y + .3, 5.2), (s * X, y - .3, 5.2)]; b.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], dress)
            for e, o in ((y - .3, -1), (y + .3, 1)): t = [(s * X, e, 4.2), (s * (X + .62), e, 4.2), (s * X, e, 5.2)]; b.quad(t if (o < 0) == (s > 0) else [t[1], t[0], t[2]], dress)
    win(b, F['front'], 0, .35, 1.7, 2.9, 'door', dress); win(b, F['front'], 0, 4.2, 1.3, 2.5, 'arched', dress); steps(b, 0, Y0 - .06, 2.6, 2, .35); b.tri((-1.35, Y0 - .30, 3.55), (1.35, Y0 - .30, 3.55), (0, Y0 - .30, 4.05), wall) if False else None; b.block((-1.35, Y0 - .35, 3.42), (1.35, Y0, 3.62), dress, bottom=True)
    b.beam((0, Y0 + .02, H + R + .1), (0, Y0 + .02, H + R + 1.0), .12, 'iron'); b.beam((-.32, Y0 + .02, H + R + .72), (.32, Y0 + .02, H + R + .72), .10, 'iron')
    T = 2.35; c, z = 8.2, 14.2; G = faces(-T, c - T, T, c + T); walls(b, -T - .1, c - T - .1, T + .1, c + T + .1, 0, .8, base); walls(b, -T, c - T, T, c + T, .8, z, wall); quoins(b, -T, c - T, T, c + T, .8, z - .3, dress, .62) if quoin else None; [course(b, -T, c - T, T, c + T, q, .10, .22, dress) for q in (6.6, 10.2)]; course(b, -T, c - T, T, c + T, z - .24, .22, .24, dress)
    for g in G: win(b, G[g], 0, 11.0, 1.35, 2.4, 'arched', dress); win(b, G[g], 0, 7.3, .75, 1.6, 'arched', dress) if g != 'front' else None; face = G[g]; a, e = (Vector((*p, 0)) for p in face); d = (e - a).normalized(); o = Vector((d.y, -d.x, 0)); m = (a + e) / 2 + o * .05; b.quad([tuple(m + d * s + Vector((0, 0, v))) for s, v in ((-.62, 9.05 - .02), (.62, 9.03), (.62, 10.12), (-.62, 10.12))], 'clock') if g != 'front' else None
    win(b, G['back'], 0, .4, 1.2, 2.4, 'door', dress); e = z + .02; r = T + .34; [slope(b, (*p, e), (*q, e), (q[0] * .62, c + (q[1] - c) * .62, e + 1.7), (p[0] * .62, c + (p[1] - c) * .62, e + 1.7), roof) for p, q in faces(-r, c - r, r, c + r).values()]; b.quad([(-r, c + r, e), (r, c + r, e), (r, c - r, e), (-r, c - r, e)], dress); r *= .62; [slope(b, (*p, e + 1.7), (*q, e + 1.7), (0, c, 22.3), (0, c, 22.3), roof) for p, q in faces(-r, c - r, r, c + r).values()]
    b.beam((0, c, 22.1), (0, c, 23.4), .10, 'iron'); b.beam((-.4, c, 23.0), (.4, c, 23.0), .09, 'iron'); b.bar((0, c, 22.2), (0, c, 22.5), .34, 'brass', 8 if not lod else 4, True)


def flats_1960(kit, lod):
    """Norwegian block of flats: four storeys on a cellar, two stair halls, balconies with coloured parapets, shallow hipped roof."""
    b = kit.use(['concrete', 'chalk', 'slate'], ['modern', 'glassdoor', 'factory', 'door'], ['steel', 'blue_paint', 'iron', 'trim_stone']); X, Y0, Y1, P, H = 8.8, -4.0, 4.6, .9, 10.7; F = faces(-X, Y0, X, Y1); step = (H - P) / 4
    walls(b, -X - .05, Y0 - .05, X + .05, Y1 + .05, 0, P, 'concrete'); b.flat(-X - .05, Y0 - .05, X + .05, Y1 + .05, P, 'concrete'); walls(b, -X, Y0, X, Y1, P, H, 'chalk')
    for k in range(4):
        z = P + k * step
        for u in (-7.2, 1.9, -1.9, 7.2): win(b, F['front'], u, z + .85, 1.35, 1.25)
        for s in (-1, 1):
            x = s * (7.2 + 1.9) / 2 - s * .0; x = s * 2.9 if False else s * 4.55 + s * 1.05 * 0
        for u in (-5.3, 5.3): win(b, F['front'], u, z + .08, 1.5, 2.05, 'glassdoor'); b.block((u - 1.05, Y0 - 1.0, z - .10), (u + 1.05, Y0, z + .06), 'trim_stone', bottom=True); [b.block(lo, hi, 'blue_paint', 'steel', not lod) for lo, hi in (((u - 1.05, Y0 - 1.0, z + .06), (u + 1.05, Y0 - .93, z + .92)), ((u - 1.05, Y0 - .93, z + .06), (u - .98, Y0, z + .92)), ((u + .98, Y0 - .93, z + .06), (u + 1.05, Y0, z + .92)))]
        [win(b, F['back'], u, z + .85, 1.4, 1.25) for u in (-7.0, -4.2, -1.4, 1.4, 4.2, 7.0)]; [win(b, F[g], u, z + .85, 1.1, 1.25) for g in ('left', 'right') for u in (-1.9, 1.9)]
    b.wall((-.85, Y0 - .03), (.85, Y0 - .03), P, H - .1, 'concrete'); S = ((-.85, Y0 - .03), (.85, Y0 - .03)); [b.opening(*S, 'factory', 0, z, 1.15, 1.9, frame='trim_stone') for z in (4.0, 6.45, 8.6)]; b.opening(*S, 'door', 0, .35, 1.1, 2.3, frame='trim_stone'); b.block((-1.3, Y0 - .95, 2.85), (1.3, Y0, 3.0), 'trim_stone', bottom=True); steps(b, 0, Y0 - .06, 1.9, 2, .35)
    hipped(b, -X, Y0, X, Y1, H, 1.75, 'slate', .4, 'trim_stone'); [b.chimney(x, .3, H + 1.0, H + 2.4, .8, 'concrete') for x in (-3.5, 3.5)]; [b.bar((s * (X - .15), Y0 - .08, .2), (s * (X - .15), Y0 - .08, H), .11, 'iron', 6) for s in (-1, 1) if not lod]


def crane(kit, lod):
    """Portal harbour crane: riveted gantry on wheels, turning cab, lattice jib with tie rods, rope, hook block and counterweight."""
    b = kit.use(['plate', 'iron_roof'], ['factory', 'door'], ['iron', 'steel', 'green_paint', 'rope']); G = 'green_paint'
    for x in (-2.5, 2.5):
        for y in (-2.5, 2.5): b.beam((x, y, .35), (x * .55, y * .55, 4.4), .42, G, False); b.bar((x - .14, y, .36), (x + .14, y, .36), .72, 'iron', 12 if not lod else 6, True)
        b.beam((x, -3.1, .85), (x, 3.1, .85), .36, G, h=.46)
        if not lod: b.beam((x * .78, -1.95, 2.6), (x * .78, 1.95, 2.6), .22, G, False)
    for y in (-2.5, 2.5): b.beam((-2.5, y, .85), (2.5, y, .85), .26, G) if y < 0 else None; b.beam((-1.95, y * .78, 2.6), (1.95, y * .78, 2.6), .22, G, False) if not lod else None
    b.block((-1.8, -1.8, 4.4), (1.8, 1.8, 4.75), G, 'steel', True); b.bar((0, 0, 4.75), (0, 0, 5.15), 2.9, 'iron', 16 if not lod else 8, True); b.block((-1.55, -3.0, 5.15), (1.55, 1.9, 5.4), 'iron', bottom=True); x0, x1, y0, y1, z0, z1 = -1.35, 1.35, -2.2, 1.5, 5.4, 7.9; walls(b, x0, y0, x1, y1, z0, z1, 'plate'); b.roof((x0, y0, 0), (x1, y1, z1), .55, 'iron_roof', 'y', .2, .25, .1, G); [b.tri(*q, 'plate') for q in (((x0, y0, z1), (x1, y0, z1), (0, y0, z1 + .55)), ((x1, y1, z1), (x0, y1, z1), (0, y1, z1 + .55)))]
    F = faces(x0, y0, x1, y1); win(b, F['back'], 0, 6.3, 1.7, 1.2, 'factory', G); [win(b, F[g], u, 6.3, .9, 1.1, 'factory', G) for g in ('left', 'right') for u in ((.9,) if g == 'right' else (-.9,))]; win(b, F['right'], -.9, 5.42, .8, 1.95, 'door', G); b.block((-1.3, -3.7, 5.2), (1.3, -2.2, 7.1), 'iron', bottom=True)
    foot, tip = Vector((0, 1.7, 5.5)), Vector((0, 9.6, 15.9)); d = (tip - foot).normalized(); up = Vector((0, -d.z, d.y)); n = 9 if not lod else 3; w = lambda t: .62 * (1 - .72 * t); h = lambda t: .75 * math.sin(math.pi * min(1, max(0, t * .92 + .06))) + .10
    P = lambda t, s, v: foot.lerp(tip, t) + Vector((s * w(t), 0, 0)) + up * v * h(t)
    for i in range(n):
        a, e = i / n, (i + 1) / n
        for s in (-1, 1):
            for v in (0, 1): b.beam(P(a, s, v), P(e, s, v), .13, G, False)
            b.beam(P(a, s, i % 2), P(e, s, 1 - i % 2), .08, G, False)
        if not lod: [b.beam(P(e, -1, v), P(e, 1, v), .07, G, False) for v in (0, 1)]; b.beam(P(a, -1, 1), P(e, 1, 1), .06, G, False)
    b.bar((-.2, tip.y, tip.z), (.2, tip.y, tip.z), .75, 'iron', 14 if not lod else 7, True); m = Vector((0, -.9, 10.4)); [b.beam((s * .9, -1.6 if k else .9, 7.9), tuple(m), .14, G, False) for s in (-1, 1) for k in (0, 1)]; [b.bar(m + Vector((s * .1, 0, 0)), P(.86, s, 1), .05, 'iron', 3) for s in (-1, 1)]
    low = 7.2; [b.bar((s * .09, tip.y + .36, tip.z), (s * .09, tip.y + .36, low), .04, 'iron', 3) for s in ((-1, 1) if not lod else (1,))]; b.block((-.2, tip.y + .2, low - .5), (.2, tip.y + .52, low), 'iron', bottom=True); [b.beam(p, q, .10, 'steel') for p, q in (((0, tip.y + .36, low - .5), (0, tip.y + .36, low - .85)), ((0, tip.y + .36, low - .85), (0, tip.y + .05, low - 1.0)))]


def crates(kit, lod):
    """Three slatted shipping crates with corner posts and diagonal battens."""
    b = kit.use(['deck'], (), ['plank', 'pinewood' if False else 'boardside', 'iron'])
    for x, y, s, z in ((-.60, -.62, 1.08, 0), (.60, -.56, 1.0, 0), (-.56, .60, 1.12, 0)):
        x0, y0, x1, y1, h = x - s / 2, y - s / 2, x + s / 2, y + s / 2, s * 1.02; b.block((x0 + .05, y0 + .05, .06), (x1 - .05, y1 - .05, h - .04), 'boardside', 'boardside')
        if lod: b.block((x0, y0, 0), (x1, y1, .14), 'plank'); b.block((x0, y0, h - .14), (x1, y1, h), 'plank', 'boardside'); continue
        for q, v in (((x0, y0), 1), ((x1 - .11, y0), 1), ((x0, y1 - .11), 1), ((x1 - .11, y1 - .11), 1)): b.block((*q, 0), (q[0] + .11, q[1] + .11, h), 'plank')
        for z0 in (.0, h - .12):
            for lo, hi in (((x0, y0, z0), (x1, y0 + .08, z0 + .12)), ((x0, y1 - .08, z0), (x1, y1, z0 + .12)), ((x0, y0, z0), (x0 + .08, y1, z0 + .12)), ((x1 - .08, y0, z0), (x1, y1, z0 + .12))): b.block(lo, hi, 'plank', bottom=True)
        for a, c in (((x0 + .1, y0 + .03, .12), (x1 - .1, y0 + .03, h - .12)), ((x1 - .03, y0 + .1, .12), (x1 - .03, y1 - .1, h - .12)), ((x1 - .1, y1 - .03, .12), (x0 + .1, y1 - .03, h - .12)), ((x0 + .03, y1 - .1, .12), (x0 + .03, y0 + .1, h - .12))): b.beam(a, c, .05, 'plank', False, .12)


def cart(kit, lod):
    """Four-wheeled farm cart: spoked wheels, boarded body with raves, shafts forward, milk churns and sacks as load."""
    b = kit.use(['deck', 'hullwood'], (), ['plank', 'iron', 'steel', 'sack']); z = .92; n = 14 if not lod else 7
    for y, r in ((-.92, .50), (.92, .42)):
        b.beam((-.82, y, r), (.82, y, r), .09, 'iron', False)
        for s in (-1, 1): b.wheel((s * .86, y, r), 'x', r, .09, 'plank', 10, n, .09, .10) if not lod else b.bar((s * .82, y, r), (s * .90, y, r), r * 2, 'plank', 8, True)
        if not lod: [b.beam((s * .45, y, r), (s * .45, y, z - .05), .10, 'timber', False) for s in (-1, 1)]
    b.block((-.70, -1.45, z - .06), (.70, 1.42, z), 'timber', 'deck', True)
    for s in (-1, 1): b.sheet_both([(s * .70, -1.45, z), (s * .70, 1.42, z), (s * .84, 1.46, z + .48), (s * .84, -1.50, z + .48)], 'plank', .05); b.beam((s * .85, -1.52, z + .50), (s * .85, 1.48, z + .50), .07, 'timber'); b.beam((s * .42, 1.35, z - .12), (s * .40, 3.0, z + .10), .08, 'timber')
    for y, o in ((-1.45, -.05), (1.42, .04)): b.sheet_both([(-.70, y, z), (.70, y, z), (.84, y + o, z + .48), (-.84, y + o, z + .48)], 'plank', .05)
    if lod: b.block((-.55, -1.1, z), (.55, .9, z + .62), 'steel'); return
    for x, y in ((-.4, -1.05), (.05, -1.05), (.45, -1.0), (-.38, -.55), (.42, -.5)): b.bar((x, y, z), (x, y, z + .52), .34, 'steel', 9, taper=.9); b.bar((x, y, z + .52), (x, y, z + .68), .28, 'steel', 9, True, taper=.7)
    [b.bar((x, y, z), (x, y, z + .55), .42, 'sack', 7, True, taper=.75) for x, y in ((-.35, .25), (.2, .35), (-.1, .85), (.42, .9))]


def truck(kit, lod):
    """The lorry's smaller brother for streets and yards."""
    from works_town import lorry
    lorry(kit, lod); b = kit.base; b.verts = [(x * .84, y * .70, z * .84) for x, y, z in b.verts]


def barge(kit, lod):
    """River barge: plated hull with sheer and raked bow, coaming with hatch boards, wheelhouse, bollards and rudder; it floats .9 m deep."""
    b = kit.use(['hull', 'bottom', 'deck', 'whitewood'], ['window', 'door'], ['iron', 'steel', 'red_paint', 'plank', 'rope', 'green_paint']); n = 10 if not lod else 5; L = 12.0
    def rib(t):                                                        # half width at deck and bottom, deck height
        y = -L + 2 * L * t; bow = max(0, (y - 6.5) / 5.5); aft = max(0, (-y - 8.5) / 3.5); w = 2.95 * (1 - .92 * bow ** 2.2) * (1 - .30 * aft ** 2); return y, w, w * (.90 - .25 * bow - .2 * aft), 1.95 + .75 * bow ** 2 + .30 * aft ** 2, .0 + .55 * bow ** 3
    R = [rib(i / n) for i in range(n + 1)]
    for (y0, w0, v0, h0, k0), (y1, w1, v1, h1, k1) in zip(R, R[1:]):
        for s in (-1, 1):
            m0, m1 = .85, .85; A = [(s * v0, y0, k0), (s * v1, y1, k1), (s * (v1 + (w1 - v1) * .6), y1, m1), (s * (v0 + (w0 - v0) * .6), y0, m0)]; B = [A[3], A[2], (s * w1, y1, h1), (s * w0, y0, h0)]; C = [(s * w0, y0, h0), (s * w1, y1, h1), (s * w1, y1, h1 + .30), (s * w0, y0, h0 + .30)]; D = [(s * (w0 - .12), y0, h0 + .30), (s * (w1 - .12), y1, h1 + .30), (s * (w1 - .12), y1, h1), (s * (w0 - .12), y0, h0)]; E = [C[3], C[2], D[1], D[0]]
            for q, tex in ((A, 'bottom'), (B, 'hull')): q = q if s > 0 else [q[1], q[0], q[3], q[2]]; b.strip(q, tex, (y0 / 8 + 2, y1 / 8 + 2) if s > 0 else (y1 / 8 + 2, y0 / 8 + 2))
            for q, tex in ((C, 'red_paint'), (D, 'plank'), (E, 'red_paint')): b.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], tex)
        b.strip([(-w0, y0, h0), (w0, y0, h0), (w1, y1, h1), (-w1, y1, h1)], 'deck', (0, w0 / 4)); b.quad([(-v1, y1, k1), (v1, y1, k1), (v0, y0, k0), (-v0, y0, k0)], 'bottom' if False else 'iron')
    y, w, v, h, k = R[0]; b.quad([(-v, y, k), (v, y, k), (w, y, h + .3), (-w, y, h + .3)], 'red_paint'); y, w, v, h, k = R[-1]; b.quad([(v, y, k), (-v, y, k), (-w, y, h + .3), (w, y, h + .3)], 'red_paint')
    b.block((-2.1, -5.2, 1.9), (2.1, 6.4, 2.65), 'iron'); m = 8 if not lod else 1
    for i in range(m): a, e = -5.3 + 11.8 * i / m, -5.3 + 11.8 * (i + 1) / m - (.05 if not lod else 0); [b.strip(q, 'deck', (0, (e - a) / 8)) for q in ([(-2.25, e, 2.62), (-2.25, a, 2.62), (0, a, 3.05), (0, e, 3.05)], [(2.25, a, 2.62), (2.25, e, 2.62), (0, e, 3.05), (0, a, 3.05)])]
    for y, s in ((-5.3, -1), (6.5, 1)): t = [(-2.25, y, 2.62), (2.25, y, 2.62), (0, y, 3.05)]; b.quad(t if s < 0 else [t[1], t[0], t[2]], 'plank')
    b.block((-1.7, -10.4, 2.0), (1.7, -6.3, 3.25), 'whitewood', 'deck'); b.block((-1.25, -9.6, 3.25), (1.25, -7.2, 4.85), 'whitewood'); b.block((-1.5, -9.85, 4.85), (1.5, -6.95, 5.0), 'green_paint', bottom=True); W = faces(-1.25, -9.6, 1.25, -7.2); [win(b, W[g], u, 3.75, .75, .85, frame='plank') for g in W for u in ((-.55, .55) if g in ('front', 'back') else (0,))]; [win(b, faces(-1.7, -10.4, 1.7, -6.3)[g], u, 2.45, .6, .5, frame='plank') for g in ('left', 'right') for u in (-1.2, 1.2)]; b.bar((1.1, -10.0, 3.2), (1.1, -10.0, 5.0), .22, 'iron', 7 if not lod else 4, True, 'dark')
    b.bar((0, 8.6, 2.2), (0, 8.6, 5.2), .14, 'plank', 6, True, taper=.7)
    if not lod: [b.bar((s * 1.5, y, 2.0), (s * 1.5, y, 2.65), .24, 'iron', 7, True) for s in (-1, 1) for y in (-11.1, 7.3)]; b.block((-.7, 9.0, 2.35), (.7, 9.6, 2.9), 'iron'); b.bar((-.6, 9.3, 2.75), (.6, 9.3, 2.75), .5, 'steel', 9, True); b.bar((-1.1, 7.6, 2.12), (-1.1, 7.6, 2.3), .7, 'rope', 10, True); b.beam((0, -12.0, .1), (0, -12.45, .1), .1, 'iron', h=.1); b.block((-.05, -12.55, .05), (.05, -12.0, 1.9), 'iron')
