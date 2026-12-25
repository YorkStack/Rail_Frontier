"""Blender 4.0+: re-encode opaque PNG textures inside runtime GLBs as WebP (EXT_texture_webp).

blender --background --factory-startup --python tools/blender/glb_webp.py -- [--tiles 128] [--edge 768] [--quality 82] <file.glb>...

--edge N limits every image; --tiles N limits images of 256 px or less (repeating material tiles) to N px.
Images with an alpha channel stay PNG: lossy WebP drops the colour below transparent texels, which
gives cutout foliage dark fringes. The importer calls `convert` after every export.
"""
import bpy, json, struct, sys, tempfile
import numpy as np
from pathlib import Path


def read(path):
    data = Path(path).read_bytes(); size = struct.unpack('<I', data[12:16])[0]; return json.loads(data[20:20 + size]), data[28 + size:]


def png_info(png):
    """Edge length and whether any texel can be transparent (RGBA, grey+alpha or a tRNS chunk)."""
    width, _height, _depth, kind = struct.unpack('>IIBB', png[16:26]); return width, kind in (4, 6) and not opaque(png) or b'tRNS' in png[:4096]


def webp_width(data):
    return struct.unpack('<H', data[26:28])[0] & 0x3fff if data[12:16] == b'VP8 ' else (struct.unpack('<I', data[21:25])[0] & 0x3fff) + 1 if data[12:16] == b'VP8L' else int.from_bytes(data[24:27], 'little') + 1


def opaque(png):
    with tempfile.TemporaryDirectory() as folder:
        file = Path(folder) / 'a.png'; file.write_bytes(png); image = bpy.data.images.load(str(file)); values = np.empty(image.size[0] * image.size[1] * 4, np.float32); image.pixels.foreach_get(values); bpy.data.images.remove(image); return values[3::4].min() > .996


def encode(png, limit, quality, data_map):
    with tempfile.TemporaryDirectory() as folder:
        file = Path(folder) / 'in.png'; file.write_bytes(png); source = bpy.data.images.load(str(file)); width, height = source.size; values = np.empty(width * height * 4, np.float32); source.pixels.foreach_get(values); bpy.data.images.remove(source)
        image = bpy.data.images.new('webp', width, height, alpha=False, is_data=data_map); image.pixels.foreach_set(values); image.update()
        if limit and width > limit: image.scale(limit, max(1, round(height * limit / width)))
        image.file_format = 'WEBP'; out = Path(folder) / 'out.webp'; image.filepath_raw = str(out); image.save(quality=quality); bpy.data.images.remove(image); return out.read_bytes()


def convert(path, quality=82, tiles=None, edge=None):
    doc, binary = read(path); images = doc.get('images', [])
    if not images: return None
    before = Path(path).stat().st_size; normals = {doc['textures'][m['normalTexture']['index']].get('source') for m in doc['materials'] if 'normalTexture' in m}; replaced = {}
    for index, image in enumerate(images):
        view = doc['bufferViews'][image['bufferView']]; start = view.get('byteOffset', 0); png = binary[start:start + view['byteLength']]
        if image['mimeType'] == 'image/webp':                        # already converted: touch it again only to shrink it
            if not edge or webp_width(png) <= edge: continue
            width = webp_width(png); alpha = False
        else: width, alpha = png_info(png)
        if alpha: continue
        encoded = encode(png, tiles if tiles and width <= 256 else edge, max(quality, 88) if index in normals else quality, index in normals)
        replaced[image['bufferView']] = encoded; image['mimeType'] = 'image/webp'
        for texture in doc['textures']:
            if texture.get('source') == index and 'extensions' not in texture: del texture['source']; texture.setdefault('extensions', {})['EXT_texture_webp'] = {'source': index}
    if not replaced: return None
    for key in ('extensionsUsed', 'extensionsRequired'): doc[key] = sorted({*doc.get(key, []), 'EXT_texture_webp'})
    blob = bytearray()
    for index, view in enumerate(doc['bufferViews']):
        start = view.get('byteOffset', 0); part = replaced.get(index, binary[start:start + view['byteLength']]); blob += b'\0' * (-len(blob) % 4); view['byteOffset'] = len(blob); view['byteLength'] = len(part); blob += part
    blob += b'\0' * (-len(blob) % 4); doc['buffers'][0]['byteLength'] = len(blob); text = json.dumps(doc, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
    Path(path).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(blob), b'BIN\0') + blob); return before, Path(path).stat().st_size


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]; options = {}
    while args and args[0].startswith('--'): options[args[0][2:]] = int(args[1]); args = args[2:]
    for file in args:
        result = convert(file, **options)
        if result: print('RF_WEBP', Path(file).name, *result)
