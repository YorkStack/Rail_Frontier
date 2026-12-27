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
sys.path.insert(0, str(Path(__file__).resolve().parent)); from glb_webp import convert as webp; import works_kit, works_recipes, works_arch, works_sites, works_town, works_station, works_house, works_west, works_era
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


def cutout_png(path, rgb, alpha, limit=48):
    """Palette PNG with a tRNS chunk: opaque texels use the first palette block, transparent ones a dilated copy of it."""
    h, w, _ = rgb.shape; flat = np.clip(rgb.reshape(-1, 3) * 255 + .5, 0, 255).astype(np.uint8); mask = alpha.reshape(-1) > .5
    side = max(1, math.ceil(math.sqrt(mask.sum()))); pad = np.resize(flat[mask], (side * side, 3)).reshape(side, side, 3); probe = path.with_suffix('.tmp.png'); srgb_png(probe, pad / 255., limit)
    data = probe.read_bytes(); at = data.index(b'PLTE'); size = struct.unpack('>I', data[at - 4:at])[0]; palette = np.frombuffer(data[at + 4:at + 4 + size], np.uint8).reshape(-1, 3); probe.unlink()
    index = np.empty(len(flat), np.uint8)
    for start in range(0, len(flat), 4096): index[start:start + 4096] = np.argmin(((flat[start:start + 4096, None].astype(np.int32) - palette[None].astype(np.int32)) ** 2).sum(axis=2), axis=1)
    index = np.where(mask, index, index + len(palette)).reshape(h, w).astype(np.uint8); raw = b''.join(b'\0' + index[y].tobytes() for y in range(h)); chunk = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d) & 0xffffffff)
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 3, 0, 0, 0)) + chunk(b'PLTE', palette.tobytes() * 2) + chunk(b'tRNS', b'\xff' * len(palette) + b'\0' * len(palette)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def pixels(image):
    """Image as top-down sRGB float RGB."""
    w, h = image.size; data = np.empty(w * h * 4, np.float32); image.pixels.foreach_get(data)
    return data.reshape(h, w, 4)[::-1, :, :3].copy()   # byte images already hold encoded values


def shrink(rgb, size):
    while rgb.shape[0] >= size * 2: rgb = (rgb[::2, ::2] + rgb[1::2, ::2] + rgb[::2, 1::2] + rgb[1::2, 1::2]) / 4
    if rgb.shape[0] > size:                                          # e.g. 768 px: bilinear from the next power of two
        at = (np.arange(size) + .5) * rgb.shape[0] / size - .5; low = np.clip(at.astype(int), 0, rgb.shape[0] - 2); t = (at - low)[:, None, None]; rgb = rgb[low] * (1 - t) + rgb[low + 1] * t; t = (at - low)[None, :, None]; rgb = rgb[:, low] * (1 - t) + rgb[:, low + 1] * t
    return rgb


def grade(rgb, out):
    for low, high, factor in out.get('dull', []):                     # neutralise a wrong hue range, e.g. purple running gear
        top, bottom = rgb.max(axis=2), rgb.min(axis=2); span = np.maximum(top - bottom, 1e-4); r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
        hue = np.where(top == r, (g - b) / span % 6, np.where(top == g, (b - r) / span + 2, (r - g) / span + 4)) / 6; hit = (hue >= low) & (hue <= high) & (top - bottom > .06); rgb = np.where(hit[..., None], rgb.mean(axis=2)[..., None] * np.array(factor), rgb)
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


def material(name, path=None, colour=(1, 1, 1), roughness=.9, normal=None, cutout=False):
    value = bpy.data.materials.new(name); value.name = name; value.use_nodes = True; shader = value.node_tree.nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = roughness; shader.inputs['Metallic'].default_value = 0
    if path:
        image = bpy.data.images.load(str(path)); image.pack(); node = value.node_tree.nodes.new('ShaderNodeTexImage'); node.image = image
        value.node_tree.links.new(node.outputs['Color'], shader.inputs['Base Color'])
    else: shader.inputs['Base Color'].default_value = (*colour, 1)
    if normal:
        image = bpy.data.images.load(str(normal)); image.colorspace_settings.name = 'Non-Color'; image.pack(); node = value.node_tree.nodes.new('ShaderNodeTexImage'); node.image = image; bump = value.node_tree.nodes.new('ShaderNodeNormalMap'); bump.inputs['Strength'].default_value = .6
        value.node_tree.links.new(node.outputs['Color'], bump.inputs['Color']); value.node_tree.links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    if cutout: value.node_tree.links.new(node.outputs['Alpha'], shader.inputs['Alpha']); value.blend_method = 'CLIP'; value.alpha_threshold = .4   # glTF alphaMode MASK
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


def cap(mesh):
    """Close cut faces: the voxel skin of the far LOD needs closed volumes."""
    edges = [e for e in mesh.edges if e.is_boundary]
    if edges: bmesh.ops.holes_fill(mesh, edges=edges, sides=0)


def fit(obj, out):
    for axis, low, high in out.get('clamp', []):                    # flatten stray protrusions, raw units before rotation
        for vertex in obj.data.vertices: vertex.co[axis] = min(high, max(low, vertex.co[axis]))
    for axis, low, high in out.get('trim', []):                      # cut stray rails or props, as fractions of the raw bounds
        lo, hi = bounds(obj); mesh = bmesh.new(); mesh.from_mesh(obj.data); normal = [0, 0, 0]; normal[axis] = 1
        for limit, inner in ((low, True), (high, False)):
            if limit is None: continue
            plane = [0, 0, 0]; plane[axis] = lo[axis] + (hi[axis] - lo[axis]) * limit; bmesh.ops.bisect_plane(mesh, geom=mesh.verts[:] + mesh.edges[:] + mesh.faces[:], plane_co=plane, plane_no=normal, clear_inner=inner, clear_outer=not inner)
        cap(mesh); mesh.to_mesh(obj.data); mesh.free()
    if 'stretch' in out:                                            # lengthen one zone only: [axis, [from fractions], [to fractions]]
        axis, source_at, target_at = out['stretch']; lo, hi = bounds(obj); span = hi[axis] - lo[axis]
        for vertex in obj.data.vertices: vertex.co[axis] = lo[axis] + span * float(np.interp((vertex.co[axis] - lo[axis]) / span, source_at, target_at))
    if 'tile' in out:                                               # lengthen a vehicle by repeating one bay instead of stretching it
        axis, a, b, count = out['tile']; base = obj.data.copy(); mesh = bmesh.new(); normal = [0, 0, 0]; normal[axis] = 1; step = b - a
        def slab(low, high, shift, reflect=False):
            piece = bmesh.new(); piece.from_mesh(base)
            for at, inner in ((low, True), (high, False)):
                if at is not None: plane = [0, 0, 0]; plane[axis] = at; bmesh.ops.bisect_plane(piece, geom=piece.verts[:] + piece.edges[:] + piece.faces[:], plane_co=plane, plane_no=normal, clear_inner=inner, clear_outer=not inner)
            cap(piece)
            if reflect:                                             # odd bays run backwards, so planks and logs meet at every joint
                for vertex in piece.verts: vertex.co[axis] = low + high - vertex.co[axis]
                bmesh.ops.reverse_faces(piece, faces=piece.faces)
            move = [0, 0, 0]; move[axis] = shift; bmesh.ops.translate(piece, verts=piece.verts, vec=move); data = bpy.data.meshes.new('slab'); piece.to_mesh(data); piece.free(); mesh.from_mesh(data)
        slab(None, a, 0); slab(b, None, step * (count - 1))
        for index in range(count): slab(a, b, step * index, count % 2 == 1 and index % 2 == 1)
        mesh.to_mesh(obj.data); mesh.free()
    if out.get('align'):                                             # generated at a slant: square the walls to the axes (area-weighted wall normals, modulo 90 degrees)
        walls = [(math.atan2(f.normal.y, f.normal.x) * 4, f.area) for f in obj.data.polygons if abs(f.normal.z) < .25]; turn = -math.atan2(sum(math.sin(a) * w for a, w in walls), sum(math.cos(a) * w for a, w in walls)) / 4
        obj.data.transform(Matrix.Rotation(turn, 4, 'Z')); print('RF_ALIGN', round(math.degrees(turn), 1))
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


def tree_cards(obj, rgb, rule):
    """Strategic tree: crossed cutout cards around a small opaque crown, ray-baked from the near mesh into a 2x2 alpha atlas."""
    ray = sampler(obj, rgb); lo, hi = bounds(obj); height = hi[2]; half = max(-lo[0], hi[0], -lo[1], hi[1]) * 1.02; cell = rule.get('cell', 128); fine = cell * 2; count = rule.get('cards', 3)
    colour = np.zeros((fine * 2, fine * 2, 3)); cover = np.zeros((fine * 2, fine * 2)); verts, faces, uv, normals = [], [], [], []
    def bake(slot, origin, right, up, direction):
        row, column = divmod(slot, 2)
        for i in range(fine):
            for j in range(fine):
                hit = ray(origin + right * ((j + .5) / fine) + up * (1 - (i + .5) / fine), direction)
                if hit is None: continue
                shade = .70 + .30 * max(0, hit[1].z if hit[1].dot(direction) < 0 else -hit[1].z); y, x = row * fine + i, column * fine + j; colour[y, x] = hit[2] * shade; cover[y, x] = 1
    def outline(slot, right, lit, back):
        """Cut the card to the silhouette: the game's shadow pass draws this geometry without its alpha."""
        row, column = divmod(slot, 2); part = cover[row * fine:(row + 1) * fine, column * fine:(column + 1) * fine][::-1] > 0; wide = [(np.nonzero(line)[0].min() / fine, (np.nonzero(line)[0].max() + 1) / fine) if line.any() else None for line in part]
        spread = [w[1] - w[0] if w else 0 for w in wide]; crown = next((i for i, v in enumerate(spread) if v > .38 * max(spread)), 0) / fine; levels = ([0, crown - .004] if crown > .03 else []) + [crown + .004 + (.996 - crown) * t for t in rule.get('levels', (0, .3, .66, 1))]; ring = []
        for index, level in enumerate(levels):
            trunk = crown > .03 and index < 2; reach_at = .06 if not trunk else .02; near = [w for i, w in enumerate(wide) if w and abs(i / fine - level) <= reach_at and (i / fine < crown) == trunk] or [w for w in wide if w][:1]
            ring.append((level, max(0, min(w[0] for w in near)), min(1, max(w[1] for w in near))))
        u0, v0 = column / 2, 1 - (row + 1) / 2
        for normal, flip in ((lit, False), (back, True)):
            base = len(verts)
            for level, low, high in ring:
                for at in (low, high): verts.append(right * (at * 2 - 1) * half + Vector((0, 0, level * height))); uv.append((u0 + min(max(at, .006), .994) / 2, v0 + min(max(level, .006), .994) / 2)); normals.append(normal)
            for i in range(len(ring) - 1):
                q = (base + i * 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2 + 2); faces.append(tuple(reversed(q)) if flip else q)
    for k in range(count):
        angle = math.pi * k / count; right = Vector((math.cos(angle), math.sin(angle), 0)); out = Vector((right.y, -right.x, 0)); slot = k
        bake(slot, -right * half + out * half * 1.6, right * half * 2, Vector((0, 0, height)), -out); lit = (out * .7 + Vector((0, 0, .7))).normalized(); back = (-out * .7 + Vector((0, 0, .7))).normalized()
        outline(slot, right, lit, back)
    # Opaque inner crown in the fourth atlas cell: cards alone turn see-through from the game's steep camera.
    sides, rings = rule.get('sides', 6), rule.get('rings', 5); radius = np.zeros((fine, fine)); reach = half * 2
    for i in range(fine):
        z = (1 - (i + .5) / fine) * height
        for j in range(fine):
            angle = (j + .5) / fine * math.tau; out = Vector((math.cos(angle), math.sin(angle), 0)); hit = ray(out * reach + Vector((0, 0, z)), -out); y, x = fine + i, fine + j; cover[y, x] = 1
            if hit: radius[i, j] = max(0, hit[0].x * out.x + hit[0].y * out.y); colour[y, x] = hit[2] * (.70 + .30 * max(0, hit[1].z))
        outer = np.percentile(radius[i], 90); near = radius[i] > .5 * outer; row = colour[fine + i, fine:]
        if outer > half * .22 and near.any(): row[~near] = row[near][np.arange((~near).sum()) % near.sum()] * .8
        elif near.any(): row[~near] = row[near].mean(axis=0)
    low = next((i for i in range(fine - 1, -1, -1) if np.percentile(radius[i], 90) > half * .3), fine - 1); start = 1 - (low + 1) / fine
    for r in range(rings + 1):
        t = start + (.985 - start) * r / rings; band = radius[max(0, int((1 - t - .05) * fine)):int((1 - t + .05) * fine) + 1]
        for k in range(sides + 1):
            angle = (k % sides) / sides * math.tau; middle = int((k % sides) / sides * fine); span = fine // (2 * sides); window = band[:, [(middle + d) % fine for d in range(-span, span + 1, 4)]]; m = 0 if r == rings else float(np.percentile(window, 80 if (k + r) % 2 else 55)) * rule.get('core', .86)
            if r == 0: m *= .8
            verts.append(Vector((math.cos(angle) * m, math.sin(angle) * m, t * height))); uv.append((.5 + .5 * min(max(k / sides, .004), .996), min(max(t, .004), .996) / 2)); normals.append((Vector((math.cos(angle), math.sin(angle), 0)) * .75 + Vector((0, 0, .66))).normalized())
    first = len(verts) - (rings + 1) * (sides + 1)
    for r in range(rings):
        for k in range(sides):
            a = first + r * (sides + 1) + k; b = a + 1; c, d = b + sides + 1, a + sides + 1; faces += [(a, b, c)] + ([(a, c, d)] if r < rings - 1 else [])
    return finish_cards(obj, verts, faces, uv, normals, colour, cover, cell, rule)


def row_cards(obj, rgb, rule):
    """Far LOD of a hedge or vine row along Y: one cutout card on each long side and one on top."""
    ray = sampler(obj, rgb); lo, hi = bounds(obj); cell = rule.get('cell', 64); fine = cell * 2; colour = np.zeros((fine * 2, fine * 2, 3)); cover = np.zeros((fine * 2, fine * 2)); verts, faces, uv, normals = [], [], [], []; middle = (lo[0] + hi[0]) / 2; half = (hi[0] - lo[0]) * .28; length = Vector((0, hi[1] - lo[1], 0)); top = hi[2]
    views = [(Vector((hi[0] + 1, lo[1], 0)), length, Vector((0, 0, top)), Vector((-1, 0, 0)), [(middle + half, lo[1], 0), (middle + half, hi[1], 0), (middle + half, hi[1], top), (middle + half, lo[1], top)], Vector((.6, 0, .8))),
             (Vector((lo[0] - 1, hi[1], 0)), -length, Vector((0, 0, top)), Vector((1, 0, 0)), [(middle - half, hi[1], 0), (middle - half, lo[1], 0), (middle - half, lo[1], top), (middle - half, hi[1], top)], Vector((-.6, 0, .8))),
             (Vector((hi[0], lo[1], top + 1)), length, Vector((lo[0] - hi[0], 0, 0)), Vector((0, 0, -1)), [(hi[0], lo[1], top * .86), (hi[0], hi[1], top * .86), (lo[0], hi[1], top * .86), (lo[0], lo[1], top * .86)], Vector((0, 0, 1)))]
    for slot, (origin, right, up, direction, corners, normal) in enumerate(views):
        row, column = divmod(slot, 2); base = len(verts); verts.extend(corners); faces.append(tuple(range(base, base + 4))); u0, v0 = column / 2, 1 - (row + 1) / 2; e = .25 / cell; uv.extend([(u0 + e, v0 + e), (u0 + .5 - e, v0 + e), (u0 + .5 - e, v0 + .5 - e), (u0 + e, v0 + .5 - e)]); normals.extend([normal] * 4)
        for i in range(fine):
            for j in range(fine):
                hit = ray(origin + right * ((j + .5) / fine) + up * (1 - (i + .5) / fine), direction)
                if hit: colour[row * fine + i, column * fine + j] = hit[2] * (.72 + .28 * max(0, hit[1].z)); cover[row * fine + i, column * fine + j] = 1
    return finish_cards(obj, verts, faces, uv, normals, colour, cover, cell, rule)


def finish_cards(obj, verts, faces, uv, normals, colour, cover, cell, rule):
    solid = cover > 0; mean = colour[solid].mean(axis=0) if solid.any() else np.ones(3) * .3; filled = np.where(solid[..., None], colour, mean)
    small = filled.reshape(cell * 2, 2, cell * 2, 2, 3); weight = cover.reshape(cell * 2, 2, cell * 2, 2); total = weight.sum(axis=(1, 3)); rgb_small = np.where(total[..., None] > 0, (small * weight[..., None]).sum(axis=(1, 3)) / np.maximum(total, 1)[..., None], mean) * rule.get('shade', .9)
    alpha = (total >= rule.get('coverage', 1)).astype(float)       # generous: mipmaps thin cutouts at distance
    known = alpha > 0
    for _ in range(6):                                                # bleed foliage colour under transparent texels
        grown = np.zeros_like(rgb_small); n = np.zeros(known.shape)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)): shifted = np.roll(known, (dy, dx), (0, 1)); grown += np.roll(rgb_small, (dy, dx), (0, 1)) * shifted[..., None]; n += shifted
        fresh = ~known & (n > 0); rgb_small[fresh] = grown[fresh] / n[fresh][:, None]; known |= fresh
    mesh = bpy.data.meshes.new('cards'); mesh.from_pydata(verts, [], faces); layer = mesh.uv_layers.new()
    for loop in mesh.loops: layer.data[loop.index].uv = uv[loop.vertex_index]
    mesh.update(); mesh.use_auto_smooth = True
    for polygon in mesh.polygons: polygon.use_smooth = True
    mesh.normals_split_custom_set([normals[loop.vertex_index] for loop in mesh.loops]); cards = bpy.data.objects.new('cards', mesh); bpy.context.collection.objects.link(cards); bpy.data.objects.remove(obj)
    return cards, rgb_small, alpha

