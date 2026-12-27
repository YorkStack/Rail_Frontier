"""Street traffic of 1900, 1930, 1960 and 1990, drawn with street_kit.py. See docs/art/STREET_VEHICLES.md.

blender --background --factory-startup --python tools/blender/generate_street_vehicles.py -- <id>... | all
Writes both levels to assets/runtime/models/street/ and the entry into the Norway manifest. Then run
npx tsx tools/share-generated-assets.ts.
"""
import sys, math
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent)); from street_kit import Model, outline, register

MODELS = {}
COLOURS = {}
def model(name, *colours):
    """colours: other body paints that suit the model, for the renderer's tint."""
    COLOURS[name] = colours; return lambda f: MODELS.setdefault(name, f)
INK, LINE = (.07, .07, .075), .5                                       # shut lines: colour and half width in texels


def shade(colour, k): return tuple(min(1, c * k) for c in colour)


def car_side(paint, doors, handles, z=(.25, .95), y=(-2.05, 2.05), trim=None, sill=True, extra=None):
    """Painter for the whole side of a car: shut lines at metres along Y, handles, a chrome strip at height `trim`."""
    U = lambda m: (m - y[0]) / (y[1] - y[0]); V = lambda m: (m - z[0]) / (z[1] - z[0])
    def draw(c):
        if sill: c.rect(0, 0, 1, V(z[0] + .05), shade(paint, .55))
        for a, b, low in doors:
            c.line(U(a), V(low), U(a), 1, LINE, shade(paint, .30)); c.line(U(b), V(low), U(b), 1, LINE, shade(paint, .30)); c.line(U(a), V(low), U(b), V(low), LINE, shade(paint, .30))
        if trim: c.rect(0, V(trim) - .02, 1, V(trim) + .03, (.80, .81, .80))
        for h, level in handles: c.rect(U(h), V(level), U(h + .17), V(level) + .07, (.86, .87, .86)); c.rect(U(h), V(level) - .035, U(h + .17), V(level), shade(paint, .45))
        if extra: extra(c, U, V)
    return draw


def cabin(m, base, eave, roof, z, tint='paint', chamfer=(.10, .14), crown=.05, top=.5, n=1, roofing=None):
    """Glasshouse: base and eave = (half width, rear y, front y); roof levels follow. Returns quad(name, 0)."""
    o = lambda hw, a, b, k=1.: outline(hw, a, b, chamfer[0] * k, chamfer[1] * k, n); (w0, a0, b0), (w1, a1, b1) = base, eave; levels = [(z[0], o(w0, a0, b0)), (z[1], o(w1, a1, b1))]
    d = (b1 - a1) * .10; levels.append((z[1] + crown * .7, o(w1 * .90, a1 + d, b1 - d))); levels += [(z[1] + crown, o(w1 * .62, a1 + d * 3, b1 - d * 3))] if m.near else []
    return m.shell(levels, lambda name, band: tint if not band else roofing or tint, lid=roofing or tint)


