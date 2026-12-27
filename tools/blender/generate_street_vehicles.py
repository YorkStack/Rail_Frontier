"""Street traffic of 1900, 1930, 1960 and 1990, drawn with street_kit.py. See docs/art/STREET_VEHICLES.md.

blender --background --factory-startup --python tools/blender/generate_street_vehicles.py -- <id>... | all
Writes both levels to assets/runtime/models/street/ and the entry into the Norway manifest. Then run
npx tsx tools/share-generated-assets.ts.
"""
import sys, math, traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent)); from street_kit import Model, outline, rect, register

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
            step = (w - y) / (2 if m.near else 1); q = [(1.25, y + k * step, .42), (1.25, y + (k + 1) * step, .42), (1.25, y + (k + 1) * step, 2.12), (1.25, y + k * step, 2.12)]; m.face(m.on(q, 0, 0, 1, 1, .012), 'chrome' if m.near else 'dark', smooth=False); m.face(m.on(q, .09, .06, .93, .96, .022), 'GLASS', smooth=False)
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
    else: m.box((-.86, -1.5, z), (.86, -.1, z + .62), 'crate')
    if m.near: m.boxes((.32, 2.44, .52), (.38, 2.72, .60), 'iron'); m.boxes((.70, a - .03, .84), (.78, a + .01, .94), 'red', skip='+U'); m.bar((0, 2.50, 1.33), (0, 2.50, 1.41), .08, 'chrome', 6, True)
    return m


@model('street-lorry-1960', '#7a3b2e', '#56683f', '#b08d4a')
def lorry_1960(lod):
    """Forward-control van lorry of about 1960; "HALVEN FRUIT" is an invented wholesaler."""
    P = (.22, .42, .47); top = 1.42; CR = (.84, .79, .65)
    def sign(c): c.rect(0, 0, 1, .16, (.62, .57, .45)); c.text('HALVEN', .16, .48, .84, .82, (.16, .34, .38)); c.text('FRUIT  &  VEGETABLES', .16, .27, .84, .39, (.62, .22, .15)); c.frame(.02, .20, .98, .96, .7, (.16, .34, .38))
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


def spokes(rim, back=(.23, .22, .19), n=8):
    """Far view of a wooden wheel."""
    def draw(c):
        c.rect(0, 0, 1, 1, back); [c.line(.5, .5, .5 + .44 * math.cos(math.tau * (i + .5) / n), .5 + .44 * math.sin(math.tau * (i + .5) / n), 1.1, rim) for i in range(n)]; c.disc(.5, .5, .47, rim, .36); c.disc(.5, .5, .56, (.12, .12, .12), .46); c.disc(.5, .5, .12, rim)
    return draw


@model('street-carriage-1900', '#20303c', '#2c3a2c', '#3a3026')
def carriage_1900(lod):
    """Closed one-horse carriage with a coachman on the box, carriage lamps and leaf springs."""
    P = (.33, .11, .12); c = -1.45; WH = (.62, .47, .22)
    def side(k): k.rect(0, .92, 1, 1, WH); k.line(.32, .10, .32, 1, LINE, INK); k.line(.80, .10, .80, 1, LINE, INK); k.line(.32, .10, .80, .10, LINE, INK); k.rect(.72, .70, .78, .76, (.82, .70, .40)); k.disc(.56, .50, .13, WH, .10)
    m = Model('street-carriage-1900', lod, {'paint': P, 'spoke': WH, 'black': (.10, .10, .11), 'cushion': (.30, .19, .13), 'brass': (.74, .60, .32)}, {'paint_side': (64, 32, side, 'paint'), 'spokes': (32, 32, spokes(WH), 'dark')}, 44)
    S = [(c - .86, [(.50, 1.02), (.55, 1.22), (.57, 1.46)]), (c - .62, [(.50, .80), (.57, 1.10), (.60, 1.46)]), (c + .10, [(.50, .74), (.57, 1.06), (.60, 1.46)]), (c + .36, [(.48, .90), (.55, 1.16), (.58, 1.46)])]
    m.lofted(S if m.near else [S[0], S[2], S[3]], 'paint_side', (), .7, project=('paint_side', c - .86, .74, c + .36, 1.46), caps=('paint', 'paint'), top=None)
    f = m.shell([(1.46, rect(.60, c - .86, c + .36)), (2.08, rect(.64, c - .92, c + .38)), (2.085, rect(.70, c - .98, c + .46)), (2.13, rect(.70, c - .98, c + .46)), (2.22, rect(.50, c - .78, c + .24))][:: 1 if m.near else 2], lambda name, band: 'black', lid='black')
    m.pane(f('R', 0), .335, .06, .785, .84, 'brass', .02, True); m.pane(f('F', 0), .12, .10, .88, .84, 'brass', .02); m.near and m.pane(f('B', 0), .30, .30, .70, .75, 'brass', .02)
    m.spoked('front', c + .72, .46, 1.46, face='spokes', n=10); m.spoked('rear', c - .72, .58, 1.50, face='spokes', n=10)
    m.box((-.30, c + .34, .86), (.30, c + .74, 1.24), 'black', skip='' if m.near else 'BT'); m.box((-.42, c + .36, 1.24), (.42, c + .70, 1.34), 'cushion', skip='+U' if m.near else 'B')
    m.face([(-.40, c + .74, .80), (.40, c + .74, .80), (.40, c + 1.16, 1.02), (-.40, c + 1.16, 1.02)], 'black', smooth=False); m.face([(.40, c + 1.16, 1.02), (-.40, c + 1.16, 1.02), (-.40, c + 1.24, 1.30), (.40, c + 1.24, 1.30)], 'black', smooth=False); m.face([(-.40, c + 1.145, 1.02), (.40, c + 1.145, 1.02), (.40, c + 1.225, 1.30), (-.40, c + 1.225, 1.30)], 'black', smooth=False)
    if m.near:
        m.face([(.40, c + .74, .785), (-.40, c + .74, .785), (-.40, c + 1.16, 1.005), (.40, c + 1.16, 1.005)], 'black', smooth=False)
        for y, r in ((c + .72, .46), (c - .72, .58)): m.bar((-.50, y - .30, r + .20), (-.50, y + .30, r + .20), .05, 'iron', 3, high=.07); m.bar((.50, y - .30, r + .20), (.50, y + .30, r + .20), .05, 'iron', 3, high=.07)
        m.box((.50, c - .1, .56), (.66, c + .22, .60), 'iron', skip='L')
    m.near and m.bar((0, c - .72, .64), (0, c + .72, .64), .08, 'iron', 4)
    m.person(0, c + .50, 1.34, coat='coat', top=True, reach=(.42, .20)); m.horse(0, 1.45, n=7); m.shafts(0, 1.45, c + .80, .72, reins=(c + 1.0, 1.60))
    for s in (-1, 1):                                                  # carriage lamps beside the box
        x = s * .69
        if m.near: m.box((x - .055, c + .40, 1.48), (x + .055, c + .51, 1.72), 'brass', skip='+U'); m.box((x - .035, c + .43, 1.72), (x + .035, c + .48, 1.78), 'brass')
        m.face([(x + .045, c + .516, 1.51), (x - .045, c + .516, 1.51), (x - .045, c + .516, 1.69), (x + .045, c + .516, 1.69)], 'LAMP', smooth=False); m.empty('headlamp_' + ('r' if s > 0 else 'l'), (x, c + .52, 1.60))
    return m


