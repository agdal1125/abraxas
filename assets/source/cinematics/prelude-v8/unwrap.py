"""Prepare both actors for Cycles. Keep one UV pair per triangle corner.

The player is laid out from the game triangles. Demi arrives as the game's own
Draco/WebP GLB, already painted: weld it, split it into parts, save its fur.
"""
import bpy
import json
import math
from pathlib import Path
import sys

import numpy as np

folder, demi = Path(sys.argv[-2]), sys.argv[-1]


def write(key, data):
    print(key, len(data["index"])//3, "triangles", len(data["uv"])//2, "corners")
    (folder / (key + ".json")).write_text(json.dumps(data, separators=(",", ":")), encoding="utf8")


def unwrap_player():
    bpy.ops.object.select_all(action="DESELECT")
    data = json.loads((folder / "player.json").read_text(encoding="utf8"))
    xyz, index = data["position"], data["index"]
    mesh = bpy.data.meshes.new("player")
    mesh.from_pydata(list(zip(*[iter(xyz)] * 3)), [], list(zip(*[iter(index)] * 3)))
    obj = bpy.data.objects.new("player", mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    mesh.uv_layers.new()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(67), margin_method="ADD", island_margin=.0039)
    bpy.ops.object.mode_set(mode="OBJECT")
    assert [loop.vertex_index for loop in mesh.loops] == index
    data["uv"] = [round(x, 7) for loop in mesh.uv_layers.active.uv for x in loop.vector]
    assert len(data["uv"]) == 2*len(index)
    write("player", data)


def components(count, triangles):
    parent = list(range(count))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for a, b, c in triangles.tolist():
        parent[find(a)] = find(b)
        parent[find(b)] = find(c)
    return np.array([find(i) for i in range(count)])


def decode_demi():
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=demi, merge_vertices=False)
    obj, = (o for o in set(bpy.data.objects) - before if o.type == "MESH")
    mesh = obj.data
    # Undo the importer's Z-up turn: the film remaps both actors from the game axes.
    points = np.array([tuple(obj.matrix_world @ v.co) for v in mesh.vertices])
    points = np.stack((points[:, 0], points[:, 2], -points[:, 1]), axis=1)
    # The GLB splits vertices along UV seams. Weld them, or a moving limb opens the seam.
    _, first, weld = np.unique(points.round(4), axis=0, return_index=True, return_inverse=True)
    corners = np.array([loop.vertex_index for loop in mesh.loops])
    index = weld.ravel()[corners].reshape((-1, 3))
    xyz = points[first]
    uv = np.array([tuple(loop.vector) for loop in mesh.uv_layers.active.uv]).reshape((-1, 3, 2))
    solid = (index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 2] != index[:, 0])
    index, uv = index[solid], uv[solid]
    roots = components(len(xyz), index)
    islands = sorted((np.flatnonzero(roots == r) for r in np.unique(roots)), key=len, reverse=True)
    assert len(islands) == 6, [len(i) for i in islands]
    part = np.empty(len(xyz), dtype=object)
    part[islands[0]], part[islands[1]] = "body", "tail"
    assert xyz[islands[1], 2].mean() < 0
    # Tongue sits under the nose; the two domes mirror each other.
    for ids in islands[2:]:
        x, y, _ = xyz[ids].mean(axis=0)
        part[ids] = "eye" if abs(x) > .05 else "nose" if y > .645 else "tongue"
    assert [int((part == k).sum() > 0) for k in ("body", "tail", "eye", "nose", "tongue")] == [1]*5
    assert abs(xyz[:, 1].min()) < 1e-3 and abs(xyz[:, 1].max() - 1) < 1e-3
    image, = (i for i in bpy.data.images if i.size[0] == 768)
    image.file_format = "PNG"
    image.save(filepath=str(folder / "demi-fur.png"))
    write("demi", {"position": xyz.round(6).ravel().tolist(), "index": index.ravel().tolist(),
                   "uv": uv.round(7).ravel().tolist(), "part": part.tolist()})


unwrap_player()
decode_demi()
