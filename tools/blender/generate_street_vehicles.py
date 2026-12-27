"""Street traffic of 1900, 1930, 1960 and 1990, drawn with street_kit.py. See docs/art/STREET_VEHICLES.md.

blender --background --factory-startup --python tools/blender/generate_street_vehicles.py -- <id>... | all
Writes both levels to assets/runtime/models/street/ and the entry into the Norway manifest. Then run
npx tsx tools/share-generated-assets.ts.
"""
import sys, math, traceback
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


BOARD = (.07, .075, .085); IVORY = (.88, .84, .72)
def board(words, colour=IVORY, back=BOARD): return lambda c: c.rect(0, 0, 1, 1, back).text(words, .08, .22, .92, .80, colour)


@model('street-bus-1930', '#7a3b2e', '#2f4a5c', '#6b6a48')
def bus_1930(lod):
    """Bonneted country bus of about 1930, 7.6 m: ivory window band, luggage rack on the roof, ladder at the back."""
    P = (.20, .34, .27); top = 1.42; y0, y1 = -3.75, 1.60
    def side(c, U=None):
        c.rect(0, .93, 1, 1, IVORY); c.rect(0, .10, 1, .125, IVORY)
        for y in (.70, 1.36): c.line((y - y0) / (y1 - y0), .06, (y - y0) / (y1 - y0), .93, LINE, shade(P, .3))
    def louvres(c): [c.line(.14 + i * .10, .30, .14 + i * .10, .72, .5, shade(P, .35)) for i in range(8)]; c.rect(0, .86, 1, .91, IVORY)
    m = Model('street-bus-1930', lod, {'paint': P, 'black': (.105, .105, .115), 'ivory': IVORY, 'hub': (.66, .20, .14), 'roof': (.62, .60, .53)}, {'paint_side': (240, 32, side, 'paint'), 'grille': (24, 32, grille_1930, 'dark'), 'board': (96, 16, board('STATION'), 'dark'), 'paint_bonnet': (48, 24, louvres, 'paint')}, 34)
    r = .46; A = [(-2.20, r, .57)]
    f, e = m.coach(1.08, y0, y1, (.20, .20), .60, top, [(top, 1.08, y0, y1), (2.18, 1.05, y0 + .03, y1 - .04), (2.36, 1.04, y0 + .04, y1 - .02), (2.52, .90, y0 + .16, y1 - .14), (2.58, .60, y0 + .5, y1 - .5)], 'paint', A, cell='paint_side', over=lambda name, band: 'ivory' if band < 2 else 'roof')
    a, b = y0 + .2, y1 - .2; m.panes(f('R', 0), [(-3.45, -2.72), (-2.62, -1.89), (-1.79, -1.06), (-.96, -.23), (-.13, .60), (.74, 1.34)], a, b, .10, .90, 'dark', .025); m.pane(f('F', 0), .04, .10, .485, .90, 'dark', .025); m.pane(f('F', 0), .515, .10, .96, .90, 'dark', .025); m.pane(f('B', 0), .22, .14, .78, .86, 'dark', .025)
    if m.near: m.both(m.on([(1.08, .72, .66), (1.08, 1.34, .66), (1.08, 1.34, top), (1.08, .72, top)], .12, .55, .88, .97, .008), 'dark', smooth=False); m.both(m.on([(1.08, .72, .66), (1.08, 1.34, .66), (1.08, 1.34, top), (1.08, .72, top)], .16, .58, .84, .97, .016), 'GLASS', smooth=False)
    m.face([(.52, y1 + .02, 2.20), (-.52, y1 + .02, 2.20), (-.52, y1 + .02, 2.38), (.52, y1 + .02, 2.38)], 'board', smooth=False)
    if m.near: m.box((-.55, y1 - .06, 2.17), (.55, y1 + .015, 2.41), 'black', skip='+UB')
    B = [(y1 - .02, .60, 1.40), (2.95, .37, 1.26)]                      # bonnet with a hinge line and louvres
    q = [[(w, y, .62), (w, y, z - .22), (w * .62, y, z), (-w * .62, y, z), (-w, y, z - .22), (-w, y, .62)] for y, w, z in B]
    m.both([q[0][0], q[1][0], q[1][1], q[0][1]], 'paint_bonnet', smooth=False); m.both([q[0][1], q[1][1], q[1][2], q[0][2]], 'paint'); m.face([q[0][3], q[0][2], q[1][2], q[1][3]], 'paint')
    front_1930(m, 2.98, .36, (.60, 1.30), (.56, 1.06, .14)); m.wing(2.40, r, .57, .48, 1.02, 5, 150, 'black'); m.boxes((.80, 1.42, .44), (1.04, 1.86, .50), 'black', skip='+UL' if m.near else 'LFB'); m.box((-.42, -3.5, .42), (.42, 3.0, .64), 'dark', skip='T')
    m.tyres('front', 2.40, r, .20, 1.92, 'hub', 'steel'); m.tyres('rear', -2.20, r, .34, 2.10, 'hub', 'steel'); m.box((-.95, 3.24, .48), (.95, 3.29, .60), 'steel', skip='+U' if m.near else 'RLB')
    m.plate((-1.0, y0 - .06, .48), (1.0, y0 - .02, .60), 'steel', -1)
    if m.near:
        m.boxes((.40, 2.9, .48), (.46, 3.26, .56), 'iron'); [m.box((x - .02, y0 - .10, .75), (x + .02, y0 - .06, 2.62), 'iron', skip='+U') for x in (.45, .80)]; [m.box((.45, y0 - .10, z), (.80, y0 - .07, z + .03), 'iron', skip='+U') for z in (.85, 1.13, 1.41, 1.69, 1.97, 2.25, 2.50)]
        for x in (-.82, .82): m.box((x - .02, y0 + .35, 2.70), (x + .02, -.6, 2.74), 'iron', skip='+U'); [m.box((x - .02, y, 2.48), (x + .02, y + .04, 2.70), 'iron') for y in (y0 + .35, -2.2, -.64)]
        [m.box((-.82, y, 2.70), (.82, y + .04, 2.74), 'iron', skip='+U') for y in (y0 + .35, -.64)]; m.box((-.60, -3.1, 2.56), (.10, -2.4, 2.86), 'wood'); m.box((.16, -2.9, 2.56), (.66, -2.1, 2.80), 'trunk'); m.box((-.55, -1.9, 2.56), (.45, -1.1, 2.76), 'canvas')
        m.boxes((.78, y0 - .04, .80), (.88, y0, .92), 'red', skip='+U'); m.bar((0, 3.02, 1.30), (0, 3.02, 1.38), .08, 'chrome', 6, True); m.boxes((1.08, 1.30, 1.52), (1.24, 1.33, 1.55), 'iron', skip='+U'); m.boxes((1.18, 1.29, 1.54), (1.30, 1.33, 1.74), 'iron', skip='+U')
    else: m.box((-.70, -3.0, 2.50), (.60, -1.2, 2.78), 'wood')
    return m


