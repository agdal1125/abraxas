"""Lay out the actual game triangles. Keep one UV pair per triangle corner."""
import bpy
import json
import math
from pathlib import Path
import sys

folder = Path(sys.argv[-1])
bpy.ops.object.select_all(action="DESELECT")
for key in ("player", "demi"):
    path = folder / (key + ".json")
    data = json.loads(path.read_text(encoding="utf8"))
    xyz = data["position"]
    index = data["index"]
    mesh = bpy.data.meshes.new(key)
    mesh.from_pydata(list(zip(*[iter(xyz)] * 3)), [], list(zip(*[iter(index)] * 3)))
    obj = bpy.data.objects.new(key, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    mesh.uv_layers.new()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(67), margin_method="ADD", island_margin=.0039)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)
    assert [loop.vertex_index for loop in mesh.loops] == index
    data["uv"] = [round(x, 7) for loop in mesh.uv_layers.active.uv for x in loop.vector]
    assert len(data["uv"]) == 2*len(index)
    print(key, len(index)//3, "triangles", len(data["uv"])//2, "corners")
    path.write_text(json.dumps(data, separators=(",", ":")), encoding="utf8")