def rebake(obj, rgb, target, size, angle, rule):
    """Light LOD without torn UVs: voxel skin, decimate, unwrap again and bake the near model's colours onto it (Cycles, one sample)."""
    near = obj; far = obj.copy(); far.data = obj.data.copy(); bpy.context.collection.objects.link(far)
    while far.data.uv_layers: far.data.uv_layers.remove(far.data.uv_layers[0])
    reach = rule['reach']; activate(far); solid = far.modifiers.new('solid', 'REMESH'); solid.mode = 'VOXEL'; solid.voxel_size = rule['voxel']; solid.adaptivity = 0; bpy.ops.object.modifier_apply(modifier=solid.name)   # one closed skin decimates freely
    if rule.get('crumbs'):                                          # drop skin islands below this share of the vertices: remains of ropes and thin poles
        mesh = bmesh.new(); mesh.from_mesh(far.data); mesh.verts.ensure_lookup_table(); left = set(mesh.verts); loose = []
        while left:
            stack = [left.pop()]; island = [stack[0]]
            while stack:
                for edge in stack.pop().link_edges:
                    for other in edge.verts:
                        if other in left: left.discard(other); stack.append(other); island.append(other)
            if len(island) < len(far.data.vertices) * rule['crumbs']: loose += island
        bmesh.ops.delete(mesh, geom=loose, context='VERTS'); mesh.to_mesh(far.data); mesh.free()
    decimate(far, target); shade(far, angle); far.data.validate()
    activate(far); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.006); bpy.ops.object.mode_set(mode='OBJECT')
    h, w, _ = rgb.shape; source = bpy.data.images.new('near', w, h); source.pixels.foreach_set(np.concatenate([rgb, np.ones((h, w, 1))], axis=2)[::-1].astype(np.float32).ravel()); source.update(); flat = bpy.data.materials.new('near'); flat.use_nodes = True; tex = flat.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = source; flat.node_tree.links.new(tex.outputs['Color'], flat.node_tree.nodes['Principled BSDF'].inputs['Base Color']); near.data.materials.clear(); near.data.materials.append(flat)
    result = bpy.data.images.new('far', size * 2, size * 2); out = bpy.data.materials.new('far'); out.use_nodes = True; node = out.node_tree.nodes.new('ShaderNodeTexImage'); node.image = result; out.node_tree.nodes.active = node; far.data.materials.clear(); far.data.materials.append(out)
    scene = bpy.context.scene; scene.render.engine = 'CYCLES'; scene.cycles.samples = 1; scene.cycles.device = 'CPU'; bpy.ops.object.select_all(action='DESELECT'); near.select_set(True); far.select_set(True); bpy.context.view_layer.objects.active = far
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, use_selected_to_active=True, cage_extrusion=reach, max_ray_distance=reach * 2.5, margin=8); baked = pixels(result); far.data.materials.clear(); bpy.data.objects.remove(near)
    return far, baked