def sack(m, x, y, z, w, l, h, tex='sack'):
    """Filled sack lying along Y with tied ends."""
    if not m.near: m.box((x - w / 2, y - l / 2, z), (x + w / 2, y + l / 2, z + h), tex); return
    n = 5; R = [m.ring((x, y + b * l / 2, z + h / 2), (0, 1, 0), w / 2 * k, h / 2 * k, n, math.pi / 6) for b, k in ((-1, .45), (-.72, .96), (.72, .96), (1, .45))]; m.rings(R, tex, (True, True))


@model('street-cart-1900', '#3d5a4a', '#7a3b2e')
def cart_1900(lod):
    """Four-wheeled goods cart with one horse and a carter; load of sacks and two barrels."""
    P = (.24, .36, .45); c = -1.40; WH = (.56, .22, .15); CO = (.62, .47, .30)
    def boards(k): [k.line(0, v, 1, v, .5, shade(P, .45)) for v in (.02, .34, .67)]; [k.rect(u, 0, u + .02, 1, (.25, .25, .25)) for u in (.04, .48, .93)]
    def deck(k): k.rect(0, 0, 1, 1, (.50, .39, .27)); [k.line(0, i / 6, 1, i / 6, .5, (.30, .22, .15)) for i in range(7)]
    def staves(k): k.rect(0, 0, 1, 1, (.52, .35, .20)); [k.line(i / 8, 0, i / 8, 1, .4, (.30, .19, .11)) for i in range(9)]; [k.rect(0, v, 1, v + .09, (.24, .24, .24)) for v in (.06, .30, .62, .86)]
    m = Model('street-cart-1900', lod, {'paint': P, 'spoke': WH, 'sack': (.66, .58, .43), 'sackdark': (.56, .48, .35), 'plank': CO, 'coat': (.33, .28, .22), 'hat': (.24, .20, .16), 'horse': (.35, .27, .20), 'waist': (.45, .20, .15)}, {'paint_boards': (64, 16, boards, 'paint'), 'deck': (48, 24, deck, 'wood'), 'staves': (32, 24, staves, 'wood'), 'spokes': (32, 32, spokes(WH), 'dark')}, 44)
    a, b, X, z = c - 1.20, c + 1.05, .74, .86; m.box((-X, a, z), (X, b, z + .07), 'plank', top='deck')
    y0, y1, x = a, b, X; m.both([(x, y0, z + .07), (x, y1, z + .07), (x + .08, y1, z + .40), (x + .08, y0, z + .40)], 'paint_boards', smooth=False); m.both([(x - .03, y1, z + .07), (x - .03, y0, z + .07), (x + .05, y0, z + .40), (x + .05, y1, z + .40)], 'plank', smooth=False)
    m.box((-X - .04, a - .03, z + .02), (X + .04, a + .01, z + .38), 'paint_boards', top='paint', skip='' if m.near else 'RLF'); m.box((-X - .04, b - .01, z + .02), (X + .04, b + .03, z + .50), 'paint_boards', top='paint', skip='' if m.near else 'RL')
    m.spoked('front', c + .66, .42, 1.44, face='spokes', n=10, spokes=6); m.spoked('rear', c - .72, .52, 1.48, face='spokes', n=10, spokes=6)
    if m.near: [m.box((-.50, y - .05, r + .03), (.50, y + .05, z), 'wood', skip='TRL') for y, r in ((c + .66, .42), (c - .72, .52))]
    L = [(-.36, -.62, 0), (.36, -.66, 0), (-.36, .06, 0), (.0, -.64, .26)] if m.near else [(-.02, -.62, 0), (.0, -.64, .26)]
    for i, (x, y, h) in enumerate(L): sack(m, x, c + y - .08, z + .07 + h, .64 if m.near or h else 1.3, .92 if h == 0 else .84, .28, 'sack' if i % 2 else 'sackdark')
    for x, y in ((.36, .14),):
        n = 8 if m.near else 5; ring = lambda k, zz: [(x + math.cos(-math.tau * i / n) * k, c + y + math.sin(-math.tau * i / n) * k, zz) for i in range(n)]; h = .72; rows = [ring(.24, z + .07), ring(.28, z + .07 + h / 2), ring(.24, z + .07 + h)] if m.near else [ring(.28, z + .07), ring(.28, z + .07 + h)]
        for j, (p, w) in enumerate(zip(rows, rows[1:])):
            for i in range(n): k = (i + 1) % n; m.face([p[k], p[i], w[i], w[k]], 'staves', [(0, j / 2), (.25, j / 2), (.25, j / 2 + .5), (0, j / 2 + .5)])
        m.face(rows[-1][::-1], 'plank', smooth=False)
    m.box((-.62, c + .72, z + .50), (.62, c + 1.06, z + .57), 'plank', skip='+U' if m.near else 'B'); m.person(-.18, c + .88, z + .57, reach=(.40, .20)); m.horse(0, 1.50, n=6); m.shafts(0, 1.50, b, .82, reins=(c + 1.36, 1.68))
    return m


@model('street-handcart-1900', '#7a3b2e', '#4a5a66')
def handcart_1900(lod):
    """Two-wheeled handcart pushed by a porter; his legs swing, the cart carries parcels and a basket."""
    P = (.30, .42, .33); WH = (.62, .47, .30)
    def crate(k): k.rect(0, 0, 1, 1, (.66, .51, .34)); [k.line(0, i / 4, 1, i / 4, .4, (.40, .29, .18)) for i in (1, 2, 3)]; k.frame(.05, .08, .95, .92, 1.1, (.56, .42, .27))
    def weave(k): k.rect(0, 0, 1, 1, (.62, .46, .26)); [k.line(0, i / 6, 1, i / 6, .5, (.42, .29, .16)) for i in range(7)]; [k.line(i / 8, 0, i / 8, 1, .3, (.48, .34, .19)) for i in range(9)]
    m = Model('street-handcart-1900', lod, {'paint': P, 'spoke': WH, 'coat': (.30, .36, .42), 'hat': (.20, .20, .22), 'parcel': (.68, .55, .38)}, {'crate': (32, 24, crate, 'wood'), 'weave': (32, 16, weave, 'wood'), 'spokes': (32, 32, spokes(WH), 'dark')}, 44)
    y0, y1, z = -.40, 1.10, .62; m.box((-.42, y0, z), (.42, y1, z + .06), 'woodlight', skip='+U' if m.near else ''); m.spoked('axle', .40, .46, 1.08, face='spokes', n=12, axle=True)
    m.boxes((.38, y0, z + .06), (.43, y1, z + .28), 'paint'); m.box((-.42, y1 - .04, z + .06), (.42, y1, z + .28), 'paint')
    m.box((-.34, .52, z + .06), (.30, 1.02, z + .50), 'crate'); m.box((-.32, -.22, z + .06), (.32, .42, z + .36), 'weave', top='parcel')
    if m.near: m.box((-.20, .58, z + .50), (.22, .94, z + .72), 'parcel'); m.box((-.26, -.10, z + .36), (.10, .28, z + .54), 'trunk'); [m.box((e * .30 - .03, -.30, 0), (e * .30 + .03, -.24, z), 'wood') for e in (-1, 1)]
    for e in (-1, 1): m.bar((e * .36, y0 + .1, z + .03), (e * .17, -1.0, 1.02), .05, 'woodlight', 4 if m.near else 3, m.near)
    m.person(0, -1.36, 0, pose='stand', reach=(.32, .15), walk='leg'); return m


