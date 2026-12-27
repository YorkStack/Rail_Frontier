"""Houses and shops of 1900 drawn as real construction (works_arch.py): crisp walls, cornices, window surrounds and eaves.

Source axes: front -Y, metres, floor z = 0. Norway's houses have their door on the +Y side (see the entrance empties), so they
are drawn towards -Y and turned round at the end.
"""
import math
from mathutils import Vector


def faces(x0, y0, x1, y1): return {'front': ((x0, y0), (x1, y0)), 'right': ((x1, y0), (x1, y1)), 'back': ((x1, y1), (x0, y1)), 'left': ((x0, y1), (x0, y0))}


def slope(b, p, q, r, s, tex):
    """Roof plane with eave p -> q and upper edge s -> r of any length: tiles keep their size where the plane narrows."""
    from works_arch import SKINS
    p, q, r, s = (Vector(v) for v in (p, q, r, s)); d = (q - p).normalized(); low, high = b.kit.sheet.row(tex); mid = (p + q) / 2; up = ((r + s) / 2 - mid); up -= d * up.dot(d); rise = SKINS[tex][2] * (1 if not b.lod or b.kit.same else 2); n = max(1, round(up.length / rise)); u = lambda v: (v - p).dot(d) / 8
    for k in range(n):
        f, g = k / n, (k + 1) / n; c = [p.lerp(s, f), q.lerp(r, f), q.lerp(r, g), p.lerp(s, g)]; top = high if n > 1 else low + (high - low) * min(1, up.length / rise)
        if (c[2] - c[3]).length < .01: b.add(c[:3], [(u(c[0]), low), (u(c[1]), low), (u(c[2]), top)])
        else: b.add(c, [(u(c[0]), low), (u(c[1]), low), (u(c[2]), top), (u(c[3]), top)])


def hipped(b, x0, y0, x1, y1, z, rise, tex, over=.5, edge='trim', thick=.18, top=None):
    """Hipped roof over a box, sharp eaves with a fascia. top: (inset, height) ends the slopes at a flat rectangle, for a mansard."""
    x0, y0, x1, y1 = x0 - over, y0 - over, x1 + over, y1 + over; ring = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    b.quad([(*c, z) for c in ring[::-1]], edge)
    for i in range(4): a, c = ring[i], ring[(i + 1) % 4]; b.quad([(*a, z), (*c, z), (*c, z + thick), (*a, z + thick)], edge)
    e = z + thick
    if top: i = top; hi = [(x0 + i, y0 + i), (x1 - i, y0 + i), (x1 - i, y1 - i), (x0 + i, y1 - i)]
    else:
        w, d = (x1 - x0) / 2, (y1 - y0) / 2; mx, my = (x0 + x1) / 2, (y0 + y1) / 2; k = min(w, d); hi = [(mx - (w - k), my - (d - k)), (mx + (w - k), my - (d - k)), (mx + (w - k), my + (d - k)), (mx - (w - k), my + (d - k))]
    for i in range(4): j = (i + 1) % 4; slope(b, (*ring[i], e), (*ring[j], e), (*hi[j], e + rise), (*hi[i], e + rise), tex)
    if not b.lod:                                                      # lead or tile hips draw the edges
        for i in range(4): b.beam((*ring[i], e + .02), (*hi[i], e + rise + .02), .13, 'stonecap', False)
        if not top: j = 1 if hi[0] != hi[1] else 2; b.beam((*hi[0], e + rise + .03), (*hi[j], e + rise + .03), .16, 'stonecap')
    return [(*c, e + rise) for c in hi]


def win(b, face, u, z, w, h, kind='window', frame='trim', shutters=None, head=None):
    b.opening(*face, kind, u, z, w, h, frame=frame)
    a, c = (Vector((*p, 0)) for p in face); d = (c - a).normalized(); n = Vector((d.y, -d.x, 0)); m = (a + c) / 2 + d * u; at = lambda s, q, o: tuple(m + d * s + n * o + Vector((0, 0, q)))
    if shutters:
        for s in (-1, 1): i, o = s * (w / 2 + .14), s * (w / 2 + .14 + w * .46); l, r = min(i, o), max(i, o); b.quad([at(l, z, .06), at(r, z, .06), at(r, z + h, .06), at(l, z + h, .06)], shutters)
    if head and not b.lod:                                             # drip mould or small cornice over the window
        l, r, q = -w / 2 - .26, w / 2 + .26, z + h + .17; b.quad([at(l, q, .22), at(r, q, .22), at(r, q + .12, .22), at(l, q + .12, .22)], head); b.quad([at(l, q + .12, .22), at(r, q + .12, .22), at(r, q + .16, 0), at(l, q + .16, 0)], head); b.quad([at(l, q, 0), at(r, q, 0), at(r, q, .22), at(l, q, .22)], head)


