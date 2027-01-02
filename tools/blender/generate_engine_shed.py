"""Blender 4.0+: the level-1 railway works, a single-road engine shed of about 1900 with its track stub.

blender --background --factory-startup --python tools/blender/generate_engine_shed.py [-- --no-manifest]

Authored here, not generated. The recipe below draws on the trim sheet of works_arch.py (brick, slate, ashlar, the
arched window and the gate cell of the goods shed), and the model is built and exported by `build_works` of
import_generated_asset.py, like every other works model: one mesh, one material, one small embedded sheet.

Source axes +Z up, metres, runtime = (x, z, -y). Unlike the industries, whose rail side is runtime +Z, this shed
is laid along its own track: the long axis and the stub run along runtime Z, the engine door is in the gable at
runtime -Z (source +Y) and the stub ends 16 m beyond it, where `rail_side` lies. The footprint centre of the
shed is the origin.
"""
import bpy, json, math, runpy, sys
from pathlib import Path
from mathutils import Vector

HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]; sys.path.insert(0, str(HERE))
import works_sites
from works_arch import SKIRT, REPEAT

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ID = 'shared-engine-shed-1900'; PACKS = ('norway', 'rhine', 'tyne')
HALF_W, HALF_L, HIGH, RIDGE, FLOOR = 4.0, 11.0, 5.0, 2.3, .5          # 8 x 22 m, walls 5 m, plinth
DOOR_W, DOOR_H, STUB = 4.0, 4.7, 16.0                                  # clear of a 4.2 m engine on rails at .3 m
# 192 px and 64 px: the Rhine pack had 0.22 MiB of its 128 MiB texture budget left when this model was added.
SPEC = {'region': 'norway', 'folder': 'works', 'id': ID, 'kind': 'building', 'recipe': 'engine_shed', 'texture': [192, 64], 'maxTriangles': [3000, 400], 'maxBytes': [600000, 90000],
        'nodes': {'ground_origin': [0, 0, 0]}, 'requiredNodes': ['ground_origin', 'rail_side', 'worker_1'], 'maxDimensionsM': [14.5, 11, 40], 'quality': 88, 'manifest': False}


def both(part, corners, tex, span=(0, 0, 1, 1), gap=.08, rim='trim'):
    """Door leaf seen from both sides, with closed edges."""
    q = [Vector(c) for c in corners]; n = (q[1] - q[0]).cross(q[3] - q[0]).normalized() * gap / 2; a, b, c, d = span
    part.quad([p + n for p in q], tex, span); part.quad([p - n for p in (q[1], q[0], q[3], q[2])], tex, (c, b, a, d))
    if part.lod: return
    for p, r in zip(q, q[1:] + q[:1]): part.quad([p - n, r - n, r + n, p + n], rim)