@model('street-car-1960-a', '#b9a987', '#7d3b34', '#8b9474')
def car_1960_a(lod):
    """Small rounded saloon with two doors, chrome bumpers and a pressed waistline."""
    P = (.36, .50, .52); y0, y1 = -2.0, 2.0
    def grille(c): c.rect(0, 0, 1, 1, (.80, .81, .80)); [c.rect(.04 + i * .16, .16, .15 + i * .16, .84, INK) for i in range(6)]
    def tail(c): c.frame(.22, .30, .78, .97, LINE, shade(P, .3)); c.rect(.36, .38, .64, .56, (.86, .82, .68)); c.rect(.45, .66, .55, .72, (.86, .87, .86))
    m = Model('street-car-1960-a', lod, {'paint': P, 'hub': (.80, .80, .77), 'lining': (.10, .10, .11)}, {
        'paint_side': (200, 40, car_side(P, [(-.38, .72, .33)], [(-.32, .76)], y=(y0, y1), trim=.60), 'paint'), 'grille': (40, 16, grille, 'chrome'), 'paint_tail': (56, 32, tail, 'paint')}, 42)
    S = [(-2.0, [(.50, .34), (.56, .50), (.53, .64), (.40, .70)]), (-1.90, [(.62, .28), (.68, .52), (.64, .74), (.46, .80)]), (-1.55, [(.70, .25), (.755, .55), (.71, .84), (.50, .915)]), (-.9, [(.72, .25), (.78, .57), (.745, .88), (.60, .95)]),
         (.75, [(.72, .25), (.78, .57), (.745, .87), (.60, .94)]), (1.45, [(.70, .25), (.765, .56), (.72, .81), (.46, .88)]), (1.86, [(.64, .27), (.70, .52), (.66, .72), (.42, .79)]), (2.0, [(.52, .34), (.58, .50), (.55, .62), (.38, .68)])]
    r = .31; A = [(-1.22, r, .385), (1.24, r, .385)]
    m.lofted(S if m.near else [S[i] for i in (0, 2, 5, 7)], 'paint_side', A, .25, 7 if m.near else 2, project=('paint_side', y0, .25, y1, .95), caps=('paint_tail', 'paint'))
    m.box((-.60, -1.70, .20), (.60, 1.70, .30), 'dark', skip='T' if m.near else 'TFB')
    f = cabin(m, (.70, -1.42, .82), (.565, -.86, .28), None, (.90, 1.335), chamfer=(.13, .16), crown=.075, n=2 if m.near else 1)
    m.pane(f('F', 0), .03, .13, .97, .90, 'chrome', .022); m.pane(f('B', 0), .08, .20, .92, .86, 'chrome', .022)
    if m.near: m.pane(f('R', 0), .10, .15, .47, .88, 'chrome', .018, True); m.pane(f('R', 0), .53, .15, .955, .88, 'chrome', .018, True)
    else: m.pane(f('R', 0), .08, .13, .95, .90, None, 0, True)
    m.tyres('front', 1.24, r, .17, 1.45, 'hub', 'chrome'); m.tyres('rear', -1.22, r, .17, 1.45, 'hub', 'chrome')
    m.lamp(.53, 1.99, .625, .095, 'paint', .16)
    m.face([(.30, 2.012, .37), (-.30, 2.012, .37), (-.30, 2.012, .56), (.30, 2.012, .56)], 'grille', smooth=False)
    for y, s in ((2.10, 1), (-2.10, -1)):
        if m.near:
            m.bar((-.56, y, .40), (.56, y, .40), .055, 'chrome', 5, high=.11)
            for e in (-1, 1): m.bar((e * .555, y, .40), (e * .72, y - s * .22, .40), .055, 'chrome', 5, True, high=.11); m.bar((e * .34, y - s * .16, .40), (e * .34, y, .40), .05, 'iron', 4); m.box((e * .34 - .025, y - .05, .33), (e * .34 + .025, y + .05, .50), 'chrome')
        else: m.box((-.70, y - .05, .35), (.70, y + .04, .45), 'chrome', skip='RL')
    for e in (-1, 1): m.plate((min(e * .47, e * .58), -2.03, .50), (max(e * .47, e * .58), -1.93, .64), 'red', -1)
    if m.near:
        m.bar((0, .92, .952), (0, 1.80, .82), .03, 'chrome', 3); [m.box((e * .82 - .03, .62, .98), (e * .82 + .03, .70, 1.08), 'chrome', skip='+U') for e in (-1, 1)]; m.boxes((.66, .64, .88), (.80, .67, 1.0), 'chrome')
        for e in (-1, 1): m.box((min(e * .55, e * .63), 1.93, .50), (max(e * .55, e * .63), 2.0, .55), 'amber')
        m.box((-.22, -2.135, .47), (.22, -2.12, .57), 'cream')
    return m


def tail_cell(paint, lid, plate=(.36, .10, .64, .30), extra=None):
    """Rear end: boot lid outline, plain plate, handle."""
    def draw(c):
        c.frame(*lid, LINE, shade(paint, .3)); c.rect(*plate, (.86, .82, .68))
        if extra: extra(c)
    return draw