def swatch(rgb, colour):
    """UV of the calmest texture block close to a wanted colour, so added parts need no texture of their own."""
    h, w, _ = rgb.shape; block = max(4, w // 48); small = rgb[:h // block * block, :w // block * block].reshape(h // block, block, w // block, block, 3); mean, noise = small.mean(axis=(1, 3)), small.std(axis=(1, 3)).max(axis=2); at = np.abs(mean - np.array(colour)).sum(axis=2) + noise * 1.5; row, column = np.unravel_index(int(at.argmin()), at.shape)
    return ((column + .5) * block / w, 1 - (row + .5) * block / h)


def open_roof(obj, rgb, rule, lod):
    """Untiled stretch of a building-site roof: dark sheathing over the generated tiles, rafters and battens on top.
    `axis` is the ridge direction, `from`/`to` the stretch along it, `ridge` and `eave` the distance from the ridge line."""
    ray = sampler(obj, rgb); axis = rule['axis']; across = 1 - axis; a, b = rule['from'], rule['to']; near, far = rule['ridge'], rule['eave']; centre = rule.get('centre', 0); dark, wood = swatch(rgb, rule.get('dark', (.20, .15, .11))), swatch(rgb, rule.get('wood', (.72, .58, .38))); verts, faces, uv = [], [], []
    def quad(corners, at): base = len(verts); verts.extend(corners); faces.append((base, base + 1, base + 2, base + 3)); uv.extend([at] * 4)
    for side in rule.get('sides', (-1, 1)):
        def height(t): hits = [ray(Vector((*((u, centre + side * t) if axis == 0 else (centre + side * t, u)), 60)), Vector((0, 0, -1))) for u in np.linspace(a, b, 9)]; return float(np.median([h[0].z for h in hits if h]))
        t0, t1 = near + (far - near) * .2, near + (far - near) * .8; slope = (height(t1) - height(t0)) / (t1 - t0); base_z = height(t0) - slope * t0; up = Vector((0, 0, 1)); fall = Vector((0, 0, slope)); fall[across] = side; normal = Vector((0, 0, 1)); normal[across] = -slope * side; normal.normalize()
        def point(u, t, lift): p = Vector((0, 0, base_z + slope * t)); p[axis] = u; p[across] = centre + side * t; return p + normal * lift
        def strip(u0, u1, t0, t1, low, high, at):
            c = [point(u0, t0, high), point(u1, t0, high), point(u1, t1, high), point(u0, t1, high)]; d = [point(u0, t0, low), point(u1, t0, low), point(u1, t1, low), point(u0, t1, low)]; turn = (c[1] - c[0]).cross(c[2] - c[0]).dot(normal) < 0
            for q in (c, [d[0], d[1], c[1], c[0]], [d[1], d[2], c[2], c[1]], [d[2], d[3], c[3], c[2]], [d[3], d[0], c[0], c[3]]):
                quad(q if ((q[1] - q[0]).cross(q[2] - q[0]).dot(sum(q, Vector()) / 4 - sum(d, Vector()) / 4) > 0) else q[::-1], at)
        strip(a, b, near, far, -.15, .09, dark)
        count = max(2, round((b - a) / rule.get('rafter', .9))); rows = rule.get('battens', 5)
        for i in range(count + 1): u = a + .09 + (b - a - .18) * i / count; strip(u - .08, u + .08, near, far + .12, .05, .20, wood)
        for i in range(rows if not lod else 0): t = near + (far - near) * (i + .5) / rows; strip(a, b, t - .045, t + .045, .16, .25, wood)
    mesh = bpy.data.meshes.new('open'); mesh.from_pydata(verts, [], faces); layer = mesh.uv_layers.new(name=obj.data.uv_layers.active.name)
    for loop in mesh.loops: layer.data[loop.index].uv = uv[loop.vertex_index]
    part = bpy.data.objects.new('open', mesh); bpy.context.collection.objects.link(part); return part


def scaffolding(obj, rgb, rule, lod):
    """Pole scaffolding in front of a wall: text-to-3D scaffolds eat the triangle budget and melt, these stay straight.
    Each run is {axis, at, out, from, to, lifts}: the wall runs along `axis`, `at` is the wall face, `out` the side it stands on."""
    plank, pole = swatch(rgb, rule['plank']), swatch(rgb, rule['pole']); verts, faces, uv = [], [], []; rise = rule.get('rise', 2.0); depth = rule.get('depth', 1.0); thick = rule.get('thick', .11)
    def bar(a, b, size, at):                                        # three-sided pole
        a, b = Vector(a), Vector(b); axis = (b - a).normalized(); u = axis.cross(Vector((0, 0, 1)) if abs(axis.z) < .9 else Vector((1, 0, 0))).normalized(); v = axis.cross(u); off = [(u * math.cos(t) + v * math.sin(t)) * size * .62 for t in (0, math.tau / 3, math.tau * 2 / 3)]
        for i in range(3): j = (i + 1) % 3; base = len(verts); verts.extend([a + off[i], a + off[j], b + off[j], b + off[i]]); faces.append((base, base + 1, base + 2, base + 3)); uv.extend([at] * 4)
    def deck(low, high, at):
        x0, y0, z0 = low; x1, y1, z1 = high
        for q in ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], [(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)]): base = len(verts); verts.extend(q); faces.append((base, base + 1, base + 2, base + 3)); uv.extend([at] * 4)
    if 'frame' in rule:                                             # raw timber storey on top of the generated masonry
        x, y, low, high = rule['frame']; deck((-x - .12, -y - .12, low - .06), (x + .12, y + .12, low + .1), plank); bays = max(2, round(2 * x / (1.5 if not lod else 8))); rows = max(2, round(2 * y / 1.6)) if not lod else 1
        for side in (-1, 1):
            for i in range(bays + 1): u = -x + 2 * x * i / bays; bar((u, side * y, low), (u, side * y, high), .17, pole)
            for i in range(1, rows): v = -y + 2 * y * i / rows; bar((side * x, v, low), (side * x, v, high), .17, pole)
            for z in (high,) if lod else ((low + high) / 2, high): bar((-x - .1, side * y, z), (x + .1, side * y, z), .18, pole); bar((side * x, -y - .1, z), (side * x, y + .1, z), .18, pole)
            if not lod:
                for a, b in ((-x, -x + 2 * x / bays), (x, x - 2 * x / bays)): bar((a, side * y, low + .1), (b, side * y, high), .14, pole)
        for i in range(bays + 1): u = -x + 2 * x * i / bays; bar((u, -y - .3, high + .14), (u, y + .3, high + .14), .16, pole)
    for run in rule['runs'][:1] if lod else rule['runs']:
        axis, side = run['axis'], 1 - run['axis']; inner, outer = run['at'] + run['out'] * .12, run['at'] + run['out'] * (.12 + depth); a, b, lifts = run['from'], run['to'], run['lifts']; count = max(1, round((b - a) / rule.get('bay', 2.6))); top = lifts * rise + 1.0
        def at(u, t, z): p = [0, 0, z]; p[axis] = u; p[side] = t; return tuple(p)
        for i in range(0, count + 1, 2 if lod else 1):
            u = a + (b - a) * i / count; bar(at(u, outer, 0), at(u, outer, top), thick, pole)
            if not lod:
                for k in range(1, lifts + 1): bar(at(u, inner, k * rise - .1), at(u, outer + run['out'] * .15, k * rise - .1), thick * .8, pole)
        for k in range(1, lifts + 1):
            low, high = at(a - .15, min(inner, outer), k * rise - .04), at(b + .15, max(inner, outer), k * rise + .03); deck(low, high, plank)
            if not lod: bar(at(a - .1, outer, k * rise + .9), at(b + .1, outer, k * rise + .9), thick * .8, pole)
        if not lod:
            for i in range(0, count, 2): u0, u1 = a + (b - a) * i / count, a + (b - a) * (i + 1) / count; bar(at(u0, outer + run['out'] * .06, .1), at(u1, outer + run['out'] * .06, lifts * rise), thick * .8, pole)
            u = b - .9                                               # one ladder
            for shift in (0, .42): bar(at(u + shift, outer + run['out'] * .8, 0), at(u + shift, outer + run['out'] * .1, rise + .8), .07, plank)
            for step in range(1, 7): f = step / 7; bar(at(u, outer + run['out'] * (.8 - .7 * f), f * (rise + .8)), at(u + .42, outer + run['out'] * (.8 - .7 * f), f * (rise + .8)), .05, plank)
    mesh = bpy.data.meshes.new('scaffold'); mesh.from_pydata(verts, [], faces); layer = mesh.uv_layers.new(name=obj.data.uv_layers.active.name)
    for loop in mesh.loops: layer.data[loop.index].uv = uv[loop.vertex_index]
    part = bpy.data.objects.new('scaffold', mesh); bpy.context.collection.objects.link(part); return part