RAIL = (.42, .41, .40)
def platform(m, y0, y1, hw, z, roof, dash, sign, driver=False, step=True):
    """Open end platform of an early tram between the saloon end y0 and the dash y1; sign +1 at the front."""
    n = 4 if m.near else 2; arc = [(hw * math.cos(t) , y1 - sign * .30 + sign * .30 * math.sin(t)) for t in (math.pi * i / n for i in range(n + 1))]; arc = [(hw, y0 + sign * .55), *arc, (-hw, y0 + sign * .55)]
    if sign < 0: arc = arc[::-1]
    o = arc if sign > 0 else arc
    for (a, b), (c, d) in zip(o, o[1:]):
        m.face([(a, b, z - .12), (c, d, z - .12), (c, d, dash), (a, b, dash)], 'paint'); k = .03; m.face([(c * .96, d - sign * k, z), (a * .96, b - sign * k, z), (a * .96, b - sign * k, dash), (c * .96, d - sign * k, dash)], 'dark')
        if m.near: m.face([(a, b, dash), (c, d, dash), (c * .94, d - sign * .05, dash + .02), (a * .94, b - sign * .05, dash + .02)], 'brass', smooth=False)
    lo, hi = sorted((y0, y1 - sign * .28)); m.box((-hw + .04, lo, z - .10), (hw - .04, hi, z), 'plank', skip='FBRL')
    for s in (-1, 1):
        m.bar((s * (hw - .05), y1 - sign * .36, dash), (s * (hw - .05), y1 - sign * .36, roof), .05, 'brass' if m.near else 'iron', 4 if m.near else 3)
        if m.near: m.bar((s * hw, y0 + sign * .12, z + .1), (s * hw, y0 + sign * .12, roof - .3), .035, 'brass', 3)
        if step: lo, hi = sorted((y0 + sign * .06, y0 + sign * .52)); m.box((min(s * (hw - .2), s * (hw + .06)), lo, .36), (max(s * (hw - .2), s * (hw + .06)), hi, .42), 'plank', skip='+U' if m.near else 'LB' if s > 0 else 'RB')
    if driver: m.person(0 if sign > 0 else .3, y1 - sign * .72, z, pose='stand', hat='cap', reach=(.34, .22), turn=0)


@model('tram-horse-1900', '#7a2f2a', '#3a5846')
def tram_horse_1900(lod):
    """One-horse tram: small saloon with six windows a side, two open platforms, driver at the reins and conductor at the back."""
    P = (.20, .33, .43); c = -1.75; hw = .98; L = 1.55; z = .66; top = 1.42; ROOF = 2.62
    def side(k): k.rect(0, .90, 1, 1, IVORY); k.rect(0, .12, 1, .15, (.80, .66, .36)); k.rect(0, .72, 1, .75, (.80, .66, .36)); k.text('CITY  LINE', .14, .28, .86, .60, (.86, .74, .44))
    m = Model('tram-horse-1900', lod, {'paint': P, 'ivory': IVORY, 'plank': (.50, .38, .26), 'brass': (.74, .60, .32), 'roof': (.66, .64, .58), 'cap': (.13, .15, .22), 'coat': (.16, .19, .28), 'hub': (.45, .20, .15)}, {'paint_side': (160, 32, side, 'paint'), 'wheel': (32, 32, spokes((.42, .20, .15), n=6), 'dark')}, 40)
    m.both([(hw, c - L, z), (hw, c + L, z), (hw, c + L, top), (hw, c - L, top)], 'paint_side', read=True, smooth=False)
    for y, s in ((c - L, -1), (c + L, 1)): q = [(-hw, y, z), (hw, y, z), (hw, y, 2.36), (-hw, y, 2.36)]; q = q if s < 0 else [q[1], q[0], q[3], q[2]]; m.face(q, 'ivory', smooth=False); m.face(m.on(q, .36, .03, .64, .90), 'dark', smooth=False); m.face(m.on(q, .39, .40, .61, .86, .02), 'GLASS', smooth=False); [m.pane(q, u, .50, u + .22, .86, 'dark', .02) for u in (.09, .69)]
    u = [(hw, c - L, top), (hw, c + L, top), (hw, c + L, 2.36), (hw, c - L, 2.36)]; m.both(u, 'ivory', smooth=False); m.panes(u, [(c - L + .08 + i * .505, c - L + .50 + i * .505) for i in range(6)], c - L, c + L, .08, .80, 'dark', .02)
    E = 2.62; levels = [(2.36, outline(1.06, c - E, c + E, .30, .30, 2 if m.near else 1)), (2.44, outline(1.08, c - E, c + E, .30, .30, 2 if m.near else 1)), (2.56, outline(.78, c - E + .25, c + E - .25, .25, .25, 2 if m.near else 1))]; m.shell(levels, 'roof', lid='roof')
    if m.near: m.face([(x, y, 2.36) for x, y in outline(1.06, c - E, c + E, .30, .30, 2)[0]][::-1], 'ivory', smooth=False)
    m.box((-.46, c - L + .1, 2.52), (.46, c + L - .1, 2.72), 'ivory', top='roof')
    if m.near: m.box((-.54, c - L, 2.72), (.54, c + L, 2.77), 'roof', skip='+U'); [m.both(m.on([(.46, c - L + .1, 2.52), (.46, c + L - .1, 2.52), (.46, c + L - .1, 2.72), (.46, c - L + .1, 2.72)], u0, .22, u0 + .13, .86), 'GLASS', smooth=False) for u0 in (.04, .20, .36, .52, .68, .84)]
    platform(m, c + L, c + 2.55, .90, z, 2.38, 1.55, 1, True); platform(m, c - L, c - 2.55, .90, z, 2.38, 1.55, -1, m.near)
    m.box((-.62, c - 1.5, .40), (.62, c + 1.5, .64), 'dark', skip='T'); r = .38; [m.tyres(n, c + y, r, .12, 1.50, face='wheel', tread='iron', n=12) for n, y in (('front', .85), ('rear', -.85))]
    m.lamp(.0, c + 2.57, 1.18, .10, 'brass', .10, name='headlamp', both=False); m.horse(0, 3.25, n=8 if m.near else 5, coat='horse')
    for s in (-1, 1): m.bar((s * .34, 3.60, 1.10), (s * .30, 1.75, .74), .035, 'leather', 3); m.near and m.bar((s * .12, c + 2.26, 1.72), (s * .09, 4.40, 1.70), .02, 'leather', 3)
    if m.near: m.bar((-.42, 1.75, .74), (.42, 1.75, .74), .07, 'wood', 4 if m.near else 3); m.bar((0, 1.75, .74), (0, c + 2.45, .60), .05, 'iron', 3)
    return m


