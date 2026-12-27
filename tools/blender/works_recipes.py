"""Recipes on the small shared atlas of works_kit.py. The works, yard and harbour models are in works_sites.py, town models in works_town.py."""
import math
from mathutils import Vector


def cement_mixer(kit, lod):
    """Portable mixer of the 1930s: drum turns about its slanted axis on a two-wheeled frame."""
    b = kit.base; sides = 14 if not lod else 8
    for x in (-.52, .52): b.wheel((x, .1, .33), 'x', .33, .07, 'iron', 6, sides, .06, .06) if not lod else b.bar((x - .035, .1, .33), (x + .035, .1, .33), .66, 'iron', 9, True)
    b.bar((-.52, .1, .33), (.52, .1, .33), .07, 'iron')
    if lod: b.bar((0, .1, .33), (0, .1, .95), .2, 'green')
    else:
        for x in (-.36, .36): b.bar((x, .1, .33), (x, .1, 1.0), .08, 'green'); b.bar((x, -.55, .08), (x, .1, .4), .07, 'green')
        b.bar((-.36, -.55, .08), (.36, -.55, .08), .07, 'green'); b.bar((-.36, .1, .98), (.36, .1, .98), .07, 'green'); b.box((-.22, .28, .42), (.22, .72, .86), 'green', True); b.bar((.12, .6, .86), (.12, .6, 1.12), .05, 'iron', 6, True); b.bar((0, .72, .45), (0, 1.35, .3), .06, 'iron')
        b.wheel((.46, .1, 1.0), 'x', .2, .04, 'iron', 4, 10, .04)
    centre = Vector((0, 0, 1.12)); axis = Vector((0, -.82, .57)).normalized(); drum = kit.part('spin_drum', centre, axis, 2.1); u = Vector((1, 0, 0)); v = axis.cross(u); rings = [(-.40, .20), (-.30, .36), (.06, .38), (.38, .20)] if not lod else [(-.38, .24), (0, .40), (.38, .20)]
    at = lambda t, s, r: centre + axis * s + (u * math.cos(t) + v * math.sin(t)) * r
    for (s0, r0), (s1, r1) in zip(rings, rings[1:]):
        for i in range(sides): t0, t1 = math.tau * i / sides, math.tau * (i + 1) / sides; drum.quad([at(t0, s0, r0), at(t1, s0, r0), at(t1, s1, r1), at(t0, s1, r1)], 'green')
    drum.quad([at(math.tau * i / sides, *rings[-1]) for i in range(sides)], 'dark' if not lod else 'iron'); drum.quad([at(-math.tau * i / sides, *rings[0]) for i in range(sides)], 'green')