def disc_wheels(obj, rgb, rule):
    """Plain wheels [x, y, radius, width] that survive where spokes and tyres are too thin for the triangle target."""
    tyre, hub = swatch(rgb, rule.get('tyre', (.10, .10, .10))), swatch(rgb, rule.get('hub', (.35, .33, .30))); verts, faces, uv = [], [], []; sides = rule.get('sides', 8)
    for x, y, radius, width in rule['at']:
        ring = [(math.cos(math.tau * (i + .5) / sides) * radius, math.sin(math.tau * (i + .5) / sides) * radius) for i in range(sides)]; reach = radius * math.cos(math.pi / sides)
        for i in range(sides): a, b = ring[i], ring[(i + 1) % sides]; base = len(verts); verts.extend([(x - width / 2, y + a[0], reach + a[1]), (x + width / 2, y + a[0], reach + a[1]), (x + width / 2, y + b[0], reach + b[1]), (x - width / 2, y + b[0], reach + b[1])]); faces.append((base, base + 1, base + 2, base + 3)); uv.extend([tyre] * 4)
        for end in (-1, 1):
            if end * x < 0 and width > .2: continue                 # behind a broad tyre the inner face is never seen
            base = len(verts); verts.extend([(x + end * width / 2, y + a[0], reach + a[1]) for a in (ring if end > 0 else ring[::-1])]); faces.append(tuple(range(base, base + sides))); uv.extend([hub] * sides)
    mesh = bpy.data.meshes.new('wheels'); mesh.from_pydata(verts, [], faces); layer = mesh.uv_layers.new(name=obj.data.uv_layers.active.name)
    for loop in mesh.loops: layer.data[loop.index].uv = uv[loop.vertex_index]
    part = bpy.data.objects.new('wheels', mesh); bpy.context.collection.objects.link(part); return part


