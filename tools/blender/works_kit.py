"""Authored geometry, shared atlas and baked motion for animated models (docs/studio/NETWORK_AND_INDUSTRY_DESIGN.md, D).

A recipe gets a Kit and draws static parts with kit.base and moving parts with kit.part(name, ...). Source axes: +Z up,
front -Y, metres. `bake` joins everything into one mesh and writes the motion contract into vertex attributes in RUNTIME
axes (x, z, -y): _RF_PIVOT vec3, _RF_AXIS vec3, _RF_ANIM vec4 (kind, rate, amplitude, phase), _RF_SLEW vec4
(pivot x, pivot z, rate, amplitude). ASSET_PIPELINE.md holds the full contract.
"""
import bpy, json, math, struct
import numpy as np
from mathutils import Vector

KINDS = {'static': 0, 'spin': 1, 'swing': 2, 'slide': 3, 'bob': 4, 'scroll': 5, 'flicker': 6, 'reveal': 7}
STILL = {'pivot': (0, 0, 0), 'axis': (0, 0, 0), 'anim': (0, 0, 0, 0), 'slew': (0, 0, 0, 0)}
FIELDS = (('_RF_PIVOT', 'FLOAT_VECTOR', 3, 'pivot'), ('_RF_AXIS', 'FLOAT_VECTOR', 3, 'axis'), ('_RF_ANIM', 'FLOAT_COLOR', 4, 'anim'), ('_RF_SLEW', 'FLOAT_COLOR', 4, 'slew'))


def runtime(v): return (v[0], v[2], -v[1])


def motion(kind, pivot=(0, 0, 0), axis=(0, 0, 1), rate=0, amplitude=0, phase=0, slew=None):
    """One motion in source axes -> attribute values in runtime axes. slew: (pivot, rate, amplitude), the outer turn about the vertical; the jib it belongs to is a swing with phase 0."""
    axis = Vector(axis).normalized(); s = (slew[0][0], -slew[0][1], slew[1], slew[2]) if slew else (0, 0, 0, 0)
    return {'pivot': runtime(pivot), 'axis': runtime(axis), 'anim': (KINDS[kind], rate, amplitude, phase), 'slew': s}


def write_motion(mesh, values):
    """values: one motion dict per vertex."""
    # Blender exports its render colour as COLOR_0. Without this decoy that is the first four-value motion attribute.
    if 'RF_Decoy' not in mesh.attributes: mesh.attributes.new('RF_Decoy', 'FLOAT_COLOR', 'POINT')
    for name, kind, size, key in FIELDS:
        if name in mesh.attributes: mesh.attributes.remove(mesh.attributes[name])
        layer = mesh.attributes.new(name, kind, 'POINT'); layer.data.foreach_set('vector' if size == 3 else 'color', np.array([v[key] for v in values], np.float32).ravel())
    mesh.color_attributes.render_color_index = mesh.color_attributes.find('RF_Decoy')


