"""Architecture for authored works: a trim-sheet atlas and building parts that read as real construction.

Every strip of the sheet runs the full width of the texture and repeats along U (8 m per repeat), so a wall of any length is
one quad per strip height and stays sharp. Windows, doors and gates are small painted cells behind real casings and sills.
Walls, posts and plinths reach SKIRT metres below the floor, so a model can stand on a gentle slope without a levelled yard.
Source axes: +Z up, front -Y, metres.
"""
import bpy, math
import numpy as np
from mathutils import Vector
import works_kit
from works_kit import Part, Kit, STILL, strip as moving_strip

SKIRT = 1.8; REPEAT = 8.0
# tone: base colour; rise: metres of wall one strip height covers
SKINS = {'red': ('boards', (.47, .185, .14), 3.6), 'ochre': ('boards', (.66, .52, .31), 3.6), 'white': ('boards', (.80, .78, .72), 3.6), 'grey': ('boards', (.50, .46, .40), 3.6), 'tar': ('boards', (.33, .26, .20), 3.6), 'green': ('boards', (.27, .38, .30), 3.6),
         'lap': ('lap', (.79, .77, .70), 1.5), 'logs': ('logs', (.47, .35, .24), 1.5), 'brick': ('brick', (.56, .31, .23), 1.25), 'brown_brick': ('brick', (.47, .30, .24), 1.25), 'yellow_brick': ('brick', (.66, .54, .34), 1.25), 'ashlar': ('ashlar', (.55, .53, .48), 1.6), 'rubble': ('rubble', (.51, .48, .42), 1.7), 'slatestone': ('rubble', (.43, .41, .37), 1.5),
         'plaster': ('plaster', (.78, .74, .64), 2.6), 'concrete': ('plaster', (.60, .59, .55), 2.6), 'slate': ('slate', (.34, .36, .39), 1.6), 'redtile': ('tile', (.60, .32, .22), 1.6), 'browntile': ('tile', (.47, .32, .24), 1.6), 'iron_roof': ('ribs', (.50, .51, .50), 3.4), 'rust_iron': ('ribs', (.50, .37, .29), 3.4), 'loose': ('loose', (.56, .54, .50), 1.5), 'turf': ('turf', (.34, .37, .21), 2.2), 'rock': ('rock', (.50, .48, .45), 2.6), 'darkrock': ('rock', (.37, .37, .38), 2.6), 'sheeting': ('boards', (.52, .54, .55), 3.6), 'cobble': ('rubble', (.47, .45, .41), 1.4), 'plate': ('plate', (.42, .40, .39), 1.8), 'deck': ('deck', (.60, .50, .37), 1.6), 'hull': ('plate', (.17, .17, .18), 1.6), 'bottom': ('plate', (.47, .18, .14), 1.6), 'hullwood': ('lap', (.45, .30, .19), 1.0), 'whitewood': ('lap', (.82, .80, .74), 1.0), 'earth': ('plaster', (.47, .38, .28), 2.6), 'sand': ('plaster', (.76, .66, .47), 1.2), 'debris': ('loose', (.55, .41, .34), 1.7), 'blocks': ('ashlar', (.63, .62, .59), 1.0), 'cream': ('plaster', (.82, .76, .60), 2.6), 'rose': ('plaster', (.76, .58, .50), 2.6), 'chalk': ('plaster', (.83, .82, .78), 2.6), 'sandlap': ('lap', (.74, .68, .57), 1.5), 'felt': ('plaster', (.42, .43, .44), 2.6), 'newbrick': ('brick', (.62, .37, .27), 1.25), 'buffbrick': ('brick', (.62, .54, .41), 1.25), 'charcoal': ('boards', (.41, .415, .42), 3.6), 'slateblue': ('slate', (.36, .39, .44), 1.6), 'pantile': ('tile', (.66, .37, .25), 1.6), 'sandstone': ('ashlar', (.66, .57, .43), 1.6), 'butter': ('plaster', (.84, .765, .57), 2.6), 'shingle': ('slate', (.50, .41, .32), 1.5), 'adobe': ('plaster', (.70, .54, .40), 2.6), 'bluelap': ('lap', (.52, .62, .64), 1.5), 'sagelap': ('lap', (.62, .68, .58), 1.5), 'yellowlap': ('lap', (.80, .66, .34), 1.5), 'lorry_side': ('lettered', (.17, .33, .41), .56)}
LINES = {'timber': (.50, .40, .30), 'pine': (.74, .60, .40)}           # beams and sawn wood: grain along U
CELLS = {'window': 1, 'arched': 1, 'factory': 1, 'door': 1, 'gate': 2, 'shutter': 1, 'shop': 2, 'modern': 1, 'glassdoor': 1, 'lorry_door': 3, 'grille': 1, 'headlamp': 1, 'clock': 1, 'poster': 1, 'sign_bahnhof': 2, 'sign_station': 2, 'sign_stasjon': 2, 'sign_depot': 2, 'sign_waren': 2, 'sign_stores': 2}
LIGHTS = {'window': (2, 3, .11, .075, (.86, .84, .78)), 'arched': (2, 4, .11, .07, (.80, .78, .70)), 'factory': (4, 5, .05, .045, (.62, .63, .60)), 'shop': (3, 1, .035, .022, (.34, .35, .35)), 'modern': (2, 1, .09, .06, (.88, .87, .84)), 'glassdoor': (2, 1, .10, .09, (.36, .37, .37))}   # columns, rows, frame, bar, paint
PLAIN = {'glass': (.20, .26, .30), 'dark': (.075, .07, .065), 'fire': (1.0, .50, .13), 'iron': (.33, .32, .31), 'steel': (.58, .59, .59), 'trim': (.84, .82, .76), 'rope': (.55, .47, .34), 'coal': (.11, .11, .115), 'ore': (.44, .27, .20), 'gravel': (.55, .52, .47), 'sawdust': (.78, .64, .42), 'lamp': (1.0, .87, .55), 'logend': (.74, .59, .39), 'bark': (.45, .35, .26), 'sack': (.70, .63, .50), 'fish': (.62, .66, .66), 'red_paint': (.60, .19, .14), 'green_paint': (.27, .40, .31), 'straw': (.78, .65, .37), 'sheaf': (.80, .66, .37), 'clay': (.58, .37, .26), 'foam': (.86, .90, .90), 'brass': (.66, .52, .26), 'canvas': (.74, .69, .57), 'blue_paint': (.30, .40, .50), 'stonecap': (.62, .60, .55), 'net': (.30, .37, .33), 'cement': (.70, .69, .65), 'limestone': (.68, .66, .60), 'char': (.16, .15, .14), 'plank': (.46, .37, .28), 'boardside': (.76, .62, .42), 'boardend': (.72, .57, .38), 'bank': (.34, .36, .21), 'dung': (.27, .21, .15), 'grit': (.50, .49, .46), 'red_lens': (.86, .16, .11), 'green_lens': (.20, .72, .42), 'woodpile': (.70, .55, .37), 'lorry_paint': (.17, .33, .41), 'lorry_cream': (.84, .78, .62), 'tyre': (.10, .10, .105), 'oak': (.27, .18, .12), 'redoak': (.44, .20, .14), 'trim_dark': (.23, .29, .31), 'trim_cream': (.80, .72, .53), 'trim_stone': (.66, .64, .58), 'awning_green': (.20, .42, .29), 'awning_white': (.87, .85, .78), 'amber': (.90, .50, .10), 'windscreen': (.23, .32, .37), 'brick_cap': (.55, .32, .25)}


