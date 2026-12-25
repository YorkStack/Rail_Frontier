"""Blender 4.0+: turn one generated raw GLB into contract-conforming LOD0/LOD1 runtime GLBs.

blender --background --factory-startup --python tools/blender/import_generated_asset.py -- \
    tools/blender/generated/<spec>.json <raw-directory> [--only <asset-id>] [--no-sheet]

The raw directory holds <source>/raw.glb for each spec "source". Raw files are never committed.
Source axes +Z up, +Y vehicle forward, metres; the exporter performs the glTF axis conversion once.
See tools/blender/generated/README.md for the spec fields.
"""
import bpy, bmesh, json, math, struct, sys, zlib
import numpy as np
from pathlib import Path
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
ARGS = sys.argv[sys.argv.index('--') + 1:]
SPEC = json.loads(Path(ARGS[0]).read_text()); RAW = Path(ARGS[1])
ONLY = ARGS[ARGS.index('--only') + 1] if '--only' in ARGS else None
WORK = ROOT / 'artifacts/generated-textures'; WORK.mkdir(parents=True, exist_ok=True)
SHEETS = ROOT / 'docs/art/generated'; SHEETS.mkdir(parents=True, exist_ok=True)


# ---------- textures ----------
def srgb_png(path, rgb, limit=256):
    """Write an 8-bit palette PNG (median cut): a third of the RGB size, still PNG."""
    h, w, _ = rgb.shape; flat = np.clip(rgb.reshape(-1, 3) * 255 + .5, 0, 255).astype(np.uint8)
    colours, inverse, counts = np.unique(flat, axis=0, return_inverse=True, return_counts=True)
    inverse = inverse.reshape(-1); boxes = [np.arange(len(colours))]
    def spread(ids): return 0 if len(ids) < 2 else float((np.ptp(colours[ids].astype(float), axis=0)).max()) * math.sqrt(counts[ids].sum())
    scores = [spread(boxes[0])]
    while len(boxes) < limit and max(scores) > 0:
        at = int(np.argmax(scores)); ids = boxes.pop(at); scores.pop(at)
        axis = int(np.argmax(np.ptp(colours[ids].astype(float), axis=0))); order = ids[np.argsort(colours[ids, axis], kind='stable')]
        cut = min(len(order) - 1, max(1, int(np.searchsorted(np.cumsum(counts[order]), counts[order].sum() / 2))))
        for part in (order[:cut], order[cut:]): boxes.append(part); scores.append(spread(part))
    palette = np.zeros((len(boxes), 3), np.uint8); lookup = np.zeros(len(colours), np.uint8)
    for i, ids in enumerate(boxes):
        palette[i] = np.round(np.average(colours[ids], axis=0, weights=counts[ids])); lookup[ids] = i
    index = lookup[inverse].reshape(h, w); raw = b''.join(b'\0' + index[y].tobytes() for y in range(h))
    chunk = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d) & 0xffffffff)
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 3, 0, 0, 0)) + chunk(b'PLTE', palette.tobytes()) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def pixels(image):
    """Image as top-down sRGB float RGB."""
    w, h = image.size; data = np.empty(w * h * 4, np.float32); image.pixels.foreach_get(data)
    return data.reshape(h, w, 4)[::-1, :, :3].copy()   # byte images already hold encoded values


def shrink(rgb, size):
    while rgb.shape[0] > size: rgb = (rgb[::2, ::2] + rgb[1::2, ::2] + rgb[::2, 1::2] + rgb[1::2, 1::2]) / 4
    return rgb