def quoins(b, x0, y0, x1, y1, z0, z1, tex='stonecap', step=.46):
    if b.lod:
        for x in (x0, x1):
            for y in (y0, y1): b.block((x - .04 if x == x0 else x - .34, y - .04 if y == y0 else y - .34, z0), (x + .34 if x == x0 else x + .04, y + .34 if y == y0 else y + .04, z1), tex)
        return
    n = round((z1 - z0) / step); step = (z1 - z0) / n
    for x, sx in ((x0, 1), (x1, -1)):
        for y, sy in ((y0, 1), (y1, -1)):
            for i in range(n): p, q = (.52, .30) if i % 2 else (.30, .52); z = z0 + i * step; b.block((min(x - sx * .04, x + sx * p), min(y - sy * .04, y + sy * q), z), (max(x - sx * .04, x + sx * p), max(y - sy * .04, y + sy * q), z + step - .035), tex)


def course(b, x0, y0, x1, y1, z, out=.08, h=.18, tex='stonecap'):
    """String course or cornice step round the house."""
    ring = [(x0 - out, y0 - out), (x1 + out, y0 - out), (x1 + out, y1 + out), (x0 - out, y1 + out)]; wall = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    for i in range(4):
        j = (i + 1) % 4; b.quad([(*ring[i], z), (*ring[j], z), (*ring[j], z + h), (*ring[i], z + h)], tex); b.quad([(*ring[i], z + h), (*ring[j], z + h), (*wall[j], z + h + .02), (*wall[i], z + h + .02)], tex)
        if not b.lod: b.quad([(*wall[i], z), (*wall[j], z), (*ring[j], z), (*ring[i], z)], tex)


def walls(b, x0, y0, x1, y1, z0, z1, tex): [b.wall(a, c, z0, z1, tex) for a, c in faces(x0, y0, x1, y1).values()]


def pots(b, x, y, z, n=2, along='x'):
    if b.lod: return
    for i in range(n): e = (i - (n - 1) / 2) * .36; p = (x + e, y) if along == 'x' else (x, y + e); b.bar((*p, z), (*p, z + .48), .21, 'clay', 7, taper=.8)


def steps(b, x, y, w, n, h, tex='stonecap'):
    """Front steps that climb towards +Y and end at y."""
    for i in range(n if not b.lod else 1): b.block((x - w / 2 - .0, y - (n - i) * .30, 0), (x + w / 2, y, h * (i + 1) / n if not b.lod else h * .7), tex)