# ---------- painting ----------
def noise(h, w, rng, fine=.03): return 1 + rng.normal(0, fine, (h, w, 1))


def cloud(h, w, cell, rng, amount):
    """Soft blotches that tile along U."""
    gy, gx = max(2, h // cell + 2), max(2, w // cell); grid = rng.normal(0, amount, (gy, gx)); y = np.arange(h) / h * (gy - 1.001); x = np.arange(w) / w * gx; i, j = y.astype(int), x.astype(int); f, g = (y - i)[:, None], (x - j)[None, :]; f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g); a = lambda p, q: grid[np.minimum(p, gy - 1)][:, q % gx]
    return (a(i, j) * (1 - f) + a(i + 1, j) * f) * (1 - g) + (a(i, j + 1) * (1 - f) + a(i + 1, j + 1) * f) * g


FAR = {'boards': 20, 'lap': 4, 'deck': 4, 'logs': 4, 'brick': (5, 14), 'ashlar': (3, 8), 'slate': (4, 18), 'tile': (4, 18), 'ribs': 22, 'rubble': 46, 'loose': 80}   # joints that survive on a small far texture


LETTERS = {'lorry_side': 'BRENNIK  TRANSPORT', 'lorry_door': 'BRENNIK', 'sign_bahnhof': 'BAHNHOF', 'sign_station': 'STATION', 'sign_stasjon': 'STASJON', 'sign_depot': 'DEPOT', 'sign_waren': 'WAREN', 'sign_stores': 'STORES'}   # an invented haulier


def lettering(text, w, h, box, bold=.012):
    """Coverage mask of a line of text inside box (u0, v0, u1, v1), drawn from Blender's own font. v counts from the bottom."""
    curve = bpy.data.curves.new('text', 'FONT'); curve.body = text; curve.offset = bold; obj = bpy.data.objects.new('text', curve); bpy.context.collection.objects.link(obj); bpy.context.view_layer.update(); mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); mesh.calc_loop_triangles()
    p = np.array([v.co[:2] for v in mesh.vertices]); tris = [tuple(t.vertices) for t in mesh.loop_triangles]; low, high = p.min(0), p.max(0); u0, v0, u1, v1 = box; p = (p - low) / (high - low) * ((u1 - u0) * w, (v1 - v0) * h) + (u0 * w, v0 * h); mask = np.zeros((h, w), bool)
    for t in tris:
        a, b, c = p[list(t)]; x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int); x1, y1 = min(x1, w), min(y1, h)
        if x1 <= x0 or y1 <= y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); side = lambda q, r: (r[0] - q[0]) * (gy - q[1]) - (r[1] - q[1]) * (gx - q[0]); e = np.stack([side(a, b), side(b, c), side(c, a)]); mask[y0:y1, x0:x1] |= (e >= 0).all(0) | (e <= 0).all(0)
    obj.to_mesh_clear(); bpy.data.objects.remove(obj); bpy.data.curves.remove(curve); return mask[::-1]


