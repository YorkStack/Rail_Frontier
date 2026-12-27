"""Close review renders of finished works GLBs, with the reveal rule and the motion contract applied.

blender --background --factory-startup --python tools/blender/review_works.py -- <spec.json>
spec: [{"id", "out", "tiles": [{"at": [x, y, z], "size": metres, "yaw", "pitch", "fill", "time", "lod", "slope", "ghost", "root", "id"}]}]   (root: another folder that holds models/, for before and after)
Coordinates are source axes (+Z up, front -Y). Without "tiles" a standard set is drawn. Tiles land in artifacts/review/, then
tools/blender/review_montage.py joins them into docs/art/generated/review/<out>.jpg.
"""
import bpy, json, math, struct, sys
import numpy as np
from pathlib import Path
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]; TILES = ROOT / 'artifacts/review'; TILES.mkdir(parents=True, exist_ok=True); INSIDE = '--inside' in sys.argv   # --inside paints faces seen from behind magenta and counts them


def find(asset):
    for region in ('norway', 'rhine', 'tyne', 'arizona'):
        for entry in json.loads((ROOT / f'assets/runtime/packs/{region}.json').read_text())['assets']:
            if entry['id'] == asset: return entry
    raise KeyError(asset)


def read(path):
    raw = path.read_bytes(); size = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + size]); blob = raw[28 + size:]
    kinds = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; wide = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
    def view(index, kind, count, width, offset=0): v = doc['bufferViews'][index]; return np.frombuffer(blob, kinds[kind], count * width, v.get('byteOffset', 0) + offset).reshape(count, width)
    def accessor(index):
        a = doc['accessors'][index]; w = wide[a['type']]; out = view(a['bufferView'], a['componentType'], a['count'], w, a.get('byteOffset', 0)).copy() if 'bufferView' in a else np.zeros((a['count'], w), np.float32)
        if 'sparse' in a: s = a['sparse']; at = view(s['indices']['bufferView'], s['indices']['componentType'], s['count'], 1)[:, 0]; out[at] = view(s['values']['bufferView'], a['componentType'], s['count'], w)
        return out
    return doc, accessor, lambda i: blob[doc['bufferViews'][i].get('byteOffset', 0):][:doc['bufferViews'][i]['byteLength']]


def turn(p, axis, angle):
    c, s = np.cos(angle)[:, None], np.sin(angle)[:, None]; return p * c + np.cross(axis, p) * s + axis * (axis * p).sum(1, keepdims=True) * (1 - c)


def pose(p, uv, data, t, fill, state=0):
    pivot, axis, anim, slew = (data[k] for k in ('_RF_PIVOT', '_RF_AXIS', '_RF_ANIM', '_RF_SLEW')); kind = np.round(anim[:, 0]).astype(int); rate, amp, phase = anim[:, 1], anim[:, 2], anim[:, 3]; p = p.copy(); uv = uv.copy(); wave = np.where(rate == 0, state, np.sin(rate * t + phase))
    m = kind == 1; p[m] = pivot[m] + turn(p[m] - pivot[m], axis[m], rate[m] * t + phase[m]); m = kind == 2; p[m] = pivot[m] + turn(p[m] - pivot[m], axis[m], (amp * wave)[m]); m = (kind == 3) | (kind == 4); p[m] += axis[m] * (amp * wave)[m][:, None]; m = kind == 7; p[m & (fill < amp)] = pivot[m & (fill < amp)]
    m = np.abs(slew).sum(1) > 0; foot = np.stack([slew[m, 0], 0 * slew[m, 0], slew[m, 1]], 1); up = np.tile((0, 1., 0), (m.sum(), 1)); p[m] = foot + turn(p[m] - foot, up, slew[m, 3] * np.sin(slew[m, 2] * t)); return p, uv


def colour(name, rgb, rough=.95): m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; return m