@model('street-bus-1960', '#35566b', '#5d6b45', '#8a6a35')
def bus_1960(lod):
    """Forward-control bus of about 1960, 10.4 m: rounded ends, light window band and roof, two folding doors on the right."""
    P = (.55, .19, .16); top = 1.36; y0, y1 = -5.2, 5.2; a, b = y0 + .42, y1 - .42; D = [(3.98, 4.74), (-.95, .20)]
    def side(c):
        U = lambda y: (y - a) / (b - a); c.rect(0, .95, 1, 1, (.80, .81, .80)); c.rect(0, .36, 1, .385, (.80, .81, .80)); c.rect(0, 0, 1, .08, shade(P, .45))
        for y in (-4.6, -1.9, 1.2, 2.05, 3.8): c.line(U(y), .08, U(y), .95, .4, shade(P, .55))
        [c.rect(U(-4.5), .58 + i * .07, U(-3.6), .60 + i * .07, shade(P, .35)) for i in range(4)]
    def grille(c): c.rect(0, 0, 1, 1, (.80, .81, .80)); [c.rect(.03, .10 + i * .22, .97, .22 + i * .22, INK) for i in range(4)]
    m = Model('street-bus-1960', lod, {'paint': P, 'ivory': IVORY, 'hub': (.72, .72, .69), 'roof': (.80, .77, .68)}, {'paint_side': (256, 32, side, 'paint'), 'grille': (48, 16, grille, 'chrome'), 'board': (96, 16, board('STATION'), 'dark')}, 40)
    r = .50; A = [(3.05, r, .62), (-2.95, r, .62)]
    f, e = m.coach(1.25, y0, y1, (.42, .42), .36, top, [(top, 1.25, y0, y1), (2.28, 1.22, y0 + .06, y1 - .12), (2.50, 1.19, y0 + .10, y1 - .16), (2.74, 1.02, y0 + .30, y1 - .36), (2.84, .62, y0 + .75, y1 - .85)], 'paint', A, n=3, cell='paint_side', over=lambda name, band: 'ivory' if band < 2 else 'roof')
    W = [(-4.62, -3.66), (-3.54, -2.58), (-2.46, -1.50), (.42, 1.38), (1.50, 2.46), (2.58, 3.54)]
    m.panes(f('R', 0), W if m.near else [(-4.62, -1.2), (.42, 3.8)], a, b, .10, .88, 'chrome', .025, 'R'); m.panes(f('L', 0) and f('R', 0), [(-4.62, -3.66), (-3.54, -2.58), (-2.46, -1.50), (-1.38, -.42), (-.30, .66), (.78, 1.74), (1.86, 2.82), (2.94, 3.80), (3.95, 4.70)], a, b, .10, .88, 'chrome', .025, 'L')
    for y, w in D:                                                     # folding doors: two leaves of glass in a dark frame
        for k in range(2 if m.near else 1):
            step = (w - y) / (2 if m.near else 1); q = [(1.25, y + k * step, .42), (1.25, y + (k + 1) * step, .42), (1.228, y + (k + 1) * step, 2.12), (1.228, y + k * step, 2.12)]; m.face(m.on(q, 0, 0, 1, 1, .012), 'chrome' if m.near else 'dark', smooth=False); m.face(m.on(q, .09, .06, .93, .96, .022), 'GLASS', smooth=False)
    if m.near: m.pane(f('F', 0), .02, .10, .487, .90, 'dark', .03); m.pane(f('F', 0), .513, .10, .98, .90, 'dark', .03); m.pane(f('B', 0), .10, .16, .90, .86, 'dark', .03)
    else: m.pane(f('F', 0), .02, .10, .98, .90); m.pane(f('B', 0), .10, .16, .90, .86)
    if m.near:                                                         # windscreen wraps round the corners
        o = outline(1.25, y0, y1, .42, .42, 3); u = outline(1.22, y0 + .06, y1 - .12, .42, .42, 3)
        for i in (0, 1, 2, 4, 5, 6): p, q = (o[0][i], o[0][i + 1]), (u[0][i], u[0][i + 1]); m.face(m.on([(*p[0], top), (*p[1], top), (*q[1], 2.28), (*q[0], 2.28)], .0 if i not in (0, 4) else .10, .10, 1. if i not in (2, 6) else .92, .90, .02), 'GLASS', smooth=False)
    m.box((-.62, 4.86, 2.30), (.62, 5.12, 2.56), 'roof', skip='+UB' if m.near else 'BRL'); m.face([(.56, 5.128, 2.33), (-.56, 5.128, 2.33), (-.56, 5.128, 2.53), (.56, 5.128, 2.53)], 'board', smooth=False)
    m.box((-1.0, -4.9, .24), (1.0, 4.9, .40), 'dark', skip='T'); m.tyres('front', 3.05, r, .26, 2.36, 'hub', 'steel'); m.tyres('rear', -2.95, r, .40, 2.36, 'hub', 'steel')
    m.lamp(.72, y1 + .015, .86, .115, 'chrome', .05); m.face([(.46, y1 + .012, .62), (-.46, y1 + .012, .62), (-.46, y1 + .012, .98), (.46, y1 + .012, .98)], 'grille', smooth=False)
    for e in (1, -1): y = e * (5.2 + .04); m.plate((-.86, y - .05, .40), (.86, y + .05, .54), 'chrome', e)
    for e in (-1, 1): m.plate((min(e * .66, e * .80), y0 - .03, .72), (max(e * .66, e * .80), y0 + .01, 1.0), 'red', -1)
    if m.near:
        for e in (1, -1): m.both([(.86, e * 5.29, .40), (1.20, e * 5.02, .40), (1.20, e * 5.02, .54), (.86, e * 5.29, .54)][::-e], 'chrome', smooth=False); m.both([(.86, e * 5.29, .54), (1.20, e * 5.02, .54), (1.14, e * 4.96, .54), (.86, e * 5.19, .54)][::-e], 'chrome', smooth=False)
        m.boxes((.90, 5.12, .84), (1.0, 5.20, .94), 'amber', skip='+U'); m.box((-.30, y0 - .02, .62), (.30, y0 - .005, .76), 'cream')
        for y in (-3.6, -1.2, 1.2, 3.4): m.box((-.34, y - .30, 2.78), (.34, y + .30, 2.90), 'roof')
        m.boxes((1.20, 4.98, 1.98), (1.42, 5.02, 2.02), 'iron', skip='+U'); m.boxes((1.34, 4.97, 1.66), (1.48, 5.03, 2.04), 'iron', skip='+U'); [m.bar((x, 5.13, 1.44), (x - .30, 5.11, 1.98), .025, 'dark', 3) for x in (.20, .95)]
    return m


