"""Shared small-mesh character authoring tools for background Blender."""

import json
from hashlib import sha256
from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

if not bpy.app.background:
    raise RuntimeError("Run in a dedicated background Blender process")

TAU = 2 * pi
T = Matrix.Translation


def rotation(axis, angle):
    return Matrix.Rotation(angle, 4, axis)


def around(point, matrix):
    return T(point) @ matrix @ T(-Vector(point))


def linear(rgb):
    return tuple(
        ((int(rgb[i : i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)
    ) + (1,)


class Character:
    def __init__(self, name, joints):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene = bpy.context.scene
        scene.unit_settings.system = "METRIC"
        scene.render.fps = 30
        self.name = name
        self.vertices, self.faces, self.colors, self.weights = [], [], [], {}
        arm = bpy.data.armatures.new(name)
        self.rig = bpy.data.objects.new(name, arm)
        scene.collection.objects.link(self.rig)
        bpy.context.view_layer.objects.active = self.rig
        bpy.ops.object.mode_set(mode="EDIT")
        for joint, parent, pivot in joints:
            bone = arm.edit_bones.new(joint)
            bone.head = pivot
            bone.tail = Vector(pivot) + Vector((0, 0, 0.08))
            if parent:
                bone.parent = arm.edit_bones[parent]
        bpy.ops.object.mode_set(mode="OBJECT")
        self.parents = {name: parent for name, parent, _ in joints}
        self.pivots = {name: pivot for name, _, pivot in joints}
        self.clips = []

    def vertex(self, point, color, joint):
        index = len(self.vertices)
        self.vertices.append(point)
        self.colors.append(linear(color))
        self.weights.setdefault(joint, []).append(index)
        return index

    def loft(self, joint, color, rings, segments=12, matrix=None):
        # Each ring describes height, radii and centre in the horizontal plane.
        first = len(self.vertices)
        for i, (z, rx, ry, x, y) in enumerate(rings):
            for j in range(segments):
                a = TAU * j / segments
                p = Vector((x + rx * cos(a), y + ry * sin(a), z))
                k = self.vertex(matrix @ p if matrix else p, color, joint)
                if i:
                    n = k + 1 if j < segments - 1 else k + 1 - segments
                    self.faces.append((k - segments, n - segments, n, k))
        end = len(self.vertices)
        self.faces.append(tuple(reversed(range(first, first + segments))))
        self.faces.append(tuple(range(end - segments, end)))

    def oval(self, joint, color, center, size, tilt=0, segments=12):
        x, y, z = center
        rx, ry, rz = size
        rings = []
        for i in range(9):
            a = (i / 8 - 0.5) * 3.02
            rings.append((z + rz * sin(a), rx * cos(a), ry * cos(a), x, y))
        self.loft(joint, color, rings, segments, around(center, rotation("Y", tilt)))

    def cord(self, joint, color, points, radius, segments=6):
        for i, coord in enumerate(points):
            p = Vector(coord)
            tangent = (
                Vector(points[min(i + 1, len(points) - 1)])
                - Vector(points[max(0, i - 1)])
            ).normalized()
            u = tangent.cross(Vector((0, 1, 0)))
            if u.length < 0.01:
                u = tangent.cross(Vector((1, 0, 0)))
            u.normalize()
            v = tangent.cross(u)
            for j in range(segments):
                a = TAU * j / segments
                k = self.vertex(p + radius * (u * cos(a) + v * sin(a)), color, joint)
                if i:
                    n = k + 1 if j < segments - 1 else k + 1 - segments
                    self.faces.append((k - segments, n - segments, n, k))

    def bind(self):
        mesh = bpy.data.meshes.new(self.name + "Skin")
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        obj = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = self.rig
        for joint, indices in self.weights.items():
            obj.vertex_groups.new(name=joint).add(indices, 1, "REPLACE")
        obj.modifiers.new("Skin", "ARMATURE").object = self.rig
        colors = mesh.color_attributes.new(
            name="Paint", type="FLOAT_COLOR", domain="POINT"
        )
        colors.data.foreach_set("color", [c for rgba in self.colors for c in rgba])
        material = bpy.data.materials.new("TrailPaint")
        material.use_nodes = True
        tree = material.node_tree
        paint = tree.nodes.new("ShaderNodeVertexColor")
        paint.layer_name = colors.name
        shader = tree.nodes.get("Principled BSDF")
        shader.inputs["Roughness"].default_value = 0.83
        tree.links.new(paint.outputs["Color"], shader.inputs["Base Color"])
        mesh.materials.append(material)
        self.rig.animation_data_create()

    def clip(self, name, frames, pose):
        self.clips.append(name)
        action = bpy.data.actions.new(name)
        action.use_fake_user = True
        self.rig.animation_data.action = action
        for frame in range(frames + 1):
            transforms = pose(frame / frames)
            world = {}
            for joint, parent in self.parents.items():
                bone = self.rig.pose.bones[joint]
                parent_matrix = world.get(parent, Matrix.Identity(4))
                matrix = transforms.get(joint, parent_matrix)
                world[joint] = matrix
                rest = bone.bone.matrix_local
                bone.matrix_basis = (
                    rest.inverted() @ parent_matrix.inverted() @ matrix @ rest
                )
                bone.keyframe_insert("location", frame=frame, group=joint)
                bone.keyframe_insert("rotation_quaternion", frame=frame, group=joint)
        self.rig.animation_data.action = None

    def export(self, script, revision, sockets):
        script = Path(script).resolve()
        destination = script.parents[3] / ".workspace" / "models"
        destination.mkdir(parents=True, exist_ok=True)
        path = destination / (self.name.lower() + ".glb")
        for bone in self.rig.pose.bones:
            bone.matrix_basis.identity()
        bpy.context.view_layer.update()
        bpy.ops.wm.save_as_mainfile(
            filepath=str(path.with_suffix(".blend")), compress=True
        )
        result = bpy.ops.export_scene.gltf(
            filepath=str(path),
            export_format="GLB",
            export_yup=True,
            export_animations=True,
            export_animation_mode="ACTIONS",
            export_force_sampling=True,
            export_frame_range=False,
            export_materials="EXPORT",
            export_cameras=False,
            export_lights=False,
        )
        if "FINISHED" not in result:
            raise RuntimeError("GLB export failed")
        binary = path.read_bytes()
        source = [script, Path(__file__)]
        entry = {
            "id": self.name.lower(),
            "revision": revision,
            "file": path.name,
            "sources": {p.name: sha256(p.read_bytes()).hexdigest() for p in source},
            "credit": "Living Islands contributors (original Codex-assisted Blender design and animation)",
            "clearance": "local-review-only",
            "origin": "ground-centre",
            "units": "metres",
            "up": "Y",
            "front": "+Z",
            "materials": ["TrailPaint"],
            "sockets": sockets,
            "clips": self.clips,
            "bounds": [
                [round(f(v[i] for v in self.vertices), 5) for i in range(3)]
                for f in (min, max)
            ],
            "triangles": sum(len(face) - 2 for face in self.faces),
            "dependencies": [],
            "lod": "near",
            "collision": "simulation",
            "bytes": len(binary),
            "sha256": sha256(binary).hexdigest(),
        }
        entry["bounds"] = [[x, z, -y] for x, y, z in entry["bounds"]]
        low, high = entry["bounds"]
        low[2], high[2] = high[2], low[2]
        path.with_suffix(".json").write_text(json.dumps(entry, indent=2) + "\n")
        print(path.name, entry["triangles"], entry["bytes"], entry["sha256"])
