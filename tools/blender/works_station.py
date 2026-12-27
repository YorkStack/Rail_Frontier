"""Station buildings and freight warehouses drawn as real construction (works_arch.py).

Station contract, source axes: rails along Y on the -X side, platform canopy over x -3.1 .. .65, building x .65 .. 9.15 and
y -6 .. 9, public door in the middle of the +X side at (9.15, 1.5). Floor z = 0. The empties are in the specs.
"""
import math
from mathutils import Vector

X0, X1, Y0, Y1, MID, WALL = .65, 9.15, -6.0, 9.0, 1.5, 5.4
FACE = {'front': ((X0, Y0), (X1, Y0)), 'right': ((X1, Y0), (X1, Y1)), 'back': ((X1, Y1), (X0, Y1)), 'left': ((X0, Y1), (X0, Y0))}


def rainwater(b, rise, eave=.55, colour='iron'):
    """Half-round gutters below both eaves and a downpipe at each corner."""
    k = rise / ((X1 - X0) / 2); z = WALL - eave * k + .04
    for x, s in ((X0 - eave - .07, -1), (X1 + eave + .07, 1)):
        b.bar((x, Y0 - .4, z), (x, Y1 + .4, z), .16, colour, 5 if not b.lod else 3)
        if b.lod: continue
        wall = X0 - .07 if s < 0 else X1 + .07
        for y in (Y0 + .35, Y1 - .35): b.bar((x, y, z), (wall, y, z - .55), .09, colour, 5); b.bar((wall, y, z - .55), (wall, y, .05), .10, colour, 6)


def dormer(b, side, y, base, rise, wall, roof, w=1.5, h=1.15, kind='window'):
    """Gabled dormer on the slope; side -1 platform, +1 street."""
    half = (X1 - X0) / 2; k = rise / half; out = (X0 + 1.15) if side < 0 else (X1 - 1.15); z = WALL + 1.15 * k + .05; top = z + h; back = out - side * (h + .55) / k
    x0, x1 = min(out, back), max(out, back)
    for a, c in ((((x0, y - w / 2), (x1, y - w / 2)), ((x1, y + w / 2), (x0, y + w / 2)))): b.wall(a, c, z - .3, top, wall)
    F = ((out, y - w / 2), (out, y + w / 2)) if side > 0 else ((out, y + w / 2), (out, y - w / 2)); b.wall(*F, z - .3, top, wall); b.tri((*F[0], top), (*F[1], top), (out, y, top + .55), wall); b.opening(*F, kind, 0, z + .08, w * .62, h - .16, sill=False, depth=.05)
    b.roof((x0, y - w / 2, 0), (x1, y + w / 2, top), .55, roof, 'x', .18, .16, .10)


def canopy(b, style, top, soffit, post, z=3.8):
    """Platform roof on a row of columns, falling towards the building so no water drips on the platform edge."""
    x0, x1, y0, y1 = -3.1, X0, MID - 6.9, MID + 6.9; hi, lo = z + .22, z - .06
    if style == 'slab':                                                # 1960: thin concrete plate with a deep painted fascia
        b.block((x0, y0, z), (x1, y1, z + .20), 'stonecap', top, True); b.block((x0 - .05, y0 - .05, z - .10), (x0 + .04, y1 + .05, z + .30), post, bottom=not b.lod); [b.block((x0, y - .045, z - .10), (x1, y + .045, z + .30), post, bottom=not b.lod) for y in (y0, y1)]
        for y in (-4.5, MID, 7.5):
            b.bar((-2.8, y, 0), (-2.8, y, z), .20, 'steel', 8 if not b.lod else 4)
            if not b.lod: b.beam((-3.0, y, z - .10), (x1, y, z - .10), .16, 'steel', h=.20); b.bar((-2.8, y, 0), (-2.8, y, .10), .36, 'stonecap', 8, True)
        if not b.lod: [b.block((-1.6, y - .6, z - .09), (-1.3, y + .6, z - .01), 'lamp', bottom=True) for y in (-3, 0, 3, 6)]
        return
    c = [(x0, y1, hi), (x0, y0, hi), (x1, y0, lo), (x1, y1, lo)]; up = lambda q, d: [(x, y, v + d) for x, y, v in q]
    b.strip(up(c, .12), top, (0, (y1 - y0) / 8)); b.strip([c[1], c[0], c[3], c[2]], soffit, (0, (y1 - y0) / 8)) if soffit not in b.kit.sheet.slots else b.quad([c[1], c[0], c[3], c[2]], soffit)
    b.beam((x0, y0, hi - .02), (x0, y1, hi - .02), .10, 'trim', h=.34)
    for y in (y0, y1): b.beam((x0, y, hi - .02), (x1, y, lo - .02), .10, 'trim', h=.30)
    n = 34 if not b.lod else 0                                          # sawn valance along the platform edge
    for i in range(n): a, c2 = y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n; b.quad([(x0 - .055, a, hi - .18), (x0 - .055, c2, hi - .18), (x0 - .055, (a + c2) / 2, hi - .42)], 'trim')
    for y in (-4.5, MID, 7.5):
        b.bar((-2.8, y, 0), (-2.8, y, hi - .1), .17, post, 8 if not b.lod else 4)
        if b.lod: continue
        b.block((-2.98, y - .18, 0), (-2.62, y + .18, .22), 'stonecap'); b.bar((-2.8, y, 2.75), (-2.8, y, 2.88), .30, post, 8, True); b.beam((-3.05, y, hi - .22), (x1, y, lo - .10), .14, post)
        for d in ((.95, 0), (0, .95), (0, -.95)): b.beam((-2.8, y, 2.85), (-2.8 + d[0], y + d[1], hi - .22), .08, post, False)
    if not b.lod: [(b.bar((-1.3, y, 3.80), (-1.3, y, 3.35), .04, 'iron', 4), b.bar((-1.3, y, 3.35), (-1.3, y, 3.12), .34, 'lamp', 8, True, taper=.6)) for y in (-3, 0, 3, 6)]