@model('street-bus-1990', '#3f6b57', '#8c3b33', '#c08a3a')
def bus_1990(lod):
    """Low-entry city bus of about 1990, 11.6 m: flat sides, bonded glazing, three glazed doors, roof units and a lamp-dot destination display."""
    P = (.24, .42, .58); WH = (.80, .80, .77); top = 1.16; y0, y1 = -5.8, 5.8; a, b = y0 + .18, y1 - .18; D = [(4.45, 5.45), (-.75, .55), (-4.35, -3.25)]
    def side(c):
        U = lambda y: (y - a) / (b - a); c.rect(0, 0, 1, .07, (.20, .20, .21)); c.rect(0, .82, 1, 1, WH)
        for y in (-4.6, -2.95, -1.2, .8, 2.2, 4.2): c.line(U(y), .07, U(y), 1, .4, shade(P, .6))
    def rear(c): c.frame(.10, .10, .90, .92, LINE, shade(P, .35)); [c.rect(.20, .20 + i * .09, .80, .24 + i * .09, shade(P, .35)) for i in range(5)]; c.rect(.38, .74, .62, .86, (.86, .82, .68))
    m = Model('street-bus-1990', lod, {'paint': P, 'white': WH, 'hub': (.66, .67, .67), 'roof': (.74, .74, .72), 'plastic': (.21, .215, .22)}, {'paint_side': (256, 28, side, 'paint'), 'paint_rear': (64, 32, rear, 'paint'), 'board': (112, 16, board('5  STATION', (.98, .66, .18), (.05, .05, .05)), 'dark')}, 34)
    r = .48; A = [(3.15, r, .59), (-2.35, r, .59)]
    f, e = m.coach(1.25, y0, y1, (.18, .18), .28, top, [(top, 1.25, y0, y1), (2.36, 1.25, y0 + .02, y1 - .16), (2.70, 1.24, y0 + .03, y1 - .20), (2.80, 1.08, y0 + .16, y1 - .36)], 'paint', A, n=2, cell='paint_side', over=lambda name, band: 'white' if band < 2 else 'roof')
    G = dict(frame='dark', rim=.04); R = [(-5.45, -4.50), (-3.10, -2.05), (-1.95, -.90), (.70, 1.88), (1.94, 3.10), (3.16, 4.30)]; L = [(-5.45, -4.32), (-4.26, -3.12), (-3.06, -1.92), (-1.86, -.72), (-.66, .48), (.54, 1.68), (1.74, 2.88), (2.94, 4.08), (4.20, 5.40)]
    m.panes(f('R', 0), R if m.near else [(-5.45, -4.5), (-3.1, -.9)], a, b, .02, .88, sides='R', **G); m.near or m.panes(f('R', 0), [(.7, 4.3)], a, b, .02, .88, sides='R', **G); m.panes(f('R', 0), L, a, b, .02, .88, sides='L', **G)
    for y, w in D:
        for k in range(2 if m.near else 1):
            step = (w - y) / (2 if m.near else 1); q = [(1.25, y + k * step, .32), (1.25, y + (k + 1) * step, .32), (1.25, y + (k + 1) * step, 2.30), (1.25, y + k * step, 2.30)]; m.face(m.on(q, 0, 0, 1, 1, .012), 'plastic', smooth=False); m.face(m.on(q, .07, .04, .95, .97, .022), 'GLASS', smooth=False)
    m.pane(f('F', 0), .0, .0, 1.0, .96, 'dark', .05); m.pane(f('B', 0), .08, .30, .92, .90, 'dark', .03); m.face(m.on(e('B', 0), .02, .10, .98, .98, .006), 'paint_rear', smooth=False)
    m.face([(.98, y1 - .145, 2.40), (-.98, y1 - .145, 2.40), (-.98, y1 - .175, 2.66), (.98, y1 - .175, 2.66)], 'board', smooth=False)
    m.box((-1.0, -5.5, .20), (1.0, 5.5, .32), 'dark', skip='T'); m.tyres('front', 3.15, r, .27, 2.38, 'hub', 'steel'); m.tyres('rear', -2.35, r, .44, 2.38, 'hub', 'steel')
    m.lens(.62, .98, y1 + .012, .62, .80); m.plate((-1.07, y1 - .02, .26), (1.07, y1 + .05, .50), 'plastic', 1); m.plate((-1.07, y0 - .05, .26), (1.07, y0 + .02, .48), 'plastic', -1)
    for e in (-1, 1): m.plate((min(e * 1.04, e * 1.14), y0 - .025, .62), (max(e * 1.04, e * 1.14), y0 + .02, 1.10), 'red', -1)
    m.box((-.80, -4.9, 2.78), (.80, -3.2, 3.0), 'white', skip='' if m.near else 'F')
    if m.near:
        m.box((-.80, .6, 2.78), (.80, 2.3, 2.95), 'white'); [m.box((-.35, y, 2.78), (.35, y + .7, 2.86), 'roof') for y in (-1.8, 3.6)]
        for e in (-1, 1): m.box((min(e * 1.10, e * 1.34), 5.74, 2.24), (max(e * 1.10, e * 1.34), 5.84, 2.30), 'dark', skip='+U'); m.box((min(e * 1.24, e * 1.44), 5.76, 1.78), (max(e * 1.24, e * 1.44), 5.86, 2.26), 'dark', skip='+U')
        m.boxes((1.0, y1 - .10, .62), (1.12, y1 + .012, .80), 'amber', skip='+UB'); m.bar((.65, y1 + .03, 1.18), (-.10, y1 - .02, 1.55), .03, 'dark', 3); m.bar((-.25, y1 + .03, 1.18), (-1.0, y1 - .02, 1.55), .03, 'dark', 3); m.box((-.28, y1 + .05, .33), (.28, y1 + .062, .43), 'cream')
    return m