def bow_truck(m, base, r, hw=.86, axles=None):
    """Two-axle truck under a short tram: side frames, axle boxes, springs."""
    for k, y in axles or (('front', base), ('rear', -base)): m.tyres(k, y, r, .13, 1.56, face='wheel', tread='iron', n=12)
    lo = min(y for _k, y in (axles or ((0, base), (0, -base)))); hi = max(y for _k, y in (axles or ((0, base), (0, -base)))); m.both([(hw, lo - .45, .34), (hw, hi + .45, .34), (hw, hi + .45, .50), (hw, lo - .45, .50)], 'iron', smooth=False)
    if m.near: m.boxes((.70, lo - .45, .34), (hw - .004, hi + .45, .50), 'iron', skip='R'); [m.boxes((hw, y - .13, .28), (hw + .07, y + .13, .54), 'iron', skip='+U') for _k, y in axles or ((0, base), (0, -base))]; m.box((-.60, lo + .5, .22), (.60, hi - .5, .60), 'dark', skip='T')
    else: m.box((-.60, lo - .3, .22), (.60, hi + .3, .60), 'dark', skip='T')


WIRE = 5.50                                                            # height of the overhead wire above the road


@model('tram-electric-1905', '#7a2f2a', '#5f6b3e')
def tram_electric_1905(lod):
    """Two-axle electric tram of about 1905 with open platforms, clerestory roof and trolley pole."""
    P = (.17, .33, .28); hw = 1.05; L = 2.45; z = .78; top = 1.58; Y = 3.95; GOLD = (.80, .66, .36)
    def side(k): k.rect(0, .92, 1, 1, IVORY); k.frame(.01, .12, .99, .82, .4, GOLD); k.text('CITY  LINE', .24, .32, .76, .62, (.86, .74, .44))
    m = Model('tram-electric-1905', lod, {'paint': P, 'ivory': IVORY, 'plank': (.50, .38, .26), 'brass': (.74, .60, .32), 'roof': (.60, .58, .53), 'cap': (.13, .15, .22), 'coat': (.16, .19, .28), 'hub': RAIL}, {'paint_side': (208, 32, side, 'paint'), 'board': (80, 16, board('STATION'), 'dark')}, 40)
    m.both([(hw, -L, z - .14), (hw, L, z - .14), (hw, L, top), (hw, -L, top)], 'paint_side', read=True, smooth=False)
    for y, s in ((-L, -1), (L, 1)): q = [(-hw, y, z), (hw, y, z), (hw, y, 2.62), (-hw, y, 2.62)]; q = q if s < 0 else [q[1], q[0], q[3], q[2]]; m.face(q, 'ivory', smooth=False); m.face(m.on(q, .37, .02, .63, .90), 'dark', smooth=False); m.face(m.on(q, .40, .42, .60, .86, .02), 'GLASS', smooth=False); [m.pane(q, u, .50, u + .22, .86, 'dark', .02) for u in (.10, .68)]
    u = [(hw, -L, top), (hw, L, top), (hw, L, 2.62), (hw, -L, 2.62)]; m.both(u, 'ivory', smooth=False); m.panes(u, [(-L + .10 + i * .805, -L + .77 + i * .805) for i in range(6)], -L, L, .08, .74, 'dark', .025)
    if m.near: [m.both(m.on(u, .02 + i * .1643, .80, .158 + i * .1643, .94), 'GLASS', smooth=False) for i in range(6)]
    n = 3 if m.near else 1; levels = [(2.62, outline(1.12, -Y, Y, .45, .40, n)), (2.70, outline(1.14, -Y, Y, .45, .40, n)), (2.84, outline(.80, -Y + .3, Y - .3, .35, .30, n))]; m.shell(levels, 'roof', lid='roof'); m.near and m.face([(x, y, 2.62) for x, y in levels[0][1][0]][::-1], 'ivory', smooth=False)
    m.box((-.52, -2.6, 2.80), (.52, 2.6, 3.06), 'ivory', top='roof')
    if m.near: m.box((-.60, -2.7, 3.06), (.60, 2.7, 3.11), 'roof', skip='+U'); [m.both(m.on([(.52, -2.6, 2.80), (.52, 2.6, 2.80), (.52, 2.6, 3.06), (.52, -2.6, 3.06)], .02 + i * .123, .22, .115 + i * .123, .86), 'GLASS', smooth=False) for i in range(8)]
    platform(m, L, 3.90, 1.0, z, 2.64, 1.72, 1, True); platform(m, -L, -3.90, 1.0, z, 2.64, 1.72, -1, False); bow_truck(m, .95, .41)
    m.lamp(0, 3.92, 1.30, .13, 'brass', .10, both=False)
    for s in (1, -1):
        q = [(.55, s * 3.72, 2.83), (-.55, s * 3.72, 2.83), (-.55, s * 3.72, 3.05), (.55, s * 3.72, 3.05)]; m.face(q if s > 0 else [q[1], q[0], q[3], q[2]], 'board', smooth=False)
        if m.near: m.box((-.58, min(s * 3.71, s * 3.62), 2.70), (.58, max(s * 3.71, s * 3.62), 3.08), 'dark', skip='+U'); m.box((-.80, min(s * 3.86, s * 4.06), .48), (.80, max(s * 3.86, s * 4.06), .60), 'iron', skip='+U'); m.bar((.25, s * 3.62, z), (.25, s * 3.62, 1.78), .20, 'iron', 6, True, 'brass'); m.bar((.25, s * 3.62, 1.80), (.05, s * 3.66, 1.84), .035, 'brass', 4, True)
    tip = (0, -3.55, WIRE - .04); m.box((-.16, -.9, 3.08), (.16, -.1, 3.26), 'iron'); m.bar((0, -.5, 3.24), tip, .055, 'iron', 4 if m.near else 3, taper=.6); m.bar((tip[0] - .025, *tip[1:]), (tip[0] + .025, *tip[1:]), .10, 'brass', 6 if m.near else 3, True); m.empty('wire_contact', (0, -3.55, WIRE))
    if m.near: m.bar((0, -.5, 3.26), (0, -1.15, 3.42), .10, 'steel', 5); m.bar(tip, (.10, -3.90, 1.80), .012, 'wood', 3)
    return m