def pack_motion(path):
    """Store the motion accessors sparsely: still vertices are zero and need no bytes. Loaders expand them to full arrays."""
    raw = path.read_bytes(); size = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + size]); binary = raw[28 + size:]; views, blob = [], bytearray()
    def store(data, source=None):
        blob.extend(b'\0' * (-len(blob) % 4)); view = {k: v for k, v in (source or {}).items() if k not in ('byteOffset', 'byteLength')}; views.append({**view, 'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)}); blob.extend(data); return len(views) - 1
    def read(index): view = doc['bufferViews'][index]; start = view.get('byteOffset', 0); return binary[start:start + view['byteLength']]
    moving = {index for mesh in doc['meshes'] for primitive in mesh['primitives'] for name, index in primitive['attributes'].items() if name.startswith('_RF_')}; moved = {}
    for index, accessor in enumerate(doc['accessors']):
        if index in moving:
            width = {'VEC3': 3, 'VEC4': 4}[accessor['type']]; assert accessor['componentType'] == 5126; values = np.frombuffer(read(accessor['bufferView']), np.float32, accessor['count'] * width, accessor.get('byteOffset', 0)).reshape(-1, width); used = np.nonzero(np.abs(values).max(axis=1) > 0)[0]
            for key in ('bufferView', 'byteOffset', 'min', 'max', 'sparse'): accessor.pop(key, None)
            if len(used): accessor['sparse'] = {'count': len(used), 'indices': {'bufferView': store(used.astype(np.uint16 if accessor['count'] < 65536 else np.uint32).tobytes()), 'componentType': 5123 if accessor['count'] < 65536 else 5125}, 'values': {'bufferView': store(values[used].tobytes())}}
            else: accessor['sparse'] = {'count': 1, 'indices': {'bufferView': store(np.zeros(1, np.uint16).tobytes()), 'componentType': 5123}, 'values': {'bufferView': store(np.zeros(width, np.float32).tobytes())}}
        elif 'bufferView' in accessor:
            old = accessor['bufferView']; moved[old] = moved[old] if old in moved else store(read(old), doc['bufferViews'][old]); accessor['bufferView'] = moved[old]
    for image in doc.get('images', []): image['bufferView'] = store(read(image['bufferView']), doc['bufferViews'][image['bufferView']])
    blob.extend(b'\0' * (-len(blob) % 4)); doc['bufferViews'] = views; doc['buffers'] = [{'byteLength': len(blob)}]; text = json.dumps(doc, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(blob), b'BIN\0') + blob)


def plain(path, folder):
    """Copy without motion attributes: Blender 4.0.2 exports them, but its own glTF importer stops on mixed VEC3 and VEC4 custom attributes."""
    raw = path.read_bytes(); size = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + size])
    if b'_RF_ANIM' not in raw[:20 + size]: return path
    for mesh in doc['meshes']:
        for primitive in mesh['primitives']: primitive['attributes'] = {k: v for k, v in primitive['attributes'].items() if not k.startswith('_RF_')}
    text = json.dumps(doc, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4); rest = raw[20 + size:]; copy = folder / ('plain_' + path.name); copy.write_bytes(struct.pack('<4sII', b'glTF', 2, 20 + len(text) + len(rest)) + struct.pack('<I4s', len(text), b'JSON') + text + rest); return copy


# ---------- atlas ----------
# v from the bottom: belt row 1/16, water row 1/16 (both run the full width, so U can scroll), eight or more slots 1/8, then either the
# baked facade of a generated body or twelve large patterns.
BODY = .25
SLOTS = ('timber', 'pine', 'iron', 'steel', 'rope', 'fire', 'coal', 'brick')
LARGE = ('bricks', 'boards', 'stone', 'slate', 'corrugated', 'coalheap', 'gravel', 'bark', 'concrete', 'redtile', 'planks', 'straw')
TONE = {'timber': (.40, .32, .24), 'pine': (.68, .54, .36), 'iron': (.17, .165, .16), 'steel': (.52, .54, .55), 'rope': (.50, .43, .31), 'fire': (1.0, .52, .14), 'coal': (.10, .10, .105), 'brick': (.52, .27, .20),
        'red': (.50, .16, .12), 'white': (.82, .80, .74), 'green': (.20, .32, .24), 'glass': (.12, .17, .19), 'lamp': (.98, .86, .56), 'ore': (.42, .24, .17), 'sand': (.70, .60, .43), 'canvas': (.66, .60, .48), 'yellow': (.74, .55, .16), 'fish': (.58, .64, .66),
        'bricks': (.54, .28, .21), 'boards': (.50, .41, .31), 'stone': (.47, .45, .41), 'slate': (.24, .26, .28), 'corrugated': (.46, .48, .48), 'coalheap': (.11, .11, .115), 'gravel': (.50, .47, .43), 'bark': (.45, .35, .26), 'logend': (.72, .56, .36), 'concrete': (.57, .55, .51), 'redtile': (.55, .26, .17), 'planks': (.62, .49, .33), 'straw': (.74, .61, .33), 'dark': (.07, .07, .07)}