def grade(rgb, out):
    if 'recolor' in out:   # repaint the generated red cladding only; trim, roof and stone keep their texels
        target = np.array(out['recolor']); r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
        red = np.clip(((r - np.maximum(g, b)) / np.maximum(r, .02) - .28) / .17, 0, 1) * np.clip((.22 - np.abs(g - b)) / .1, 0, 1)
        light = rgb.max(axis=2); core = np.median(light[red > .9]) if (red > .9).any() else .5
        painted = np.clip(target * (light / core)[..., None] ** .8, 0, 1)
        if 'retrim' in out:
            pale = np.clip((light - .5) / .12, 0, 1) * np.clip((.2 - (light - rgb.min(axis=2))) / .06, 0, 1) * (1 - red); rgb = rgb * (1 - pale[..., None]) + np.clip(np.array(out['retrim']) * light[..., None] / .92, 0, 1) * pale[..., None]
        rgb = rgb * (1 - red[..., None]) + painted * red[..., None]
    rgb = rgb ** out.get('gamma', 1); grey = rgb.mean(axis=2, keepdims=True)
    colour = np.clip((rgb.max(axis=2, keepdims=True) - rgb.min(axis=2, keepdims=True) - .03) / .07, 0, 1)   # bark stays neutral
    rgb = (grey + (rgb - grey) * out.get('saturation', 1)) * (1 + (np.array(out.get('tint', [1, 1, 1])) - 1) * (colour if 'neutral' in out else 1))
    return np.clip(rgb * (1 - (1 - np.array(out.get('neutral', [1, 1, 1]))) * (1 - colour)), 0, 1)


def material(name, path=None, colour=(1, 1, 1), roughness=.9, normal=None):
    value = bpy.data.materials.new(name); value.name = name; value.use_nodes = True; shader = value.node_tree.nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = roughness; shader.inputs['Metallic'].default_value = 0
    if path:
        image = bpy.data.images.load(str(path)); image.pack(); node = value.node_tree.nodes.new('ShaderNodeTexImage'); node.image = image
        value.node_tree.links.new(node.outputs['Color'], shader.inputs['Base Color'])
    else: shader.inputs['Base Color'].default_value = (*colour, 1)
    if normal:
        image = bpy.data.images.load(str(normal)); image.colorspace_settings.name = 'Non-Color'; image.pack(); node = value.node_tree.nodes.new('ShaderNodeTexImage'); node.image = image; bump = value.node_tree.nodes.new('ShaderNodeNormalMap'); bump.inputs['Strength'].default_value = .6
        value.node_tree.links.new(node.outputs['Color'], bump.inputs['Color']); value.node_tree.links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    value.use_backface_culling = True
    return value


# ---------- geometry ----------
def reset():
    for collection in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.lights, bpy.data.cameras):
        for item in list(collection): collection.remove(item)
    bpy.context.scene.unit_settings.system = 'METRIC'; bpy.context.scene.unit_settings.scale_length = 1


def activate(obj):
    bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True); bpy.context.view_layer.objects.active = obj


def triangles(obj): return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def bounds(obj):
    co = np.array([v.co for v in obj.data.vertices]); return co.min(axis=0), co.max(axis=0)


def load(source):
    bpy.ops.import_scene.gltf(filepath=str(RAW / source / 'raw.glb')); meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for obj in meshes: world = obj.matrix_world.copy(); obj.parent = None; obj.matrix_world = Matrix(); obj.data.transform(world)
    for obj in list(bpy.context.scene.objects):
        if obj.type != 'MESH': bpy.data.objects.remove(obj)
    activate(meshes[0])
    for obj in meshes: obj.select_set(True)
    if len(meshes) > 1: bpy.ops.object.join()
    obj = bpy.context.object; image = next(n.image for m in obj.data.materials for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.outputs['Color'].links and any(l.to_socket.name == 'Base Color' for l in n.outputs['Color'].links))
    rgb = pixels(image); mesh = bmesh.new(); mesh.from_mesh(obj.data); bmesh.ops.remove_doubles(mesh, verts=mesh.verts, dist=1e-5); mesh.to_mesh(obj.data); mesh.free()
    relief = next((n.image for m in obj.data.materials for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image.name.startswith('Normal')), None); relief = pixels(relief) if relief else None
    obj.data.materials.clear(); return obj, rgb, relief