def villa(kit, lod, wall='butter', roof='slateblue', base='ashlar', shutter='shutter', pot=2):
    """Villa of 1900: two tall storeys, quoins, string course and bracketed cornice, slate mansard with dormers, portal with balcony."""
    b = kit.use([wall, roof, base], ['window', 'door', 'glassdoor', 'shutter'], ['clay', 'iron', 'trim_stone']); X, Y0, Y1 = 4.25, -5.15, 5.25; P, M, H = .75, 4.15, 7.35; F = faces(-X, Y0, X, Y1); S = 'trim_stone'
    walls(b, -X - .1, Y0 - .1, X + .1, Y1 + .1, 0, P, base); course(b, -X - .02, Y0 - .02, X + .02, Y1 + .02, P - .06, .13, .14, S); walls(b, -X, Y0, X, Y1, P, H, wall); quoins(b, -X, Y0, X, Y1, P + .1, H, S); course(b, -X, Y0, X, Y1, M, .09, .22, S)
    course(b, -X, Y0, X, Y1, H - .42, .08, .16, S); course(b, -X, Y0, X, Y1, H - .18, .26, .18, S)
    for u in (-2.55, 2.55): win(b, F['front'], u, 1.45, 1.05, 1.95, frame=S, shutters=shutter, head=S); win(b, F['front'], u, 4.75, 1.05, 1.75, frame=S, shutters=shutter)
    for f, us in (('right', (-3.3, 0, 3.3)), ('left', (-3.3, 0, 3.3)), ('back', (-2.5, 0, 2.5))):
        for u in us: win(b, F[f], u, 1.45, 1.05, 1.95, frame=S, shutters=shutter if f != 'back' else None, head=S if f != 'back' else None); win(b, F[f], u, 4.75, 1.05, 1.75, frame=S, shutters=shutter if f != 'back' else None)
    # portal: pilasters, entablature, balcony with balusters and a glazed door
    win(b, F['front'], 0, P, 1.25, 2.55, 'door', S); win(b, F['front'], 0, 4.45, 1.15, 2.15, 'glassdoor', S); y = Y0
    [b.block((s * .98 - .15, y - .30, P if lod else 0), (s * .98 + .15, y, 3.72), S) for s in (-1, 1)]; b.block((-1.30, y - .42, 3.72), (1.30, y, 4.02), S, bottom=not lod); b.block((-1.45, y - 1.0, 4.14), (1.45, y, 4.32), S, bottom=True); [b.block((s * .98 - .12, y - .85, 3.80), (s * .98 + .12, y - .3, 4.14), S, bottom=not lod) for s in (-1, 1) if not lod]
    for a, c in (((-1.38, y - .93), (1.38, y - .93)), ((1.38, y - .93), (1.38, y)), ((-1.38, y), (-1.38, y - .93))):
        A, C = Vector((*a, 0)), Vector((*c, 0)); b.beam(A + Vector((0, 0, 5.12)), C + Vector((0, 0, 5.12)), .10, 'iron'); n = max(3, round((C - A).length / .22)) if not lod else 1; [b.beam(A.lerp(C, i / n) + Vector((0, 0, 4.32)), A.lerp(C, i / n) + Vector((0, 0, 5.08)), .035, 'iron', False) for i in range(n + 1)]
    steps(b, 0, y - .1, 1.75, 4, P)
    top = hipped(b, -X, Y0, X, Y1, H, 2.25, roof, .38, S, .12, 1.05); (x0, y0, z), (x1, _y, _z), (_x, y1, _q) = top[0], top[1], top[2]; course(b, x0, y0, x1, y1, z - .08, .10, .14, S); k = min(x1 - x0, y1 - y0) / 2
    hipped(b, x0, y0, x1, y1, z + .02, .85, roof, .02, S, .04)
    for side, us in (('front', (-2.3, 0, 2.3)), ('back', (-2.0, 2.0)), ('right', (-2.6, 1.6)), ('left', (-1.6, 2.6))):
        a, c = (Vector((*p, 0)) for p in F[side]); d = (c - a).normalized(); n = Vector((d.y, -d.x, 0)); m = (a + c) / 2
        for u in us:                                                   # stone dormers standing in the steep slope
            w, h = 1.25, 1.55; q = m + d * u - n * .06; lo, hi = H + .28, H + .28 + h; at = lambda s, o, v: tuple(q + d * s + n * -o + Vector((0, 0, v))); f = (tuple(at(-w / 2, 0, 0)[:2]), tuple(at(w / 2, 0, 0)[:2]))
            b.quad([at(-w / 2, 0, lo), at(w / 2, 0, lo), at(w / 2, 0, hi), at(-w / 2, 0, hi)], S); b.quad([at(w / 2, 0, lo), at(w / 2, 1.0, lo), at(w / 2, 1.0, hi), at(w / 2, 0, hi)], S); b.quad([at(-w / 2, 1.0, lo), at(-w / 2, 0, lo), at(-w / 2, 0, hi), at(-w / 2, 1.0, hi)], S); b.opening(*f, 'window', 0, lo + .15, .80, 1.25, frame=None)
            r = .62; g = [at(-w / 2 - .12, -.12, hi), at(w / 2 + .12, -.12, hi), at(0, -.12, hi + r * .75)]; b.quad(g, S); bk = [at(-w / 2 - .12, 1.4, hi), at(w / 2 + .12, 1.4, hi), at(0, 1.4, hi + r * .75)]; slope(b, bk[0], g[0], g[2], bk[2], roof); slope(b, g[1], bk[1], bk[2], g[2], roof); b.quad([bk[0], bk[1], g[1], g[0]], S)
    for x, y in ((-2.5, 2.4), (2.5, -1.4)): t = b.chimney(x, y, H + 1.4, H + 4.5, .72, base); pots(b, x, y, H + 4.55, pot)
    if not lod: [b.bar((s * (X + .07), y, .1), (s * (X + .07), y, H - .4), .10, 'iron', 6) for s in (-1, 1) for y in (Y0 + .72, Y1 - .72)]