def pattern(name, n, rng):
    tone = np.array(TONE[name]); image = np.ones((n, n, 3)) * tone; y, x = np.mgrid[0:n, 0:n] / n
    if name in ('bricks', 'brick', 'stone'):
        rows, columns = (8, 4) if name != 'stone' else (5, 3); r = (y * rows).astype(int); shift = (r % 2) * .5; c = ((x * columns + shift) % columns).astype(int); tint = rng.uniform(.76, 1.16, (rows, columns)); image *= tint[r, c][..., None]
        joint = ((y * rows) % 1 < .13) | (((x * columns + shift) % 1) < .07); image[joint] = (.42, .38, .33) if name != 'stone' else (.30, .29, .27)
    elif name in ('boards', 'planks', 'timber', 'pine', 'red', 'green', 'white'):
        along, over = (x, y) if name == 'boards' or name in ('red', 'green', 'white') else (y, x); k = 6; b = (along * k).astype(int) % k; image *= rng.uniform(.84, 1.12, k)[b][..., None]; image[(along * k) % 1 < .08] *= .5
        image *= 1 + .05 * np.sin(over * 23 + b * 2.1)[..., None]
    elif name in ('slate', 'redtile'):
        rows, columns = 8, 6; r = (y * rows).astype(int); c = ((x * columns + (r % 2) * .5) % columns).astype(int); image *= rng.uniform(.80, 1.18, (rows, columns))[r, c][..., None]; image[(y * rows) % 1 > .84] *= .55
    elif name == 'corrugated': image *= (.86 + .2 * np.sin(x * math.tau * 8))[..., None]; image *= (1 - .3 * rng.random((8, 8)).repeat(n // 8, 0).repeat(n // 8, 1) * (y > .5))[..., None] * np.array((1.05, 1, .95))
    elif name in ('coalheap', 'gravel', 'coal', 'ore', 'sand', 'stoneheap'):
        k = 12; points = rng.random((k * k, 2)); shade = rng.uniform(.55, 1.5, k * k); d = np.stack([(np.minimum(abs(x - p[0]), 1 - abs(x - p[0])) ** 2 + np.minimum(abs(y - p[1]), 1 - abs(y - p[1])) ** 2) for p in points]); order = np.partition(d, 1, axis=0); image *= shade[d.argmin(0)][..., None]; image *= np.clip((order[1] - order[0]) * n * 1.4 + .55, .5, 1.05)[..., None]
    elif name == 'bark': image *= (.86 + .22 * np.sin(x * math.tau * 9 + 2.4 * np.sin(y * 9)))[..., None]
    elif name == 'logend': r = np.hypot(x - .5, y - .5); image *= (.9 + .14 * np.sin(r * 70))[..., None]; image[r > .46] = TONE['bark']
    elif name == 'straw': image *= (.84 + .3 * rng.random((n, n // 4)).repeat(4, 1))[..., None]
    elif name == 'fire': image *= (.7 + .6 * rng.random((8, 8)).repeat(n // 8, 0).repeat(n // 8, 1))[..., None]
    elif name == 'fish': image *= (.7 + .5 * (np.sin(x * math.tau * 5 + np.sin(y * math.tau * 4) * 2) > .2))[..., None]
    return np.clip(image * (1 + rng.normal(0, .035, (n, n, 1))), 0, 1)


def strip(name, w, h, rng):
    """Full-width rows for scroll parts: they tile along U."""
    x = (np.arange(w) + .5) / w
    if name == 'belt':
        image = np.ones((h, w, 3)) * (.13, .12, .115); lumps = rng.random((max(1, h // 4), w // 4)).repeat(4, 1).repeat(4, 0)[:h]; body = np.zeros((h, w), bool); body[h // 5:h - h // 5] = True; image[body] = (.07 + .20 * lumps[body] ** 3)[..., None] * np.array((1, .97, .93)); image[:, (x * 16 % 1) < .09] = (.30, .27, .23); return image
    wave = .5 + .5 * np.sin(x * math.tau * 6)[None, :] * np.sin(np.arange(h) / h * 5)[:, None]; return np.clip(np.array((.42, .56, .60)) * (.8 + .5 * wave[..., None]) + rng.normal(0, .04, (h, w, 1)), 0, 1)


def slot_names(slots): return tuple(slots) + tuple(n for n in SLOTS if n not in slots)[:max(0, 8 - len(slots))]   # eight or more, sharing the row equally


def region(name, slots, body):
    e = .006
    if name in ('belt', 'water'): row = ('belt', 'water').index(name); return (0, row / 16 + .008, 1, (row + 1) / 16 - .008)
    names = slot_names(slots)
    if name in names: i, n = names.index(name), len(names); return (i / n + e, .125 + e, (i + 1) / n - e, .25 - e)
    if body or name not in LARGE: raise KeyError(f'{name} is not in the atlas; add it to "slots"')
    row, column = divmod(LARGE.index(name), 4); return (column / 4 + e, .25 + row / 4 + e, (column + 1) / 4 - e, .5 + row / 4 - e)


def compose(size, slots, body=None):
    """rgb image (top row first), body: baked facade of any square size or None."""
    n = 512; rng = np.random.default_rng(11); image = np.zeros((n, n, 3)); put = lambda x0, v0, part: image.__setitem__((slice(n - v0 - part.shape[0], n - v0), slice(x0, x0 + part.shape[1])), part)
    put(0, 0, strip('belt', n, n // 16, rng)); put(0, n // 16, strip('water', n, n // 16, rng))
    names = slot_names(slots)
    for i, name in enumerate(names): a, b = round(i * n / len(names)), round((i + 1) * n / len(names)); put(a, n // 8, pattern(name, n // 8, rng)[:, :b - a])
    if body is None:
        for i, name in enumerate(LARGE): row, column = divmod(i, 4); put(column * n // 4, n // 4 + row * n // 4, pattern(name, n // 4, rng))
    else:
        h, w, _ = body.shape; rows = ((np.arange(n * 3 // 4) + .5) * h / (n * 3 // 4)).astype(int); high = body
        while high.shape[1] > n: high = (high[:, ::2] + high[:, 1::2]) / 2
        if high.shape[1] < n: high = high[:, ((np.arange(n) + .5) * high.shape[1] / n).astype(int)]
        cells = np.minimum((np.arange(h) * (n * 3 // 4) // h), n * 3 // 4 - 1); out = np.zeros((n * 3 // 4, n, 3)); count = np.bincount(cells, minlength=n * 3 // 4); np.add.at(out, cells, high); filled = count > 0; out[filled] /= count[filled][:, None, None]; out[~filled] = high[rows[~filled]]; put(0, n // 4, out)
    while image.shape[0] > size and image.shape[0] % 2 == 0: image = (image[::2, ::2] + image[1::2, ::2] + image[::2, 1::2] + image[1::2, 1::2]) / 4
    return image


# ---------- geometry ----------
class Part:
    def __init__(self, kit, move): self.kit, self.move = kit, move; self.verts, self.faces, self.uvs, self.moves = [], [], [], []

    def add(self, corners, uvs, moves=None):
        base = len(self.verts); self.verts += [tuple(c) for c in corners]; self.faces.append(tuple(range(base, base + len(corners)))); self.uvs += uvs; self.moves += moves or [self.move] * len(corners)

    def quad(self, corners, tex, span=(0, 0, 1, 1), moves=None):
        u0, v0, u1, v1 = self.kit.region(tex); a, b, c, d = span; n = len(corners)
        at = [(a, b), (c, b), (c, d), (a, d)] if n == 4 else [(a, b), (c, b), ((a + c) / 2, d)] if n == 3 else [(.5 + .5 * math.cos(math.tau * i / n), .5 + .5 * math.sin(math.tau * i / n)) for i in range(n)]
        self.add(corners, [(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v) for u, v in at], moves)

    def panel(self, corners, tex, tile=0):
        """Large quad, split into cells of about `tile` metres so a pattern repeats instead of stretching."""
        a, b, c, d = (Vector(p) for p in corners); nx = max(1, round((b - a).length / tile)) if tile else 1; ny = max(1, round((d - a).length / tile)) if tile else 1; at = lambda u, v: (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
        for i in range(nx):
            for j in range(ny): self.quad([at(i / nx, j / ny), at((i + 1) / nx, j / ny), at((i + 1) / nx, (j + 1) / ny), at(i / nx, (j + 1) / ny)], tex)

    def box(self, low, high, tex, bottom=False, top=None, tile=0):
        x0, y0, z0 = low; x1, y1, z1 = high
        for q in ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)]): self.panel(q, tex, tile)
        self.panel([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], top or tex, tile)
        if bottom: self.quad([(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], tex)

    def bar(self, a, b, width, tex, sides=4, caps=False, cap=None, taper=1, ends=None, spin=0):
        """Prism from a to b. ends: motions of the two ends, so a rope can stretch between two moving parts."""
        a, b = Vector(a), Vector(b); axis = (b - a).normalized(); up = Vector((0, 0, 1)) if abs(axis.z) < .95 else Vector((0, 1, 0)); u = axis.cross(up).normalized(); v = axis.cross(u); r = width / 2 / math.cos(math.pi / sides) if sides == 4 else width / 2
        off = [(u * math.cos(t) + v * math.sin(t)) * r for t in (math.tau * (i + .5) / sides + spin for i in range(sides))]; moves = [ends[0], ends[0], ends[1], ends[1]] if ends else None
        for i in range(sides): j = (i + 1) % sides; self.quad([a + off[i], a + off[j], b + off[j] * taper, b + off[i] * taper], tex, (i / sides, 0, (i + 1) / sides, 1) if sides > 4 else (0, 0, 1, 1), moves)
        if caps: self.quad([b + o * taper for o in off], cap or tex); self.quad([a + o for o in reversed(off)], cap or tex)

    def wheel(self, centre, axis, radius, width, tex, spokes=6, sides=12, rim=.12, hub=None):
        """Open spoked wheel about axis 'x' or 'y'."""
        c = Vector(centre); ax = Vector((1, 0, 0)) if axis == 'x' else Vector((0, 1, 0)); u = Vector((0, 1, 0)) if axis == 'x' else Vector((1, 0, 0)); v = Vector((0, 0, 1)); at = lambda t, r, s: c + (u * math.cos(t) + v * math.sin(t)) * r + ax * s
        for i in range(sides):
            t0, t1 = math.tau * i / sides, math.tau * (i + 1) / sides; h = width / 2; flip = 1 if ax.dot(u.cross(v)) > 0 else -1
            for q in ([at(t0, radius, -h), at(t1, radius, -h), at(t1, radius, h), at(t0, radius, h)], [at(t0, radius, h), at(t1, radius, h), at(t1, radius - rim, h), at(t0, radius - rim, h)], [at(t0, radius - rim, -h), at(t1, radius - rim, -h), at(t1, radius, -h), at(t0, radius, -h)], [at(t0, radius - rim, h), at(t1, radius - rim, h), at(t1, radius - rim, -h), at(t0, radius - rim, -h)])[:4 if sides > 8 else 3]: self.quad(q if flip > 0 else q[::-1], tex)
        for i in range(spokes): t = math.tau * i / spokes; self.bar(c, at(t, radius - rim / 2, 0), max(.05, rim * .6), tex, 3)
        if hub: self.bar(c - ax * hub, c + ax * hub, rim * 2.2, tex, 6, True)

    def heap(self, centre, rx, ry, height, tex, sides=10, seed=1, rings=2):
        rng = np.random.default_rng(seed); c = Vector(centre); ring = []
        for k in range(rings + 1): f = 1 - k / (rings + .35); ring.append([c + Vector((math.cos(t) * rx * f * j, math.sin(t) * ry * f * j, height * (1 - f) ** .85 * (1 if k else 0))) for t, j in zip([math.tau * i / sides for i in range(sides)], rng.uniform(.88, 1.1, sides))])
        for low, high in zip(ring, ring[1:]):
            for i in range(sides): j = (i + 1) % sides; self.quad([low[i], low[j], high[j], high[i]], tex, (i % 3 / 3, 0, (i % 3 + 1) / 3, 1))
        self.quad(ring[-1], tex)

    def gable(self, low, high, ridge, wall, roof, along='x', eaves=.4, tile=0, roof_tile=0):
        """House body with a gable roof; ridge = roof height above the walls."""
        x0, y0, z0 = low; x1, y1, z1 = high; self.box(low, (x1, y1, z1), wall, tile=tile)
        if along == 'x':
            ym = (y0 + y1) / 2; k = ridge / (ym - y0); zl = z1 - eaves * k; a, b = x0 - eaves, x1 + eaves
            self.panel([(a, y0 - eaves, zl), (b, y0 - eaves, zl), (b, ym, z1 + ridge), (a, ym, z1 + ridge)], roof, roof_tile); self.panel([(b, y1 + eaves, zl), (a, y1 + eaves, zl), (a, ym, z1 + ridge), (b, ym, z1 + ridge)], roof, roof_tile)
            self.quad([(x0, y1, z1), (x0, y0, z1), (x0, ym, z1 + ridge)], wall); self.quad([(x1, y0, z1), (x1, y1, z1), (x1, ym, z1 + ridge)], wall)
        else:
            xm = (x0 + x1) / 2; k = ridge / (xm - x0); zl = z1 - eaves * k; a, b = y0 - eaves, y1 + eaves
            self.panel([(x0 - eaves, b, zl), (x0 - eaves, a, zl), (xm, a, z1 + ridge), (xm, b, z1 + ridge)], roof, roof_tile); self.panel([(x1 + eaves, a, zl), (x1 + eaves, b, zl), (xm, b, z1 + ridge), (xm, a, z1 + ridge)], roof, roof_tile)
            self.quad([(x0, y0, z1), (x1, y0, z1), (xm, y0, z1 + ridge)], wall); self.quad([(x1, y1, z1), (x0, y1, z1), (xm, y1, z1 + ridge)], wall)

    def belt(self, a, b, width, row='belt', repeat=None, thick=.12, frame='iron'):
        """Conveyor or flume from a to b; U runs along the belt, so scroll moves the load from a to b with a negative shift."""
        a, b = Vector(a), Vector(b); d = b - a; side = Vector((-d.y, d.x, 0)).normalized() * width / 2; length = repeat or max(1, round(d.length / 8)); u0, v0, _u1, v1 = self.kit.region(row)
        self.add([a + side, a - side, b - side, b + side], [(0, v1), (0, v0), (length, v0), (length, v1)])
        return a, b, side


class Kit:
    def __init__(self, slots=(), body=False): self.slots, self.body = tuple(slots), body; self.parts = {}; self.table = []; self.empties = {}; self.base = Part(self, STILL); self.still = STILL

    def region(self, name): return region(name, self.slots, self.body)

    def part(self, name, pivot=(0, 0, 0), axis=(0, 0, 1), rate=0, amplitude=0, phase=0, slew=None):
        kind = name.split('_')[0]; move = motion(kind, pivot, axis, rate, amplitude, phase, slew); self.parts[name] = Part(self, move); self.table.append({'name': name, 'kind': kind, **{k: [round(float(x), 4) for x in v] for k, v in move.items()}}); return self.parts[name]

    def empty(self, name, position): self.empties[name] = tuple(position)

    def mesh(self, name, moving=True):
        """All parts as one Blender object with UVs and motion attributes."""
        verts, faces, uvs, moves = [], [], [], []
        for part in (self.base, *self.parts.values()):
            base = len(verts); verts += part.verts; faces += [tuple(i + base for i in f) for f in part.faces]; uvs += part.uvs; moves += part.moves
        data = bpy.data.meshes.new(name); data.from_pydata(verts, [], faces); layer = data.uv_layers.new(name='UVMap')
        for loop in data.loops: layer.data[loop.index].uv = uvs[loop.vertex_index]
        write_motion(data, moves) if moving else None; data.update(); obj = bpy.data.objects.new(name, data); bpy.context.collection.objects.link(obj); return obj