@model('tram-1930', '#2f4f63', '#66703f')
def tram_1930(lod):
    """Enclosed two-axle tram of about 1930 with rounded vestibules and a bow collector."""
    P = (.52, .20, .16); hw = 1.08; Y = 4.75; z0 = .52; top = 1.52; a, b = -Y + .55, Y - .55
    def side(k):
        k.rect(0, .93, 1, 1, IVORY); k.rect(0, .70, 1, .725, IVORY); k.rect(0, .15, 1, .175, IVORY); k.rect(0, 0, 1, .05, shade(P, .5)); k.disc(.5, .44, .19, IVORY, .15); k.disc(.5, .44, .09, IVORY)
    m = Model('tram-1930', lod, {'paint': P, 'ivory': IVORY, 'plank': (.50, .38, .26), 'brass': (.74, .60, .32), 'roof': (.55, .54, .50), 'hub': RAIL}, {'paint_side': (240, 32, side, 'paint'), 'board': (80, 16, board('7  STATION'), 'dark')}, 40)
    f, e = m.coach(hw, -Y, Y, (.45, .55), z0, top, [(top, hw, -Y, Y), (2.52, hw - .03, -Y + .04, Y - .04), (2.74, hw - .06, -Y + .08, Y - .08), (2.92, .84, -Y + .38, Y - .38), (3.0, .50, -Y + .9, Y - .9)], 'paint', (), n=3, cell='paint_side', over=lambda name, band: 'ivory' if band < 2 else 'roof')
    m.panes(f('R', 0), [(-2.80 + i * .945, -1.97 + i * .945) for i in range(6)], a, b, .06, .90, 'dark', .025)
    for y in (-3.52, 3.52):                                            # sliding doors on both sides
        q = [(hw, y - .42, .66), (hw, y + .42, .66), (hw, y + .42, 2.46), (hw, y - .42, 2.46)]; m.both(m.on(q, 0, 0, 1, 1), 'dark', smooth=False); m.both(m.on(q, .08, .44, .92, .95, .022), 'GLASS', smooth=False); m.both(m.on(q, .06, .03, .94, .40, .022), 'paint', smooth=False)
        if m.near: m.boxes((.86, y - .42, .34), (1.12, y + .42, .40), 'plank', skip='+U')
    for k, s in (('F', 1), ('B', -1)):
        m.pane(f(k, 0), .04, .06, .96, .90, 'dark', .03)
        if m.near:                                                     # corner windows
            o, u = outline(hw, -Y, Y, .45, .55, 3), outline(hw - .03, -Y + .04, Y - .04, .45, .55, 3)
            for i in ((1, 2, 4, 5) if s > 0 else (9, 10, 12, 13)): p, q = (o[0][i], o[0][i + 1]), (u[0][i], u[0][i + 1]); m.face(m.on([(*p[0], top), (*p[1], top), (*q[1], 2.52), (*q[0], 2.52)], .06, .06, .94, .90, .015), 'GLASS', smooth=False)
        q = [(.46, s * (Y + .0), 2.54), (-.46, s * (Y + .0), 2.54), (-.46, s * (Y + .0), 2.74), (.46, s * (Y + .0), 2.74)]; m.face(q if s > 0 else [q[1], q[0], q[3], q[2]], 'board', smooth=False)
        if m.near: m.box((-.50, min(s * (Y - .01), s * (Y - .12)), 2.52), (.50, max(s * (Y - .01), s * (Y - .12)), 2.77), 'roof', skip='+U'); m.box((-.16, min(s * (Y - .1), s * (Y + .20)), .54), (.16, max(s * (Y - .1), s * (Y + .20)), .66), 'iron', skip='+U'); m.box((-.70, min(s * (Y - .3), s * (Y + .02)), .16), (.70, max(s * (Y - .3), s * (Y + .02)), .50), 'dark', skip='T')
    m.lamp(0, Y + .02, 1.12, .13, 'chrome', .06, both=False); [m.plate((min(e * .44, e * .58), -Y - .05, .80), (max(e * .44, e * .58), -Y + .02, .96), 'red', -1) for e in (-1, 1)]; bow_truck(m, 1.35, .42)
    w = .62; m.box((-.70, -.7, 2.96), (.70, .5, 3.06), 'iron', skip='' if m.near else 'FB'); y = -.95     # bow: two arms and a curved head
    for s in (-1, 1): m.bar((s * w, -.1, 3.04), (s * w, y, WIRE - .28), .045, 'iron', 4 if m.near else 3); m.bar((s * w, y, WIRE - .28), (s * .40, y - .06, WIRE - .02), .045, 'iron', 4 if m.near else 3)
    m.bar((-.42, y - .06, WIRE - .025), (.42, y - .06, WIRE - .025), .05, 'steel', 4 if m.near else 3, m.near); m.empty('wire_contact', (0, y - .06, WIRE))
    if m.near: m.bar((-w, -.52, 4.24), (w, -.52, 4.24), .04, 'iron', 4); m.bar((-w, -.12, 3.10), (w, -.52, 4.22), .03, 'iron', 3); m.bar((w, -.12, 3.10), (-w, -.52, 4.22), .03, 'iron', 3); m.box((-.35, 1.4, 2.96), (.35, 2.4, 3.10), 'roof'); m.box((-.35, -3.0, 2.96), (.35, -2.0, 3.10), 'roof')
    return m


def pantograph(m, y, z, reach=.62):
    """Diamond pantograph up to the wire."""
    k = (WIRE - .05 + z) / 2 + .02; n = 4 if m.near else 3; m.box((-.62, y - .55, z - .08), (.62, y + .55, z), 'iron', skip='' if m.near else 'FB')
    for s in (-1, 1):
        for e in (-1, 1) if m.near else (1,):
            m.bar((s * .52, y + e * .22, z), (s * .46, y + e * reach, k), .04, 'iron', n); m.bar((s * .46, y + e * reach, k), (s * .34, y + e * .05, WIRE - .06), .035, 'iron', n)
    if m.near: [m.bar((-.46, y + e * reach, k), (.46, y + e * reach, k), .035, 'iron', 4) for e in (-1, 1)]
    for e in (-1, 1) if m.near else (0,): m.bar((-.50, y + e * .12, WIRE - .03), (.50, y + e * .12, WIRE - .03), .05, 'steel', n, m.near); m.near and m.boxes((.50, y + e * .12 - .02, WIRE - .12), (.72, y + e * .12 + .02, WIRE - .07), 'steel', skip='+U')
    m.empty('wire_contact', (0, y, WIRE))


def bogie(m, name, y, r, base=.90, hw=.90):
    """Two axles in a frame under a long tram."""
    for k, e in (('a', 1), ('b', -1)): m.tyres(f'{name}_{k}', y + e * base, r, .12, 1.56, face='wheel', tread='iron', n=10)
    if m.near: m.boxes((.74, y - base - .30, r - .05), (hw, y + base + .30, r + .16), 'iron', skip='+U')