def join(obj, part):
    if part: activate(obj); part.select_set(True); bpy.ops.object.join()


def snap_lamps(obj, rgb, lamps):
    """[x, z, radius, end] -> disc centres on the outermost surface of the front (+1) or rear (-1) face."""
    if not lamps: return []
    ray = sampler(obj, rgb); lo, hi = bounds(obj); result = []
    for x, z, radius, end in lamps:
        hits = [ray(Vector((x + dx * radius, (hi[1] if end > 0 else lo[1]) + end, z + dz * radius)), Vector((0, -end, 0))) for dx in (-.6, 0, .6) for dz in (-.6, 0, .6)]; depth = [h[0].y for h in hits if h]
        if depth: result.append((x, z, radius, (max(depth) if end > 0 else min(depth)) + end * .02))
    return result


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


def opening_panes(obj, rgb, openings, far):
    """Windows listed per facade as [left, right, sill, head, columns, rows] in metres, seen from outside (right is positive)."""
    ray = sampler(obj, rgb); lo, hi = bounds(obj); panes = []
    for name, (axis, sign, flip) in {'front': (1, -1, 1), 'right': (0, 1, 1), 'back': (1, 1, -1), 'left': (0, -1, -1)}.items():
        side = 1 - axis; direction = Vector((0, 0, 0)); direction[axis] = -sign
        for left, right, sill, head, cols, rows in openings.get(name, []):
            depths = []
            for u in np.linspace(left, right, 7):
                for v in np.linspace(sill, head, 7):
                    origin = Vector((0, 0, v)); origin[side] = u * flip; origin[axis] = (hi if sign > 0 else lo)[axis] + sign; hit = ray(origin, direction)
                    if hit and abs(hit[1][axis]) > .35: depths.append(hit[0][axis] * sign)
            if not depths: print('RF_NO_WALL', name, left, sill); continue
            depth = (float(np.percentile(depths, 85)) + .04) * sign; bar = 0 if far else .035
            if far: cols = rows = 1
            for c in range(cols):
                for r in range(rows): a, b = sorted(flip * (left + (right - left) * (c + k) / cols) for k in (0, 1)); panes.append((axis, sign, a + bar, b - bar, sill + (head - sill) * r / rows + bar, sill + (head - sill) * (r + 1) / rows - bar, depth))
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