def brick_house(kit, lod, wall='newbrick', roof='slate', base='ashlar', dress='trim_stone', stack=None, porch=True, frame='trim_stone'):
    """Detached house of 1900: sash windows in stone surrounds, door under a hood on brackets, stacks with pots on both gables."""
    b = kit.use([wall, roof, base], ['window', 'door'], ['clay', 'iron', dress]); X, Y0, Y1, H, R = 4.45, -5.55, 5.55, 5.9, 3.7; F = faces(-X, Y0, X, Y1)
    b.house((-X, Y0, 0), (X, Y1, H), R, wall, roof, base, 'x', .55, {}, eave=.42, gable=.16, corners=False, skirt=0); quoins(b, -X, Y0, X, Y1, .55, H - .06, dress); [course(b, -X, Y0, X, Y1, z, o, h, dress) for z, o, h in ((3.12, .06, .18),) if not lod]
    for f, us in (('front', (-2.75, 2.75)), ('back', (-2.75, 2.75)), ('right', (-3.1, 3.1)), ('left', (-3.1, 3.1))):
        for u in us: win(b, F[f], u, 1.05, 1.15, 1.7, frame=frame, head=dress if f == 'front' else None); win(b, F[f], u, 3.75, 1.15, 1.5, frame=frame)
    win(b, F['front'], 0, 3.75, 1.15, 1.5, frame=frame); win(b, F['back'], 0, 3.75, 1.0, 1.3, frame=frame); [win(b, F[f], 0, H + .75, .8, 1.15, frame=frame) for f in ('left', 'right')]; win(b, F['back'], 0, .3, 1.0, 2.1, 'door', frame)
    win(b, F['front'], 0, .55, 1.15, 2.25, 'door', frame); y = Y0
    if porch: b.block((-1.05, y - .75, 2.98), (1.05, y, 3.12), dress, bottom=True); q = [(-1.12, y - .8, 3.12), (1.12, y - .8, 3.12), (1.12, y, 3.55), (-1.12, y, 3.55)]; slope(b, *q, roof); b.quad([(1.12, y - .8, 3.12), (1.12, y, 3.12), (1.12, y, 3.55)], dress); b.quad([(-1.12, y, 3.12), (-1.12, y - .8, 3.12), (-1.12, y, 3.55)], dress); [b.beam((s * .88, y - .66, 2.98), (s * .88, y - .02, 2.30), .12, dress, False) for s in (-1, 1) if not lod]
    steps(b, 0, y - .1, 1.7, 3, .55)
    for s in (-1, 1): x = s * (X - .42); b.chimney(x, 0, H + R - .55, H + R + 1.35, .82, wall); b.block((x - .41, -.75, H + R - .75), (x + .41, .75, H + R + .55), wall, dress); pots(b, x, 0, H + R + 1.38, 2, 'y')
    if not lod: [b.bar((s * (X - .62), Y0 - .08, .1), (s * (X - .62), Y0 - .08, H), .10, 'iron', 6) for s in (-1, 1)]; [b.bar((-X - .1, y, H - .08), (X + .1, y, H - .08), .16, 'iron', 5) for y in (Y0 - .46, Y1 + .46)]


def timbering(b, face, z0, z1, posts, oak, braces=(), mid=True, off=.05, w=.20):
    """Oak frame on a plastered wall: sill, plate, middle rail, posts at u, braces (from u, to u)."""
    a, c = (Vector((*p, 0)) for p in face); d = (c - a).normalized(); n = Vector((d.y, -d.x, 0)) * off * .4; m = (a + c) / 2 + n; L = (c - a).length / 2; at = lambda u, z: m + d * u + Vector((0, 0, z))
    def bar(p, q, t):
        p, q = Vector(p), Vector(q); axis = (q - p).normalized(); s = axis.cross(n.normalized()) * t / 2; o = n.normalized() * off * 1.6; k = [p - s, p + s, q + s, q - s]; f = [v + o for v in k]
        f = f if (f[1] - f[0]).cross(f[3] - f[0]).dot(n) > 0 else [f[1], f[0], f[3], f[2]]; k = k if (k[1] - k[0]).cross(k[3] - k[0]).dot(n) > 0 else [k[1], k[0], k[3], k[2]]; b.quad(f, oak)
        if not b.lod: [b.quad([k[i], k[j], f[j], f[i]], oak) for i, j in ((1, 2), (3, 0))]
    for z in (z0 + w / 2, z1 - w / 2, *([(z0 + z1) / 2 - .35] if mid else [])): bar(at(-L, z), at(L, z), w)
    for u in posts: bar(at(max(-L + w / 2, min(L - w / 2, u)), z0 + w), at(max(-L + w / 2, min(L - w / 2, u)), z1 - w), w)
    for u, v in braces: bar(at(u, z0 + w), at(v, z1 - w), w * .85)