@model('street-car-1960-b', '#6b7f8c', '#a34f3c', '#59664f')
def car_1960_b(lod):
    """Square-cut estate car with four doors, light roof, wing edges and a roof rack."""
    P = (.71, .62, .45); y0, y1 = -2.15, 2.15; top = .98
    def grille(c): [c.rect(0, .10 + i * .20, 1, .20 + i * .20, INK) for i in range(5)]; c.rect(.47, 0, .53, 1, (.80, .81, .80)); c.frame(.0, .03, 1, .97, 1, (.80, .81, .80))
    def boards(c, U, V): c.rect(U(-1.95), V(.69), U(1.95), V(.72), shade(P, .62))
    m = Model('street-car-1960-b', lod, {'paint': P, 'hub': (.74, .75, .74), 'roof': (.80, .77, .68)}, {
        'paint_side': (208, 40, car_side(P, [(-.98, -.05, .34), (-.05, .88, .34)], [(-.90, .80), (.03, .80)], z=(.26, top), y=(y0, y1), trim=.62, extra=boards), 'paint'), 'grille': (64, 16, grille, 'chrome'),
        'paint_tail': (56, 32, tail_cell(P, (.12, .30, .88, .99), (.36, .40, .64, .58)), 'paint')}, 34)
    S = [(-2.15, [(.68, .32), (.72, .55), (.71, .88), (.62, top)]), (-2.0, [(.73, .26), (.785, .55), (.765, .90), (.66, top)]), (.95, [(.74, .26), (.79, .58), (.765, .90), (.66, top)]), (1.95, [(.72, .27), (.765, .56), (.745, .82), (.64, .89)]), (2.12, [(.66, .33), (.72, .55), (.71, .80), (.60, .86)])]
    r = .32; A = [(-1.28, r, .40), (1.32, r, .40)]
    m.lofted(S if m.near else [S[i] for i in (0, 2, 4)], 'paint_side', A, .26, 7 if m.near else 2, project=('paint_side', y0, .26, y1, top), caps=('paint_tail', 'paint'))
    m.box((-.62, -1.9, .20), (.62, 1.9, .30), 'dark', skip='T' if m.near else 'TFB')
    f = cabin(m, (.72, -2.08, .98), (.61, -1.90, .36), None, (.95, 1.41), chamfer=(.09, .10), crown=.05, roofing='roof')
    m.pane(f('F', 0), .03, .14, .97, .92, 'chrome', .022); m.pane(f('B', 0), .06, .18, .94, .88, 'chrome', .022)
    if m.near: [m.pane(f('R', 0), a, .14, b, .90, 'dark', .02, True) for a, b in ((.03, .325), (.355, .64), (.67, .955))]
    else: m.pane(f('R', 0), .03, .13, .955, .90, mirror=True)
    m.tyres('front', 1.32, r, .17, 1.49, 'hub', 'chrome'); m.tyres('rear', -1.28, r, .17, 1.49, 'hub', 'chrome'); m.lamp(.565, 2.125, .67, .092, 'chrome', .04)
    m.face([(.44, 2.128, .56), (-.44, 2.128, .56), (-.44, 2.128, .76), (.44, 2.128, .76)], 'grille', smooth=False)
    for y, e in ((2.18, 1), (-2.20, -1)): m.plate((-.76, y - .05, .38), (.76, y + .05, .48), 'chrome', e)
    for e in (-1, 1): m.plate((min(e * .60, e * .69), -2.19, .60), (max(e * .60, e * .69), -2.13, .86), 'red', -1)
    if m.near:
        for y, e in ((2.18, 1), (-2.20, -1)): m.boxes((.76, min(y, y - e * .28), .38), (.80, max(y, y - e * .28) + .05 * (e > 0), .48), 'chrome', skip='+U'); m.boxes((.42, min(y, y - e * .2), .40), (.48, max(y, y - e * .2), .46), 'iron', skip='+U')
        m.boxes((.60, 2.10, .50), (.68, 2.14, .55), 'amber', skip='+U'); m.boxes((.70, .72, .93), (.84, .75, .98), 'chrome', skip='+U'); m.boxes((.80, .70, .97), (.88, .77, 1.07), 'chrome', skip='+U')
        for e in (-1, 1): m.box((e * .50 - .02, -1.60, 1.50), (e * .50 + .02, .05, 1.53), 'iron', skip='+U'); [m.box((e * .50 - .02, y, 1.43), (e * .50 + .02, y + .04, 1.50), 'iron') for y in (-1.5, -.1)]
        [m.box((-.50, y, 1.505), (.50, y + .05, 1.53), 'iron', skip='+U') for y in (-1.45, -1.12, -.79, -.46, -.13)]
    return m