@model('tram-1960', '#7a3a30', '#3f6350')
def tram_1960(lod):
    """Four-axle bogie tram of about 1960, 13.8 m: curved ends, wide windows, pantograph, three folding doors on the right."""
    P = (.30, .43, .53); hw = 1.10; Y = 6.85; z0 = .36; top = 1.46; a, b = -Y + .60, Y - .60; D = [(4.90, 5.90), (-.60, .75), (-5.70, -4.75)]
    def side(k):
        U = lambda y: (y - a) / (b - a); k.rect(0, .94, 1, 1, (.80, .81, .80)); k.rect(0, .30, 1, .325, (.80, .81, .80)); k.rect(0, 0, 1, .06, shade(P, .45)); [k.line(U(y), .06, U(y), .94, .4, shade(P, .6)) for y in (-4.4, -2.6, -1.0, 1.1, 2.8, 4.6)]
    m = Model('tram-1960', lod, {'paint': P, 'ivory': IVORY, 'roof': (.58, .58, .55), 'hub': RAIL}, {'paint_side': (256, 32, side, 'paint'), 'board': (96, 16, board('7  STATION'), 'dark')}, 40)
    r = .34
    f, e = m.coach(hw, -Y, Y, (.50, .60), z0, top, [(top, hw, -Y, Y), (2.44, hw - .03, -Y + .22, Y - .22), (2.70, hw - .07, -Y + .34, Y - .34), (2.92, .82, -Y + .70, Y - .70), (3.0, .48, -Y + 1.2, Y - 1.2)], 'paint', (), n=3, cell='paint_side', over=lambda name, band: 'ivory' if band < 2 else 'roof')
    G = dict(frame='chrome', rim=.02); R = [(-4.60, -3.32), (-3.22, -1.98), (-1.88, -.72), (.88, 2.14), (2.24, 3.48), (3.58, 4.80)]; LW = [(-5.85 + i * 1.30, -4.65 + i * 1.30) for i in range(9)]
    if m.near: m.panes(f('R', 0), R, a, b, .06, .90, sides='R', **G); m.panes(f('R', 0), LW, a, b, .06, .90, sides='L', **G)
    else: [m.panes(f('R', 0), w, a, b, .06, .90, sides='R') for w in ([(-4.6, -.72)], [(.88, 4.8)])]; m.panes(f('R', 0), [(-5.85, 5.75)], a, b, .06, .90, sides='L')
    for y, w in D:
        for k in range(2 if m.near else 1): step = (w - y) / (2 if m.near else 1); q = [(hw, y + k * step, .42), (hw, y + (k + 1) * step, .42), (hw, y + (k + 1) * step, 2.38), (hw, y + k * step, 2.38)]; m.face(m.on(q, 0, 0, 1, 1, .012), 'chrome' if m.near else 'dark', smooth=False); m.face(m.on(q, .09, .06, .93, .96, .022), 'GLASS', smooth=False)
    o, u = outline(hw, -Y, Y, .50, .60, 3), outline(hw - .03, -Y + .22, Y - .22, .50, .60, 3)
    for k, s in (('F', 1), ('B', -1)):
        m.pane(f(k, 0), .02, .06, .98, .92, 'dark', .02)
        if m.near:
            for i in ((0, 1, 2, 4, 5, 6) if s > 0 else (9, 10, 12, 13)): p, q = (o[0][i], o[0][i + 1]), (u[0][i], u[0][i + 1]); m.face(m.on([(*p[0], top), (*p[1], top), (*q[1], 2.44), (*q[0], 2.44)], .05, .06, .95, .92, .015), 'GLASS', smooth=False)
        q = [(.50, s * (Y - .20), 2.46), (-.50, s * (Y - .20), 2.46), (-.50, s * (Y - .29), 2.68), (.50, s * (Y - .29), 2.68)]; m.face(q if s > 0 else [q[1], q[0], q[3], q[2]], 'board', smooth=False)
        m.plate((-.60, min(s * (Y - .05), s * (Y + .07)), .42), (.60, max(s * (Y - .05), s * (Y + .07)), .58), 'iron', s)
    m.lamp(.34, Y + .015, 1.02, .11, 'chrome', .05); [m.plate((min(s * .40, s * .54), -Y - .02, .92), (max(s * .40, s * .54), -Y + .03, 1.10), 'red', -1) for s in (-1, 1)]
    m.box((-.80, -6.0, .22), (.80, 6.0, .40), 'dark', skip='T'); bogie(m, 'front', 3.70, r); bogie(m, 'rear', -3.35, r)
    pantograph(m, 1.6, 3.08)
    if m.near: m.box((-.55, -4.6, 2.94), (.55, -2.6, 3.12), 'roof'); m.box((-.45, 3.6, 2.94), (.45, 4.8, 3.08), 'roof'); [m.bar((x, Y + .02, 1.50), (x - .30, Y - .12, 2.10), .025, 'dark', 3) for x in (.45, -.10)]; m.boxes((hw - .02, 6.02, 1.98), (hw + .14, 6.06, 2.02), 'iron', skip='+U'); m.boxes((hw + .06, 6.0, 1.68), (hw + .18, 6.07, 2.04), 'iron', skip='+U')
    return m