@model('street-lorry-1930', '#2f4a5c', '#4a5a38', '#5a5a5a')
def lorry_1930(lod):
    """Bonneted lorry of about 1930 with a wooden stake body; load of barrels and crates."""
    P = (.45, .21, .16); top = 1.44
    def door(c): c.frame(.08, .06, .92, .97, LINE, shade(P, .3)); c.rect(.14, .78, .30, .82, (.80, .81, .80)); c.rect(0, .95, 1, 1, IVORY)
    def louvres(c): [c.line(.14 + i * .10, .28, .14 + i * .10, .72, .5, shade(P, .35)) for i in range(8)]; c.rect(0, .86, 1, .91, IVORY)
    def staves(c): c.rect(0, 0, 1, 1, (.52, .35, .20)); [c.line(i / 8, 0, i / 8, 1, .4, (.30, .19, .11)) for i in range(9)]; [c.rect(0, v, 1, v + .09, (.24, .24, .24)) for v in (.06, .30, .62, .86)]
    def deck(c): c.rect(0, 0, 1, 1, (.50, .39, .27)); [c.line(0, i / 7, 1, i / 7, .5, (.30, .22, .15)) for i in range(8)]
    def slats(c): c.rect(0, 0, 1, 1, (.55, .41, .27)); [c.rect(0, v, 1, v + .12, (.16, .12, .09)) for v in (.24, .64)]; [c.rect(u, 0, u + .03, 1, (.25, .25, .25)) for u in (.01, .33, .65, .96)]
    def crate(c): c.rect(0, 0, 1, 1, (.66, .51, .34)); [c.line(0, i / 4, 1, i / 4, .4, (.40, .29, .18)) for i in (1, 2, 3)]; c.frame(.05, .08, .95, .92, 1.1, (.56, .42, .27))
    m = Model('street-lorry-1930', lod, {'paint': P, 'black': (.105, .105, .115), 'hub': (.72, .62, .42), 'roof': (.24, .22, .20), 'plank': (.55, .41, .27)}, {'paint_door': (40, 32, door, 'paint'), 'paint_bonnet': (48, 24, louvres, 'paint'), 'grille': (24, 32, grille_1930, 'dark'), 'staves': (40, 24, staves, 'wood'), 'deck': (64, 32, deck, 'wood'), 'crate': (32, 24, crate, 'wood'), 'slats': (48, 24, slats, 'wood')}, 34)
    y0, y1 = .20, 1.30; hw = .84; C = [(hw, .74), (hw, top)]
    m.both([(hw, y0, .74), (hw, y1, .74), (hw, y1, top), (hw, y0, top)], 'paint_door', smooth=False); m.face([(-hw, y0, .74), (hw, y0, .74), (hw, y0, top), (-hw, y0, top)], 'paint'); m.face([(hw, y1, .74), (-hw, y1, .74), (-hw, y1, top), (hw, y1, top)], 'paint')
    f = cabin(m, (hw, y0, y1), (.80, y0 + .02, y1 - .10), None, (top, 2.08), chamfer=(.05, .05), crown=.10, roofing='roof'); m.pane(f('F', 0), .05, .08, .95, .84, 'black', .03); m.pane(f('B', 0), .30, .2, .70, .76, 'black', .03); m.pane(f('R', 0), .10, .06, .88, .84, 'black', .025, True)
    if m.near: m.box((-.88, y0 - .04, 2.06), (.88, y1 + .10, 2.10), 'roof', skip='+U')
    q = [[(w, y, .70), (w, y, z - .22), (w * .62, y, z), (-w * .62, y, z), (-w, y, z - .22), (-w, y, .70)] for y, w, z in ((y1 - .02, .52, 1.42), (2.44, .34, 1.30))]
    m.both([q[0][0], q[1][0], q[1][1], q[0][1]], 'paint_bonnet', smooth=False); m.both([q[0][1], q[1][1], q[1][2], q[0][2]], 'paint'); m.face([q[0][3], q[0][2], q[1][2], q[1][3]], 'paint')
    r = .43; front_1930(m, 2.46, .33, (.62, 1.33), (.52, 1.06, .125)); m.wing(2.02, r, .53, .42, .92, 5, 150, 'black'); m.near and m.boxes((.62, .30, .48), (.90, 1.52, .54), 'black', skip='+UL'); m.box((-.36, -2.85, .56), (.36, 2.46, .78), 'dark', skip='T')
    m.tyres('front', 2.02, r, .16, 1.72, 'hub', 'steel'); m.tyres('rear', -1.62, r, .34, 1.86, 'hub', 'steel'); m.box((-.86, 2.70, .50), (.86, 2.75, .61), 'steel', skip='+U' if m.near else 'RLB')
    X, a, b, z = 1.02, -3.0, .08, 1.02; m.box((-X, a, z - .12), (X, b, z), 'plank', top='deck', skip='+U' if m.near else '')
    if m.near:                                                         # stakes with three rails, open between them
        for x in (-X + .03, X - .03):
            [m.box((x - .035, y - .035, z), (x + .035, y + .035, z + .74), 'iron') for y in (a + .05, (a + b) / 2, b - .05)]; o = math.copysign(.055, x); [m.box((min(x, x - o) - .005, a, z + h), (max(x, x - o) + .005, b, z + h + .13), 'plank', skip='+U') for h in (.10, .33, .56)]
        for y in (a + .04, b - .04): [m.box((-X + .05, y - .02, z + h), (X - .05, y + .02, z + h + .13), 'plank', skip='+U') for h in ((.10, .33, .56) if y < -1 else (.56,))]
    else:
        h, k = .10, .60; m.both([(X, a, z + h), (X, b, z + h), (X, b, z + k), (X, a, z + k)], 'slats'); m.both([(X - .04, b, z + h), (X - .04, a, z + h), (X - .04, a, z + k), (X - .04, b, z + k)], 'slats')
    def barrel(x, y, g=.27, h=.82):
        n = 9 if m.near else 5; ring = lambda k, zz: [(x + math.cos(-math.tau * i / n) * k, y + math.sin(-math.tau * i / n) * k, zz) for i in range(n)]
        rows = [ring(g * .86, z), ring(g, z + h * .5), ring(g * .86, z + h)] if m.near else [ring(g, z), ring(g, z + h)]
        for j, (p, w) in enumerate(zip(rows, rows[1:])):
            for i in range(n): k = (i + 1) % n; v = (j / (len(rows) - 1), (j + 1) / (len(rows) - 1)); m.face([p[k], p[i], w[i], w[k]], 'staves', [(.0, v[0]), (.25, v[0]), (.25, v[1]), (.0, v[1])])
        m.face(rows[-1][::-1], 'plank', smooth=False)
    for x, y in (((-.62, -2.62), (0, -2.60), (.62, -2.64), (-.62, -1.98), (.02, -1.96), (.63, -2.0)) if m.near else ((-.45, -2.5), (.45, -2.5), (0, -1.9))): barrel(x, y, .29 if m.near else .34)
    def crated(lo, hi): m.box(lo, hi, 'crate')
    if m.near: crated((-.86, -1.50, z), (-.10, -.75, z + .60)); crated((.02, -1.46, z), (.84, -.80, z + .50)); crated((-.80, -.66, z), (.10, -.10, z + .74)); crated((.20, -.70, z), (.86, -.08, z + .54)); crated((.10, -1.36, z + .50), (.66, -.90, z + .88))
    else: m.box((-.86, -1.5, z), (.86, -.1, z + .62), 'crate', skip='F')
    if m.near: m.boxes((.32, 2.44, .52), (.38, 2.72, .60), 'iron'); m.boxes((.70, a - .03, .84), (.78, a + .01, .94), 'red', skip='+U'); m.bar((0, 2.50, 1.33), (0, 2.50, 1.41), .08, 'chrome', 6, True)
    return m