def engine_shed(kit, lod):
    """Brick shed on an ashlar plinth: one road through a tall door in the gable, arched windows, a louvred smoke vent on the ridge, a lean-to workshop."""
    b = kit.use(['brick', 'slate', 'ashlar', 'loose'], ['arched', 'gate', 'door'], ['plank', 'boardside', 'iron', 'coal', 'steel'])
    x0, x1, y0, y1, f, e, dw = -HALF_W, HALF_W, -HALF_L, HALF_L, FLOOR, .10, DOOR_W / 2
    # plinth: closed on three sides, open at the door
    for p, q in (((x0 - e, y0 - e), (x1 + e, y0 - e)), ((x1 + e, y0 - e), (x1 + e, y1 + e)), ((x0 - e, y1 + e), (x0 - e, y0 - e)), ((x1 + e, y1 + e), (dw, y1 + e)), ((-dw, y1 + e), (x0 - e, y1 + e))): b.wall(p, q, -SKIRT, f, 'ashlar')
    for xa, xb in ((x0 - e, x0 + .3), (x1 - .3, x1 + e)): b.flat(xa, y0 - e, xb, y1 + e, f, 'stonecap')
    b.flat(x0 + .3, y0 - e, x1 - .3, y0 + .3, f, 'stonecap')
    for xa, xb in ((x0 + .3, -dw), (dw, x1 - .3)): b.flat(xa, y1 - .3, xb, y1 + e, f, 'stonecap')
    # walls; the door gable is built around a real opening
    b.wall((x0, y0), (x1, y0), f, HIGH, 'brick'); b.wall((x1, y0), (x1, y1), f, HIGH, 'brick'); b.wall((x0, y1), (x0, y0), f, HIGH, 'brick')
    b.wall((x1, y1), (dw, y1), f, HIGH, 'brick'); b.wall((-dw, y1), (x0, y1), f, HIGH, 'brick', HALF_W + dw)
    b.strip([(dw, y1, DOOR_H), (-dw, y1, DOOR_H), (-dw, y1, HIGH), (dw, y1, HIGH)], 'brick', ((HALF_W - dw) / REPEAT, (HALF_W + dw) / REPEAT), rise=1.25)
    b.tri((x0, y0, HIGH), (x1, y0, HIGH), (0, y0, HIGH + RIDGE), 'brick'); b.tri((x1, y1, HIGH), (x0, y1, HIGH), (0, y1, HIGH + RIDGE), 'brick')
    # doorway: dark inside behind brick reveals, stone lintel, two leaves standing open
    r = y1 - .35
    b.quad([(dw, r, -.5), (-dw, r, -.5), (-dw, r, DOOR_H), (dw, r, DOOR_H)], 'dark')
    b.strip([(dw, y1 + e, -SKIRT), (dw, r, -SKIRT), (dw, r, DOOR_H), (dw, y1 + e, DOOR_H)], 'brick', (0, .06)); b.strip([(-dw, r, -SKIRT), (-dw, y1 + e, -SKIRT), (-dw, y1 + e, DOOR_H), (-dw, r, DOOR_H)], 'brick', (0, .06))
    b.quad([(dw, y1, DOOR_H), (dw, r, DOOR_H), (-dw, r, DOOR_H), (-dw, y1, DOOR_H)], 'stonecap')
    if not lod:
        b.block((-dw - .35, y1, DOOR_H), (dw + .35, y1 + .09, DOOR_H + .42), 'stonecap', bottom=True)           # lintel
        for s in (-1, 1): xa, xb = sorted((s * dw, s * (dw + .3))); b.block((xa, y1, f), (xb, y1 + .09, DOOR_H), 'stonecap')   # jamb stones
        b.quad([(-.45, y1 + .02, HIGH + .75), (.45, y1 + .02, HIGH + .75), (.45, y1 + .02, HIGH + 1.5), (-.45, y1 + .02, HIGH + 1.5)][::-1], 'dark')   # gable vent
    turn = math.radians(118)
    for s in (-1, 1):
        hinge = Vector((s * (dw + .02), y1 + .12, .34)); end = hinge + Vector((-s * math.cos(turn), math.sin(turn), 0)) * (dw - .02); up = Vector((0, 0, DOOR_H - .38)); q = [hinge, end, end + up, hinge + up]
        both(b, q if s > 0 else [q[1], q[0], q[3], q[2]], 'gate', (.5, 0, 1, 1) if s > 0 else (0, 0, .5, 1))
    # windows and pilasters of the long sides; the lean-to covers the rear of the +X side
    lean = (y0 + 1.0, y0 + 8.0)
    for y in (-8, -4, 0, 4, 8):
        b.opening((x0, y1), (x0, y0), 'arched', -y, 1.75, 1.3, 2.6)
        if y > lean[1] + 1: b.opening((x1, y0), (x1, y1), 'arched', y, 1.75, 1.3, 2.6)
    if not lod:
        for y in (-10.6, -6, -2, 2, 6, 10.6):
            b.block((x0 - .24, y - .32, f), (x0, y + .32, HIGH - .25), 'brick', 'stonecap')
            if y > lean[1]: b.block((x1, y - .32, f), (x1 + .24, y + .32, HIGH - .25), 'brick', 'stonecap')
    # roof and the raised smoke vent along the ridge
    b.roof((x0, y0, 0), (x1, y1, HIGH), RIDGE, 'slate', 'y', .5, .4, edge='trim')
    vw, va, vb = .85, y0 + 3.0, y1 - 3.0; k = RIDGE / HALF_W; top = HIGH + .16 + RIDGE; z0, z1 = top - vw * k - .05, top + .75
    for s in (-1, 1):                                                  # louvres: slanted boards before the dark of the vent, posts between
        q = [(s * vw, va, z0), (s * vw, vb, z0), (s * vw, vb, z1), (s * vw, va, z1)]; b.quad(q if s > 0 else [q[1], q[0], q[3], q[2]], 'dark'); n = 4 if not lod else 2; step = (z1 - z0 - .1) / n
        for i in range(n):
            low, high = z0 + .06 + i * step, z0 + .06 + (i + .78) * step; q = [(s * (vw + .16), va, low), (s * (vw + .16), vb, low), (s * (vw + .02), vb, high), (s * (vw + .02), va, high)]; b.strip(q if s > 0 else [q[1], q[0], q[3], q[2]], 'timber', (0, (vb - va) / REPEAT))
        for i in range(6) if not lod else (): y = va + (vb - va) * i / 5; b.beam((s * (vw + .1), y, z0 - .1), (s * (vw + .1), y, z1), .16, 'trim', caps=False)
    b.quad([(vw, vb, z0), (-vw, vb, z0), (-vw, vb, z1), (vw, vb, z1)], 'plank'); b.quad([(-vw, va, z0), (vw, va, z0), (vw, va, z1), (-vw, va, z1)], 'plank')
    b.quad([(vw, vb, z1), (-vw, vb, z1), (0, vb, z1 + .42)], 'plank'); b.quad([(-vw, va, z1), (vw, va, z1), (0, va, z1 + .42)], 'plank')
    b.roof((-vw, va, 0), (vw, vb, z1), .42, 'slate', 'y', .32, .3, .1, 'trim')
    # lean-to workshop with its forge chimney
    lx, la, lb, lh, lt = x1 + 3.2, lean[0], lean[1], 2.9, 4.25
    for p, q in (((x1, la - e), (lx + e, la - e)), ((lx + e, la - e), (lx + e, lb + e)), ((lx + e, lb + e), (x1, lb + e))): b.wall(p, q, -SKIRT, f, 'ashlar')
    b.wall((x1, la), (lx, la), f, lh, 'brick'); b.wall((lx, la), (lx, lb), f, lh, 'brick'); b.wall((lx, lb), (x1, lb), f, lh, 'brick')
    b.tri((x1, la, lh), (lx, la, lh), (x1, la, lt), 'brick'); b.tri((lx, lb, lh), (x1, lb, lh), (x1, lb, lt), 'brick')
    ov, kk = .4, (lt - lh) / 3.2; ze = lh - ov * kk + .12; zt = lt + .12; ra, rb, rx = la - .3, lb + .3, lx + ov
    b.strip([(rx, ra, ze), (rx, rb, ze), (x1, rb, zt), (x1, ra, zt)], 'slate', (0, (rb - ra) / REPEAT)); b.strip([(rx, rb, ze - .12), (rx, ra, ze - .12), (x1, ra, zt - .12), (x1, rb, zt - .12)], 'timber', (0, (rb - ra) / REPEAT))
    b.quad([(rx, ra, ze - .12), (rx, rb, ze - .12), (rx, rb, ze), (rx, ra, ze)], 'trim')
    b.quad([(x1, ra, zt - .2), (rx, ra, ze - .2), (rx, ra, ze + .02), (x1, ra, zt + .02)], 'trim'); b.quad([(rx, rb, ze - .2), (x1, rb, zt - .2), (x1, rb, zt + .02), (rx, rb, ze + .02)], 'trim')
    b.opening((lx, lb), (x1, lb), 'door', .3, f, 1.0, 2.1); b.opening((lx, la), (lx, lb), 'arched', -1.7, f + .8, .9, 1.4); b.opening((lx, la), (lx, lb), 'arched', 1.7, f + .8, .9, 1.4)
    kit.empty('smoke_origin_1', b.chimney(lx - .75, la + 1.1, lh - .4, 6.7, .72, 'brick'))
    # track stub on its ballast bed: from the dark of the doorway to 16 m beyond the gable
    ya, yb, bt, bw, bb = r, y1 + STUB, .12, 1.55, 2.35
    b.strip([(bw, ya, bt), (bw, yb, bt), (-bw, yb, bt), (-bw, ya, bt)], 'loose', (0, (yb - ya) / REPEAT))
    b.strip([(bb, y1 + e, -.5), (bb, yb, -.5), (bw, yb, bt), (bw, y1 + e, bt)], 'loose', (0, STUB / REPEAT), rise=1.5); b.strip([(-bb, yb, -.5), (-bb, y1 + e, -.5), (-bw, y1 + e, bt), (-bw, yb, bt)], 'loose', (0, STUB / REPEAT), rise=1.5)
    b.strip([(bb, yb + .5, -.5), (-bb, yb + .5, -.5), (-bw, yb, bt), (bw, yb, bt)], 'loose', (0, .5), rise=1.5)
    b.track((0, ya + .05), (0, yb), .10, 1.435)
    for i in range(int(STUB)) if lod else (): y = y1 + .5 + i; b.strip([(1.22, y - .1, bt + .02), (1.22, y + .1, bt + .02), (-1.22, y + .1, bt + .02), (-1.22, y - .1, bt + .02)], 'timber', (0, .03))   # far level: sleepers as flat boards
    # water column beside the road, arm parked along the track
    if not lod:
        wx, wy = 2.75, y1 + 7.5; b.block((wx - .4, wy - .4, -.6), (wx + .4, wy + .4, .3), 'stonecap'); b.bar((wx, wy, .3), (wx, wy, 3.7), .30, 'iron', 7, True); b.bar((wx, wy, 3.55), (wx, wy + 2.1, 3.75), .2, 'iron', 6, True)
        b.bar((wx, wy + 2.05, 3.7), (wx, wy + 2.05, 2.7), .17, 'boardside', 5, True); b.bar((wx, wy, 3.7), (wx, wy, 4.05), .42, 'iron', 7, True, taper=.3)
    # coal stage on the other side: a timber crib at tender height
    cx0, cx1, cy0, cy1 = -5.5, -2.7, y1 + 6.0, y1 + 10.5
    b.block((cx0, cy0, -.8), (cx1, cy1, 1.25), 'boardside', 'coal')
    if not lod:
        for x in (cx0 - .07, (cx0 + cx1) / 2, cx1 + .07):
            for y in (cy0 - .07, cy1 + .07): b.beam((x, y, -.8), (x, y, 1.45), .2, caps=False)
        b.heap(((cx0 + cx1) / 2 - .2, (cy0 + cy1) / 2, 1.2), 1.15, 1.9, .75, 'coal', 8, 3, 1)
    kit.empty('rail_side', (0, yb, 0)); kit.empty('rail_door', (0, y1, 0)); kit.empty('worker_1', (3.5, y1 + 3.0, 0))