def fit(obj, out):
    for axis, low, high in out.get('clamp', []):                    # flatten stray protrusions, raw units before rotation
        for vertex in obj.data.vertices: vertex.co[axis] = min(high, max(low, vertex.co[axis]))
    if 'tile' in out:                                               # lengthen a vehicle by repeating one bay instead of stretching it
        axis, a, b, count = out['tile']; base = obj.data.copy(); mesh = bmesh.new(); normal = [0, 0, 0]; normal[axis] = 1; step = b - a
        def slab(low, high, shift):
            piece = bmesh.new(); piece.from_mesh(base)
            for at, inner in ((low, True), (high, False)):
                if at is not None: plane = [0, 0, 0]; plane[axis] = at; bmesh.ops.bisect_plane(piece, geom=piece.verts[:] + piece.edges[:] + piece.faces[:], plane_co=plane, plane_no=normal, clear_inner=inner, clear_outer=not inner)
            move = [0, 0, 0]; move[axis] = shift; bmesh.ops.translate(piece, verts=piece.verts, vec=move); data = bpy.data.meshes.new('slab'); piece.to_mesh(data); piece.free(); mesh.from_mesh(data)
        slab(None, a, 0); slab(b, None, step * (count - 1))
        for index in range(count): slab(a, b, step * index)
        bmesh.ops.remove_doubles(mesh, verts=mesh.verts, dist=1e-4); mesh.to_mesh(obj.data); mesh.free()
    if 'mirror' in out:                                             # replace a flawed half by the reflection of the good one
        axis, keep = out['mirror']; normal = [0, 0, 0]; normal[axis] = keep; mesh = bmesh.new(); mesh.from_mesh(obj.data); bmesh.ops.bisect_plane(mesh, geom=mesh.verts[:] + mesh.edges[:] + mesh.faces[:], plane_co=(0, 0, 0), plane_no=normal, clear_inner=True); mesh.to_mesh(obj.data); mesh.free()
        flip = [1, 1, 1, 1]; flip[axis] = -1; twin = obj.data.copy(); twin.transform(Matrix.Diagonal(flip)); twin.flip_normals(); mesh = bmesh.new(); mesh.from_mesh(obj.data); mesh.from_mesh(twin); bmesh.ops.remove_doubles(mesh, verts=mesh.verts, dist=1e-4); mesh.to_mesh(obj.data); mesh.free()
    rx, ry, rz = (math.radians(a) for a in out.get('rotate', [0, 0, 0]))
    obj.data.transform(Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X'))
    lo, hi = bounds(obj); size = hi - lo; want = out['size']      # [x, y, z] metres, null = keep proportion of z
    scale = [(want[i] / size[i]) if want[i] else want[2] / size[2] for i in range(3)]; centre = (lo + hi) / 2
    if out.get('pivot') == 'trunk':                                 # stand trees on their stem, not their crown centre
        foot = np.array([v.co for v in obj.data.vertices if v.co.z < lo[2] + size[2] * .03]); centre = (foot.min(axis=0) + foot.max(axis=0)) / 2
    x, y, z = out.get('offset', [0, 0, 0])
    obj.data.transform(Matrix.Translation((x, y, z)) @ Matrix.Diagonal((*scale, 1)) @ Matrix.Translation((-centre[0], -centre[1], -lo[2])))


def cut_ground(obj, sink):
    """Sink the lowest part into the ground and slice it off so rocks sit flush."""
    mesh = bmesh.new(); mesh.from_mesh(obj.data); bmesh.ops.bisect_plane(mesh, geom=mesh.verts[:] + mesh.edges[:] + mesh.faces[:], plane_co=(0, 0, sink), plane_no=(0, 0, 1), clear_inner=True)
    mesh.to_mesh(obj.data); mesh.free(); obj.data.transform(Matrix.Translation((0, 0, -sink)))


def decimate(obj, target):
    activate(obj)
    for _ in range(4):
        count = triangles(obj)
        if count <= target: break
        modifier = obj.modifiers.new('budget', 'DECIMATE'); modifier.ratio = target / count * .995; modifier.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier=modifier.name)


def thin(obj, rule, lod):
    """Spend fewer triangles on one over-tessellated region (box in final metres) before the global budget."""
    low, high = rule['box']; inside = [v.index for v in obj.data.vertices if all(low[i] <= v.co[i] <= high[i] for i in range(3))]
    if lod and rule.get('dropInLod1'):
        mesh = bmesh.new(); mesh.from_mesh(obj.data); mesh.verts.ensure_lookup_table(); bmesh.ops.delete(mesh, geom=[mesh.verts[i] for i in inside], context='VERTS'); mesh.to_mesh(obj.data); mesh.free(); return
    group = obj.vertex_groups.new(name='thin'); group.add(inside, 1, 'REPLACE'); activate(obj)
    modifier = obj.modifiers.new('thin', 'DECIMATE'); modifier.vertex_group = 'thin'; modifier.vertex_group_factor = 10; modifier.ratio = rule['ratio']; bpy.ops.object.modifier_apply(modifier=modifier.name); obj.vertex_groups.clear(); print('RF_THIN', len(inside), triangles(obj))


