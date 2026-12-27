"""Writes a review spec with the old model above the new one: near level, far level, close-up, all from one camera.

python3 tools/blender/gallery_fix_sheets.py <folder with the old models/> <out.json> <id>[:x,y,z,size[,yaw]] ...
Then run review_works.py on the spec and review_montage.py <spec> docs/art/generated/review/gallery-fixes.
"""
import json, sys
from pathlib import Path

old, out = str(Path(sys.argv[1]).resolve()), sys.argv[2]; jobs = []
for item in sys.argv[3:]:
    name, _, close = item.partition(':'); v = [float(x) for x in close.split(',')] if close else [2, -4.5, 2, 6]; yaw = v[4] if len(v) > 4 else 30; tiles = []
    for root, when in ((old, 'before'), (None, 'after')):
        for extra, label in (({'lod': 0}, 'near'), ({'lod': 1}, 'far'), ({'lod': 0, 'at': v[:3], 'size': v[3], 'pitch': 18}, 'close-up')): tiles.append({'yaw': yaw, 'pixels': [560, 420], 'label': f'{name}  {when}, {label}', **extra, **({'root': root} if root else {})})
    jobs.append({'id': name, 'out': name, 'columns': 3, 'tiles': tiles})
Path(out).write_text(json.dumps(jobs))