@model('street-car-1990-a', '#8a2f2c', '#d2cec2', '#3f5d49')
def car_1990_a(lod):
    """Hatchback of about 1990: wedge nose, grey plastic bumpers, square lamps, black window trim."""
    P = (.23, .36, .51); y0, y1 = -1.87, 1.87; top = .94; PL = (.23, .235, .24)
    def rear(c): c.frame(.10, .34, .90, 1.0, LINE, shade(P, .3)); c.rect(.34, .46, .66, .66, (.86, .82, .68)); c.rect(.12, .74, .88, .80, shade(P, .55))
    def grille(c): c.rect(0, 0, 1, 1, INK); [c.rect(.02, .16 + i * .28, .98, .24 + i * .28, (.33, .34, .34)) for i in range(3)]; c.disc(.5, .5, .30, (.78, .79, .78), .18)
    m = Model('street-car-1990-a', lod, {'paint': P, 'plastic': PL, 'hub': (.62, .64, .65)}, {
        'paint_side': (208, 40, car_side(P, [(-.42, .74, .34)], [(-.33, .78)], z=(.24, top), y=(y0, y1), sill=False, extra=lambda c, U, V: (c.rect(U(-1.8), V(.50), U(1.8), V(.565), PL), c.line(U(-.55), V(.70), U(1.7), V(.70), .4, shade(P, .72)))), 'paint'), 'grille': (56, 16, grille, 'dark'), 'paint_tail': (56, 32, rear, 'paint')}, 34)
    S = [(-1.80, [(.64, .28), (.70, .52), (.69, .82), (.60, .93)]), (-1.62, [(.73, .24), (.79, .53), (.765, .84), (.68, top)]), (.72, [(.74, .24), (.80, .55), (.775, .84), (.70, top)]), (1.55, [(.72, .24), (.775, .52), (.74, .74), (.64, .80)]), (1.80, [(.62, .28), (.68, .50), (.665, .68), (.58, .72)])]
    r = .30; A = [(-1.18, r, .375), (1.22, r, .375)]
    m.lofted(S if m.near else [S[i] for i in (0, 2, 4)], 'paint_side', A, .24, 7 if m.near else 2, project=('paint_side', y0, .24, y1, top), caps=('paint_tail', 'paint'))
    m.box((-.62, -1.6, .18), (.62, 1.6, .28), 'dark', skip='T' if m.near else 'TFB')
    f = cabin(m, (.725, -1.74, 1.00), (.58, -1.38, .18), None, (.91, 1.385), chamfer=(.08, .10), crown=.045)
    m.pane(f('F', 0), .02, .08, .98, .94, 'dark', .025); m.pane(f('B', 0), .05, .22, .95, .92, 'dark', .025)
    if m.near: [m.pane(f('R', 0), a, .14, b, .90, 'dark', .022, True) for a, b in ((.07, .40), (.44, .945))]
    else: m.pane(f('R', 0), .05, .12, .95, .92, mirror=True)
    m.tyres('front', 1.22, r, .19, 1.52, 'hub', 'iron'); m.tyres('rear', -1.18, r, .19, 1.52, 'hub', 'iron')
    for e, y in ((1, 1.74), (-1, -1.76)):                              # wrapped bumpers
        a, b = sorted((y, y + e * .14)); m.plate((-.66, a, .30), (.66, b, .50), 'plastic', e)
        if m.near: m.both([(.66, b, .30), (.76, b - .12, .30), (.76, b - .12, .50), (.66, b, .50)][::-1] if e > 0 else [(.66, a, .30), (.76, a + .12, .30), (.76, a + .12, .50), (.66, a, .50)], 'plastic', smooth=False); c, d = sorted((y + e * .02, y - e * .16)); m.boxes((.70, c, .30), (.765, d, .50), 'plastic', skip='+U'); m.both([(.66, a if e > 0 else a, .50), (.76, a + (.02 if e > 0 else .12), .50), (.76, b - (.12 if e > 0 else .02), .50), (.66, b, .50)], 'plastic', smooth=False)
    m.lens(.36, .60, 1.808, .545, .675); m.face([(.33, 1.808, .55), (-.33, 1.808, .55), (-.33, 1.808, .67), (.33, 1.808, .67)], 'grille', smooth=False)
    for e in (-1, 1): m.plate((min(e * .52, e * .68), -1.84, .55), (max(e * .52, e * .68), -1.77, .78), 'red', -1)
    if m.near:
        m.boxes((.61, 1.70, .545), (.70, 1.795, .675), 'amber', skip='+U'); m.boxes((.70, .74, .93), (.90, .84, 1.05), 'dark', skip='+U'); m.box((-.22, 1.875, .36), (.22, 1.888, .46), 'cream'); m.bar((.10, -1.22, 1.40), (.10, -1.48, 1.62), .015, 'dark', 3); m.bar((-.30, 1.02, .955), (.24, .80, 1.06), .02, 'dark', 3)
        m.bar((-.40, -1.80, .24), (-.40, -1.94, .24), .05, 'steel', 6, True, 'dark')
    return m