def half_timber(kit, lod, ground='cream', infill='chalk', roof='slate', base='rubble', oak='oak', shutter='shutter', side=0, stack='brick', dormers=2):
    """Half-timbered house: solid ground floor, jettied frame storey with braces, steep roof with framed gables and dormers."""
    b = kit.use(list(dict.fromkeys([ground, infill, roof, base, stack])), ['window', 'door', 'shutter'], [oak, 'iron', 'clay']); X, Y0, Y1, M, H, R, j = 4.2, -5.6, 5.6, 3.15, 6.05, 5.0, .28; G, U = faces(-X, Y0, X, Y1), faces(-X - j, Y0 - j, X + j, Y1 + j)
    walls(b, -X - .08, Y0 - .08, X + .08, Y1 + .08, 0, .5, base); b.flat(-X - .08, Y0 - .08, X + .08, Y1 + .08, .5, base); walls(b, -X, Y0, X, Y1, .5, M, ground); walls(b, -X - j, Y0 - j, X + j, Y1 + j, M, H, infill); b.quad([(-X - j, Y1 + j, M), (X + j, Y1 + j, M), (X + j, Y0 - j, M), (-X - j, Y0 - j, M)], oak)
    if not lod:                                                        # joist ends carry the jetty
        for u in range(9): x = -X + .1 + u * (2 * X - .2) / 8; [b.block((x - .09, min(y, y - s * j), M - .2), (x + .09, max(y, y - s * j), M), oak, bottom=True) for y, s in ((Y0, 1), (Y1, -1))]
    b.roof((-X - j, Y0 - j, 0), (X + j, Y1 + j, H), R, roof, 'y', .45, .30, .18, oak); posts = {'front': (-9, -2.95, -1.3, 1.3, 2.95, 9), 'right': (-9, -4.1, -2.6, -.75, .75, 2.6, 4.1, 9)}; posts['back'], posts['left'] = posts['front'], posts['right']
    for f, face in U.items():
        long = f in ('left', 'right'); L = (Y1 - Y0) / 2 + j if long else X + j; timbering(b, face, M, H, posts[f] if not lod else posts[f][::2] + (9,), oak, ((-L + .2, -L + 1.25), (L - .2, L - 1.25)) if not lod else ())
        if long: continue
        a, c = face; z = lambda t: H + R * (1 - abs(t) / L); m = (a[0] + c[0]) / 2; b.tri((*a, H), (*c, H), (m, a[1], H + R), infill)
        timbering(b, ((a[0] * .52, a[1]), (c[0] * .52, c[1])), H + R * .42, H + R * .46, (), oak, mid=False, w=.18)   # collar
        if not lod: [timbering(b, ((a[0] * q, a[1]), (c[0] * q, c[1])), H, H + R * (1 - q) - .05, (-.95, .95) if q < .3 else (-L * q + .1, L * q - .1), oak, mid=False, w=.16) for q in (.22, .5)]
        b.opening(a, c, 'window', 0, H + .5, .95, 1.15, frame=oak); b.opening(a, c, 'window', 0, H + R * .52, .6, .8, frame=oak) if not lod else None
    for f, us in (('front', (-2.1, 2.1)), ('back', (-2.1, 0, 2.1)), ('right', (-3.35, 0, 3.35)), ('left', (-3.35, 0, 3.35))):
        for u in us: win(b, U[f], u, M + .95, 1.0, 1.35, frame=oak)
    win(b, U['front'], 0, M + .95, 1.0, 1.35, frame=oak)
    for f, us in (('front', (-2.75, 2.75)), ('back', (-2.4, 2.4)), ('right', (-3.4, 0, 3.4)), ('left', (-3.4, 0, 3.4))):
        for u in us: win(b, G[f], u, 1.15, 1.0, 1.3, frame='trim' if ground != 'rubble' else oak, shutters=shutter if f != 'back' else None)
    win(b, G['front'], side, .42, 1.2, 2.2, 'door', oak); steps(b, side, Y0 - .06, 1.6, 2, .42)
    k = R / (X + j)
    for s in (-1, 1):
        for y in ((-2.4, 2.4) if dormers == 2 else (0,)):
            out = s * (X + j - 1.0); z = H + .18 + 1.0 * k - .1; w, h = 1.35, 1.2; back = out - s * (h + .9) / k; x0, x1 = min(out, back), max(out, back); face = ((out, y - w / 2), (out, y + w / 2)) if s > 0 else ((out, y + w / 2), (out, y - w / 2)); b.wall(*face, z - .25, z + h, infill); b.wall((x0, y - w / 2), (x1, y - w / 2), z - .25, z + h, infill); b.wall((x1, y + w / 2), (x0, y + w / 2), z - .25, z + h, infill)
            b.tri((*face[0], z + h), (*face[1], z + h), (out, y, z + h + .75), infill); b.opening(*face, 'window', 0, z + .12, .85, .95, frame=oak); b.roof((x0, y - w / 2, 0), (x1, y + w / 2, z + h), .75, roof, 'x', .18, .16, .10, oak)
    b.chimney(1.2, 2.6, H + R * .55, H + R + .95, .8, stack); pots(b, 1.2, 2.6, H + R + 1.0, 2)