def platform_furniture(b, wood='deck', boards=1.65):
    """Benches against the wall, timetable boards, a luggage barrow and mail sacks; the walking strip stays free."""
    if b.lod: return
    for y in (-2.25, 5.25):
        b.block((-.02, y - 1.0, .42), (.46, y + 1.0, .49), wood, wood, True); b.strip([(.46, y + 1.0, .60), (.46, y - 1.0, .60), (.52, y - 1.0, 1.02), (.52, y + 1.0, 1.02)], wood, (0, .25))
        for e in (-.85, .85): b.block((.04, y + e - .04, 0), (.44, y + e + .04, .42), 'iron')
    for y in (MID - boards, MID + boards): b.block((X0 - .07, y - .42, 1.15), (X0, y + .42, 2.2), 'iron'); b.quad([(X0 - .08, y + .38, 1.2), (X0 - .08, y - .38, 1.2), (X0 - .08, y - .38, 2.15), (X0 - .08, y + .38, 2.15)], 'poster')
    y = 8.0; b.block((-.75, y - .75, .42), (.05, y + .75, .50), wood, wood, True); [b.bar((x, y + e, .21), (x + .07, y + e, .21), .42, 'iron', 10, True) for x in (-.80, .03) for e in (-.5, .5)]; b.beam((-.35, y + .75, .50), (-.35, y + 1.0, 1.15), .05, 'iron'); b.block((-.62, y - .6, .50), (-.10, y - .02, .92), 'plank'); b.bar((-.35, y + .32, .50), (-.35, y + .32, .95), .42, 'sack', 7, True, taper=.75)