@model('street-car-1990-b', '#6d2d33', '#c9c4b4', '#2f4d57')
def car_1990_b(lod):
    """Four-door saloon of about 1990 with a separate boot, grey bumpers and wide lamps."""
    P = (.52, .55, .55); y0, y1 = -2.25, 2.25; top = .95; PL = (.25, .255, .26)
    def rear(c): c.frame(.08, .36, .92, 1.0, LINE, shade(P, .3)); c.rect(.36, .56, .64, .78, (.86, .82, .68))
    def grille(c): c.rect(0, 0, 1, 1, INK); [c.rect(i / 12 + .02, .1, i / 12 + .05, .9, (.45, .46, .46)) for i in range(12)]; c.frame(.01, .06, .99, .94, .8, (.78, .79, .78))
    m = Model('street-car-1990-b', lod, {'paint': P, 'plastic': PL, 'hub': (.70, .71, .71)}, {
        'paint_side': (224, 40, car_side(P, [(-.98, -.06, .34), (-.06, .92, .34)], [(-.88, .79), (.04, .79)], z=(.24, top), y=(y0, y1), sill=False, extra=lambda c, U, V: (c.rect(U(-2.1), V(.50), U(2.1), V(.555), PL), c.rect(0, 0, 1, V(.30), shade(P, .6)))), 'paint'), 'grille': (56, 16, grille, 'dark'), 'paint_tail': (56, 32, rear, 'paint')}, 34)
    S = [(-2.20, [(.66, .29), (.71, .52), (.70, .84), (.62, .92)]), (-2.0, [(.74, .24), (.80, .54), (.78, .87), (.68, top)]), (.85, [(.76, .24), (.82, .56), (.79, .86), (.70, .945)]), (1.85, [(.74, .24), (.795, .53), (.765, .77), (.66, .83)]), (2.18, [(.64, .29), (.70, .50), (.69, .70), (.60, .75)])]
    r = .31; A = [(-1.36, r, .385), (1.38, r, .385)]
    m.lofted(S if m.near else [S[i] for i in (0, 2, 4)], 'paint_side', A, .24, 7 if m.near else 2, project=('paint_side', y0, .24, y1, top), caps=('paint_tail', 'paint'))
    m.box((-.64, -1.9, .18), (.64, 1.9, .28), 'dark', skip='T' if m.near else 'TFB')
    f = cabin(m, (.74, -1.56, 1.10), (.60, -1.02, .30), None, (.925, 1.375), chamfer=(.09, .11), crown=.045)
    m.pane(f('F', 0), .02, .08, .98, .94, 'dark', .025); m.pane(f('B', 0), .04, .12, .96, .92, 'dark', .025)
    if m.near: [m.pane(f('R', 0), a, .14, b, .90, 'dark', .022, True) for a, b in ((.10, .47), (.50, .95))]
    else: m.pane(f('R', 0), .07, .12, .95, .92, mirror=True)
    m.tyres('front', 1.38, r, .19, 1.56, 'hub', 'iron'); m.tyres('rear', -1.36, r, .19, 1.56, 'hub', 'iron')
    for e, y in ((1, 2.12), (-1, -2.16)):
        a, b = sorted((y, y + e * .14)); m.plate((-.68, a, .30), (.68, b, .49), 'plastic', e)
        if m.near: q = [(.68, b, .30), (.78, b - .12, .30), (.78, b - .12, .49), (.68, b, .49)][::-1] if e > 0 else [(.68, a, .30), (.78, a + .12, .30), (.78, a + .12, .49), (.68, a, .49)]; m.both(q, 'plastic', smooth=False); c, d = sorted((y + e * .02, y - e * .18)); m.boxes((.71, c, .30), (.785, d, .49), 'plastic', skip='+U'); m.both([(.68, a, .49), (.78, a + (.02 if e > 0 else .12), .49), (.78, b - (.12 if e > 0 else .02), .49), (.68, b, .49)], 'plastic', smooth=False)
    m.lens(.32, .60, 2.188, .55, .68); m.face([(.29, 2.19, .55), (-.29, 2.19, .55), (-.29, 2.19, .69), (.29, 2.19, .69)], 'grille', smooth=False)
    for e in (-1, 1): m.plate((min(e * .42, e * .69), -2.235, .60), (max(e * .42, e * .69), -2.19, .78), 'red', -1)
    if m.near:
        m.boxes((.61, 2.08, .55), (.71, 2.175, .68), 'amber', skip='+U'); m.boxes((.72, .82, .93), (.92, .92, 1.05), 'dark', skip='+U'); m.box((-.24, 2.255, .35), (.24, 2.268, .45), 'cream'); m.bar((-.32, 1.13, .965), (.24, .90, 1.07), .02, 'dark', 3); m.bar((-.45, -2.18, .24), (-.45, -2.32, .24), .05, 'steel', 6, True, 'dark')
    return m


