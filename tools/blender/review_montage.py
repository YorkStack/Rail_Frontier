"""Joins the tiles of review_works.py into one sheet below 300 KB. python3 tools/blender/review_montage.py <spec.json> [folder]"""
import io, json, sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]; out = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'docs/art/generated/review'; out.mkdir(parents=True, exist_ok=True)
for job in json.loads(Path(sys.argv[1]).read_text()):
    name = job.get('out', job['id']); count = len(job.get('tiles') or range(4)); images = [Image.open(ROOT / f'artifacts/review/{name}_{i}.png').convert('RGB') for i in range(count)]; columns = job.get('columns', 2 if count in (1, 2, 4) else 3); w, h = images[0].size; sheet = Image.new('RGB', (columns * w, -(-count // columns) * h))
    for i, image in enumerate(images):
        sheet.paste(image, (i % columns * w, i // columns * h)); label = (job.get('tiles') or [{}] * 4)[i].get('label')
        if label: ImageDraw.Draw(sheet).text((i % columns * w + 9, i // columns * h + 7), label, fill=(255, 255, 255))
    for quality in (86, 80, 74, 66, 58):
        data = io.BytesIO(); sheet.save(data, 'JPEG', quality=quality, optimize=True, subsampling=0)
        if data.tell() <= 295_000: break
    (out / f'{name}.jpg').write_bytes(data.getvalue()); print(name, sheet.size, data.tell())
