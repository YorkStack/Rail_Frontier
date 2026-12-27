"""Horse teams: keeps the generated animals and the ploughman, replaces the melted log and plough by authored ones.

blender --background --factory-startup --python tools/blender/repair_teams.py -- <folder with the generated *_lod0/1.glb>
The generated log floated beside the horse and the generated plough was a shapeless lump off the ground. The folder holds the
GLBs as import_generated_asset.py wrote them. New parts use a strip of swatches added below the generated texture.
"""
import bpy, math, sys
import numpy as np
from pathlib import Path
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]; sys.path.insert(0, str(Path(__file__).resolve().parent)); from glb_webp import convert as webp; import works_kit
RAW = Path(sys.argv[sys.argv.index('--') + 1]); WORK = ROOT / 'artifacts/generated-textures'; WORK.mkdir(parents=True, exist_ok=True); NAMES = ('bark', 'logend', 'iron', 'timber'); STRIP = .2


class Swatches:
    """Region lookup for works_kit.Part on the added strip (lowest fifth of the texture)."""
    def __init__(self): self.base = works_kit.Part(self, works_kit.STILL)
    def region(self, name): i = NAMES.index(name); return (i / 4 + .01, .01, (i + 1) / 4 - .01, STRIP - .012)


def logging(p, lod):
    """Collar traces to a swingletree, chain to a straight log that lies on the ground behind the horse."""
    x = .22; bar = Vector((x, -1.45, .52))
    for s in (-1, 1): p.bar((x + s * .30, .62, 1.02), (x + s * .36, -1.45, .54), .035, 'iron', 3)
    p.bar(bar - Vector((.42, 0, 0)), bar + Vector((.42, 0, 0)), .075, 'timber', 5 if not lod else 3, True); p.bar(bar, (x, -1.98, .30), .045, 'iron', 3); p.bar((x, -1.98, .24), (x, -5.4, .20), .48, 'bark', 9 if not lod else 5, True, 'logend', taper=.80)
    if not lod: p.bar((x, -2.10, .24), (x, -2.24, .24), .53, 'iron', 9); [p.bar((x + a, y, .24), (x + a * 1.9, y - .06, .24 + b), .07, 'bark', 4, True, 'logend') for a, b, y in ((.17, .10, -3.1), (-.16, .16, -3.9), (.05, .30, -4.5))]


def ploughing(p, lod):
    """Swing plough: ash beam with a land wheel, iron share and mouldboard in the furrow, two handles that end in the ploughman's hands."""
    x = -.12; bar = Vector((x - .28, -1.30, .50)); n = 6 if not lod else 3
    for h in (-.92, -.02) if not lod else ():                                             # one swingletree behind each horse, both on the main tree
        p.bar((h - .30, -1.20, .52), (h + .30, -1.20, .52), .06, 'timber', 4, not lod); p.bar((h, -1.20, .52), (h, -1.34, .50), .04, 'iron', 3)
        for s in (-1, 1): p.bar((h + s * .28, -1.20, .52), (h + s * .30, -.30, .82), .03, 'iron', 3)
    p.bar((-1.0, -1.36, .50), (.10, -1.36, .50), .08, 'timber', 4, not lod); p.bar((x - .30, -1.36, .50), (x, -1.62, .47), .045, 'iron', 3)
    p.bar((x, -1.60, .47), (x, -2.62, .44), .10, 'timber', 4, True); p.wheel((x + .02, -1.78, .20), 'x', .20, .05, 'iron', 4 if not lod else 0, 10 if not lod else 6, .05); p.bar((x + .02, -1.78, .20), (x + .02, -1.78, .47), .04, 'iron', 3)
    p.quad([(x - .02, -2.02, .42), (x - .02, -2.10, .42), (x - .02, -2.02, .0), (x - .02, -1.96, .03)], 'iron'); p.quad([(x + .0, -1.96, .03), (x + .0, -2.02, .0), (x + .0, -2.10, .42), (x + .0, -2.02, .42)], 'iron')
    # share, twisted mouldboard (both sides), landside
    a, b, c, d, e, f = (x, -2.10, .0), (x + .05, -2.38, .0), (x + .30, -2.72, .06), (x + .36, -2.80, .36), (x + .10, -2.44, .40), (x, -2.24, .34)
    for q in ([a, b, e, f], [b, c, d, e]): p.quad(q, 'iron'); p.quad(q[::-1], 'iron')
    if not lod: p.bar((x - .03, -2.18, .04), (x - .03, -2.80, .04), .07, 'iron', 4, True)
    p.bar((x, -2.50, .08), (x, -2.50, .46), .08, 'iron', 4)
    for s, hx in ((-1, HANDS[0]), (1, HANDS[1])): p.bar((x + s * .05, -2.42, .22), (hx[0], hx[1] + (.10 if not lod else 0), hx[2]), .06, 'timber', 4 if not lod else 3); lod or p.bar((hx[0], hx[1] + .12, hx[2]), (hx[0], hx[1] - .10, hx[2] + .03), .055, 'timber', 4, True)
    if not lod: p.bar((x - .22, -2.76, .56), (x + .20, -2.76, .56), .04, 'timber', 4)


