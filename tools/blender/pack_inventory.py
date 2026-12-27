"""List every building and station model with triangles and texture sizes, and the decoded texture memory of each pack.

python3 tools/blender/pack_inventory.py [filter]
"""
import json, struct, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]; seen = {}


def size(data):
    if data[:4] == b'\x89PNG': return struct.unpack('>II', data[16:24])
    kind = data[12:16]
    if kind == b'VP8 ': return tuple(v & 0x3fff for v in struct.unpack('<HH', data[26:30]))
    if kind == b'VP8L': bits = struct.unpack('<I', data[21:25])[0]; return (bits & 0x3fff) + 1, (bits >> 14 & 0x3fff) + 1
    return int.from_bytes(data[24:27], 'little') + 1, int.from_bytes(data[27:30], 'little') + 1


def look(path):
    raw = path.read_bytes(); n = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + n]); blob = raw[28 + n:]
    tris = sum(doc['accessors'][p['indices']]['count'] // 3 for node in doc['nodes'] if 'mesh' in node for p in doc['meshes'][node['mesh']]['primitives'])
    images = [size(blob[doc['bufferViews'][i['bufferView']].get('byteOffset', 0):][:40]) for i in doc.get('images', [])]
    return tris, images, len(raw)


for region in ('norway', 'rhine', 'tyne', 'arizona'):
    pack = json.loads((ROOT / f'assets/runtime/packs/{region}.json').read_text()); total = sum(__import__('math').ceil(a * b * 16 / 3) for t in pack.get('textures', []) for a, b in [size((ROOT / f"assets/runtime{t['path']}").read_bytes()[:40])])
    for asset in pack['assets']:
        lods = [look(ROOT / f"assets/runtime{l['path']}") for l in asset['lods']]; used = lods[:1] if asset['kind'] == 'station' else lods; memory = sum(-(-a * b * 16 // 3) for l in used for a, b in l[1]); total += memory
        if len(sys.argv) > 1 and sys.argv[1] in asset['id'] + ' ' + asset['kind']: print(f"{region[0]} {asset['kind'][:9]:9} {asset['id']:34} {lods[0][0]:5}/{lods[1][0]:<5} {lods[0][1]} {lods[1][1]} {memory / 2 ** 20:.2f} MiB, limits {asset['lods'][0]['maxTriangles']}/{asset['lods'][1]['maxTriangles']}, {lods[0][2] // 1024}/{lods[1][2] // 1024} KB of {asset['lods'][0]['maxBytes'] // 1024}/{asset['lods'][1]['maxBytes'] // 1024}")
    print(f'{region}: {total / 2 ** 20:.2f} MiB, {len(pack["assets"])} assets')