# ---------- animated works ----------
def cut_motion(obj, rules, table):
    """Declared parts of a generated mesh: {name, box: [low, high] in metres, pivot, axis, rate, amplitude, phase}. The name prefix is the kind.
    Faces whose centre lies in the box move; they are split from the rest so nothing stretches."""
    moves = [works_kit.STILL] * len(obj.data.vertices)
    for rule in rules:
        low, high = rule['box']; mesh = bmesh.new(); mesh.from_mesh(obj.data); chosen = [f for f in mesh.faces if all(low[i] <= f.calc_center_median()[i] <= high[i] for i in range(3))]
        if not chosen: raise ValueError(f"{rule['name']}: no faces in the box")
        inside = set(chosen); border = [e for e in mesh.edges if len({f in inside for f in e.link_faces}) == 2]; bmesh.ops.split_edges(mesh, edges=border); mesh.verts.index_update(); picked = {v.index for f in chosen for v in f.verts}
        mesh.to_mesh(obj.data); mesh.free(); moves += [works_kit.STILL] * (len(obj.data.vertices) - len(moves)); move = works_kit.motion(rule['name'].split('_')[0], rule['pivot'], rule.get('axis', (0, 0, 1)), rule.get('rate', 0), rule.get('amplitude', 0), rule.get('phase', 0)); moves = [move if i in picked else m for i, m in enumerate(moves)]
        table.append({'name': rule['name'], 'kind': rule['name'].split('_')[0], **{k: [round(float(x), 4) for x in v] for k, v in move.items()}})
    works_kit.write_motion(obj.data, moves)


