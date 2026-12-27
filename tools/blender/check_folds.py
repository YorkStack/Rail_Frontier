"""Counts triangles whose winding disagrees with their own shading normals: folded or flipped faces, at both levels. Needs numpy, not Blender.

python3 tools/blender/check_folds.py [least share of the surface to list, default .002]
This finds what decimation breaks. A whole part wound inside out has agreeing normals; review_works.py --inside finds that.
"""
import json, struct, sys
import numpy as np
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]; least = float(sys.argv[1]) if len(sys.argv) > 1 else .002; paths = set(); KIND = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
for region in ('norway', 'rhine', 'tyne', 'arizona'):
    for asset in json.loads((ROOT / f'assets/runtime/packs/{region}.json').read_text())['assets']: paths |= {(asset['id'].split('/')[-1], i, lod['path']) for i, lod in enumerate(asset['lods']) if asset['kind'] not in ('vegetation',)}
for name, lod, path in sorted(paths):
    raw = (ROOT / f'assets/runtime{path}').read_bytes(); size = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + size]); blob = raw[28 + size:]
    def read(i): a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]; return np.frombuffer(blob, KIND[a['componentType']], a['count'] * WIDE[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], -1)
    bad = total = 0.; count = 0
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            at = read(p['attributes']['POSITION']).astype(float); n = read(p['attributes']['NORMAL']).astype(float); t = read(p['indices']).reshape(-1, 3); cross = np.cross(at[t[:, 1]] - at[t[:, 0]], at[t[:, 2]] - at[t[:, 0]]); area = np.linalg.norm(cross, axis=1) / 2; turned = (cross * n[t].sum(1)).sum(1) < -.05 * area
            bad += area[turned].sum(); total += area.sum(); count += int((turned & (area > 1e-4)).sum())
    if total and bad / total > least: print(f'{name:34} lod{lod} {count:4} faces, {bad / total * 100:5.2f} % of the surface')