@model('tram-1990', '#3f6b57', '#a07a35', '#4a5f86')
def tram_1990(lod):
    """Articulated low-floor tram of about 1990, 26 m: two rigid halves that turn about `joint`, bellows between them, pantograph on the front half."""
    P = (.60, .24, .20); WH = (.80, .80, .77); hw = 1.18; Y = 13.0; G0 = .32; z0 = .30; top = 1.12; end = .90; J = .34
    def side(k): k.rect(0, 0, 1, .08, (.20, .20, .21)); k.rect(0, .84, 1, 1, WH); [k.line(u, .08, u, .84, .4, shade(P, .6)) for u in (.12, .26, .40, .56, .72, .86)]
    m = Model('tram-1990', lod, {'paint': P, 'white': WH, 'roof': (.66, .67, .66), 'plastic': (.21, .215, .22), 'hub': RAIL, 'bellows': (.17, .17, .18), 'fold': (.27, .27, .28)}, {'paint_side': (240, 28, side, 'paint'), 'board': (112, 16, board('3  STATION', (.98, .66, .18), (.05, .05, .05)), 'dark')}, 34)
    m.empty('joint', (0, 0, 0))
    for s in (1, -1):                                                  # each half: raked cab at the outer end, flat wall at the joint
        m.half(.5 * s); a, b = J, Y - end; T = lambda q: q if s > 0 else [(-x, -y, z) for x, y, z in q]                      # the rear half is the front half turned by 180 degrees
        put = lambda q, tex, uv=None, smooth=True: m.face(T(q), tex, uv, smooth); glass = lambda q, u0, v0, u1, v1, frame='dark', rim=.04: m.pane(T(q), u0, v0, u1, v1, frame, rim)
        for e in (1, -1):
            quad = lambda y0, y1, lo, hi: [(hw, y0, lo), (hw, y1, lo), (hw, y1, hi), (hw, y0, hi)] if e > 0 else [(-hw, y1, lo), (-hw, y0, lo), (-hw, y0, hi), (-hw, y1, hi)]
            put(quad(a, b, z0, top), 'paint_side', None if e > 0 else [(1, 0), (0, 0), (0, 1), (1, 1)], False); W = quad(a, b, top, 2.50); put(W, 'white', smooth=False)
            put([(e * hw, a, 2.50), (e * hw, b, 2.50), (e * (hw - .22), b, 2.72), (e * (hw - .22), a, 2.72)][::e], 'roof'); right = (e * s) > 0
            spans = [(.55, 2.05), (2.15, 3.65), (5.15, 6.65), (6.75, 8.25), (9.75, 10.95)] if right else [(.55, 2.35), (2.45, 4.25), (4.35, 6.15), (6.25, 8.05), (8.15, 9.95), (10.05, 11.85)]
            if not m.near: spans = [(.55, 3.65), (5.15, 8.25), (9.75, 10.95)] if right else [(.55, 11.85)]
            for y0, y1 in spans: u = [(y0 - a) / (b - a), (y1 - a) / (b - a)]; u = u if e > 0 else [1 - u[1], 1 - u[0]]; glass(W, u[0], .0, u[1], .84)
            if right:
                for y0, y1 in ((3.78, 5.02), (8.38, 9.62), (11.12, 12.02)):
                    for k in range(2 if m.near and y1 < 11.5 else 1): st = (y1 - y0) / (2 if m.near and y1 < 11.5 else 1); q = quad(y0 + k * st, y0 + (k + 1) * st, .36, 2.40); put(m.on(q, 0, 0, 1, 1, .012), 'plastic', None, False); put(m.on(q, .06, .03, .95, .97, .022), 'GLASS', None, False)
        n = 3 if m.near else 1                                         # cab: tapered nose with a raked screen
        prof = [(z0, Y - .10, .80), (.75, Y, .84), (top, Y - .03, .86), (2.40, Y - .50, .90), (2.72, Y - .66, .86)]; prof = prof if m.near else [prof[i] for i in (0, 2, 3, 4)]
        for i, ((l0, y0, w0), (l1, y1, w1)) in enumerate(zip(prof, prof[1:])):
            screen = l0 >= top - .01 and l1 <= 2.41; tex = 'paint' if l1 <= top + .01 else 'white' if screen else 'roof'; F = [(w0, y0, l0), (-w0, y0, l0), (-w1, y1, l1), (w1, y1, l1)]; put(F, tex)
            for e in (1, -1):
                X = hw if l1 <= 2.5 else hw - .22; lo, hi = (2.50 if 2.3 < l0 < 2.6 else l0), (2.50 if 2.3 < l1 < 2.6 else l1); q = [(e * hw, b, lo), (e * w0, y0, l0), (e * w1, y1, l1), (e * X, b, hi)]; q = q if e > 0 else [q[1], q[0], q[3], q[2]]; put(q, tex)
                if screen and m.near: glass(q, .22 if e > 0 else .02, .06, .98 if e > 0 else .78, .92, 'dark', .02)
            if screen: glass(F, .0, .02, 1.0, .95, 'dark', .03)
        put([(.78, Y - .503, 2.43), (-.78, Y - .503, 2.43), (-.78, Y - .623, 2.67), (.78, Y - .623, 2.67)], 'board', None, False)
        put([(-hw + .22, a, 2.72), (hw - .22, a, 2.72), (hw - .22, b, 2.72), (-hw + .22, b, 2.72)], 'roof', None, False); put([(-(hw - .22), b, 2.72), (hw - .22, b, 2.72), (.86, Y - .66, 2.72), (-.86, Y - .66, 2.72)], 'roof', None, False)
        put([(-hw, a, z0), (hw, a, z0), (hw, a, 2.50), (-hw, a, 2.50)], 'bellows', None, False); put([(-hw, a, 2.50), (hw, a, 2.50), (hw - .22, a, 2.72), (-hw + .22, a, 2.72)], 'bellows', None, False)
        def box(lo, hi, tex, skip=''): x0, x1 = sorted((lo[0] * s, hi[0] * s)); y0, y1 = sorted((lo[1] * s, hi[1] * s)); m.box((x0, y0, lo[2]), (x1, y1, hi[2]), tex, skip=skip)
        # bellows: folds that reach a little past the joint, so a bend opens no gap
        if m.near:
            for i, w in ((0, .10), (1, .16), (2, .10)): y0 = J - .115 * (i + 1); box((-hw + w, y0, z0 + .10), (hw - w, y0 + .115, 2.66 - w * .5), 'bellows' if i % 2 else 'fold')
        else: box((-hw + .10, -.02, z0 + .10), (hw - .10, J, 2.58), 'bellows', 'FB')
        for lo, hi, h in ((1.0, 3.6, .30), (4.3, 5.9, .24), (9.4, 11.2, .30)) if m.near else ((1.0, 3.6, .30), (9.4, 11.2, .30)): box((-.82, lo, 2.70), (.82, hi, 2.72 + h), 'white')
        box((-1.02, J + .2, .20), (1.02, Y - .7, .34), 'dark', 'T'); m.plate((-.82, min(s * (Y - .12), s * (Y + .05)), .32), (.82, max(s * (Y - .12), s * (Y + .05)), .56), 'plastic', s)
        name = 'front' if s > 0 else 'rear'
        for k, d in (('a', .9), ('b', -.9)): m.tyres(f'{name}_{k}', s * 6.0 + d, .32, .12, 2.10, face='wheel', tread='iron', n=10)
        if s > 0: m.lens(.46, .78, Y + .012, .78, .92, name='headlamp')
        else: m.plate((-.80, -Y - .02, .78), (-.50, -Y + .03, .92), 'red', -1); m.plate((.50, -Y - .02, .78), (.80, -Y + .03, .92), 'red', -1)
        if s > 0: pantograph(m, 7.4, 2.82, .55)
        if m.near: [m.bar(*(tuple((x * s, y * s, z)) for x, y, z in ((.60 - d, Y - .02, 1.20), (.10 - d, Y - .24, 1.76))), .03, 'dark', 3) for d in (0, .62)]
    m.half(None); return m


@model('tram-track-straight')
def tram_track(lod):
    """10 m of grooved rail in setts, 2.6 m wide and 3 cm thick; five equal lengths near, so a street can bend it."""
    def setts(k):
        import numpy as np
        rng = np.random.default_rng(4); w, h = 80, 20; r = (k.v * h).astype(int).clip(0, h - 1); x = k.u * w + .5 * (r % 2); col = x.astype(int) % w; tone = rng.uniform(.82, 1.14, (h, w))[r, col]; k.px[:] = np.array((.47, .45, .42)) * tone[..., None]; f, g = k.v * h % 1, x % 1; k.px[(f < .16) | (g < .16)] = (.29, .28, .26)
    m = Model('tram-track-straight', lod, {'rail': (.66, .67, .67), 'groove': (.13, .12, .12), 'edge': (.40, .38, .36)}, {'setts': (240, 60, setts, 'edge')}, 20)
    n = 5 if m.near else 1; X = 1.30; Z = .03; half = 1.435 / 2; ys = [-5 + 10 * i / n for i in range(n + 1)]
    for a, b in zip(ys, ys[1:]):
        u0, u1 = (a + 5) / 10, (b + 5) / 10; m.face([(X, a, Z), (X, b, Z), (-X, b, Z), (-X, a, Z)], 'setts', [(u0, 0), (u1, 0), (u1, 1), (u0, 1)], False); m.both([(X + .06, a, 0), (X + .06, b, 0), (X, b, Z), (X, a, Z)], 'edge', smooth=False)
        for x0, x1, h, tex in ((half, half + .065, .038, 'rail'), (half - .042, half, .034, 'groove'), (half - .064, half - .042, .038, 'rail')) if m.near else ((half, half + .065, .040, 'rail'), (half - .05, half, .036, 'groove')): m.both([(x1, a, h), (x1, b, h), (x0, b, h), (x0, a, h)], tex, smooth=False)
    return m


