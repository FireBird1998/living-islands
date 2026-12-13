"""Generate the local F04 reference with Blender in a disposable process."""
from hashlib import sha256
import json
from pathlib import Path
import bpy

if not bpy.app.background:
    raise RuntimeError("Run in a dedicated background Blender process")

source = Path(__file__).resolve()
destination = source.parents[3] / ".workspace" / "f04"
destination.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 1

# Build around the base so the object transform stays at the floor.
bpy.ops.mesh.primitive_cube_add(size=1)
post = bpy.context.object
post.name = "ScalePost"
for vertex in post.data.vertices:
    vertex.co.x *= 0.2
    vertex.co.y *= 0.2
    vertex.co.z += 0.5
post.data.update()
material = bpy.data.materials.new("ReferenceOchre")
material.diffuse_color = (0.9, 0.38, 0.06, 1)
post.data.materials.append(material)
socket = bpy.data.objects.new("SocketTop", None)
scene.collection.objects.link(socket)
socket.parent = post
socket.location = (0, 0, 1)


def export(stem):
    path = destination / (stem + ".glb")
    bpy.context.view_layer.update()
    result = bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", export_yup=True,
        export_animations=False, export_materials="EXPORT",
        export_cameras=False, export_lights=False,
    )
    if "FINISHED" not in result:
        raise RuntimeError(f"Export failed for {stem}")
    binary = path.read_bytes()
    entry = {
        "id": "scale-post", "revision": 1, "file": path.name,
        "source": "apps/game/assets/export_reference.py",
        "sourceRevision": sha256(source.read_bytes()).hexdigest(),
        "credit": "Living Islands contributors (Codex-assisted synthetic fixture)",
        "clearance": "local-test-only",
        "units": "metres", "origin": "base-centre", "up": "Y",
        "bounds": [0.2, 1, 0.2], "triangles": 12,
        "materials": ["ReferenceOchre"], "sockets": ["SocketTop"],
        "clips": [], "dependencies": [], "bytes": len(binary),
        "sha256": sha256(binary).hexdigest(),
    }
    path.with_suffix(".json").write_text(json.dumps([entry], indent=2) + "\n")
    print(stem, entry["bytes"], entry["sha256"])


export("reference")
post.scale.z = 2
export("wrong-scale")
post.scale.z = 1
post.scale.x = 2
export("wrong-width")
post.scale.x = 1
post.rotation_euler.z = 3.14159265
export("reversed")
post.rotation_euler.z = 0
socket.rotation_euler.z = 3.14159265
export("twisted-socket")
socket.rotation_euler.z = 0
bpy.data.objects.remove(socket, do_unlink=True)
export("missing-socket")