def build_works(out, lod):
    """Generated body (optional) + authored recipe -> one mesh, one material, motion in vertex attributes."""
    town = getattr(works_town, out.get('recipe', ''), None) or getattr(works_station, out.get('recipe', ''), None) or getattr(works_house, out.get("recipe", ""), None) or getattr(works_west, out.get("recipe", ""), None) or getattr(works_era, out.get("recipe", ""), None); site = town or getattr(works_sites, out.get('recipe', ''), None); reset(); kit = works_arch.ArchKit(lod, out.get('glass', False), out.get('clip', False)) if site else works_kit.Kit(out.get('slots', ()), bool(out.get('bodies'))); table = kit.table; obj = None; pieces = []
    if site: kit.size, kit.compact, kit.same = out['texture'][lod], bool(town), out['kind'] == 'station'; kit.far_caps = out.get('farCaps', False)   # both levels of a station share one image
    for index, body in enumerate(out.get('bodies', [])):             # several generations may form one works; each gets its own part of the facade square
        for done, _rgb, _body in pieces:
            if done.name in bpy.context.collection.objects: bpy.context.collection.objects.unlink(done)   # load() joins every mesh of the scene
        piece, rgb, _relief = load(body['source']); fit(piece, body); rgb = grade(rgb, {**out, **body}); piece, rgb = rebake(piece, rgb, body['lod%d' % lod], out.get('bake', 512) if not lod else 256, out.get('smooth', 30), body['rebake%s' % ('' if lod else 'Near')]); shade(piece, out.get('smooth', 30)); pieces.append((piece, rgb, body))
    facade = None
    if pieces:
        for piece, _rgb, _body in pieces:
            if piece.name not in bpy.context.collection.objects: bpy.context.collection.objects.link(piece)
        edge = max(p[1].shape[0] for p in pieces); share = np.array([p[2].get('share', 1) for p in pieces], float); share /= share.sum(); start = 0; facade = np.zeros((edge, edge, 3))
        for (piece, rgb, _body), part in zip(pieces, share):         # side by side along U
            a, b = round(start * edge), round((start + part) * edge); columns = ((np.arange(b - a) + .5) * rgb.shape[1] / (b - a)).astype(int); wide = max(1, round(rgb.shape[1] / (b - a))); facade[:, a:b] = np.mean([rgb[((np.arange(edge) + .5) * rgb.shape[0] / edge).astype(int)][:, np.minimum(columns + k, rgb.shape[1] - 1)] for k in range(wide)], axis=0)
            for loop in piece.data.uv_layers.active.data: loop.uv = ((start + loop.uv.x * part), works_kit.BODY + loop.uv.y * (1 - works_kit.BODY))
            piece.data.uv_layers.active.name = 'UVMap'; start += part
        obj = pieces[0][0]; activate(obj)
        for piece, _rgb, _body in pieces: piece.select_set(True)
        if len(pieces) > 1: bpy.ops.object.join()
        cut_motion(obj, out.get('animated', []) if not lod or out.get('animatedLod1', True) else [], table)
    if site:
        site(kit, lod, **out.get('options', {})); kit.sheet.baked = facade
        if pieces:                                                   # the rock surface moves into its rows of the sheet
            for loop in obj.data.uv_layers.active.data: loop.uv.y = works_kit.BODY + (loop.uv.y - works_kit.BODY) / (1 - works_kit.BODY) * .125 * kit.sheet.facade
    elif 'recipe' in out: getattr(works_recipes, out['recipe'])(kit, lod, **out.get('options', {}))
    authored = kit.mesh('RF_Works_Kit', not town) if any(p.faces for p in (kit.base, *kit.parts.values())) else None
    if authored:
        for polygon in authored.data.polygons: polygon.use_smooth = False
        if obj: activate(obj); authored.select_set(True); bpy.ops.object.join()
        else: obj = authored
    obj.name = out.get('mesh', 'RF_Works_Body'); obj.data.name = obj.name; obj.data.materials.clear()
    for polygon in obj.data.polygons: polygon.material_index = 0
    texture = WORK / f"{out['id']}_lod{lod}.png"; srgb_png(texture, kit.sheet.paint(out['texture'][lod]) if site else works_kit.compose(out['texture'][lod], kit.slots, facade)); obj.data.materials.append(material(out.get('material', 'RF_Works_' + out['id'].replace('-', '_')), texture, roughness=out.get('roughness', .9)))
    low, _high = bounds(obj)
    if town and -.3 < low[2] < 0:                                      # feet of raking legs end on the ground
        for vertex in obj.data.vertices: vertex.co.z = max(0, vertex.co.z)
        low, _high = bounds(obj)
    if site:
        if low[2] < (-2.6 if not town else -.02): raise ValueError(f"{out['id']} reaches {low[2]:.2f} m below its floor")
    elif -.3 < low[2] < 0:                                             # feet of slanted poles: flatten them on the ground
        for vertex in obj.data.vertices: vertex.co.z = max(0, vertex.co.z)
    elif low[2] <= -.3: raise ValueError(f"{out['id']} reaches {low[2]:.2f} m below ground")
    if not town: obj['rf_animated'] = json.dumps(table)
    if site and kit.panes:
        glass = bpy.data.meshes.new(out.get('glassMesh', 'RF_Generated_Window')); glass.from_pydata([tuple(p) for q in kit.panes for p in q], [], [tuple(range(i * 4, i * 4 + 4)) for i in range(len(kit.panes))]); glass.uv_layers.new(); glass.materials.append(material(out.get('glassMaterial', 'RF_Glass'), colour=(.045, .095, .105), roughness=.25)); bpy.context.collection.objects.link(bpy.data.objects.new(out.get('glassMesh', 'RF_Generated_Window'), glass))
    for name, position in {**kit.empties, **out.get('nodes', {})}.items(): empty(name, position)
    path = ROOT / f"assets/runtime/models/{out.get('folder', out['region'])}" / f"{out['id']}_lod{lod}.glb"; path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True, export_animations=False, export_cameras=False, export_lights=False, export_attributes=not town, export_colors=False, export_extras=True); webp(path, out.get('quality', 82), None); works_kit.pack_motion(path) if not town else None
    print('RF_GENERATED', out['id'], 'lod', lod, 'triangles', triangles(obj), 'bytes', path.stat().st_size, 'animated', len(table)); return path