@model('street-lorry-1960', '#7a3b2e', '#56683f', '#b08d4a')
def lorry_1960(lod):
    """Forward-control van lorry of about 1960; "HALVEN FRUIT" is an invented wholesaler."""
    P = (.22, .42, .47); top = 1.42; CR = (.84, .79, .65)
    def sign(c): c.rect(0, 0, 1, .16, (.62, .57, .45)); c.text('HALVEN', .16, .48, .84, .82, (.16, .34, .38)); c.text('FRUIT  &  VEGETABLES', .16, .27, .84, .39, (.62, .22, .15)); [c.line(i / 6, .16, i / 6, 1, .35, (.70, .65, .52)) for i in range(1, 6)] if 0 else c.frame(.02, .20, .98, .96, .7, (.16, .34, .38))
    def doors(c): c.rect(0, 0, 1, 1, CR); c.rect(.49, 0, .51, 1, INK); c.frame(.02, .02, .98, .98, .6, (.55, .50, .40)); [c.rect(u, .05, u + .025, .95, (.45, .45, .44)) for u in (.40, .57)]; [c.rect(u, v, u + .09, v + .035, (.35, .35, .35)) for u in (.0, .91) for v in (.15, .5, .82)]
    def side(c): c.frame(.16, .10, .86, 1.0, LINE, shade(P, .3)); c.rect(.20, .74, .34, .79, (.86, .87, .86)); c.rect(0, .92, 1, .96, IVORY)
    def grille(c): c.rect(0, 0, 1, 1, (.80, .81, .80)); [c.rect(.03, .08 + i * .19, .97, .19 + i * .19, INK) for i in range(5)]
    m = Model('street-lorry-1960', lod, {'paint': P, 'box': CR, 'hub': (.74, .72, .62), 'roof': (.78, .74, .62), 'ivory': IVORY}, {'sign': (152, 48, sign, 'box'), 'doors': (48, 48, doors, 'box'), 'paint_side': (48, 32, side, 'paint'), 'grille': (40, 16, grille, 'chrome')}, 38)
    y0, y1 = 1.72, 3.20; r = .43; A = [(2.40, r, .53)]
    f, e = m.coach(1.02, y0, y1, (.16, .16), .52, top, [(top, 1.02, y0, y1), (2.12, .96, y0 + .01, y1 - .16), (2.22, .92, y0 + .05, y1 - .14), (2.28, .78, y0 + .16, y1 - .32)], 'paint', A, n=2, cell='paint_side', over=lambda name, band: 'ivory' if not band else 'roof')
    m.pane(f('F', 0), .02, .08, .487, .92, 'dark', .025) if m.near else m.pane(f('F', 0), .02, .08, .98, .92); m.near and m.pane(f('F', 0), .513, .08, .98, .92, 'dark', .025); m.pane(f('R', 0), .18, .08, .90, .90, 'dark', .025, True)
    X, a, b, z, h = 1.12, -3.20, 1.58, .92, 2.72; m.both([(X, a, z), (X, b, z), (X, b, h), (X, a, h)], 'sign', read=True, smooth=False); m.face([(X, b, z), (-X, b, z), (-X, b, h), (X, b, h)], 'box', smooth=False); m.face([(-X, a, z), (X, a, z), (X, a, h), (-X, a, h)], 'doors', smooth=False)
    m.both([(X, a, h), (X, b, h), (.86, b, h + .10), (.86, a, h + .10)], 'roof'); m.face([(-.86, a, h + .10), (.86, a, h + .10), (.86, b, h + .10), (-.86, b, h + .10)], 'roof'); m.face([(-X, a, h), (X, a, h), (.86, a, h + .10), (-.86, a, h + .10)], 'roof', smooth=False); m.face([(X, b, h), (-X, b, h), (-.86, b, h + .10), (.86, b, h + .10)], 'roof', smooth=False)
    m.box((-X, a, z - .10), (X, b, z), 'iron', skip='T' + ('+U' if m.near else '')); m.box((-.42, a + .1, .52), (.42, y1 - .15, .84), 'dark', skip='T'); m.tyres('front', 2.40, r, .22, 1.92, 'hub', 'steel'); m.tyres('rear', -1.75, r, .40, 2.02, 'hub', 'steel')
    m.lamp(.74, y1 + .015, .88, .115, 'chrome', .05); m.face([(.46, y1 + .012, .72), (-.46, y1 + .012, .72), (-.46, y1 + .012, 1.10), (.46, y1 + .012, 1.10)], 'grille', smooth=False); m.plate((-.98, y1 - .01, .50), (.98, y1 + .08, .64), 'steel', 1); m.plate((-1.0, a - .04, .56), (1.0, a + .02, .68), 'steel', -1)
    for e in (-1, 1): m.plate((min(e * .80, e * .96), a - .06, .70), (max(e * .80, e * .96), a, .80), 'red', -1)
    if m.near:
        for x in (-X, X): [m.box((x - .02, y - .03, z), (x + .02, y + .03, h), 'roof') for y in (a + .03, b - .03)]
        m.boxes((.45, -.5, .50), (1.0, .5, .82), 'iron', skip='+U'); m.wing(-1.75, r, .55, .60, 1.04, 20, 160, 'iron', n=5); m.boxes((.86, y1 - .10, .82), (.95, y1 + .02, .92), 'amber', skip='+U'); m.box((-.24, y1 + .08, .51), (.24, y1 + .092, .62), 'cream')
        m.boxes((.98, 3.02, 1.84), (1.16, 3.05, 1.87), 'iron', skip='+U'); m.boxes((1.10, 3.00, 1.58), (1.24, 3.05, 1.88), 'iron', skip='+U'); [m.bar((x, y1 + .035, 1.46), (x - .24, y1 - .04, 1.80), .025, 'dark', 3) for x in (.30, .85)]; m.boxes((.62, y0 + .1, .40), (.98, y0 + .20, .52), 'iron')
    return m