def front_1930(m, y, wide=.29, z=(.46, 1.0), lamp=(.40, .80, .115)):
    """Upright radiator and lamps on stalks, shared by the vehicles of 1930."""
    m.box((-wide, y - .04, z[0]), (wide, y + .06, z[1]), 'chrome', skip='+UB' if m.near else 'B')
    m.face([(wide - .035, y + .066, z[0] + .04), (.035 - wide, y + .066, z[0] + .04), (.035 - wide, y + .066, z[1] - .05), (wide - .035, y + .066, z[1] - .05)], 'grille', smooth=False)
    m.lamp(lamp[0], y + .02, lamp[1], lamp[2], 'chrome' if m.near else 'dark', .20, stalk=lamp[1] - .24)


def grille_1930(c): c.rect(0, 0, 1, 1, (.10, .10, .11)); [c.rect(i / 9 + .03, .02, i / 9 + .065, .98, (.52, .53, .53)) for i in range(9)]; c.rect(.485, 0, .515, 1, (.78, .79, .78))


@model('street-car-1930-a', '#5a2a2a', '#3c4a3a', '#7a6a4c')
def car_1930_a(lod):
    """Upright saloon of about 1930: black wings and roof, coloured body with a waist line, wire-spoke look wheels, spare wheel at the back."""
    P = (.20, .30, .42); y0, y1 = -1.62, 1.62; top = 1.06
    def louvres(c, U, V): c.rect(U(-1.6), V(.985), U(1.6), V(1.0), (.80, .72, .52)); [c.line(U(.93 + i * .075), V(.66), U(.93 + i * .075), V(.90), .45, shade(P, .35)) for i in range(8)]
    m = Model('street-car-1930-a', lod, {'paint': P, 'black': (.105, .105, .115), 'hub': (.80, .72, .52), 'roof': (.17, .165, .16)}, {
        'paint_side': (200, 40, car_side(P, [(-.98, -.16, .50), (-.16, .56, .50)], [(-.92, .90), (-.10, .90)], z=(.46, top), y=(y0, y1), sill=False, extra=louvres), 'paint'), 'grille': (24, 32, grille_1930, 'dark')}, 34)
    S = [(-1.62, [(.50, .52), (.56, .72), (.58, .96), (.56, top)]), (-1.35, [(.58, .46), (.63, .70), (.645, .97), (.60, top)]), (.55, [(.58, .46), (.63, .70), (.63, .97), (.58, top)]), (.80, [(.42, .46), (.46, .70), (.45, .94), (.26, 1.04)]), (1.60, [(.27, .46), (.30, .70), (.29, .88), (.16, .975)])]
    m.lofted(S if m.near else [S[i] for i in (0, 2, 3, 4)], 'paint_side', (), .46, project=('paint_side', y0, .46, y1, top), caps=('paint', None))
    f = cabin(m, (.60, -1.50, .56), (.565, -1.34, .44), None, (1.04, 1.58), chamfer=(.08, .10), crown=.08, roofing='roof')
    m.pane(f('F', 0), .06, .10, .94, .86, 'black', .025); m.pane(f('B', 0), .22, .34, .78, .82, 'black', .025)
    if m.near: [m.pane(f('R', 0), a, .12, b, .84, 'black', .022, True) for a, b in ((.05, .24), (.29, .625), (.675, .97))]
    else: m.pane(f('R', 0), .05, .12, .97, .84, mirror=True)
    r = .35; m.tyres('front', 1.28, r, .14, 1.42, 'hub', 'chrome'); m.tyres('rear', -1.12, r, .14, 1.42, 'hub', 'chrome'); front_1930(m, 1.62)
    m.wing(1.28, r, .44, .36, .75, 8, 150, 'black'); m.wing(-1.12, r, .44, .50, .75, 25, 172, 'black')
    m.boxes((.55, -.66, .32), (.75, .84, .37), 'black', skip='+UL' if m.near else 'LFB'); m.box((-.50, -1.55, .30), (.50, 1.60, .48), 'dark', skip='T')
    for y, e in ((1.88, 1), (-1.86, -1)): m.box((-.66, y - .02, .40), (.66, y + .02, .47), 'chrome', skip='+U' if m.near else 'RLB' if e > 0 else 'RLF')
    if m.near:
        [m.boxes((.32, min(y, y - e * .30), .40), (.36, max(y, y - e * .30), .45), 'iron') for y, e in ((1.88, 1), (-1.86, -1))]
        m.bar((0, -1.62, .82), (0, -1.76, .82), .66, 'tyre', 14, True); m.disc(0, -1.768, .82, .21, 'hub', -1, 14, 'y'); m.bar((0, -1.76, .82), (0, -1.80, .82), .15, 'chrome', 8, True); m.boxes((.40, -1.72, .62), (.46, -1.64, .70), 'red', skip='+U'); m.bar((0, 1.66, 1.0), (0, 1.66, 1.07), .06, 'chrome', 6, True); m.boxes((.57, .50, 1.10), (.76, .53, 1.13), 'chrome', skip='+U'); m.boxes((.70, .49, 1.12), (.79, .53, 1.22), 'chrome', skip='+U')
    return m