def station(kit, lod, wall='cream', gable=None, roof='redtile', base='concrete', rise=3.0, windows='window', ground=(1.35, 1.95, 1.0), upper=None, end=2, doors='door', frame='trim', band=None, quoins=False, dormers=(), stacks=((1.65, 3.8),), stack='newbrick', awning='tile', plates='timber', post='iron', name='sign_station', parapet=False, spandrel=None, arch=None, corners=False, endwall=None, hall=False, pots=True):
    """One building, many styles: see the specs *-station-*.json. ground/upper: width, height, sill of the windows."""
    skins = list(dict.fromkeys([wall, gable or wall, endwall or wall, roof, base, 'deck', stack])); plain = ['iron', 'steel', 'lamp', 'plank', 'sack', *([spandrel] if spandrel else []), *([post] if post not in ('iron', 'steel') else [])]; b = kit.use(skins, list(dict.fromkeys([windows, arch or windows, doors, *(['factory'] if hall else []), 'glassdoor', 'clock', 'poster', name])), plain)
    w, h, sill = ground; ys = (-5.2, -2.3, 2.3, 5.2) if not hall else (-5.0, 5.0); long = [(arch or windows, u, sill, w, h) for u in ys]; plinth = .5
    if upper: long_up = [(windows, u, upper[2], upper[0], upper[1]) for u in (*ys, 0)]
    left = [*long, (doors, 0, .05, 1.5, 2.75), *([o for o in long_up if o[2] > 4.05] if upper else [])]; right = [*long, (doors, 0, .05, 1.6, 2.8), *(long_up if upper else [])]
    spots = (-2.2, 2.2) if end == 2 else (-2.7, 0, 2.7); ends = [(windows, u, sill, w * .9, h) for u in spots] + ([(windows, u, upper[2], upper[0], upper[1]) for u in spots] if upper else []) + ([(windows, 0, WALL + .35, .95, 1.15)] if rise > 2.5 else [])
    if hall: left += [('factory', u, .55, 1.5, 2.4) for u in (-1.75, 1.75)]; right += [('factory', u, .55, 1.5, 2.4) for u in (-1.75, 1.75)]
    b.house((X0, Y0, 0), (X1, Y1, WALL), rise, wall, roof, base, 'y', plinth, {'left': left, 'right': right, 'front': ends, 'back': ends}, corners=corners, eave=.55, gable=.55, gable_wall=gable, skirt=0, frame=frame, skip=('front', 'back') if endwall else ())
    if endwall: [b.wall(*FACE[f], plinth, WALL, endwall) for f in ('front', 'back')]
    if not lod:
        if band:
            for a, c in FACE.values():                                  # string course and frieze
                d = (Vector(c) - Vector(a)).normalized(); n = Vector((d.y, -d.x)) * .035; [b.beam((*(Vector(a) + n), z), (*(Vector(c) + n), z), .09, band, h=t) for z, t in ((3.62, .16), (WALL - .16, .26))]
        if quoins:
            for x, sx in ((X0, 1), (X1, -1)):
                for y, sy in ((Y0, 1), (Y1, -1)):
                    for i in range(9): z = .5 + i * .545; p, q = (.52, .30) if i % 2 else (.30, .52); b.block((min(x - sx * .035, x + sx * p), min(y - sy * .035, y + sy * q), z), (max(x - sx * .035, x + sx * p), max(y - sy * .035, y + sy * q), z + .50), 'stonecap')
    if spandrel:
        for side in ('left', 'right'):
            a, c = (Vector((*p, 0)) for p in FACE[side]); d = (c - a).normalized(); n = Vector((d.y, -d.x, 0)) * .03; m = (a + c) / 2 + n
            for u in ys: b.quad([tuple(m + d * (u + e) + Vector((0, 0, z))) for e, z in ((-w / 2, .55), (w / 2, .55), (w / 2, sill - .12), (-w / 2, sill - .12))], spandrel)
    for side, y in dormers: dormer(b, side, y, 0, rise, gable or wall, roof, kind=windows)
    for dx, dy in stacks:
        x, y = 4.9 + dx, MID + dy; top = WALL + rise + 1.15; b.chimney(x, y, WALL + rise - abs(dx) * rise / 4.25 - .5, top, .78, stack)
        if pots and not lod: [b.bar((x + e, y, top + .1), (x + e, y, top + .52), .20, 'plank', 7, taper=.8) for e in (-.17, .17)]
    rainwater(b, rise); canopy(b, awning, roof if awning != 'slab' else base, plates if plates in b.kit.sheet.slots or plates == 'timber' else 'deck', post if post != 'iron' or awning != 'slab' else 'steel'); platform_furniture(b, boards=1.65 if not hall else 2.92)
    # street side: door canopy on brackets, steps, name board and clock
    if awning == 'slab': b.block((X1, MID - 1.9, 3.14), (X1 + 1.75, MID + 1.9, 3.32), 'stonecap', base, True); [b.bar((X1 + 1.55, MID + e, 0), (X1 + 1.55, MID + e, 3.14), .10, 'steel', 6 if not lod else 3) for e in (-1.65, 1.65)]
    else:
        q = [(X1 + 1.7, MID - 1.7, 3.12), (X1 + 1.7, MID + 1.7, 3.12), (X1, MID + 1.7, 3.52), (X1, MID - 1.7, 3.52)]; b.strip(q, roof, (0, .42)); r = [(x, y, z - .10) for x, y, z in q]; b.strip([r[1], r[0], r[3], r[2]], 'timber', (0, .42)); b.beam((X1 + 1.7, MID - 1.75, 3.06), (X1 + 1.7, MID + 1.75, 3.06), .10, 'trim', h=.22); [b.beam((X1 + 1.65, MID + e, 3.05), (X1 + .02, MID + e, 3.44), .10, 'trim', h=.18) for e in (-1.68, 1.68)]; [b.beam((X1 + 1.45, MID + e, 3.0), (X1 + .03, MID + e, 2.1), .10, post, False) for e in (-1.55, 1.55) if not lod]
    b.block((X1 + .02, MID - 1.3, 0), (X1 + .55, MID + 1.3, .05 if not lod else .06), 'stonecap')
    zs, xs = ((4.0, 4.62), X1) if not upper else ((3.20, 3.72), X1 + 1.70)   # with an upper floor the board stands on the edge of the door canopy
    b.block((xs, MID - 1.75, zs[0]), (xs + .10, MID + 1.75, zs[1]), 'iron', bottom=not lod); b.quad([(xs + .11, MID - 1.72, zs[0] + .02), (xs + .11, MID + 1.72, zs[0] + .02), (xs + .11, MID + 1.72, zs[1] - .02), (xs + .11, MID - 1.72, zs[1] - .02)], name)
    if not lod:                                                        # double-faced platform clock and two hanging name boards
        b.bar((-1.0, MID, 3.85), (-1.0, MID, 3.45), .05, 'iron', 4); b.block((-1.36, MID - .07, 2.78), (-.64, MID + .07, 3.46), 'iron', bottom=True); [b.quad([(-1.0 - s * e, MID + s * .075, z) for e, z in ((-.32, 2.80), (.32, 2.80), (.32, 3.44), (-.32, 3.44))], 'clock') for s in (-1, 1)]
        for y in (-5.2, 8.2):
            b.block((-2.35, y - .04, 2.75), (-.35, y + .04, 3.12), 'iron', bottom=True); [b.bar((x, y, 3.12), (x, y, 3.85), .04, 'iron', 4) for x in (-2.1, -.6)]
            for s in (-1, 1): b.quad([(-1.35 - s * e, y + s * .05, z) for e, z in ((-.97, 2.77), (.97, 2.77), (.97, 3.10), (-.97, 3.10))], name)


