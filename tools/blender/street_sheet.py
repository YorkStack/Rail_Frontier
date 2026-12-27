"""Contact sheet of street models: near, far, close-up and rear view in docs/art/generated/street/, plus the count of faces seen from behind.

python3 tools/blender/street_sheet.py <id>... [--inside]     (starts Blender for review_works.py, then joins the tiles)
A view may be set in SHOTS: close-up target in source axes, its width in metres and the camera angles.
"""
import json, math, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]; BLENDER = '/Applications/Blender.app/Contents/MacOS/Blender'
SHOTS = json.loads((Path(__file__).parent / 'street_shots.json').read_text())
ids = [a for a in sys.argv[1:] if not a.startswith('--')]; jobs = []; pack = {a['id']: a for a in json.loads((ROOT / 'assets/runtime/packs/norway.json').read_text())['assets']}
for name in ids:
    wide, high, long = pack[name]['maxDimensionsM']; s = SHOTS.get(name, {}); yaw = math.radians(s.get('yaw', 148)); c, d = abs(math.cos(yaw)), abs(math.sin(yaw)); size = s.get('size', 1.08 * max(2.2, d * long + c * wide + .9, 760 / 480 * (max(high, 1.9) * .94 + .34 * (c * long + d * wide)))); solid = s.get('high', high); man = [[wide / 2 + s.get('aside', .8), s.get('man', -long * .30), 0]]; view = {'yaw': s.get('yaw', 148), 'pitch': 20, 'size': size, 'at': [0, 0, high * .47], 'pixels': [760, 480]}
    jobs.append({'id': name, 'out': 'street_' + name, 'columns': 2, 'tiles': [{**view, 'people': man, 'label': f'{name}  near, person 1.8 m'}, {**view, 'lod': 1, 'people': man, 'label': 'far'},
        {**view, 'at': s.get('at', [0, long * .3, solid * .45]), 'size': s.get('close', max(1.5, size * .42)), 'yaw': s.get('closeYaw', 150), 'pitch': s.get('closePitch', 14), 'state': s.get('state', 0), 'label': 'close-up'}, {**view, 'yaw': s.get('rear', 40), 'pitch': 26, 'state': s.get('state', 0), 'label': 'rear'}]})
file = ROOT / 'artifacts/street_sheet.json'; file.parent.mkdir(exist_ok=True); file.write_text(json.dumps(jobs)); run = lambda *flags: subprocess.run(['nice', '-n', '10', BLENDER, '--background', '--factory-startup', '--python', str(ROOT / 'tools/blender/review_works.py'), '--', str(file), *flags], capture_output=True, text=True).stdout
text = run() if '--inside-only' not in sys.argv else ''
if 'Error' in text: print(text[-3000:])
if '--inside' in sys.argv or '--inside-only' in sys.argv:
    worst = {}
    for line in run('--inside').splitlines():
        if line.startswith('RF_INSIDE'): _tag, name, _l, lod, _y, _yaw, count = line.split(); worst[name, lod] = max(worst.get((name, lod), 0), int(count))
    print('faces seen from behind, worst view in pixels:', {f'{n} lod{l}': c for (n, l), c in worst.items()})
if '--inside-only' not in sys.argv: subprocess.run([sys.executable, str(ROOT / 'tools/blender/review_montage.py'), str(file), str(ROOT / 'docs/art/generated/street')], check=True); [(ROOT / f'docs/art/generated/street/street_{n}.jpg').rename(ROOT / f'docs/art/generated/street/{n}.jpg') for n in ids]