# ---------- build ----------
def build(out, lod):
    if 'recipe' in out or 'bodies' in out: return build_works(out, lod)
    reset(); obj, rgb, relief = load(out.get('source', SPEC['source'])); source = obj.data.copy(); parts = []
    for part in out.get('parts', [{}]):                             # an outcrop is several placed copies of one rock
        placed = {**out, **part}; copy = bpy.data.objects.new('part', source.copy()); bpy.context.collection.objects.link(copy); fit(copy, placed)
        if placed.get('sink'): cut_ground(copy, placed['sink'])
        parts.append(copy)
    bpy.data.objects.remove(obj); activate(parts[0])
    for obj in parts: obj.select_set(True)
    if len(parts) > 1: bpy.ops.object.join()
    obj = bpy.context.object
    panes = glass_panes(obj, rgb, {**out['glass'], **(out.get('glassLod1', {}) if lod else {})}) if 'glass' in out else opening_panes(obj, rgb, out['openings'], lod) if 'openings' in out else [tuple(pane) for pane in out.get('panes', [])]; lamps_at = snap_lamps(obj, rgb, out.get('lamps', [])); rgb = grade(rgb, out)
    if 'thin' in out: thin(obj, out['thin'], lod)
    alpha = None
    if lod and 'openRoof' in out: join(obj, open_roof(obj, rgb, out['openRoof'], lod))   # the far skin bakes the rafters like everything else
    if lod and 'cards' in out: obj, rgb, alpha = tree_cards(obj, rgb, out['cards'])
    elif lod and 'row' in out: obj, rgb, alpha = row_cards(obj, rgb, out['row'])
    elif not lod and 'rebakeNear' in out: obj, rgb = rebake(obj, rgb, out['lod0'] - len(panes) * 2, out['texture'][0], out.get('smooth', 60), out['rebakeNear'])
    elif lod and 'rebake' in out: obj, rgb = rebake(obj, rgb, out['lod1'] - len(panes) * 2, out['texture'][1], out.get('smooth', 60), out['rebake'])
    else: decimate(obj, out['lod%d' % lod] - len(panes) * 2)
    if 'openings' in out: panes = opening_panes(obj, rgb, out['openings'], lod)   # measured again: panes must sit on the reduced wall, not inside it
    if not lod and 'openRoof' in out: join(obj, open_roof(obj, rgb, out['openRoof'], lod))   # authored parts come on top of the lod0/lod1 targets
    if 'wheels' in out and (lod or out['wheels'].get('near')): join(obj, disc_wheels(obj, rgb, out['wheels']))
    if 'scaffold' in out: join(obj, scaffolding(obj, rgb, out['scaffold'], lod))
    if alpha is None: shade(obj, out.get('smooth', 60)); obj.data.validate()
    if out['kind'] == 'vehicle':                                    # reduction shaves extremities; restore the exact contract length
        low, high = bounds(obj); fix = out['size'][1] / (high[1] - low[1]); obj.data.transform(Matrix.Diagonal((1, fix, 1, 1)) @ Matrix.Translation((0, -(low[1] + high[1]) / 2, 0)))
    lo, _hi = bounds(obj); obj.data.transform(Matrix.Translation((0, 0, -lo[2])))
    texture = WORK / f"{out['id']}_lod{lod}.png"; cutout_png(texture, rgb, alpha) if alpha is not None else srgb_png(texture, shrink(rgb, out['texture'][lod]), out.get('colours', 256))
    bump = None
    if relief is not None and out.get('normal') and not (lod and 'rebake' in out): bump = WORK / f"{out['id']}_lod{lod}_normal.png"; srgb_png(bump, shrink(relief, out['normal']), out.get('colours', 256))
    obj.name = out.get('mesh', 'RF_Generated_Body'); obj.data.name = obj.name; obj.data.materials.append(material(out.get('material', 'RF_Generated_' + out['id']), texture, roughness=out.get('roughness', .9), normal=bump, cutout=alpha is not None))
    if panes: glass = pane_object(panes, out.get('glassMesh', 'RF_Generated_Window')); glass.data.materials.append(material(out.get('glassMaterial', 'RF_Glass'), colour=(.045, .095, .105), roughness=.25))
    for x, z, radius, end in lamps_at:                               # separate glowing discs snapped to the vehicle face
        bpy.ops.mesh.primitive_cylinder_add(vertices=10 if lod == 0 else 6, radius=radius, depth=.06, location=(x, end, z), rotation=(math.pi / 2, 0, 0)); lamp = bpy.context.object; lamp.name = out.get('lampMesh', 'RF_Vehicle_Lamp'); bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        lamp.data.materials.append(bpy.data.materials.get('RF_Lamp_Head') or material('RF_Lamp_Head', colour=(.95, .86, .62), roughness=.3))
    if 'keep' in out: keep_parts(out, lod)
    for name, position in {**old_nodes(out.get('compare', out['id'])), **out.get('nodes', {})}.items(): empty(name, position)
    path = ROOT / out.get('directory', f"assets/runtime/models/{out.get('folder', out['region'])}") / f"{out['id']}_lod{lod}.glb"
    path.parent.mkdir(parents=True, exist_ok=True); bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True, export_animations=False, export_cameras=False, export_lights=False)
    webp(path, out.get('quality', 82), 128 if out['kind'] == 'station' else None)
    total = sum(triangles(o) for o in bpy.context.scene.objects if o.type == 'MESH'); print('RF_GENERATED', out['id'], 'lod', lod, 'triangles', total, 'bytes', path.stat().st_size, 'panes', len(panes)); return path


def sheet(out, old):
    """New LOD0, new LOD1, old LOD0: 3/4 view and side view at one common scale."""
    reset(); paths = [ROOT / out.get('directory', f"assets/runtime/models/{out.get('folder', out['region'])}") / f"{out['id']}_lod{lod}.glb" for lod in (0, 1)] + ([old] if old else []); x = 0; top = 0; first = 0
    for path in paths:
        for turn in (math.radians(out.get('sheetYaw', 35)), math.radians(out.get('sheetYaw', 35) + 90)):
            before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=str(works_kit.plain(path, WORK))); new = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
            for obj in new: obj.matrix_world = Matrix.Rotation(turn, 4, 'Z') @ obj.matrix_world
            bpy.context.view_layer.update(); points = [o.matrix_world @ v.co for o in new for v in o.data.vertices]; left = min(p.x for p in points); right = max(p.x for p in points); top = max(top, max(p.z for p in points)); gap = .12 * (right - left)
            for obj in new: obj.matrix_world = Matrix.Translation((x - left + gap, 0, 0)) @ obj.matrix_world
            x += right - left + 2 * gap
    bpy.ops.mesh.primitive_plane_add(size=max(x, top) * 12, location=(x / 2, 0, -.01)); bpy.context.object.data.materials.append(material('ground', colour=(.20, .24, .15)))
    bpy.ops.object.light_add(type='SUN', rotation=(.75, .15, .5)); bpy.context.object.data.energy = 3.6
    scene = bpy.context.scene; scene.world = scene.world or bpy.data.worlds.new('sheet'); scene.world.use_nodes = True; scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.62, .72, .82, 1); scene.world.node_tree.nodes['Background'].inputs[1].default_value = .7
    height = top * 1.45 + x * .02; target = Vector((x / 2, 0, top * .5)); bpy.ops.object.camera_add(location=target + Vector((0, -200, 70))); camera = bpy.context.object; camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler(); camera.data.type = 'ORTHO'; camera.data.ortho_scale = max(x, height); camera.data.clip_end = 1000; scene.camera = camera
    scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 12; scene.cycles.use_denoising = True; scene.render.threads_mode = 'FIXED'; scene.render.threads = 4; scene.view_settings.view_transform = 'Standard'; scene.render.resolution_x = 1400; scene.render.resolution_y = max(220, min(1000, int(1400 * height / max(x, height)))); scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGB'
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
        fresh = {'id': out['id'], 'kind': out['kind'], 'requiredNodes': out.get('requiredNodes') or entry['requiredNodes'], 'maxDimensionsM': out.get('maxDimensionsM') or entry['maxDimensionsM'], 'lods': [{'path': f"/models/{out.get('folder', out['region'])}/{p.name}", 'maxTriangles': out['maxTriangles'][i], 'maxBytes': out['maxBytes'][i]} for i, p in enumerate(lods)]}
        if entry: entry.update(fresh)
        else: manifest['assets'].append(fresh)
        manifest['generator']['generatedAssetScript'] = 'tools/blender/import_generated_asset.py'; manifest_path.write_text(json.dumps(manifest, indent=2) + '\n')
    if '--no-sheet' not in ARGS: old = ROOT / out['beside'] if 'beside' in out else RAW / 'old' / f"{out.get('compare', out['id'])}_lod0.glb"; sheet(out, old if old.exists() else None)