def shade(obj, angle):
    activate(obj)
    for polygon in obj.data.polygons: polygon.use_smooth = True
    obj.data.use_auto_smooth = angle < 180; obj.data.auto_smooth_angle = math.radians(angle)


def sampler(obj, rgb):
    """ray(origin, direction) -> (point, normal, texel colour) on the textured mesh."""
    tree = BVHTree.FromObject(obj, bpy.context.evaluated_depsgraph_get()); uvs = obj.data.uv_layers.active.data; h, w, _ = rgb.shape
    def ray(origin, direction):
        point, normal, face, _distance = tree.ray_cast(origin, direction)
        if point is None: return None
        loops = obj.data.polygons[face].loop_indices[:3]; a, b, c = (obj.data.vertices[obj.data.loops[l].vertex_index].co for l in loops)
        n = (b - a).cross(c - a); area = n.dot(n)
        if area == 0: return None
        wa = (b - point).cross(c - point).dot(n) / area; wb = (c - point).cross(a - point).dot(n) / area; wc = 1 - wa - wb
        uv = uvs[loops[0]].uv * wa + uvs[loops[1]].uv * wb + uvs[loops[2]].uv * wc
        return point, normal, rgb[int((1 - uv.y % 1) * h) % h, int((uv.x % 1) * w) % w]
    return ray