HANDS = [Vector((-.5, -3.0, .85)), Vector((.3, -3.0, .85))]


def parts_of(mesh):
    """Vertex positions, faces and connected component per face (vertices merged by position)."""
    pos = [v.co.copy() for v in mesh.vertices]; key = {}; index = [key.setdefault(tuple(round(c, 3) for c in p), len(key)) for p in pos]; parent = list(range(len(key)))
    def find(a):
        while parent[a] != a: parent[a] = parent[parent[a]]; a = parent[a]
        return a
    for f in mesh.polygons:
        for v in f.vertices[1:]: parent[find(index[v])] = find(index[f.vertices[0]])
    groups = {}; [groups.setdefault(find(index[f.vertices[0]]), []).append(f.index) for f in mesh.polygons]; return pos, sorted(groups.values(), key=len, reverse=True)


def repair(name, lod, draw):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=str(RAW / f'{name}_lod{lod}.glb')); obj = next(o for o in bpy.data.objects if o.type == 'MESH'); mesh = obj.data; obj.data.transform(obj.matrix_world); obj.matrix_world = Matrix.Identity(4)
    empties = {o.name: o.location.copy() for o in bpy.data.objects if o.type == 'EMPTY'}; image = next(i for i in bpy.data.images if i.size[0]); w, h = image.size; body = np.empty(w * h * 4, np.float32); image.pixels.foreach_get(body); body = body.reshape(h, w, 4)[..., :3]
    pos, groups = parts_of(mesh); middle = lambda f: sum((pos[v] for v in mesh.polygons[f].vertices), Vector()) / len(mesh.polygons[f].vertices); drop, move = set(), {}
    for g in groups:
        if len(g) < 5: drop.update(g)                                  # crumbs in the air
        elif name.endswith('horse-team-1900') and min(pos[v].y for f in g for v in mesh.polygons[f].vertices) < -1.2: drop.update(g)
    if 'plough' in name:
        shift = Vector((-1.28, -2.10, 0)); man = set()
        for f in range(len(mesh.polygons)):
            c = middle(f)
            if f in drop: continue
            if c.x > .62 and c.z > .5 and max(pos[v].y for v in mesh.polygons[f].vertices) > -.95 and c.x < 1: drop.add(f)   # the strap he held
            elif c.y < -.5 and c.x > (.70 if c.z > .9 else .72): man.add(f)
            elif (c.y < -1.14 and c.x < .72) or (c.y < -.2 and c.x > .45): drop.add(f)
        verts = {v for f in man for v in mesh.polygons[f].vertices}
        low = [v for v in verts if .70 < pos[v].z < 1.05]; HANDS[0] = pos[min((v for v in verts if .7 < pos[v].z < 1.2), key=lambda v: pos[v].x)] + shift + Vector((.03, 0, -.02)); HANDS[1] = pos[max(low, key=lambda v: pos[v].x)] + shift; print('hands', HANDS); move = {f: shift for f in man}
    kit = Swatches(); draw(kit.base, lod); part = kit.base; keep = [f for f in range(len(mesh.polygons)) if f not in drop]; layer = mesh.uv_layers.active.data; mesh.calc_normals_split(); verts, faces, uvs, normals = [], [], [], []
    for f in keep:
        poly = mesh.polygons[f]; base = len(verts); faces.append(tuple(range(base, base + poly.loop_total)))
        for l in poly.loop_indices: verts.append(tuple(pos[mesh.loops[l].vertex_index] + move.get(f, Vector()))); uvs.append((layer[l].uv.x, STRIP + layer[l].uv.y * (1 - STRIP))); normals.append(tuple(mesh.loops[l].normal))
    for f in part.faces:
        p = [Vector(part.verts[v]) for v in f]; n = (p[1] - p[0]).cross(p[2] - p[0]).normalized(); base = len(verts); faces.append(tuple(range(base, base + len(f)))); verts += [tuple(q) for q in p]; uvs += [part.uvs[v] for v in f]; normals += [tuple(n)] * len(f)
    y = [v[1] for v in verts]; centre = -(min(y) + max(y)) / 2; verts = [(v[0], v[1] + centre, max(0, v[2])) for v in verts]
    new = bpy.data.meshes.new('RF_Generated_Body'); new.from_pydata(verts, [], faces); uv = new.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', np.array(uvs, np.float32).ravel()); new.use_auto_smooth = True; [setattr(p, 'use_smooth', True) for p in new.polygons]; new.normals_split_custom_set(normals)
    strip = round(h * STRIP / (1 - STRIP)); rng = np.random.default_rng(5); sheet = np.zeros((h + strip, w, 3), np.float32); sheet[strip:] = body; n = 64
    for i, key in enumerate(NAMES): tile = works_kit.pattern(key, n, rng)[::-1]; a, b = i * w // 4, (i + 1) * w // 4; ys, xs = (np.arange(strip) * n // strip), (np.arange(b - a) * n // (b - a)); sheet[:strip, a:b] = tile[ys][:, xs]
    out = bpy.data.images.new('team', w, h + strip); out.pixels.foreach_set(np.concatenate([sheet, np.ones((h + strip, w, 1), np.float32)], 2).ravel()); file = WORK / f'{name}_lod{lod}.png'; out.filepath_raw = str(file); out.file_format = 'PNG'; out.save()
    material = bpy.data.materials.new('RF_Works_' + name.replace('shared-', '').replace('-', '_')); material.use_nodes = True; material.use_backface_culling = True; shader = material.node_tree.nodes['Principled BSDF']; shader.inputs['Roughness'].default_value = .9; shader.inputs['Metallic'].default_value = 0; node = material.node_tree.nodes.new('ShaderNodeTexImage'); node.image = bpy.data.images.load(str(file)); node.image.pack(); material.node_tree.links.new(node.outputs['Color'], shader.inputs['Base Color']); new.materials.append(material)
    [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; bpy.context.collection.objects.link(bpy.data.objects.new('RF_Generated_Body', new))
    for key, at in empties.items(): o = bpy.data.objects.new(key, None); bpy.context.collection.objects.link(o); o.location = at
    path = ROOT / f'assets/runtime/models/works/{name}_lod{lod}.glb'; bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True, export_animations=False, export_cameras=False, export_lights=False); webp(path, 82, None); print('RF_TEAM', name, lod, sum(len(f) - 2 for f in faces), path.stat().st_size, 'length', round(max(y) - min(y), 2))


for team, draw in (('shared-forestry-horse-team-1900', logging), ('shared-farm-plough-team-1900', ploughing)):
    for lod in (0, 1): repair(team, lod, draw)