@model('street-lorry-1990', '#8c3b33', '#3f6b57', '#c9a13f')
def lorry_1990(lod):
    """Box lorry of about 1990 with a sleeper-less cab, roof deflector and tail lift; "TRANSVIK" is an invented haulier."""
    P = (.25, .37, .55); WH = (.83, .83, .80); top = 1.66; NAVY = (.17, .26, .40)
    def sign(c): c.rect(0, 0, 1, 1, WH); c.text('TRANSVIK', .10, .40, .74, .70, NAVY); c.rect(.10, .28, .90, .33, (.80, .45, .16)); c.rect(.78, .40, .90, .70, (.80, .45, .16)); c.rect(0, 0, 1, .03, (.55, .56, .56))
    def doors(c): c.rect(0, 0, 1, 1, WH); c.rect(.492, 0, .508, 1, INK); c.frame(.02, .02, .98, .98, .6, (.55, .56, .56)); [c.rect(u, .03, u + .022, .97, (.50, .51, .51)) for u in (.24, .42, .56, .74)]
    def side(c): c.frame(.24, .08, .90, 1.0, LINE, shade(P, .3)); c.rect(.28, .76, .40, .80, INK); c.rect(0, 0, 1, .08, (.21, .215, .22))
    def grille(c): c.rect(0, 0, 1, 1, INK); [c.rect(.02, .08 + i * .24, .98, .14 + i * .24, (.42, .43, .43)) for i in range(4)]
    m = Model('street-lorry-1990', lod, {'paint': P, 'box': WH, 'hub': (.66, .67, .67), 'plastic': (.21, .215, .22), 'alloy': (.66, .67, .67)}, {'sign': (160, 48, sign, 'box'), 'doors': (48, 48, doors, 'box'), 'paint_side': (48, 32, side, 'paint'), 'grille': (56, 16, grille, 'dark')}, 34)
    y0, y1 = 2.10, 3.80; r = .47; A = [(2.98, r, .58)]
    f, e = m.coach(1.16, y0, y1, (.16, .16), .44, top, [(top, 1.16, y0, y1), (2.46, 1.10, y0 + .01, y1 - .30), (2.62, 1.05, y0 + .03, y1 - .42)], 'paint', A, n=2, cell='paint_side', over='paint', lid='paint')
    m.pane(f('F', 0), .01, .05, .99, .94, 'dark', .04); m.pane(f('R', 0), .24, .06, .88, .90, 'dark', .03, True)
    X, a, b, z, h = 1.22, -3.78, 1.96, 1.02, 3.20; m.both([(X, a, z), (X, b, z), (X, b, h), (X, a, h)], 'sign', read=True, smooth=False); m.face([(X, b, z), (-X, b, z), (-X, b, h), (X, b, h)], 'box', smooth=False); m.face([(-X, a, z), (X, a, z), (X, a, h), (-X, a, h)], 'doors', smooth=False); m.face([(-X, a, h), (X, a, h), (X, b, h), (-X, b, h)], 'box', smooth=False)
    D = [(.96, y1 - .62, 2.62), (.90, y0 + .10, 3.12)]; m.face([(.96, D[0][1], 2.61), (-.96, D[0][1], 2.61), (-.90, D[1][1], 3.12), (.90, D[1][1], 3.12)], 'paint', smooth=False); m.both([(.96, D[1][1], 2.61), (.96, D[0][1], 2.61), (.90, D[1][1], 3.12)], 'paint', smooth=False)
    if m.near: m.face([(-.96, D[1][1], 2.61), (.96, D[1][1], 2.61), (.90, D[1][1], 3.12), (-.90, D[1][1], 3.12)], 'plastic', smooth=False)
    m.box((-X, a, z - .10), (X, b, z), 'iron', skip='T' + ('+U' if m.near else '')); m.box((-.45, a + .1, .52), (.45, y1 - .15, .94), 'dark', skip='T'); m.tyres('front', 2.98, r, .27, 2.20, 'hub', 'steel'); m.tyres('rear', -2.05, r, .48, 2.24, 'hub', 'steel')
    m.lens(.64, 1.0, y1 + .10, .60, .76); m.plate((-1.12, y1 - .04, .42), (1.12, y1 + .095, .84), 'plastic', 1); m.face([(.86, y1 + .008, .98), (-.86, y1 + .008, .98), (-.86, y1 + .008, 1.40), (.86, y1 + .008, 1.40)], 'grille', smooth=False)
    m.plate((-1.18, a - .10, .50), (1.18, a, .62), 'plastic', -1)
    for e in (-1, 1): m.plate((min(e * .82, e * 1.12), a - .12, .66), (max(e * .82, e * 1.12), a - .02, .80), 'red', -1)
    if m.near:
        for x in (-X, X): [m.box((x - .02, y - .03, z), (x + .02, y + .03, h), 'alloy') for y in (a + .03, b - .03)]; m.box((x - .025, a, h - .05), (x + .025, b, h + .015), 'alloy', skip='+U'); m.box((x - .025, a, z - .02), (x + .025, b, z + .04), 'alloy', skip='+U')
        for v in (.52, .74): m.boxes((1.12, -1.30, v), (1.16, 1.0, v + .10), 'alloy', skip='+U')
        m.boxes((.62, 1.15, .46), (1.12, 1.85, .90), 'plastic', skip='+U'); m.wing(-2.05, r, .57, .62, 1.14, 25, 155, 'plastic', n=5); m.box((-1.12, a - .06, 1.0), (1.12, a - .015, 1.75), 'alloy', skip='+U'); m.boxes((1.02, y1 - .06, .60), (1.12, y1 + .10, .76), 'amber', skip='+UB'); m.box((-.26, y1 + .095, .48), (.26, y1 + .107, .59), 'cream')
        for e in (-1, 1): m.box((min(e * 1.10, e * 1.40), 3.52, 2.34), (max(e * 1.10, e * 1.40), 3.56, 2.38), 'dark', skip='+U'); m.box((min(e * 1.26, e * 1.42), 3.48, 1.82), (max(e * 1.26, e * 1.42), 3.60, 2.36), 'dark', skip='+U')
        [m.bar((x, y1 + .01, 1.70), (x - .55, y1 - .10, 1.98), .03, 'dark', 3) for x in (.75, -.10)]; m.boxes((.70, y1 + .0, .44), (.95, y1 + .02, .50), 'iron')
    return m


if __name__ == '__main__':
    ids = sys.argv[sys.argv.index('--') + 1:]; ids = list(MODELS) if ids == ['all'] else ids
    for name in ids:
        try: near, far = (MODELS[name](lod).write(COLOURS[name]) for lod in (0, 1)); register(name, near, far)
        except Exception: print('Error in', name); traceback.print_exc()