def model(path, t, fill, state, shift=(0, 0, 0)):
    doc, accessor, view = read(path); low, high = np.full(3, 9e9), np.full(3, -9e9); mats = []; empties = {n['name']: n.get('translation', [0, 0, 0]) for n in doc['nodes'] if 'mesh' not in n and 'name' in n}
    for i, m in enumerate(doc['materials']):
        pbr = m.get('pbrMetallicRoughness', {}); mat = colour(m.get('name', 'm'), [x for x in pbr.get('baseColorFactor', (1, 1, 1, 1))][:3], pbr.get('roughnessFactor', .9)); mats.append(mat); tree = mat.node_tree
        if 'baseColorTexture' in pbr:
            tex = doc['textures'][pbr['baseColorTexture']['index']]; src = tex.get('source', tex.get('extensions', {}).get('EXT_texture_webp', {}).get('source')); file = TILES / f'tex_{path.stem}_{i}.{"webp" if "webp" in doc["images"][src]["mimeType"] else "png"}'; file.write_bytes(view(doc['images'][src]['bufferView'])); node = tree.nodes.new('ShaderNodeTexImage'); node.image = bpy.data.images.load(str(file)); tree.links.new(node.outputs['Color'], tree.nodes['Principled BSDF'].inputs['Base Color'])
            if m.get('alphaMode', 'OPAQUE') != 'OPAQUE': tree.links.new(node.outputs['Alpha'], tree.nodes['Principled BSDF'].inputs['Alpha'])
        if not m.get('doubleSided'): mat.use_backface_culling = True; geo = tree.nodes.new('ShaderNodeNewGeometry'); mix = tree.nodes.new('ShaderNodeMixShader'); clear = tree.nodes.new('ShaderNodeEmission' if INSIDE else 'ShaderNodeBsdfTransparent'); tree.links.new(geo.outputs['Backfacing'], mix.inputs[0]); tree.links.new(tree.nodes['Principled BSDF'].outputs[0], mix.inputs[1]); tree.links.new(clear.outputs[0], mix.inputs[2]); tree.links.new(mix.outputs[0], tree.nodes['Material Output'].inputs[0]); clear.inputs[0].default_value = (1, 0, 1, 1) if INSIDE else (1, 1, 1, 1)   # shows what the game shows
    for node in doc['nodes']:
        if 'mesh' not in node: continue
        for prim in doc['meshes'][node['mesh']]['primitives']:
            at = prim['attributes']; p = accessor(at['POSITION']).astype(float) + node.get('translation', [0, 0, 0]); uv = accessor(at['TEXCOORD_0']).astype(float); rest = p
            if '_RF_ANIM' in at: p, uv = pose(p, uv, {k: accessor(at[k]).astype(float) for k in ('_RF_PIVOT', '_RF_AXIS', '_RF_ANIM', '_RF_SLEW')}, t, fill, state)
            rest = np.stack([rest[:, 0], -rest[:, 2], rest[:, 1]], 1); index = accessor(prim['indices'])[:, 0].reshape(-1, 3); q = np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1); low, high = np.minimum(low, rest.min(0)), np.maximum(high, rest.max(0)); data = bpy.data.meshes.new('m'); data.from_pydata((q + shift).tolist(), [], index.tolist()); layer = data.uv_layers.new(); flat = np.array([l.vertex_index for l in data.loops]); layer.data.foreach_set('uv', np.stack([uv[flat, 0], 1 - uv[flat, 1]], 1).ravel().astype(np.float32)); data.materials.append(mats[prim.get('material', 0)]); obj = bpy.data.objects.new('m', data); bpy.context.collection.objects.link(obj)
            normal = accessor(at['NORMAL']); keep = np.stack([normal[:, 0], -normal[:, 2], normal[:, 1]], 1)
            for poly in data.polygons: poly.use_smooth = True
            data.use_auto_smooth = True; data.normals_split_custom_set([tuple(keep[l.vertex_index]) for l in data.loops])
    return low, high, empties


def person(x, y, z):
    skin = colour('person', (.75, .32, .10))
    for r, a, b in ((.20, 0, 1.45), (.13, 1.5, 1.8)): bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=r, depth=b - a, location=(x, y, z + (a + b) / 2)); bpy.context.object.data.materials.append(skin)