def warehouse(kit, lod, **style):
    """The dock lies on one side, so the hall moves 1.2 m the other way and the whole stays on the plot."""
    hall(kit, lod, **style); b = kit.base; b.verts = [(x - 1.2, y, max(0, z)) for x, y, z in b.verts]; kit.panes = None if kit.panes is None else [[(x - 1.2, y, z) for x, y, z in q] for q in kit.panes]


def hall(kit, lod, wall='brick', roof='slate', dress='stonecap', bays=7):
    """Two-storey goods warehouse, 18 x 25 m: brick piers with recessed bays, loading doors with hoists, side dock under a canopy, ridge vent."""
    b = kit.use([wall, roof, 'concrete', 'deck'], ['factory', 'gate', 'door', 'arched'], ['iron', 'steel', 'plank', 'sack', 'lamp']); X, Y, H, rise = 8.0, 12.5, 9.2, 4.0; F, R, K, L = ((-X, -Y), (X, -Y)), ((X, -Y), (X, Y)), ((X, Y), (-X, Y)), ((-X, Y), (-X, -Y))
    step = 2 * Y / bays; side = [((i + .5 - bays / 2) * step) for i in range(bays)]; ends = (-5.7, 5.7)
    dock = {'right': [('gate' if i % 2 else 'factory', u, 1.2 if i % 2 else 2.0, 2.5 if i % 2 else 1.7, 2.9 if i % 2 else 2.0) for i, u in enumerate(side)] + [('factory', u, 5.7, 1.7, 2.2) for u in side], 'left': [('factory', u, z, 1.7, 2.1) for u in side for z in (1.7, 5.7)]}
    gable = [('gate', 0, .1, 3.8, 4.1), ('gate', 0, 5.5, 2.2, 2.6), ('arched', 0, H + .8, 1.6, 2.2)] + [('factory', u, z, 1.8, 2.2) for u in ends for z in (1.7, 5.7)] + [('factory', u, 5.7, 1.5, 2.2) for u in (-2.9, 2.9)]
    b.house((-X, -Y, 0), (X, Y, H), rise, wall, roof, 'concrete', 'y', .7, {**dock, 'front': gable, 'back': gable}, corners=False, eave=.5, gable=.35, skirt=0, frame=dress)
    p, t = .34, .20                                                      # piers and cornice
    for s in (-1, 1):
        for i in range(bays + 1) if not lod else (0, bays): y = -Y + step * i; y = min(Y - p, max(-Y + p, y)); b.block((min(s * X, s * (X + t)), y - p, .7), (max(s * X, s * (X + t)), y + p, H - .35), wall, dress)
        for x in (-X + p, -4.25, 4.25, X - p) if not lod else (): b.block((x - p, min(s * Y, s * (Y + t)), .7), (x + p, max(s * Y, s * (Y + t)), H - .1), wall, dress)
        if not lod: b.beam((s * (X + .10), -Y - .1, H - .2), (s * (X + .10), Y + .1, H - .2), .24, dress, h=.34); b.beam((-X - .1, s * (Y + .08), H - .05), (X + .1, s * (Y + .08), H - .05), .20, dress, h=.28); b.beam((-X, s * (Y + .03), 4.85), (X, s * (Y + .03), 4.85), .12, dress, h=.22); b.beam((s * (X + .03), -Y, 4.85), (s * (X + .03), Y, 4.85), .12, dress, h=.22)
        for q in ((0,) if not lod else ()):                             # hoist beam with block and hook over the gable doors
            y = s * Y; b.beam((q, y - s * .1, 8.9), (q, y + s * 1.7, 8.9), .24, 'timber'); b.bar((q, y + s * 1.45, 8.8), (q, y + s * 1.45, 6.6), .05, 'iron', 4); b.bar((q - .1, y + s * 1.45, 8.62), (q + .1, y + s * 1.45, 8.62), .34, 'iron', 8, True); b.block((q - 1.3, min(y, y + s * .7), 5.28), (q + 1.3, max(y, y + s * .7), 5.42), 'stonecap', 'deck', True)
        if not lod: k = rise / X; z = H - .5 * k + .05; x = s * (X + .58); b.bar((x, -Y - .3, z), (x, Y + .3, z), .20, 'iron', 5); [(b.bar((x, y, z), (s * (X + .09), y, z - .6), .12, 'iron', 5), b.bar((s * (X + .09), y, z - .6), (s * (X + .09), y, .1), .12, 'iron', 6)) for y in (-Y + .95, Y - .95)]
    x1 = X + 2.4; b.block((X, -Y + .4, 0), (x1, Y - .4, 1.15), 'concrete', 'deck'); q = [(x1 + .4, -Y, 4.35), (x1 + .4, Y, 4.35), (X, Y, 5.15), (X, -Y, 5.15)]; b.strip(q, roof, (0, 2 * Y / 8)); r = [(x, y, z - .12) for x, y, z in q]; b.strip([r[1], r[0], r[3], r[2]], 'deck', (0, 2 * Y / 8)); b.beam((x1 + .4, -Y, 4.27), (x1 + .4, Y, 4.27), .12, 'trim', h=.24)
    for i in range(bays + 1) if not lod else (0, bays): y = -Y + .4 + (2 * Y - .8) * i / bays; b.beam((X + .05, y, 3.2), (x1, y, 4.25), .16, 'timber', False); b.beam((X + .05, y, 4.9), (x1 + .3, y, 4.28), .14, 'timber', False)
    if not lod: b.stairs((X + 1.2, -Y - 1.3, 0), (X + 1.2, -Y + .4, 1.15), 1.4, 4)
    m = 2 * Y - 7                                                      # ridge vent
    b.block((-1.0, -m / 2, H + rise - .6), (1.0, m / 2, H + rise + .75), 'iron'); b.roof((-1.0, -m / 2, 0), (1.0, m / 2, H + rise + .75), .55, roof, 'y', .3, .3, .10)
    if lod: b.block((X + .5, 3.0, 1.15), (X + 1.6, 5.0, 2.0), 'plank'); return
    for x, y, w, h in ((X + .5, 2.6, .9, .8), (X + .6, 3.7, 1.0, .9), (X + .55, 3.1, .75, 1.5), (X + .5, -6.3, .9, .7)): z = 1.15 if h < 1.2 else 1.95; b.block((x, y, z), (x + w, y + w, z + min(h, .8)), 'plank')
    [b.bar((X + .7 + (i % 2) * .5, -1.2 + i * .42, 1.15), (X + .7 + (i % 2) * .5, -1.2 + i * .42, 1.8), .46, 'sack', 7, True, taper=.78) for i in range(4)]; [b.bar((X + .05, y, 3.9), (X + .6, y, 3.9), .05, 'iron', 4) or b.bar((X + .6, y, 3.92), (X + .6, y, 3.68), .34, 'lamp', 8, True, taper=.6) for y in side[1::2]]