def tree_shell(obj, rgb, rule):
    """Strategic tree: a jagged closed shell whose silhouette and texture are ray-sampled from the full tree."""
    ray = sampler(obj, rgb); lo, hi = bounds(obj); height = hi[2]; reach = max(abs(lo[0]), hi[0], abs(lo[1]), hi[1]) * 1.5; size = 128
    radius = np.zeros((size, size)); colour = np.zeros((size, size, 3)); valid = np.zeros((size, size), bool)
    for i in range(size):
        z = (i + .5) / size * height
        for j in range(size):
            angle = (j + .5) / size * math.tau; out = Vector((math.cos(angle), math.sin(angle), 0)); hit = ray(out * reach + Vector((0, 0, z)), -out)
            if hit: radius[i, j] = max(0, hit[0].x * out.x + hit[0].y * out.y); colour[i, j] = hit[2]; valid[i, j] = True
    for i in range(size):
        if valid[i].any(): colour[i][~valid[i]] = colour[i][valid[i]].mean(axis=0)
        elif i: colour[i] = colour[i - 1]
        outer = np.percentile(radius[i], 90) or 1; near = radius[i] > .55 * outer
        if outer > reach * rule.get('crown', .16) and near.any(): colour[i][~near] = colour[i][near][np.arange((~near).sum()) % near.sum()] * .76   # gaps in the crown read as shaded foliage, not as stem
    sides, rings = rule.get('sides', 11), rule.get('rings', 20); verts, uv, faces = [], [], []
    for r in range(rings + 1):
        t = r / rings
        for s in range(sides + 1):
            k = s % sides; i0, i1 = max(0, int((t - .6 / rings) * size)), min(size, int((t + .6 / rings) * size) + 1); centre = int(k / sides * size); span = max(1, size // (2 * sides)); window = radius[i0:i1][:, [(centre + d) % size for d in range(-span, span + 1)]]
            r_m = float(np.percentile(window, 88 if (r + k) % 2 else 58)); r_m = 0 if r == rings else max(r_m, .08); a = k / sides * math.tau
            verts.append((math.cos(a) * r_m, math.sin(a) * r_m, t * height)); uv.append((s / sides, t))
    for r in range(rings):
        for s in range(sides):
            a, b = r * (sides + 1) + s, r * (sides + 1) + s + 1; c, d = b + sides + 1, a + sides + 1; faces += [(a, b, c)] + ([(a, c, d)] if r < rings - 1 else [])
    mesh = bpy.data.meshes.new('shell'); mesh.from_pydata(verts, [], faces); layer = mesh.uv_layers.new()
    for loop in mesh.loops: layer.data[loop.index].uv = uv[loop.vertex_index]
    mesh.update(); shell = bpy.data.objects.new('shell', mesh); bpy.context.collection.objects.link(shell); bpy.data.objects.remove(obj)
    return shell, np.clip(colour[::-1], 0, 1)


def glass_panes(obj, rgb, rule):
    """Raycast each facade, find white-framed window regions in the generated texture and lay glazed panes inside the frames."""
    ray = sampler(obj, rgb); lo, hi = bounds(obj); step = rule.get('step', .06); panes = []; inset = rule.get('inset', .17); bar = rule.get('bar', .035); cols, rows = rule.get('grid', [2, 3])
    for axis, sign in ((0, -1), (0, 1), (1, -1), (1, 1)):
        side = 1 - axis; us = np.arange(lo[side], hi[side], step); vs = np.arange(rule.get('minZ', .8), rule.get('maxZ', hi[2]), step); hit = np.full((len(us), len(vs)), np.nan); colour = np.zeros((len(us), len(vs), 3))
        direction = Vector((0, 0, 0)); direction[axis] = -sign
        for i, u in enumerate(us):
            for j, v in enumerate(vs):
                origin = Vector((0, 0, v)); origin[side] = u; origin[axis] = (hi if sign > 0 else lo)[axis] + sign; found = ray(origin, direction)
                if found is None or abs(found[1][axis]) < .35: continue
                colour[i, j] = found[2]; hit[i, j] = found[0][axis]
        value, chroma = colour.max(axis=2), colour.max(axis=2) - colour.min(axis=2)
        if rule.get('mode', 'light') == 'light': mask = (value > rule.get('minValue', .42)) & (chroma < rule.get('maxChroma', .13)) & (colour[..., 2] >= colour[..., 0] * rule.get('cool', 0))
        else: mask = (value < rule.get('maxValue', .42)) & (colour[..., 2] >= colour[..., 0] * rule.get('blueRatio', .95))
        mask &= ~np.isnan(hit); seen = np.zeros_like(mask)
        for i, j in zip(*np.nonzero(mask)):
            if seen[i, j]: continue
            stack = [(i, j)]; seen[i, j] = True; cells = []
            while stack:
                p, q = stack.pop(); cells.append((p, q))
                for x, y in ((p + dp, q + dq) for dp in (-1, 0, 1) for dq in (-1, 0, 1) if dp or dq) if rule.get('diagonal') else ((p + 1, q), (p - 1, q), (p, q + 1), (p, q - 1)):
                    if 0 <= x < len(us) and 0 <= y < len(vs) and mask[x, y] and not seen[x, y]: seen[x, y] = True; stack.append((x, y))
            c = np.array(cells); a0, b0 = c.min(axis=0); a1, b1 = c.max(axis=0) + 1; width, height = (a1 - a0) * step, (b1 - b0) * step; fill = len(cells) / ((a1 - a0) * (b1 - b0))
            if not (rule.get('minW', .7) <= width <= rule.get('maxW', 2.2) and rule.get('minH', .8) <= height <= rule.get('maxH', 2.8) and fill > rule.get('fill', .6)): continue
            depths = np.array([hit[p, q] for p, q in cells]); depth = float(np.percentile(depths, 95 if sign > 0 else 5)) + sign * .02
            u0, u1, v0, v1 = us[a0] - step / 2 + inset, us[a1 - 1] + step / 2 - inset, vs[b0] - step / 2 + inset, vs[b1 - 1] + step / 2 - inset
            for column in range(cols):
                for row in range(rows): panes.append((axis, sign, u0 + (u1 - u0) * column / cols + bar, u0 + (u1 - u0) * (column + 1) / cols - bar, v0 + (v1 - v0) * row / rows + bar, v0 + (v1 - v0) * (row + 1) / rows - bar, depth))
    return panes


def pane_object(panes, name):
    verts, faces = [], []
    for axis, sign, u0, u1, v0, v1, depth in panes:
        base = len(verts)
        for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1)): verts.append((depth, u, v) if axis == 0 else (u, depth, v))
        outward = (sign > 0) == (axis == 0); faces.append(tuple(base + k for k in ((0, 1, 2, 3) if outward else (3, 2, 1, 0))))
    mesh = bpy.data.meshes.new(name); mesh.from_pydata(verts, [], faces); mesh.uv_layers.new(); mesh.update(); obj = bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(obj); return obj


def empty(name, position):
    obj = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(obj); obj.location = position