def render(entry, tile, path):
    bpy.ops.wm.read_factory_settings(use_empty=True); lod = tile.get('lod', 0); low, high, empties = model(Path(tile.get('root', ROOT / 'assets/runtime')) / (find(tile['id']) if 'id' in tile else entry)['lods'][lod]['path'].lstrip('/'), tile.get('time', 0), tile.get('fill', 1), tile.get('state', 0)); [model(ROOT / ('assets/runtime' + find(other)['lods'][lod]['path']), tile.get('time', 0), tile.get('fill', 1), 0, shift) for other, shift in tile.get('with', {}).items()]; span = high - low; mid = (low + high) / 2
    level = empties['waterline'][1] if 'waterline' in empties and not tile.get('dry') else 0; ground = tile.get('ground', -.005); slope = tile.get('slope', 0)
    if tile.get('ghost') is None:
        bpy.ops.mesh.primitive_plane_add(size=1500, location=(mid.item(0), mid.item(1), ground)); plane = bpy.context.object; plane.rotation_euler = (math.atan(slope), 0, 0); plane.data.materials.append(colour('ground', tile.get('tint', (.20, .24, .13) if 'waterline' not in empties else (.13, .20, .22))))
        if 'waterline' in empties: plane.location.z = level
    for spot in tile.get('people', []): person(*spot)
    target = Vector(tile.get('at', (mid[0], mid[1], (max(low[2], 0) + high[2]) / 2))); yaw, pitch = math.radians(tile.get('yaw', 35)), math.radians(tile.get('pitch', 22)); back = Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch)))
    wide = tile.get('size') or max(1.04 * (abs(math.cos(yaw)) * span[0] + abs(math.sin(yaw)) * span[1]), 1.62 * ((high[2] - max(0, low[2])) * math.cos(pitch) + math.sin(pitch) * (abs(math.sin(yaw)) * span[0] + abs(math.cos(yaw)) * span[1])))
    bpy.ops.object.camera_add(location=target + back * 300); cam = bpy.context.object; cam.rotation_euler = (-back).to_track_quat('-Z', 'Y').to_euler(); cam.data.type = 'ORTHO'; cam.data.ortho_scale = wide; cam.data.clip_end = 900; scene = bpy.context.scene; scene.camera = cam
    sun = math.radians(tile.get('yaw', 35)) + .75; bpy.ops.object.light_add(type='SUN', rotation=(.80, 0, sun)); bpy.context.object.data.energy = 3.4; scene.world = bpy.data.worlds.new('w'); scene.world.use_nodes = True; node = scene.world.node_tree.nodes['Background']; node.inputs[0].default_value = (.62, .72, .82, 1); node.inputs[1].default_value = .75
    scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 16 if not INSIDE else 2; scene.cycles.use_denoising = not INSIDE; scene.cycles.max_bounces = 3; scene.render.threads_mode = 'FIXED'; scene.render.threads = 4; scene.view_settings.view_transform = 'Standard'; scene.render.resolution_x, scene.render.resolution_y = tile.get('pixels', (700, 430)); scene.render.image_settings.file_format = 'PNG'; scene.render.filepath = str(path); bpy.ops.render.render(write_still=True)


for job in json.loads(Path(sys.argv[sys.argv.index('--') + 1]).read_text()):
    entry = find(job['id']); tiles = job.get('tiles') or [{'yaw': 35}, {'yaw': 215}, {'yaw': -40, 'pitch': 12}, {'yaw': 125, 'pitch': 35}]
    if INSIDE: tiles = [{'yaw': yaw, 'pitch': pitch, 'lod': lod, 'pixels': (420, 260)} for lod in (0, 1) for yaw, pitch in ((35, 22), (125, 35), (215, 22), (305, 12))]
    for i, tile in enumerate(tiles):
        path = TILES / f"{'inside_' if INSIDE else ''}{job.get('out', job['id'])}_{i}.png"; render(entry, tile, path)
        if INSIDE: image = bpy.data.images.load(str(path)); px = np.array(image.pixels[:]).reshape(-1, image.channels); print('RF_INSIDE', job['id'], 'lod', tile['lod'], 'yaw', tile['yaw'], int(((px[:, 0] > .9) & (px[:, 1] < .15) & (px[:, 2] > .9)).sum()))
