"""Rewrites the model table of docs/art/STREET_VEHICLES.md from the GLBs. python3 tools/blender/street_table.py"""
import json, re, struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]; DOC = ROOT / 'docs/art/STREET_VEHICLES.md'; pack = json.loads((ROOT / 'assets/runtime/packs/norway.json').read_text())['assets']; rows = []
def read(path):
    raw = (ROOT / f'assets/runtime{path}').read_bytes(); doc = json.loads(raw[20:20 + struct.unpack('<I', raw[12:16])[0]]); low, high, count = [9e9] * 3, [-9e9] * 3, 0
    for mesh in doc['meshes']:
        for p in mesh['primitives']: a = doc['accessors'][p['attributes']['POSITION']]; low = list(map(min, low, a['min'])); high = list(map(max, high, a['max'])); count += doc['accessors'][p['indices']]['count'] // 3
    body = next((n['extras'] for n in doc['nodes'] if 'extras' in n), {}); return count, [h - l for h, l in zip(high, low)], body, [n['name'] for n in doc['nodes'] if 'mesh' not in n]
for asset in sorted((a for a in pack if a['lods'][0]['path'].startswith('/models/street/')), key=lambda a: (re.search(r'\d{4}|$', a['id']).group() or '9', a['id'])):
    (near, size, body, empties), (far, *_r) = (read(l['path']) for l in asset['lods']); moves = json.loads(body.get('rf_animated', '[]')); wheels = [f"{m['name'][5:]} {m['anim'][2]:g}" for m in moves if m['kind'] == 'spin']; other = [m['name'] for m in moves if m['kind'] != 'spin']; colours = [body.get('rf_paint', ''), *json.loads(body.get('rf_colours', '[]'))]
    rows.append(f"| `{asset['id']}` | {size[2]:.2f} x {size[0]:.2f} x {size[1]:.2f} | {near}/{far} | {', '.join(wheels) or '-'} | {'`swing_leg_*` (' + str(len(other)) + ')' if other and 'leg' in other[0] else ', '.join(other) or '-'} | {', '.join(e for e in empties if e not in ('ground_origin', 'forward_probe')) or '-'} | {' '.join(c for c in colours if c) or 'fixed'} |")
text = DOC.read_text(); head, rest = text.split('<!-- table -->'); tail = rest.split('<!-- /table -->')[1]
DOC.write_text(head + '<!-- table -->\n| Model | Length x width x height m | Triangles near/far | Wheels: part and radius m | Other moving parts | Empties | Paint, then alternatives |\n|---|---|---|---|---|---|---|\n' + '\n'.join(rows) + '\n<!-- /table -->' + tail); print(len(rows), 'models')