@model('tram-pole-1905')
def tram_pole_1905(lod):
    """Cast and tubular pole with a scrolled bracket arm towards +Y; `wire` marks the contact wire at 5.50 m."""
    G = (.18, .27, .23); m = Model('tram-pole-1905', lod, {'pole': G, 'gold': (.70, .58, .32), 'porcelain': (.80, .78, .70)}, {}, 40); m.shrink = 4 if m.near else 2; n = 8 if m.near else 4; A = 2.7; T = 5.95
    R = [(.0, .20), (.18, .20), (.26, .15), (1.15, .13), (1.22, .16), (1.30, .10), (3.6, .085), (3.66, .105), (3.74, .078), (6.45, .06)] if m.near else [(0, .19), (1.2, .13), (6.5, .06)]
    m.rings([m.ring((0, 0, z), (0, 0, 1), r, r, n, math.pi / n) for z, r in R], 'pole')
    if m.near: m.rings([m.ring((0, 0, z), (0, 0, 1), r, r, 8, math.pi / 8) for z, r in ((6.45, .03), (6.53, .08), (6.61, .03), (6.78, .008))], 'gold')
    m.bar((0, 0, T), (0, A, T + .10), .06, 'pole', 5 if m.near else 3, True); m.bar((0, .05, 5.10), (0, 1.55, T + .02), .035, 'pole', 4 if m.near else 3)
    if m.near:                                                         # scrolls between arm and stay
        for cy, cz, r in ((.40, 5.72, .19), (.86, 5.80, .12)): pts = [(0, cy + r * math.cos(math.tau * i / 10), cz + r * math.sin(math.tau * i / 10)) for i in range(11)]; [m.bar(p, q, .028, 'pole', 3) for p, q in zip(pts, pts[1:])]
        m.bar((0, A - .15, T + .08), (0, A - .15, WIRE + .14), .025, 'iron', 4); m.bar((0, A - .15, WIRE + .24), (0, A - .15, WIRE + .10), .09, 'porcelain', 6, True)
    m.bar((0, A - .15, WIRE + .12 if m.near else T + .08), (0, A - .15, WIRE), .035, 'iron', 4 if m.near else 3, True); m.empty('wire', (0, A - .15, WIRE)); return m


@model('tram-pole-1960')
def tram_pole_1960(lod):
    """Tapered steel mast with a straight arm, a stay rod and a street lamp on top."""
    m = Model('tram-pole-1960', lod, {'mast': (.56, .59, .58), 'band': (.36, .39, .39)}, {}, 40); m.shrink = 4 if m.near else 2; n = 8 if m.near else 4; A = 3.0; T = 5.92
    m.rings([m.ring((0, 0, z), (0, 0, 1), r, r, n, math.pi / n) for z, r in (((0, .14), (.9, .135), (.92, .115), (7.6, .06)) if m.near else ((0, .14), (7.6, .06)))], 'mast')
    m.bar((0, 0, T), (0, A, T), .055, 'mast', 5 if m.near else 3, True); m.bar((0, .03, 6.95), (0, A - .4, T + .02), .022, 'iron', 3)
    if m.near: m.box((-.10, -.10, T - .10), (.10, .10, T + .10), 'band', skip='+U'); m.box((-.085, -.085, 6.88), (.085, .085, 7.02), 'band', skip='+U'); m.box((-.06, .115, .35), (.06, .14, .75), 'band', skip='+U'); m.bar((0, A - .15, T), (0, A - .15, WIRE + .16), .025, 'iron', 4); m.bar((0, A - .15, WIRE + .24), (0, A - .15, WIRE + .12), .08, 'band', 6, True)
    m.bar((0, A - .15, WIRE + .14 if m.near else T), (0, A - .15, WIRE), .035, 'iron', 4 if m.near else 3, True)
    m.bar((0, 0, 7.55), (0, .95, 7.95), .06, 'mast', 5 if m.near else 3); a, b = .80, 1.55; m.box((-.13, a, 7.90), (.13, b, 8.02), 'mast', skip='+U' if m.near else ''); m.face([(-.10, b - .06, 7.895), (.10, b - .06, 7.895), (.10, a + .10, 7.895), (-.10, a + .10, 7.895)], 'LAMP', smooth=False); m.empty('lamp', (0, (a + b) / 2, 7.88)); m.empty('wire', (0, A - .15, WIRE)); return m


@model('tram-stop-sign')
def tram_stop(lod):
    """Stop post with a round sign readable from both directions of the street and a timetable case."""
    GR, YE = (.16, .36, .29), (.86, .74, .36)
    def sign(k): k.rect(0, 0, 1, 1, GR); k.disc(.5, .5, .5, GR); k.disc(.5, .5, .46, YE, .40); k.text('TRAM', .20, .44, .80, .64, YE); k.text('STOP', .32, .26, .68, .37, YE)
    def times(k): k.rect(0, 0, 1, 1, (.90, .88, .80)); k.rect(.0, .84, 1, 1, GR); [k.rect(.10, .10 + i * .09, .90, .135 + i * .09, (.45, .45, .44)) for i in range(8)]; [k.rect(u, .08, u + .04, .82, (.90, .88, .80)) for u in (.33, .62)]; k.frame(.0, .0, 1, 1, 1, (.25, .27, .26))
    m = Model('tram-stop-sign', lod, {'post': (.30, .33, .32), 'green': GR}, {'sign': (48, 48, sign, 'green'), 'times': (32, 48, times, 'cream')}, 30); n = 16 if m.near else 8
    m.bar((0, 0, 0), (0, 0, 3.02), .07, 'post', 6 if m.near else 3, True); z, r = 2.66, .32; m.near and m.bar((0, 0, 0), (0, 0, .10), .22, 'post', 8, True)
    for s in (1, -1): m.disc(0, s * .05, z, r, 'sign', s, n, 'y')
    ring = lambda y: [(math.cos(math.tau * (i + .5) / n) * r, y, z + math.sin(math.tau * (i + .5) / n) * r) for i in range(n)]; p, q = ring(-.05), ring(.05)
    if m.near: [m.face([p[(i + 1) % n], p[i], q[i], q[(i + 1) % n]], 'green') for i in range(n)]
    if m.near: m.box((-.20, .04, 1.15), (.20, .09, 1.75), 'post', front='times', skip='+U'); m.box((-.20, -.09, 1.15), (.20, -.04, 1.75), 'post', skip='+UB')
    y = .09 if m.near else .04; m.near or m.face([(.20, y, 1.15), (-.20, y, 1.15), (-.20, y, 1.75), (.20, y, 1.75)], 'times', smooth=False); m.face([(-.20, -y, 1.15), (.20, -y, 1.15), (.20, -y, 1.75), (-.20, -y, 1.75)], 'times', smooth=False); return m


if __name__ == '__main__':
    ids = sys.argv[sys.argv.index('--') + 1:]; ids = list(MODELS) if ids == ['all'] else ids
    for name in ids:
        try: near, far = (MODELS[name](lod).write(COLOURS[name]) for lod in (0, 1)); register(name, near, far)
        except Exception: print('Error in', name); traceback.print_exc()