def register():
    """One entry per pack that shares the model; the importer itself would only write the pack of its region."""
    entry = {'id': ID, 'kind': SPEC['kind'], 'requiredNodes': SPEC['requiredNodes'], 'maxDimensionsM': SPEC['maxDimensionsM'],
             'lods': [{'path': f'/models/works/{ID}_lod{i}.glb', 'maxTriangles': SPEC['maxTriangles'][i], 'maxBytes': SPEC['maxBytes'][i]} for i in (0, 1)]}
    for pack in PACKS:
        path = ROOT / f'assets/runtime/packs/{pack}.json'; manifest = json.loads(path.read_text()); old = next((a for a in manifest['assets'] if a['id'] == ID), None)
        if old: old.clear(); old.update(entry)
        else: manifest['assets'].append(entry)
        path.write_text(json.dumps(manifest, indent=2) + '\n')


works_sites.engine_shed = engine_shed
work = ROOT / 'artifacts/generated-textures'; work.mkdir(parents=True, exist_ok=True); spec = work / f'{ID}.spec.json'; spec.write_text(json.dumps({'authored': True, 'outputs': [SPEC]}))
sys.argv = [*(sys.argv[:sys.argv.index('--')] if '--' in sys.argv else sys.argv), '--', str(spec), str(work), '--no-sheet']
runpy.run_path(str(HERE / 'import_generated_asset.py'), run_name='__main__')
if '--no-manifest' not in ARGS: register()
print('RF_ENGINE_SHED', ID)