def old_nodes(asset_id):
    """Attachment empties of the replaced asset, converted from runtime (x, y, z) to source (x, -z, y)."""
    path = RAW / 'old' / f'{asset_id}_lod0.glb'
    if not path.exists(): return {}
    data = path.read_bytes(); doc = json.loads(data[20:20 + struct.unpack('<I', data[12:16])[0]]); at = lambda n: n.get('translation', [0, 0, 0])
    return {n['name']: [at(n)[0], -at(n)[2], at(n)[1]] for n in doc['nodes'] if 'mesh' not in n and 'children' not in n}


def keep_parts(out, lod):
    """Hybrid assets: carry named authored parts over from the replaced asset (platform canopy, public door...)."""
    path = RAW / 'old' / f"{out['id']}_lod{lod}.glb"; before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=str(path))
    kept = []
    for obj in [o for o in bpy.data.objects if o not in before]:
        rule = next((r for r in out['keep'] if obj.type == 'MESH' and obj.name.split('.')[0] == r['name'] and ('maxX' not in r or obj.matrix_world.translation.x < r['maxX'])), None)
        if rule is None: bpy.data.objects.remove(obj); continue
        world = obj.matrix_world.copy(); obj.parent = None; obj.matrix_world = Matrix(); obj.data = obj.data.copy(); obj.data.transform(world); centre = Vector(rule.get('move', [0, 0, 0]))
        obj.data.transform(Matrix.Translation(centre))
        for slot in obj.material_slots:                              # share, never duplicate, a material both halves use
            shared = bpy.data.materials.get(slot.material.name.split('.')[0]); slot.material = shared or slot.material
        kept.append((obj, rule['name']))
    for obj, name in kept: obj.name = name                          # the first survivor regains the bare contract name


# ---------- build ----------
def build(out, lod):
    reset(); obj, rgb, relief = load(out.get('source', SPEC['source'])); source = obj.data.copy(); parts = []
    for part in out.get('parts', [{}]):                             # an outcrop is several placed copies of one rock
        placed = {**out, **part}; copy = bpy.data.objects.new('part', source.copy()); bpy.context.collection.objects.link(copy); fit(copy, placed)
        if placed.get('sink'): cut_ground(copy, placed['sink'])
        parts.append(copy)
    bpy.data.objects.remove(obj); activate(parts[0])
    for obj in parts: obj.select_set(True)
    if len(parts) > 1: bpy.ops.object.join()
    obj = bpy.context.object
    panes = glass_panes(obj, rgb, {**out['glass'], **(out.get('glassLod1', {}) if lod else {})}) if 'glass' in out else [tuple(pane) for pane in out.get('panes', [])]; rgb = grade(rgb, out)
    if 'thin' in out: thin(obj, out['thin'], lod)
    if lod and 'shell' in out: obj, rgb = tree_shell(obj, rgb, out['shell'])
    else: decimate(obj, out['lod%d' % lod] - len(panes) * 2)
    shade(obj, out.get('smooth', 60)); obj.data.validate()
    lo, _hi = bounds(obj); obj.data.transform(Matrix.Translation((0, 0, -lo[2])))
    texture = WORK / f"{out['id']}_lod{lod}.png"; srgb_png(texture, shrink(rgb, out['texture'][lod]), out.get('colours', 256))
    bump = None
    if relief is not None and out.get('normal'): bump = WORK / f"{out['id']}_lod{lod}_normal.png"; srgb_png(bump, shrink(relief, out['normal']), out.get('colours', 256))
    obj.name = out.get('mesh', 'RF_Generated_Body'); obj.data.name = obj.name; obj.data.materials.append(material(out.get('material', 'RF_Generated_' + out['id']), texture, roughness=out.get('roughness', .9), normal=bump))
    if panes: glass = pane_object(panes, out.get('glassMesh', 'RF_Generated_Window')); glass.data.materials.append(material(out.get('glassMaterial', 'RF_Glass'), colour=(.045, .095, .105), roughness=.25))
    if 'keep' in out: keep_parts(out, lod)
    for name, position in {**old_nodes(out.get('compare', out['id'])), **out.get('nodes', {})}.items(): empty(name, position)
    path = ROOT / out.get('directory', f"assets/runtime/models/{out['region']}") / f"{out['id']}_lod{lod}.glb"
    path.parent.mkdir(parents=True, exist_ok=True); bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True, export_animations=False, export_cameras=False, export_lights=False)
    total = sum(triangles(o) for o in bpy.context.scene.objects if o.type == 'MESH'); print('RF_GENERATED', out['id'], 'lod', lod, 'triangles', total, 'bytes', path.stat().st_size, 'panes', len(panes)); return path