def skin(kind, tone, w, h, rng, far=False):
    """far: fewer, larger joints. The near counts blur into streaks on a 64 to 192 px sheet."""
    y, x = np.mgrid[0:h, 0:w]; u = x / w; v = 1 - y / h; image = np.ones((h, w, 3)) * np.array(tone)
    if kind == 'boards':
        n = 44 if not far else FAR['boards']; b = (u * n).astype(int) % n; pale = min(tone) > .6; image *= (rng.uniform(.93, 1.04, n) if pale else rng.uniform(.84, 1.12, n))[b][..., None]; f = u * n % 1; image[f < .10] *= .74 if pale else .52; image[(f > .10) & (f < .20)] *= 1.03 if pale else 1.10; image *= (1 + .05 * np.sin(v * 9 + rng.uniform(0, 6, n)[b]))[..., None]
    elif kind in ('lap', 'deck'):
        n = FAR[kind] if far else 8 if kind == 'lap' else 7; r = np.minimum((v * n).astype(int), n - 1); f = v * n % 1; image *= rng.uniform(.90, 1.08, n)[r][..., None]; image[f < .14] *= .58; image *= (1.06 - .12 * f)[..., None]; joint = np.abs(((u * 6 + rng.random(n)[r]) % 1) - .5) < .004; image[joint] *= .6
    elif kind == 'logs': n = 5 if not far else FAR['logs']; r = np.minimum((v * n).astype(int), n - 1); f = v * n % 1; image *= rng.uniform(.88, 1.1, n)[r][..., None]; image *= (.50 + .62 * np.sin(np.pi * np.clip(f, .02, .98)))[..., None]; image *= (1 + .07 * np.sin(u * 190 + r * 3))[..., None]
    elif kind == 'brick':
        n, m = (9, 30) if not far else FAR['brick']; r = np.minimum((v * n).astype(int), n - 1); s = (u * m + (r % 2) * .5); c = s.astype(int) % m; f, g = v * n % 1, s % 1; image *= rng.uniform(.78, 1.14, (n, m))[r, c][..., None] if not far else rng.uniform(.90, 1.08, (n, m))[r, c][..., None]
        image[f > .84] *= 1.12; image[(f > .16) & (f < .32)] *= .86; image[(f < .16) | (g < .055)] = np.array((.74, .70, .62)) if not far else np.array(tone) * .62 + .18
    elif kind == 'ashlar':
        n, m = (4, 11) if not far else FAR['ashlar']; r = np.minimum((v * n).astype(int), n - 1); s = u * m + np.array([0, .42, .13, .61])[r]; c = s.astype(int) % m; image *= rng.uniform(.84, 1.12, (n, m))[r, c][..., None]; f = v * n % 1; g = s % 1; image[(f < .07) | (g < .025)] *= .58; image[(f > .90) & (g > .03)] *= 1.10
    elif kind in ('rubble', 'loose'):
        k = FAR[kind] if far else 110 if kind == 'rubble' else 420; p = rng.random((k, 2)) * (1, h / w * 1.0); shade = rng.uniform(.74, 1.18, k); hue = rng.normal(1, .012, (k, 3)) * (1, 1, 1); ux, vy = u, v * h / w; H = h / w; d = np.stack([np.hypot((np.minimum(np.abs(ux - a), 1 - np.abs(ux - a))) * .75, np.minimum(np.abs(vy - b), H - np.abs(vy - b)) * 1.25) for a, b in p]); i = d.argmin(0); o = np.partition(d, 1, axis=0); image *= (shade[i])[..., None] * hue[i]; edge = (o[1] - o[0]) * w; image[edge < (2.4 if kind == 'rubble' else 1.3)] = np.array(tone) * (.52 if kind == 'rubble' else .60)
    elif kind in ('slate', 'tile'):
        n, m = (6, 40) if not far else FAR[kind]; r = np.minimum((v * n).astype(int), n - 1); s = u * m + (r % 2) * .5 * (kind == 'slate'); c = s.astype(int) % m; image *= rng.uniform(.82, 1.16, (n, m))[r, c][..., None]; f = v * n % 1; image[f < .13] *= .50; image *= (.90 + .16 * f)[..., None]
        if kind == 'tile': image *= (.80 + .26 * np.sin(np.pi * (s % 1)))[..., None]
        else: image[s % 1 < .05] *= .66
    elif kind == 'ribs': image *= (.87 + .17 * np.sin(u * math.tau * (52 if not far else FAR['ribs'])))[..., None]; streak = rng.random(w // 8).repeat(8)[:w]; image *= (1 - .10 * streak * (1 - v))[..., None]; image[np.abs(v - .5) < .012] *= .72
    elif kind == 'rock':
        n = 26; edge = np.sort(rng.random(n)); c = np.searchsorted(edge, (u + .012 * np.sin(v * 7 + 3 * np.sin(u * 31))) % 1) % n; image *= rng.uniform(.80, 1.16, n)[c][..., None]; d = np.min(np.abs(((u + .012 * np.sin(v * 7 + 3 * np.sin(u * 31))) % 1)[..., None] - edge), axis=-1); image[d < .0022] *= .55
        lay = np.abs(((v * 3.3 + .35 * np.sin(u * math.tau * 5 + c)) % 1) - .5); image[lay < .03] *= .62; image *= (1 + cloud(h, w, 16, rng, .10))[..., None]
    elif kind == 'plaster': image *= (1 + cloud(h, w, 40, rng, .016) + cloud(h, w, 12, rng, .010))[..., None]
    elif kind == 'turf': image *= (1 + cloud(h, w, 30, rng, .10) + cloud(h, w, 5, rng, .09))[..., None]; image[rng.random((h, w)) < .05] *= (1.18, 1.1, .92)
    elif kind == 'lettered':                                           # planked side of a lorry bed with painted lettering
        f = v * 4 % 1; image *= rng.uniform(.95, 1.05, 4)[np.minimum((v * 4).astype(int), 3)][..., None]; image[(f < .07) & (v > .1)] *= .55; image[(v < .05) | (v > .95)] *= .7; cream = np.array(PLAIN['lorry_cream'])
        image[lettering(LETTERS['lorry_side'], w, h, (.07, .24, .93, .78))] = cream; image[((np.abs(v - .12) < .018) | (np.abs(v - .89) < .018)) & (u > .03) & (u < .97)] = cream
    elif kind == 'plate': n, m = 2, 10; r = np.minimum((v * n).astype(int), n - 1); s = u * m + r * .5; f = v * n % 1; image *= rng.uniform(.92, 1.08, (n, m))[r, s.astype(int) % m][..., None]; image[(f < .06) | (s % 1 < .02)] *= .62; rivet = (np.abs(f - .12) < .035) & ((u * m * 14) % 1 < .4); image[rivet] *= 1.35
    return np.clip(image * noise(h, w, rng), 0, 1)


def grain(tone, w, h, rng):
    y, x = np.mgrid[0:h, 0:w]; v = y / h; lines = np.repeat(rng.normal(0, .06, (h, 1)), w, 1); return np.clip(np.array(tone) * (1 + lines + .03 * np.sin(x / w * 40 + v * 9))[..., None] * noise(h, w, rng, .025), 0, 1)


def cell(name, w, h, rng):
    """One opening, painted with frame, glazing bars and shaded glass."""
    y, x = np.mgrid[0:h, 0:w]; u, v = x / w, 1 - y / h
    if name == 'lorry_door':
        image = np.ones((h, w, 3)) * np.array(PLAIN['lorry_paint']); cream = np.array(PLAIN['lorry_cream']); image[(np.abs(u - .5) > .475) | (v < .05)] *= .45; image[np.abs(v - .90) < .05] = cream; image[lettering(LETTERS[name], w, h, (.10, .38, .90, .68))] = cream; image[(np.abs(v - .25) < .022) & (np.abs(u - .5) < .36)] = cream; image[(np.abs(v - .78) < .03) & (np.abs(u - .13) < .06)] = (.80, .81, .80); return image
    if name.startswith('sign_'):
        image = np.ones((h, w, 3)) * (.13, .20, .30); image[(np.abs(u - .5) > .475) | (np.abs(v - .5) > .42)] = (.86, .84, .78); image[lettering(LETTERS[name], w, h, (.10, .26, .90, .74))] = (.93, .91, .85); return image
    if name == 'clock':
        d = np.hypot(u - .5, v - .5); image = np.ones((h, w, 3)) * (.93, .92, .87); a = np.arctan2(u - .5, v - .5); image[(d > .34) & (d < .42) & (np.abs((a / math.tau * 12) % 1 - .5) > .36)] = .12; image[d > .44] = (.16, .17, .18); image[(np.abs((u - .5) * .87 + (v - .5) * .5) < .02) & (d < .30) & (u > .5)] = .10; image[(np.abs(u - .5) < .025) & (v < .5) & (v > .27)] = .10; return image
    if name == 'poster':
        image = np.ones((h, w, 3)) * (.90, .88, .80); image[(np.abs(u - .5) > .46) | (np.abs(v - .5) > .47)] = (.25, .27, .27); image[(np.abs(v - .86) < .05) & (np.abs(u - .5) < .36)] = (.62, .20, .15); image[(v < .74) & (v > .10) & (v * 13 % 1 < .42) & (np.abs(u - .5) < .38) & (u * 4.2 % 1 > .10)] = (.36, .36, .36); return image
    if name == 'grille':
        image = np.ones((h, w, 3)) * (.07, .07, .075); image[(u * 7 % 1 < .36)] = (.70, .71, .70); image[(np.abs(u - .5) > .44) | (np.abs(v - .5) > .45) | (np.abs(v - .5) < .025)] = (.80, .81, .80); return image
    if name == 'headlamp':
        d = np.hypot(u - .5, v - .5); image = np.ones((h, w, 3)) * (.93, .92, .84); image *= (.80 + .20 * (np.abs(np.sin(u * 34)) > .35))[..., None]; image[d < .15] = (1, .98, .90); image[(u - .36) ** 2 + (v - .66) ** 2 < .006] = 1; image[d > .39] = (.42, .43, .43); return image
    if name in LIGHTS:
        cols, rows, frame, bar, paint = LIGHTS[name]; glass = np.ones((h, w, 3)) * np.array((.17, .22, .26)); glass *= (.78 + .75 * v)[..., None]; pane = rng.uniform(.82, 1.22, (rows, cols)); inside = (u > frame) & (u < 1 - frame) & (v > frame * .7) & (v < 1 - frame * .7)
        a = np.clip((u - frame) / (1 - 2 * frame), 0, .999); b = np.clip((v - frame * .7) / (1 - 1.4 * frame), 0, .999); glass *= pane[(b * rows).astype(int), (a * cols).astype(int)][..., None]; glass[(a - b * .55) % .9 < .07] *= 1.35
        near = lambda q, n: np.abs(q * n - np.round(q * n)) / n; bars = (near(a, cols) < bar / 2) | (near(b, rows) < bar / 2 * w / h); image = np.where((inside & ~bars)[..., None], glass, np.array(paint)); edge = inside & ((a < .03) | (b > .975)); image[edge] *= .6; return np.clip(image, 0, 1)
    tone = {'door': (.33, .25, .18), 'gate': (.30, .38, .32), 'shutter': (.28, .37, .31)}[name]; n = 6 if name != 'gate' else 12; b = (u * n).astype(int).clip(0, n - 1); image = np.ones((h, w, 3)) * np.array(tone); image *= rng.uniform(.88, 1.12, n)[b][..., None]; image[u * n % 1 < .10] *= .6
    for level in (.16, .84) if name != 'gate' else (.12, .5, .88): image[np.abs(v - level) < .045] = np.array(tone) * 1.35
    if name == 'gate':
        half = np.abs(u - .5) * 2; image[half < .02] *= .35; image[np.abs((half - .05) - np.abs(v - .12) / .38 * .9) < .05] = np.array(tone) * 1.28; image[np.abs(half - .97) < .03] = np.array(tone) * 1.35
    image[(u < .03) | (u > .97) | (v > .98)] *= .5; return np.clip(image, 0, 1)


class Sheet:
    """Rows from the bottom in sixteenths: belt, water, timber, pine, up to five skins of two rows, one row pair with cells."""
    def __init__(self, skins, cells=(), plain=(), facade=0, size=384, compact=False, far=False):
        """compact: town models have no belt or water, so their skins share those rows and get up to twice the height."""
        assert len(skins) + facade <= 5, 'five skins fit on a sheet'
        self.size, self.compact, self.far = size, compact, far; self.floor, self.share = (.125, .75 / len(skins)) if compact else (.25, .125); self.e = max(.004, .7 / size)
        self.facade, self.baked = facade, None                       # rows given to the baked surface of a generated rock
        self.skins, self.cells, self.plain = list(skins), list(cells), list(plain); self.slots = {}; units = sum(CELLS[c] for c in cells) + math.ceil(len(plain) / 2); self.units = max(units, 6); at = 0
        for c in cells: self.slots[c] = (at / self.units, .875, (at + CELLS[c]) / self.units, 1.0); at += CELLS[c]
        for i, p in enumerate(plain): q = at + i // 2; low = .875 + .0625 * (i % 2); self.slots[p] = (q / self.units, low, (q + 1) / self.units, low + .0625)

    def row(self, name):
        if name in ('belt', 'water', 'timber', 'pine'): k = ('belt', 'water', 'timber', 'pine').index(name) - 2 * self.compact; return k / 16 + max(.006, self.e), (k + 1) / 16 - max(.006, self.e)
        k = self.skins.index(name) + self.facade; return self.floor + k * self.share + self.e, self.floor + (k + 1) * self.share - self.e

    def region(self, name):
        if name in self.slots: a, b, c, d = self.slots[name]; e = .10 / self.units if name in self.plain else .012 / self.units * 2; f = .008 if name in self.plain else .004; return a + e, b + f, c - e, d - f
        low, high = self.row(name); return (0, low, 1, high)

    def paint(self, size):
        n = size                                                     # whole steps down to the final size keep joints sharp
        while n < 512: n *= 2
        n = n if n >= 700 else n * 2; rng = np.random.default_rng(23); image = np.zeros((n, n, 3)) + .5
        def put(u0, v0, part): h, w = part.shape[:2]; x = round(u0 * n); y = n - round(v0 * n) - h; image[y:y + h, x:x + w] = part
        if not self.compact: put(0, 0, moving_strip('belt', n, n // 16, rng)); put(0, 1 / 16, water_row(n, n // 16, rng))
        for k, name in enumerate(LINES, 2 - 2 * self.compact): put(0, k / 16, grain(LINES[name], n, n // 16, rng))
        for k, name in enumerate(self.skins, self.facade): kind, tone, _rise = SKINS[name]; low, high = round((self.floor + k * self.share) * n), round((self.floor + (k + 1) * self.share) * n); put(0, low / n, skin(kind, tone, n, high - low, rng, self.far))
        for name, (a, b, c, d) in self.slots.items():
            w, h = round(c * n) - round(a * n), round((d - b) * n)
            if name in CELLS: part = cell(name, w, h, rng)
            else:
                part = np.ones((h, w, 3)) * np.array(PLAIN[name])
                if name in ('coal', 'ore', 'gravel', 'limestone', 'clay', 'char', 'dung', 'straw', 'sawdust', 'net'): lump = np.kron(rng.uniform(.70, 1.24, (h // 6 + 1, w // 6 + 1)), np.ones((6, 6)))[:h, :w]; part *= (lump if name not in ('sawdust', 'straw') else .75 + .25 * lump)[..., None]
                elif name == 'woodpile':
                    part[:] = (.20, .15, .11); yy, xx = np.mgrid[0:h, 0:w]
                    for r in range(4):
                        for c in range(7): d = np.hypot((xx / w * 6 - c - .5 * (r % 2)) , (yy / h * 4 - r - .5)); part[d < .46] = np.array(PLAIN[name]) * rng.uniform(.8, 1.15)
                elif name == 'sheaf': stalk = rng.uniform(.72, 1.18, w); v = (np.arange(h) + .5) / h; part *= (stalk[None, :] * (1 - .30 * ((v < .10) | (v > .90)))[:, None])[..., None]
                elif name == 'logend': yy, xx = np.mgrid[0:h, 0:w]; r = np.hypot((xx - w / 2) / w, (yy - h / 2) / h); part *= (.9 + .12 * np.sin(r * 60))[..., None]
                elif name in ('plank', 'boardside', 'boardend'): v = (np.arange(h) + .5) / h; lines = 4 if name != 'boardend' else 3; part *= np.where(v * lines % 1 < .16, .55, 1)[:, None, None]; part *= (np.where((np.arange(w) + .5) / w * 5 % 1 < .12, .6, 1)[None, :, None] if name == 'boardend' else 1)
                elif name == 'fire': part *= np.kron(rng.uniform(.75, 1.25, (h // 8 + 1, w // 8 + 1)), np.ones((8, 8)))[:h, :w][..., None]
                part = np.clip(part * noise(h, w, rng), 0, 1)
            put(a, b, part)
        if self.baked is not None: h, w = self.facade * n // 8, n; rows, columns = ((np.arange(h) + .5) * self.baked.shape[0] / h).astype(int), ((np.arange(w) + .5) * self.baked.shape[1] / w).astype(int); put(0, .25, self.baked[rows][:, columns])
        while image.shape[0] > size * 1.99: image = (image[::2, ::2] + image[1::2, ::2] + image[::2, 1::2] + image[1::2, 1::2]) / 4
        if image.shape[0] > size: q = image.shape[0] / size; at = ((np.arange(size) + .5) * q - .5); lo = np.clip(at.astype(int), 0, image.shape[0] - 2); t = (at - lo)[:, None, None]; image = image[lo] * (1 - t) + image[lo + 1] * t; t = (at - lo)[None, :, None]; image = image[:, lo] * (1 - t) + image[:, lo + 1] * t
        return image


def water_row(w, h, rng):
    """Flow lines along U; the row tiles at both ends."""
    x = (np.arange(w) + .5) / w * math.tau; y = (np.arange(h) + .5) / h; wave = np.zeros((h, w))
    for _ in range(26): k = rng.integers(1, 7); wave += np.sin(k * x + rng.uniform(0, 6.3))[None, :] * np.exp(-((y - rng.random()) / .045) ** 2)[:, None] * rng.uniform(.4, 1)
    image = np.array((.33, .46, .48)) * (1 + .20 * wave[..., None]); image[wave > .95] = (.78, .85, .85); return np.clip(image + rng.normal(0, .012, (h, w, 1)), 0, 1)


# ---------- parts ----------
class Arch(Part):
    """Building parts on a sheet. `lod` 1 leaves out casings, thickness and small timber."""
    @property
    def lod(self): return self.kit.lod

    def add(self, corners, uvs, moves=None):
        """With kit.clip a face is cut wherever U passes a whole number: town sites copy the sheet into an atlas, which cannot repeat."""
        us = [u for u, _v in uvs]; first = math.floor(min(us) + 1e-6); last = math.ceil(max(us) - 1e-6)
        if not self.kit.clip or (first == 0 and last <= 1): return super().add(corners, uvs, moves)
        for k in range(first, max(last, first + 1)):
            poly = [(Vector(c), u, v) for c, (u, v) in zip(corners, uvs)]
            for edge, sign in ((k, 1), (k + 1, -1)):
                out = []
                for p, q in zip(poly, poly[1:] + poly[:1]):
                    a, b = (p[1] - edge) * sign, (q[1] - edge) * sign
                    if a >= -1e-7: out.append(p)
                    if (a > 1e-7 and b < -1e-7) or (a < -1e-7 and b > 1e-7): t = a / (a - b); out.append((p[0].lerp(q[0], t), p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t))
                poly = out
            if len(poly) > 2: super().add([p[0] for p in poly], [(min(1, max(0, p[1] - k)), p[2]) for p in poly])

    def strip(self, corners, tex, u=(0, 1), rise=None, moves=None):
        """Quad a, b, c, d with U along ab in metres; split upwards so each strip height covers its natural rise."""
        a, b, c, d = (Vector(p) for p in corners); low, high = self.kit.sheet.row(tex); metres = (d - a).length; rise = rise or (SKINS[tex][2] if tex in SKINS else metres); n = max(1, round(metres / rise)) if not self.lod or self.kit.same else max(1, round(metres / rise / 2)); full = metres / rise / n; full = min(1, full) if n == 1 else 1
        for k in range(n):
            f, g = k / n, (k + 1) / n; q = [a.lerp(d, f), b.lerp(c, f), b.lerp(c, g), a.lerp(d, g)]; top = low + (high - low) * full; self.add(q, [(u[0], low), (u[1], low), (u[1], top), (u[0], top)], moves)

    def wall(self, a, b, z0, z1, tex, u0=0):
        """Outward side is to the right of a -> b."""
        length = math.hypot(b[0] - a[0], b[1] - a[1]); self.strip([(*a, z0), (*b, z0), (*b, z1), (*a, z1)], tex, (u0 / REPEAT, (u0 + length) / REPEAT))

    def tri(self, a, b, c, tex, z0=0):
        """Gable triangle a, b (base) and c (apex): U in metres, V from the strip, cut into strips of its rise."""
        a, b, c = Vector(a), Vector(b), Vector(c); low, high = self.kit.sheet.row(tex); rise = SKINS[tex][2]; h = c.z - a.z; n = max(1, round(h / rise)) if not self.lod or self.kit.same else 1; L = (b - a).length; foot = (c - a).dot((b - a).normalized())
        for k in range(n):
            f, g = k / n, (k + 1) / n; p, q, r, s = a.lerp(c, f), b.lerp(c, f), b.lerp(c, g), a.lerp(c, g); at = lambda t, side: ((foot * t if side == 0 else L + (foot - L) * t) / REPEAT); top = high if n > 1 else low + (high - low) * min(1, h / rise)
            if k == n - 1: self.add([p, q, c], [(at(f, 0), low), (at(f, 1), low), (foot / REPEAT, top)])
            else: self.add([p, q, r, s], [(at(f, 0), low), (at(f, 1), low), (at(g, 1), top), (at(g, 0), top)])

    def beam(self, a, b, w, tex='timber', caps=True, h=None, cap=None, bottom=True):
        """Square timber with the grain along it. w across, h high."""
        a, b = Vector(a), Vector(b); d = b - a; L = d.length; axis = d.normalized(); up = Vector((0, 0, 1)) if abs(axis.z) < .95 else Vector((0, 1, 0)); s = axis.cross(up).normalized(); t = s.cross(axis); h = h or w; s, t = s * w / 2, t * h / 2; off = [-s - t, s - t, s + t, -s + t]; low, high = self.kit.region(tex)[1::2] if tex in ('timber', 'pine') or tex in self.kit.sheet.skins else (None, None)
        for i in range(4):
            j = (i + 1) % 4; q = [a + off[i], b + off[i], b + off[j], a + off[j]]
            if (self.lod or not bottom) and i == 0 and abs(axis.z) < .5: continue
            if low is None: self.quad(q, tex)
            else: self.add(q, [(0, low), (L / REPEAT, low), (L / REPEAT, high), (0, high)])
        if caps and (not self.lod or self.kit.far_caps): self.quad([b + o for o in reversed(off)], cap or tex_cap(self.kit, tex)); self.quad([a + o for o in off], cap or tex_cap(self.kit, tex))

    def post(self, x, y, z1, w=.24, tex='timber', pad=None, down=SKIRT):
        self.beam((x, y, -down if not pad else .15), (x, y, z1), w, tex, caps=False)
        if pad and not self.lod: self.block((x - w * 1.1, y - w * 1.1, -down), (x + w * 1.1, y + w * 1.1, .18), pad)

    def block(self, low, high, tex, top=None, bottom=False):
        """Masonry or timber block; skins repeat, plain cells stretch."""
        x0, y0, z0 = low; x1, y1, z1 = high
        if tex in self.kit.sheet.skins or tex in ('timber', 'pine'):
            for a, b in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))): self.wall(a, b, z0, z1, tex)
        else:
            for q in ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)]): self.quad(q, tex)
        self.flat(x0, y0, x1, y1, z1, top or tex)
        if bottom:
            under = tex if tex in self.kit.sheet.slots or tex in self.kit.sheet.skins else 'timber'; q = [(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)]; self.quad(q, under) if under in self.kit.sheet.slots else self.strip(q, under, (0, (x1 - x0) / REPEAT))

    def sheet_both(self, corners, tex, gap=.03, rim=False):
        """Thin board seen from both sides: two faces a little apart, so they neither fight nor shade each other."""
        q = [Vector(c) for c in corners]; n = (q[1] - q[0]).cross(q[3] - q[0] if len(q) > 3 else q[2] - q[0]).normalized() * gap / 2; self.quad([c + n for c in q], tex); self.quad([c - n for c in q[::-1]], tex)
        if rim:                                                        # closed edges, for boards thick enough to show them
            for a, c in zip(q, q[1:] + q[:1]): self.quad([a - n, c - n, c + n, a + n], tex)

    def flat(self, x0, y0, x1, y1, z, tex):
        if tex in self.kit.sheet.slots: self.quad([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], tex)
        else: self.strip([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], tex, (0, (x1 - x0) / REPEAT))

    def opening(self, a, b, kind, u, z, w, h, frame='trim', sill=True, depth=.09):
        """Window or door in the wall a -> b, u metres from its middle, z above the floor."""
        a, b = Vector((*a, 0)), Vector((*b, 0)); d = (b - a).normalized(); n = Vector((d.y, -d.x, 0)); c = (a + b) / 2 + d * u; at = lambda s, q, o: tuple(c + d * s + n * o + Vector((0, 0, q))); s = w / 2; back = .015 if not self.lod else .03
        self.quad([at(-s, z, back), at(s, z, back), at(s, z + h, back), at(-s, z + h, back)], kind)
        if self.kit.panes is not None and kind in LIGHTS:              # separate glazing that glows at night
            cols, rows, edge, bar = LIGHTS[kind][:4]; cols, rows = (cols, rows) if not self.lod else (1, 1); g = back + .02; inset = bar * w / 2 if not self.lod else 0; e0, e1 = edge * w, edge * .7 * h
            for i in range(cols):
                for j in range(rows): l, r = -s + e0 + (w - 2 * e0) * i / cols + inset, -s + e0 + (w - 2 * e0) * (i + 1) / cols - inset; o, p = z + e1 + (h - 2 * e1) * j / rows + inset, z + e1 + (h - 2 * e1) * (j + 1) / rows - inset; self.kit.panes.append([at(l, o, g), at(r, o, g), at(r, p, g), at(l, p, g)])
        if self.lod or not frame: return
        t = .13 if w < 2 else .18
        def rail(s0, s1, q0, q1, o):
            self.quad([at(s0, q0, o), at(s1, q0, o), at(s1, q1, o), at(s0, q1, o)], frame)
            if s1 - s0 > q1 - q0: self.quad([at(s1, q0, o), at(s1, q0, 0), at(s1, q1, 0), at(s1, q1, o)], frame); self.quad([at(s0, q0, 0), at(s0, q0, o), at(s0, q1, o), at(s0, q1, 0)], frame); self.quad([at(s0, q1, o), at(s1, q1, o), at(s1, q1, 0), at(s0, q1, 0)], frame); self.quad([at(s0, q0, 0), at(s1, q0, 0), at(s1, q0, o), at(s0, q0, o)], frame)
            else: self.quad([at(s1, q0, o), at(s1, q0, 0), at(s1, q1, 0), at(s1, q1, o)], frame); self.quad([at(s0, q0, 0), at(s0, q0, o), at(s0, q1, o), at(s0, q1, 0)], frame)
        rail(-s - t, -s, z, z + h, depth); rail(s, s + t, z, z + h, depth); rail(-s - t, s + t, z + h, z + h + t * 1.2, depth + .02)
        if sill and kind in ('window', 'arched', 'factory', 'shutter', 'modern'): rail(-s - t - .05, s + t + .05, z - .12, z, depth + .10)

    def roof(self, low, high, ridge, tex, along='x', eave=.55, gable=.45, thick=.16, edge='trim', hip=0, soffit='timber'):
        """Gable roof with real thickness over the box low..high (z = wall head). Rests on the walls."""
        x0, y0, _ = low; x1, y1, z = high
        if along == 'x': P = lambda s, t, q: (s, t, q); a0, a1, b0, b1 = x0, x1, y0, y1
        else: P = lambda s, t, q: (x0 + x1 - t if False else t, s, q); a0, a1, b0, b1 = y0, y1, x0, x1
        flip = along != 'x'; m = (b0 + b1) / 2; k = ridge / (m - b0); s0, s1 = a0 - gable, a1 + gable; L = s1 - s0; top = lambda t: z + thick + (ridge if t == m else -eave * k); under = lambda t: top(t) - thick
        def face(q, name, u=None):
            q = q[::-1] if flip else q
            if u: self.strip(q if not flip else [q[1], q[0], q[3], q[2]] if False else q, name, u)
            else: self.quad(q, name) if name in self.kit.sheet.slots else self.strip(q, name, (0, (Vector(q[1]) - Vector(q[0])).length / REPEAT))
        e0, e1 = b0 - eave, b1 + eave; r = (0, L / REPEAT)
        def slope(p, q, tt, name, up):                               # eave edge p..q, U along the ridge
            c = [P(p, tt[0], tt[1]), P(q, tt[0], tt[1]), P(q, m, tt[2]), P(p, m, tt[2])]; c = c if up else [c[1], c[0], c[3], c[2]]; self.strip(c, name, r)
        front = not flip
        slope(s0, s1, (e0, top(b0), top(m)), tex, front); slope(s0, s1, (e1, top(b1), top(m)), tex, not front)
        slope(s0, s1, (e0, under(b0), under(m)), soffit, not front); slope(s0, s1, (e1, under(b1), under(m)), soffit, front)
        for t, o in ((e0, front), (e1, not front)): c = [P(s0, t, under(b0)), P(s1, t, under(b0)), P(s1, t, top(b0)), P(s0, t, top(b0))]; self.quad(c if o else [c[1], c[0], c[3], c[2]], edge)
        for s, o in ((s0, not front), (s1, front)):
            for t in (e0, e1): c = [P(s, t, under(b0) - .08), P(s, m, under(m) - .08), P(s, m, top(m) + .02), P(s, t, top(b0) + .02)]; good = o if t == e0 else not o; self.quad(c if good else [c[1], c[0], c[3], c[2]], edge)
        if self.lod: return                                            # far roofs keep underside and edges, or they look hollow from the street
        cap = .16; c = [(s0, m - cap, top(m) - cap * k * .7), (s1, m - cap, top(m) - cap * k * .7), (s1, m, top(m) + .07), (s0, m, top(m) + .07)]; self.quad([P(*q) for q in (c if front else [c[1], c[0], c[3], c[2]])], 'stonecap'); c = [(s, 2 * m - t, q) for s, t, q in c]; self.quad([P(*q) for q in ([c[1], c[0], c[3], c[2]] if front else c)], 'stonecap')

    def house(self, low, high, ridge, wall, roof, base='rubble', along='x', plinth=.55, openings=None, trim='trim', eave=.55, gable=.45, corners=True, gable_wall=None, skip=(), skirt=SKIRT, frame='trim'):
        """Complete gabled building: skirted plinth, walls, corner boards, openings, thick roof. Faces: front, right, back, left."""
        x0, y0, z0 = low; x1, y1, z1 = high; faces = {'front': ((x0, y0), (x1, y0)), 'right': ((x1, y0), (x1, y1)), 'back': ((x1, y1), (x0, y1)), 'left': ((x0, y1), (x0, y0))}; e = .10
        if plinth:
            for a, b in (((x0 - e, y0 - e), (x1 + e, y0 - e)), ((x1 + e, y0 - e), (x1 + e, y1 + e)), ((x1 + e, y1 + e), (x0 - e, y1 + e)), ((x0 - e, y1 + e), (x0 - e, y0 - e))): self.wall(a, b, z0 - skirt, z0 + plinth, base)
            self.flat(x0 - e, y0 - e, x1 + e, y1 + e, z0 + plinth, 'stonecap' if 'stonecap' in self.kit.sheet.slots else base)
        for name, (a, b) in faces.items():
            if name in skip: continue
            self.wall(a, b, z0 + plinth, z1, wall)
        for name in (('left', 'right') if along == 'x' else ('front', 'back')):
            a, b = faces[name]; self.tri((*a, z1), (*b, z1), ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z1 + ridge), gable_wall or wall)
        if corners and not self.lod:
            for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)): w = .09; self.block((x - w, y - w, z0 + plinth), (x + w, y + w, z1), trim)
        self.roof((x0, y0, 0), (x1, y1, z1), ridge, roof, along, eave, gable, edge=trim)
        for name, items in (openings or {}).items():
            for item in items: self.opening(*faces[name], item[0], item[1], z0 + item[2], item[3], item[4], frame=frame if item[0] != 'dark' else None)

    def frame_shed(self, low, high, ridge, roof, bays=2, along='x', w=.26, brace=1.0, pad='stonecap', eave=.6, tie=True, gable=.4, sides=(0, 1)):
        """Open shed: posts on pads, wall plates, tie beams, knee braces, king posts, thick roof resting on the plates."""
        x0, y0, _ = low; x1, y1, z = high; P = (lambda s, t, q: (s, t, q)) if along == 'x' else (lambda s, t, q: (t, s, q)); a0, a1, b0, b1 = (x0, x1, y0, y1) if along == 'x' else (y0, y1, x0, x1); m = (b0 + b1) / 2; n = bays if not self.lod else 1
        for t in (b0, b1): self.beam(P(a0 - .2, t, z - w / 2), P(a1 + .2, t, z - w / 2), w)
        for i in range(n + 1):
            s = a0 + (a1 - a0) * i / n
            for side, t in enumerate((b0, b1)):
                if side not in sides: continue
                self.post(*P(s, t, 0)[:2], z - w, w)
                if self.lod: continue
                if i < n: self.beam(P(s, t, z - w - brace), P(s + brace, t, z - w), w * .6, caps=False)
                if i > 0: self.beam(P(s, t, z - w - brace), P(s - brace, t, z - w), w * .6, caps=False)
                q = 1 if t == b0 else -1; self.beam(P(s, t, z - w - brace), P(s, t + q * brace, z - w), w * .6, caps=False)
            if tie and not self.lod: self.beam(P(s, b0, z - w / 2), P(s, b1, z - w / 2), w * .9); self.beam(P(s, m, z), P(s, m, z + ridge - .1), w * .7, caps=False)
        self.roof((x0, y0, 0), (x1, y1, z), ridge, roof, along, eave, gable, edge='timber' if 'trim' not in self.kit.sheet.slots else 'trim')

    def chimney(self, x, y, z0, z1, w=.9, tex='brick', crown=True, taper=.72, sides=None):
        """Square stack for houses; a round factory stack when sides is given. Returns the top."""
        if sides:
            n = max(1, round((z1 - z0) / 6)) if not self.lod else 1; m = sides if not self.lod else 6; low, high = self.kit.sheet.row(tex); rise = SKINS[tex][2]
            rows = max(1, round((z1 - z0) / (rise * 2.2))) if not self.lod else 2; r = lambda q: w / 2 * (1 - (1 - taper) * (q - z0) / (z1 - z0))
            for k in range(rows):
                p, q = z0 + (z1 - z0) * k / rows, z0 + (z1 - z0) * (k + 1) / rows
                for i in range(m): t0, t1 = math.tau * i / m, math.tau * (i + 1) / m; self.add([(x + math.cos(t0) * r(p), y + math.sin(t0) * r(p), p), (x + math.cos(t1) * r(p), y + math.sin(t1) * r(p), p), (x + math.cos(t1) * r(q), y + math.sin(t1) * r(q), q), (x + math.cos(t0) * r(q), y + math.sin(t0) * r(q), q)], [(i * .11, low), ((i + 1) * .11, low), ((i + 1) * .11, high), (i * .11, high)])
            if crown: self.bar((x, y, z1 - 1.0), (x, y, z1 - .6), w * taper * 1.28, 'stonecap', m, True); self.bar((x, y, z1 - .02), (x, y, z1 + .25), w * taper * 1.12, 'stonecap', m, True, 'dark')
        else:
            self.block((x - w / 2, y - w / 2, z0), (x + w / 2, y + w / 2, z1), tex, 'dark')
            if crown and not self.lod: e = .08; self.block((x - w / 2 - e, y - w / 2 - e, z1 - .3), (x + w / 2 + e, y + w / 2 + e, z1 - .08), 'stonecap', 'stonecap'); self.block((x - w * .28, y - w * .28, z1 - .08), (x + w * .28, y + w * .28, z1 + .22), tex, 'dark')
        return (x, y, z1 + .3)

    def heap(self, centre, rx, ry, height, tex, sides=10, seed=1, rings=2):
        if tex not in self.kit.sheet.skins: return super().heap(centre, rx, ry, height, tex, sides, seed, rings)
        rng = np.random.default_rng(seed); c = Vector(centre); jag = rng.uniform(.88, 1.1, sides); ring = []
        for k in range(rings + 1): f = 1 - k / (rings + .35); ring.append([c + Vector((math.cos(math.tau * i / sides) * rx * f * jag[i], math.sin(math.tau * i / sides) * ry * f * jag[i], height * 1.04 * (1 - f) ** .92 * (rng.uniform(.95, 1.05) if k else 0))) for i in range(sides)])
        step = math.tau * (rx + ry) / 2 / sides / REPEAT; row = self.kit.sheet.row(tex); rise = SKINS[tex][2] * 1.6
        for low, high in zip(ring, ring[1:]):
            for i in range(sides):                                    # U narrows with the ring, so grains keep their size up to the crown
                j = (i + 1) % sides; wide, slim = (low[j] - low[i]).length / REPEAT / 2, (high[j] - high[i]).length / REPEAT / 2; m = (i + .5) * step; v = row[0] + (row[1] - row[0]) * min(1, (high[i] - low[i]).length / rise); self.add([low[i], low[j], high[j], high[i]], [(m - wide, row[0]), (m + wide, row[0]), (m + slim, v), (m - slim, v)])
        top = c + Vector((0, 0, max(p.z for p in ring[-1]) - c.z + height * .035))
        for i in range(sides): p, q = ring[-1][i], ring[-1][(i + 1) % sides]; wide = (q - p).length / REPEAT / 2; m = (i + .5) * step; self.add([p, q, top], [(m - wide, row[0]), (m + wide, row[0]), (m, row[0] + (row[1] - row[0]) * min(1, (top - p).length / rise))])

    def log(self, a, b, w): self.bar(a, b, w, 'bark', 7 if not self.lod else 4, True, 'logend', taper=.9)

    def stairs(self, a, b, w, steps, tex='timber'):
        """Straight open stair from the ground point a to the landing edge b."""
        a, b = Vector(a), Vector(b); d = Vector((b.x - a.x, b.y - a.y, 0)).normalized(); s = Vector((-d.y, d.x, 0)) * w / 2
        for q in (-1, 1): self.beam(a + s * q - Vector((0, 0, .3)), b + s * q - Vector((0, 0, .12)), .09, tex, caps=False, h=.24)
        for i in range(1, steps + 1) if not self.lod else (): p = a.lerp(b, i / (steps + 1)); self.strip([p - s - d * .14 if False else tuple(p - s + d * -.14), tuple(p + s * -1 + d * .14), tuple(p + s + d * .14), tuple(p + s - d * .14)][::1], 'timber', (0, w / REPEAT)); 

    def railing(self, a, b, z, posts=4):
        a, b = Vector((*a, z)), Vector((*b, z))
        if self.lod: return
        for i in range(posts + 1): p = a.lerp(b, i / posts); self.beam(p, p + Vector((0, 0, 1.0)), .08, 'timber', caps=False)
        for h in (.52, 1.0): self.beam(a + Vector((0, 0, h)), b + Vector((0, 0, h)), .07, 'timber', caps=False)

    def track(self, a, b, z=0, gauge=1.0, deck=False):
        a, b = Vector((*a, z)), Vector((*b, z)); d = (b - a).normalized(); s = Vector((-d.y, d.x, 0)) * gauge / 2; up = Vector((0, 0, .17))
        for q in (-1, 1): self.bar(a + s * q + up, b + s * q + up, .09, 'steel', 4 if not self.lod else 3, not self.lod)
        if self.lod: return
        n = max(2, round((b - a).length / 1.0))
        for i in range(n + 1): c = a.lerp(b, i / n) + Vector((0, 0, .02)); self.beam(c - s * 1.7, c + s * 1.7, .18, 'timber', bottom=False, h=.2 if not deck else .12)

    def water(self, corners, metres, moves=None):
        """Water surface; corners a, b, c, d with the flow from ab towards dc... U runs a -> d."""
        a, b, c, d = corners; low, high = self.kit.sheet.row('water'); u = max(1, round(metres / 5)); self.add([a, b, c, d], [(0, low), (0, high), (u, high), (u, low)], moves)


def tex_cap(kit, tex): return ('logend' if 'logend' in kit.sheet.slots else 'timber') if tex in ('timber', 'pine') else tex


class ArchKit(Kit):
    def __init__(self, lod, glass=False, clip=False): super().__init__(); self.lod = lod; self.sheet = None; self.size, self.compact, self.same, self.far_caps = 384, False, False, False; self.panes = [] if glass else None; self.clip = clip; self.base = Arch(self, STILL)

    def use(self, skins, cells=(), plain=(), facade=0):
        need = ['stonecap', 'dark', 'trim']; self.sheet = Sheet(skins, cells, list(dict.fromkeys([*plain, *need])), facade, self.size, self.compact, bool(self.lod) and not self.same); return self.base

    def region(self, name): return self.sheet.region(name)

    def part(self, name, *args, **kw): super().part(name, *args, **kw); old = self.parts[name]; self.parts[name] = Arch(self, old.move); return self.parts[name]