def town_row(kit, lod, colours=('chalk', 'butter', 'rose'), roof='slate', base='ashlar'):
    """Three narrow gabled town houses in one row: three storeys and a stepped or framed gable, each in its own plaster."""
    b = kit.use([*colours, roof, base], ['window', 'door', 'arched', 'shutter'], ['clay', 'iron', 'trim_stone', 'oak']); S = 'trim_stone'; Y0, Y1 = -4.7, 4.7
    for i, c in enumerate(colours):
        x0, x1 = -9 + 6 * i, -3 + 6 * i; m = (x0 + x1) / 2; H = (9.4, 8.8, 9.2)[i]; R = (4.4, 4.9, 4.2)[i]; y = Y0 + (0, .12, 0)[i]; F = faces(x0, y, x1, Y1); z2, z3 = 3.45, 6.3
        walls(b, x0 - (.05 if i == 0 else 0), y - .06, x1 + (.05 if i == 2 else 0), Y1 + .05, 0, .6, base); walls(b, x0, y, x1, Y1, .6, H, c); [b.tri(*q, c) for q in (((x0, y, H), (x1, y, H), (m, y, H + R)), ((x1, Y1, H), (x0, Y1, H), (m, Y1, H + R)))]
        b.roof((x0 + .02, y, 0), (x1 - .02, Y1, H), R, roof, 'y', .02 if i == 1 else .10, .18, .16, S)
        for z, h in ((z2 - .32, .16), (z3 - .30, .12), (H - .06, .16)): b.block((x0 + .02, y - .10, z), (x1 - .02, y, z + h), S, bottom=not lod)
        for z, h in ((z2 + .3, 1.65), (z3 + .3, 1.5)):
            for u in (-1.75, 0, 1.75): win(b, F['front'], u, z, .95, h, frame=S, head=S if z < 5 and not lod else None)
            for u in (-1.6, 1.6): win(b, F['back'], u, z, .95, h, frame=S)
        win(b, F['front'], -.95 if i % 2 else .95, H + .55, .75, 1.15, frame=S); win(b, F['front'], .95 if i % 2 else -.95, H + .55, .75, 1.15, frame=S); win(b, F['front'], 0, H + 2.35, .65, .85, frame=S)
        door = (-1.75, 1.75, 0)[i]; win(b, F['front'], door, .35, 1.1, 2.3, 'door', S); [win(b, F['front'], u, 1.05, 1.05, 1.7, 'arched' if i == 1 else 'window', S, 'shutter' if i == 0 else None) for u in (-1.75, 0, 1.75) if abs(u - door) > .9]; steps(b, m + door, y - .06, 1.4, 2, .35)
        win(b, F['back'], 1.6, .3, 1.0, 2.1, 'door', S); win(b, F['back'], -1.6, 1.1, 1.0, 1.5, frame=S); k = R / 3; b.chimney(m + 1.3, 1.6 - i, H + R - 1.9, H + R + .75, .72, base if i != 1 else base); pots(b, m + 1.3, 1.6 - i, H + R + .8, 2)
        if not lod: b.bar((x0 + .12, y - .1, .1), (x0 + .12, y - .1, H), .10, 'iron', 6)
    for f, x in (('right', 9), ('left', -9)):                          # windows in the free ends
        face = ((x, Y0), (x, Y1)) if x > 0 else ((x, Y1), (x, Y0)); [win(b, face, u, z, .95, 1.5, frame=S) for u in (-2.2, 2.2) for z in (1.1, 3.75, 6.6)]


def terrace(kit, lod, wall='newbrick', roof='slate', base='ashlar', n=5):
    """Brick terrace: paired doors with fanlight hoods, ground-floor bays, shared stacks on the party walls, yards' doors behind."""
    b = kit.use([wall, roof, base], ['window', 'door'], ['clay', 'iron', 'trim_stone', 'green_paint']); S = 'trim_stone'; X, Y0, Y1, H, R = 9.0, -4.3, 4.6, 5.7, 3.1; F = faces(-X, Y0, X, Y1); W = 2 * X / n
    b.house((-X, Y0, 0), (X, Y1, H), R, wall, roof, base, 'x', .4, {}, corners=False, eave=.32, gable=.12, skirt=0); [b.block((-X, Y0 - .06, z), (X, Y0, z + .14), S, bottom=not lod) for z in (3.05, H - .22)]
    for i in range(n):
        c = (i + .5) * W - X; s = 1 if i % 2 else -1; d, w = c + s * W * .29, c - s * W * .17
        win(b, F['front'], d, .30, .95, 2.15, 'door', S); b.block((d - .72, Y0 - .42, 2.62), (d + .72, Y0, 2.76), S, bottom=True); steps(b, d, Y0 - .06, 1.2, 1, .28)
        [win(b, F['front'], u, 3.62, .9, 1.45, frame=S) for u in (c - W * .22, c + W * .22)]
        p = [(w - .98, Y0), (w - .60, Y0 - .62), (w + .60, Y0 - .62), (w + .98, Y0)]                                    # bay
        for k, (a, e) in enumerate(zip(p, p[1:])): b.wall(a, e, 0, .95, wall); b.wall(a, e, .95, 2.75, wall); b.opening(a, e, 'window', 0, 1.0, .95 if k == 1 else .46, 1.55, frame=S if k == 1 else None, depth=.04)
        g = [(x * 1.0 + (x - w) * .10, y - (.10 if y < Y0 - .1 else 0)) for x, y in p]
        for a, e in zip(g, g[1:]): b.quad([(*a, 2.72), (*e, 2.72), (*e, 2.88), (*a, 2.88)], S)
        b.quad([(*q, 2.72) for q in g[::-1]], S) if not lod else None; t0, t1 = (w - .5, Y0, 3.42), (w + .5, Y0, 3.42); slope(b, (*g[1], 2.88), (*g[2], 2.88), t1, t0, roof); b.strip([(*g[0], 2.88), (*g[1], 2.88), t0, (g[0][0] + .02, Y0, 2.90)], roof, (0, .1)); b.strip([(*g[2], 2.88), (*g[3], 2.88), (g[3][0] - .02, Y0, 2.90), t1], roof, (0, .1))
        for u in (-c - W * .2, -c + W * .24): win(b, F['back'], u, 3.6, .9, 1.35, frame=S)
        win(b, F['back'], -c + W * .24, .2, .9, 2.0, 'door', S); win(b, F['back'], -c - W * .18, 1.1, 1.0, 1.35, frame=S)
        if not lod: b.bar((c - W / 2 + .1, Y0 - .06, .1), (c - W / 2 + .1, Y0 - .06, H - .1), .09, 'iron', 6)
    for i in range(n + 1): x = max(-X + .34, min(X - .34, -X + i * W)); y = .15; b.block((x - .32, y - .75, H + R - .75), (x + .32, y + .75, H + R + .95), wall, S); b.block((x - .38, y - .81, H + R + .95), (x + .38, y + .81, H + R + 1.08), S, bottom=not lod); pots(b, x, y, H + R + 1.08, 4 if 0 < i < n else 3, 'y')
    [win(b, F[f], 1.4, z, .9, 1.35, frame=S) for f in ('left', 'right') for z in (1.1, 3.7)]