def sheet(out, old):
    """New LOD0, new LOD1, old LOD0: 3/4 view and side view at one common scale."""
    reset(); paths = [ROOT / out.get('directory', f"assets/runtime/models/{out['region']}") / f"{out['id']}_lod{lod}.glb" for lod in (0, 1)] + ([old] if old else []); x = 0; top = 0; first = 0
    for path in paths:
        for turn in (math.radians(out.get('sheetYaw', 35)), math.radians(out.get('sheetYaw', 35) + 90)):
            before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=str(path)); new = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
            for obj in new: obj.matrix_world = Matrix.Rotation(turn, 4, 'Z') @ obj.matrix_world
            bpy.context.view_layer.update(); points = [o.matrix_world @ v.co for o in new for v in o.data.vertices]; left = min(p.x for p in points); right = max(p.x for p in points); top = max(top, max(p.z for p in points)); gap = .12 * (right - left)
            for obj in new: obj.matrix_world = Matrix.Translation((x - left + gap, 0, 0)) @ obj.matrix_world
            x += right - left + 2 * gap
    bpy.ops.mesh.primitive_plane_add(size=max(x, top) * 12, location=(x / 2, 0, -.01)); bpy.context.object.data.materials.append(material('ground', colour=(.20, .24, .15)))
    bpy.ops.object.light_add(type='SUN', rotation=(.75, .15, .5)); bpy.context.object.data.energy = 3.6
    scene = bpy.context.scene; scene.world = scene.world or bpy.data.worlds.new('sheet'); scene.world.use_nodes = True; scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.62, .72, .82, 1); scene.world.node_tree.nodes['Background'].inputs[1].default_value = .7
    height = top * 1.45 + x * .02; target = Vector((x / 2, 0, top * .5)); bpy.ops.object.camera_add(location=target + Vector((0, -200, 70))); camera = bpy.context.object; camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler(); camera.data.type = 'ORTHO'; camera.data.ortho_scale = max(x, height); camera.data.clip_end = 1000; scene.camera = camera
    scene.render.engine = 'BLENDER_EEVEE'; scene.view_settings.view_transform = 'Standard'; scene.render.resolution_x = 1400; scene.render.resolution_y = max(220, min(1000, int(1400 * height / max(x, height)))); scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGB'
    path = SHEETS / f"{out['id']}.png"; scene.render.filepath = str(path); bpy.ops.render.render(write_still=True)
    image = pixels(bpy.data.images.load(str(path)))
    for limit in (160, 64, 32, 20):                                  # contact sheets stay below 300 KB
        if path.stat().st_size <= 295_000: break
        srgb_png(path, image, limit)


manifest_paths = {}
for out in SPEC['outputs']:
    if ONLY and out['id'] != ONLY: continue
    manifest_path = ROOT / f"assets/runtime/packs/{out['region']}.json"; manifest = json.loads(manifest_path.read_text()); entry = next((a for a in manifest['assets'] if a['id'] == out['id']), None)
    lods = [build(out, lod) for lod in (0, 1)]
    if out.get('manifest', True):
        fresh = {'id': out['id'], 'kind': out['kind'], 'requiredNodes': entry['requiredNodes'] if entry else out['requiredNodes'], 'maxDimensionsM': entry['maxDimensionsM'] if entry else out['maxDimensionsM'], 'lods': [{'path': f"/models/{out['region']}/{p.name}", 'maxTriangles': out['maxTriangles'][i], 'maxBytes': out['maxBytes'][i]} for i, p in enumerate(lods)]}
        if entry: entry.update(fresh)
        else: manifest['assets'].append(fresh)
        manifest['generator']['generatedAssetScript'] = 'tools/blender/import_generated_asset.py'; manifest_path.write_text(json.dumps(manifest, indent=2) + '\n')
    if '--no-sheet' not in ARGS: old = RAW / 'old' / f"{out.get('compare', out['id'])}_lod0.glb"; sheet(out, old if old.exists() else None)
