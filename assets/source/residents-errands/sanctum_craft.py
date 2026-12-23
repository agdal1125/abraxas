"""Shared shape helpers for the sanctum errand crafts (Pomu, Sola, Selen, Tors).

The props share chamfered slabs, star prisms, gold veins and glints.
"""
import math

QUARTER = math.pi / 4


def chamfer_rect(width, depth, cut):
    # Eight-point outline of a rectangle with its corners cut at 45 degrees.
    w, d, c = width / 2, depth / 2, min(cut, width / 2, depth / 2)
    return [(-w + c, -d), (w - c, -d), (w, -d + c), (w, d - c), (w - c, d), (-w + c, d), (-w, d - c), (-w, -d + c)]


def star_points(points, outer, inner, turn=math.pi / 2):
    # Alternating outer and inner radii; the first outer point sits at `turn`.
    return [((outer if i % 2 == 0 else inner) * math.cos(turn + i * math.pi / points),
             (outer if i % 2 == 0 else inner) * math.sin(turn + i * math.pi / points)) for i in range(points * 2)]


def inlay(p, outline, surface, color):
    # Embed the edge in the host wall and follow its curvature all the way to the centre.
    p.add_loft([[surface(x * t, y * t, h) for x, y in outline]
                for t, h in ((.97, -.005), (1, .0024), (.52, .003), (.08, .0037))], color)
    for face in p.parts[-1][0].polygons:
        face.use_smooth = len(outline) <= face.index < 3 * len(outline)


def radius_at(profile, z):
    for (lo, r), (hi, s) in zip(profile, profile[1:]):
        if lo <= z <= hi:
            return r + (s - r) * (z - lo) / (hi - lo)
    raise ValueError(f"Inlay outside wall at {z}")


def polish_band(p):
    # Share normals around the circumference but keep horizontal rims crisp.
    for face in p.parts[-1][0].polygons:
        face.use_smooth = abs(face.normal.z) < .95


def prism(p, outline, z0, z1, color, top=1.0, at=(0.0, 0.0)):
    # Vertical prism through a 2D outline; `top` scales the upper ring for a tapered plinth.
    ox, oy = at
    p.add_loft([[(ox + x, oy + y, z0) for x, y in outline], [(ox + x * top, oy + y * top, z1) for x, y in outline]], color)


def slab(p, width, depth, z0, z1, color, cut=.03, top=1.0, at=(0.0, 0.0)):
    prism(p, chamfer_rect(width, depth, cut), z0, z1, color, top, at)


def star(p, points, outer, inner, z0, z1, color, at=(0.0, 0.0), turn=math.pi / 2):
    prism(p, star_points(points, outer, inner, turn), z0, z1, color, at=at)


def glint(p, size, x, y, z, color, depth=.008):
    # Flat diamond lying on a top face, centred at height z.
    p.add_box((size, size, depth), (x, y, z), color, bevel=0, rot_euler=(0, 0, QUARTER))


def front_glint(p, size, x, y, z, color, depth=.01):
    # Upright diamond on a face that looks toward -Y (the camera side).
    p.add_box((size, depth, size), (x, y, z), color, bevel=0, rot_euler=(0, QUARTER, 0))


def bar(p, a, b, width, z, height, color):
    # Thin inlaid line between two points on a top face.
    (ax, ay), (bx, by) = a, b
    p.add_box((math.hypot(bx - ax, by - ay), width, height), ((ax + bx) / 2, (ay + by) / 2, z), color,
              bevel=0, rot_euler=(0, 0, math.atan2(by - ay, bx - ax)))


def segment(p, start, end, r0, r1, color, vertices=8):
    # Faceted frustum from `start` (radius r0) to `end` (radius r1) in the XZ plane.
    (sx, sy, sz), (ex, ey, ez) = start, end
    dx, dz = ex - sx, ez - sz
    length = math.hypot(dx, dz)
    p.add_cylinder(r0, r1, length, ((sx + ex) / 2, (sy + ey) / 2, (sz + ez) / 2), color, vertices=vertices,
                   bevel=0, smooth=False, rot_euler=(0, math.atan2(dx, dz), 0))


def raw_dims(p):
    # Bounding size of the parts before build_combined_object rescales them to the contract size.
    lo, hi = [math.inf] * 3, [-math.inf] * 3
    for mesh, _ in p.parts:
        for v in mesh.vertices:
            for i in range(3):
                lo[i], hi[i] = min(lo[i], v.co[i]), max(hi[i], v.co[i])
    return tuple(round(hi[i] - lo[i], 4) for i in range(3))


def check_stretch(key, p, dims, limit=.15):
    # The contract size is fixed; refuse geometry that would be visibly squashed to fit it.
    raw = raw_dims(p)
    ratios = [dims[i] / raw[i] for i in range(3)]
    assert all(abs(r - 1) <= limit for r in ratios), (key, 'raw', raw, 'contract', dims)
    return raw