def shop(kit, lod, wall='chalk', roof='slate', base='ashlar', name='sign_waren', front='green_paint', canvas='awning_green', stack='brick'):
    """Village shop of 1900: panelled shop front under a striped awning, flat above, hipped roof with sharp eaves."""
    b = kit.use(list(dict.fromkeys([wall, roof, base, stack])), ['shop', 'window', 'door', 'glassdoor', 'shutter', name], ['clay', 'iron', 'trim_stone', front, canvas, 'awning_white', 'plank', 'red_paint']); S = 'trim_stone'; X, Y0, Y1, M, H = 4.4, -4.6, 3.9, 3.45, 6.45; F = faces(-X, Y0, X, Y1); y = Y0
    walls(b, -X - .08, Y0 - .08, X + .08, Y1 + .08, 0, .45, base); b.flat(-X - .08, Y0 - .08, X + .08, Y1 + .08, .45, base) ; walls(b, -X, Y0, X, Y1, .45, H, wall); quoins(b, -X, Y0, X, Y1, .45, H - .2, S); course(b, -X, Y0, X, Y1, H - .20, .20, .20, S); course(b, -X, Y0, X, Y1, M + .02, .07, .14, S)
    b.block((-X + .45, y - .16, 0), (X - .45, y, .62), front); b.block((-X + .45, y - .20, 2.85), (X - .45, y, M - .02), front, bottom=True); [b.block((x - .13, y - .20, .62), (x + .13, y, 2.85), front) for x in (-X + .58, -.98, .98, X - .58)]
    P = ((-X, y - .02), (X, y - .02)); [b.opening(*P, 'shop', s * 2.40, .66, 2.55, 2.15, frame=None) for s in (-1, 1)]; b.opening(*P, 'glassdoor', 0, .30, 1.15, 2.5, frame=None); steps(b, 0, y - .16, 1.7, 2, .30)
    b.quad([(-1.55, y - .215, 2.90), (1.55, y - .215, 2.90), (1.55, y - .215, M - .06), (-1.55, y - .215, M - .06)], name)
    for s in (-1, 1):                                                  # striped awnings with a scalloped front edge
        n = 6; x0, x1 = sorted((s * .95, s * 3.95)); hi, lo, o = 2.88, 2.28, 1.35
        for i in range(n):
            a, c = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n; t = canvas if i % 2 else 'awning_white'; q = [(a, y - o, lo), (c, y - o, lo), (c, y - .21, hi), (a, y - .21, hi)]; b.quad(q, t); low = [(v[0], v[1], v[2] - .03) for v in q]; b.quad([low[1], low[0], low[3], low[2]], t)
            f = [(a, y - o, lo - .24), (c, y - o, lo - .24), (c, y - o, lo), (a, y - o, lo)]; b.quad(f, t); b.quad([(v[0], v[1] + .02, v[2]) for v in (f[1], f[0], f[3], f[2])], t)
        [b.bar((x, y - o + .03, lo), (x, y - .1, 1.75), .035, 'iron', 4) for x in (x0 + .05, x1 - .05) if not lod]
    if not lod: [b.block((x, y - .95, 0), (x + .62, y - .40, .48), 'plank') for x in (2.0, 2.75, -2.9)]; [b.bar((x, y - .68, .48), (x, y - .68, .66), .42, t, 8, True, taper=.7) for x, t in ((2.31, 'red_paint'), (3.06, 'awning_green'), (-2.59, 'clay'))]
    [win(b, F['front'], u, 4.25, 1.05, 1.55, frame=S, shutters='shutter') for u in (-2.75, 0, 2.75)]
    for f, us in (('right', (-2.4, 1.6)), ('left', (-1.6, 2.4))): [win(b, F[f], u, z, 1.0, 1.5, frame=S, shutters='shutter' if z > 3 else None) for u in us for z in (1.2, 4.25)]
    [win(b, F['back'], u, 4.25, 1.0, 1.4, frame=S) for u in (-2.6, 0, 2.6)]; win(b, F['back'], 0, .35, 1.0, 2.1, 'door', S); [win(b, F['back'], u, 1.2, 1.0, 1.4, frame=S) for u in (-2.6, 2.6)]
    hipped(b, -X, Y0, X, Y1, H, 2.35, roof, .50, S); b.chimney(-1.6, .9, H + 1.2, H + 3.2, .8, stack); pots(b, -1.6, .9, H + 3.25, 2)