@model('street-car-1930-b', '#4d5a66', '#6b3a2c', '#8a7b58')
def car_1930_b(lod):
    """Small delivery van on the chassis of the saloon; "VELTRA" is an invented merchant."""
    P = (.25, .37, .29); y0, y1 = -1.70, 1.62; top = 1.06; CR = (.86, .80, .66)
    def louvres(c, U, V): c.rect(U(-1.7), V(.985), U(1.6), V(1.0), CR); [c.line(U(.93 + i * .075), V(.66), U(.93 + i * .075), V(.90), .45, shade(P, .35)) for i in range(8)]
    def sign(c): c.frame(.03, .10, .97, .90, .8, P); c.text('VELTRA', .10, .42, .90, .80, P); c.text('TEA  &  COFFEE', .20, .18, .80, .32, (.45, .20, .14))
    def doors(c): c.rect(.49, 0, .51, 1, INK); c.frame(.03, .02, .97, .97, LINE, shade(P, .3)); c.rect(.52, .40, .58, .44, (.86, .87, .86))
    m = Model('street-car-1930-b', lod, {'paint': P, 'black': (.105, .105, .115), 'hub': CR, 'roof': (.80, .75, .62)}, {
        'paint_side': (200, 40, car_side(P, [(-.24, .56, .50)], [(-.18, .90)], z=(.46, top), y=(y0, y1), sill=False, extra=louvres), 'paint'), 'sign': (96, 40, sign, 'cream'), 'paint_doors': (48, 40, doors, 'paint'), 'grille': (24, 32, grille_1930, 'dark')}, 34)
    S = [(-1.70, [(.62, .48), (.66, .70), (.66, .97), (.66, top)]), (.55, [(.58, .46), (.64, .70), (.65, .97), (.62, top)]), (.80, [(.42, .46), (.46, .70), (.45, .94), (.26, 1.04)]), (1.60, [(.27, .46), (.30, .70), (.29, .88), (.16, .975)])]
    m.lofted(S, 'paint_side', (), .46, project=('paint_side', y0, .46, y1, top), caps=('paint', None))
    f = cabin(m, (.66, -1.70, .56), (.64, -1.70, .46), None, (1.05, 1.68), chamfer=(.05, .05), crown=.08, roofing='roof')
    m.pane(f('F', 0), .06, .08, .94, .74, 'black', .025); m.pane(f('R', 0), .70, .08, .96, .74, 'black', .022, True); m.both(m.on(f('R', 0), .03, .06, .64, .94), 'sign', read=True, smooth=False); m.face(m.on(f('B', 0), .02, .02, .98, .98), 'paint_doors', smooth=False)
    if m.near: [m.pane(f('B', 0), a, .55, b, .84, 'black', .02, lift=.02) for a, b in ((.12, .42), (.58, .88))]
    r = .35; m.tyres('front', 1.28, r, .14, 1.42, 'hub', 'chrome'); m.tyres('rear', -1.12, r, .14, 1.42, 'hub', 'chrome'); front_1930(m, 1.62)
    m.wing(1.28, r, .44, .36, .75, 8, 150, 'black'); m.wing(-1.12, r, .44, .55, .75, 25, 165, 'black')
    m.boxes((.55, -.66, .32), (.75, .84, .37), 'black', skip='+UL' if m.near else 'LFB'); m.box((-.50, -1.60, .30), (.50, 1.60, .48), 'dark', skip='T'); m.box((-.66, 1.86, .40), (.66, 1.90, .47), 'chrome', skip='+U' if m.near else 'RLB')
    if m.near: m.boxes((.32, 1.58, .40), (.36, 1.88, .45), 'iron'); m.boxes((.50, -1.76, .56), (.56, -1.70, .64), 'red', skip='+U'); m.bar((0, 1.66, 1.0), (0, 1.66, 1.07), .06, 'chrome', 6, True); m.boxes((.57, .50, 1.10), (.76, .53, 1.13), 'chrome', skip='+U'); m.boxes((.70, .49, 1.12), (.79, .53, 1.22), 'chrome', skip='+U'); m.box((-.60, -1.80, .44), (.60, -1.70, .50), 'iron', skip='+U')
    return m


if __name__ == '__main__':
    ids = sys.argv[sys.argv.index('--') + 1:]; ids = list(MODELS) if ids == ['all'] else ids
    for name in ids: near, far = (MODELS[name](lod).write(COLOURS[name]) for lod in (0, 1)); register(name, near, far)