SHAPES = {'town': (4.05, 5.25, 7.0, 2.72, 'y', 2), 'deep': (3.55, 6.25, 8.0, 2.40, 'y', 2), 'long': (5.05, 4.2, 5.55, 2.6, 'x', 2), 'low': (5.05, 4.2, 3.85, 2.6, 'x', 1)}


def norway_house(kit, lod, wall='red', trim='trim', shape='town', roof='slate', door='door', porch=True, frame=None):
    """Norwegian timber house of 1900: boarded walls on a rubble cellar, corner boards, cased windows with small cornices, gabled porch."""
    b = kit.use([wall, roof, 'rubble', 'brick'], ['window', 'door', 'glassdoor'], ['iron', 'clay', 'trim_dark', trim]); X, Y, H, R, along, floors = SHAPES[shape]; T, P = trim, .85; F = faces(-X, -Y, X, Y); frame = frame or T
    b.house((-X, -Y, 0), (X, Y, H), R, wall, roof, 'rubble', along, P, {}, trim=T, eave=.42, gable=.38, skirt=0); lift = (H - P) / floors; w, h = 1.05, 1.45 if floors > 1 else 1.5; ends, sides = (F['front'], F['back']), (F['right'], F['left'])
    if not lod:                                                        # skirting board, floor band and frieze in the trim colour
        for z, t, o in ((P, .16, .05), *(((P + lift - .08, .16, .05),) if floors > 1 else ()), (H - .24, .22, .05)): course(b, -X, -Y, X, Y, z, o, t, T)
    n = 3 if X > 3.8 else 2; us = [(i - (n - 1) / 2) * (2 * X / n) * .98 for i in range(n)] if n == 3 else [-1.8, 1.8]; m = 4 if Y > 5.8 else 3; vs = [(i - (m - 1) / 2) * (2 * Y / m) * .98 for i in range(m)]; low = P + .72 if floors > 1 else P + .75
    for k in range(floors):
        z = low + k * lift
        for u in us:
            if k or abs(u) > 1.2: win(b, F['front'], u, z, w, h, frame=frame, head=T if not k else None)
            win(b, F['back'], u, z, w, h, frame=frame)
        if n == 2 and k: win(b, F['front'], 0, z, .8, h, frame=frame)
        for v in vs: win(b, F['right'], v, z, w, h, frame=frame); win(b, F['left'], v, z, w, h, frame=frame)
    for f in (('front', 'back') if along == 'y' else ('left', 'right')): win(b, F[f], 0, H + .42, .85, 1.05, frame=frame)
    win(b, F['front'], 0, P, 1.05, 2.1, 'door', T); y = -Y; d = 1.25
    b.block((-1.15, y - d, 0), (1.15, y - .05, P - .08), 'rubble', 'stonecap'); [b.beam((s * 1.0, y - d + .15, P - .08), (s * 1.0, y - d + .15, 3.25), .15, T, False) for s in (-1, 1)]; b.beam((-1.12, y - d + .15, 3.27), (1.12, y - d + .15, 3.27), .16, T); [b.beam((s * 1.0, y - d + .15, 3.27), (s * 1.0, y, 3.27), .14, T, False) for s in (-1, 1)]; b.tri((-1.05, y - d + .1, 3.35), (1.05, y - d + .1, 3.35), (0, y - d + .1, 4.05), wall); b.roof((-1.05, y - d + .1, 0), (1.05, y, 3.35), .7, roof, 'y', .22, .18, .11, T)
    if not lod:
        for s in (-1, 1): b.beam((s * 1.0, y - d + .15, P + .80), (s * 1.0, y, P + .80), .08, T, False); [b.beam((s * 1.0, y - d + .15 + e, P - .08), (s * 1.0, y - d + .15 + e, P + .80), .05, T, False) for e in (.28, .52, .76, 1.0)]; [b.beam((s * 1.0, y - d + .15, 2.75), (s * .55, y - d + .15, 3.22), .08, T, False)]
        [b.bar((x, yy, .2), (x, yy, H - .1), .09, 'iron', 6) for x, yy in ((-X - .16, Y - .3), (X + .16, -Y + .3))]
    steps(b, 0, y - d, 1.5, 4, P - .08)
    c = (.6, .9) if along == 'y' else (.9, .5); t = H + R + 1.1; b.chimney(*c, H + R * .5, t, .75, 'brick'); pots(b, *c, t + .05, 1)
    b.verts = [(-x, -y, z) for x, y, z in b.verts]; kit.panes = kit.panes and [[(-x, -y, z) for x, y, z in q] for q in kit.panes]
