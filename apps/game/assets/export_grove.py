"""Original Whispering Grove scenery. Author in game axes and convert to Blender once."""

import json
from gzip import compress
from hashlib import sha256
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Matrix, Vector

if not bpy.app.background:
    raise RuntimeError("Use a dedicated background export")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
script = Path(__file__).resolve()
out = script.parents[3] / ".workspace" / "grove"
out.mkdir(exist_ok=True, parents=True)
rng = Random(42)
entries = []
mat = bpy.data.materials.new("GrovePaint")
mat.use_nodes = True
tree = mat.node_tree
paint = tree.nodes.new("ShaderNodeVertexColor")
paint.layer_name = "Paint"
shader = tree.nodes.get("Principled BSDF")
shader.inputs["Roughness"].default_value = 0.86
tree.links.new(paint.outputs["Color"], shader.inputs["Base Color"])
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))


def linear(color):
    return [
        ((int(color[i : i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)
    ] + [1]


verts, colors, faces = [], [], []


def solid(points, polygons, color):
    base = len(verts)
    verts.extend(points)
    colors.extend([linear(color)] * len(points))
    faces.extend(tuple(base + i for i in face) for face in polygons)


def prism(color, a, b, section):
    n = len(section)
    points = [V(p) + v for p in (a, b) for v in section]
    polys = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    polys.extend((i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n))
    solid(points, polys, color)


def beam(color, a, b, w, d=None, n=4):
    a, b = V(a), V(b)
    direction = (b - a).normalized()
    u = (Y if abs(direction.z) > 0.98 else Z).cross(direction).normalized()
    v = direction.cross(u)
    if n == 4:
        section = [
            u * i * w / 2 + v * j * (d or w) / 2
            for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        ]
    else:
        section = [
            u * cos(i * tau / n) * w / 2 + v * sin(i * tau / n) * (d or w) / 2
            for i in range(n)
        ]
    prism(color, a, b, section)


def box(color, x, y, z, w, h, d):
    beam(color, (x - w / 2, y, z), (x + w / 2, y, z), h, d)


def pebble(color, p, size, n=7, tilt=0):
    r = Matrix.Rotation(tilt, 3, "Z")
    rings = []
    for level, radius in [(-0.97, 0.25), (-0.35, 1), (0.46, 0.91), (0.96, 0.38)]:
        for i in range(n):
            a = (i + 0.19 * level) * tau / n
            q = radius * rng.uniform(0.84, 1.12)
            rings.append(
                V(p)
                + r @ V((cos(a) * q * size[0], level * size[1], -sin(a) * q * size[2]))
            )
    polys = [tuple(reversed(range(n))), tuple(range(3 * n, 4 * n))]
    for k in range(3):
        for i in range(n):
            a = k * n + i
            b = k * n + (i + 1) % n
            polys.append((a, b, b + n, a + n))
    solid(rings, polys, color)


def export(name, origin, collision):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x, -z, y) for x, y, z in verts], [], faces)
    mesh.update()
    paint = mesh.color_attributes.new(name="Paint", type="FLOAT_COLOR", domain="POINT")
    paint.data.foreach_set("color", [c for color in colors for c in color])
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    path = out / (name + ".glb")
    result = bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )
    if "FINISHED" not in result:
        raise RuntimeError(name)
    data = path.read_bytes()
    entries.append(
        {
            "id": name,
            "file": path.name,
            "revision": 1,
            "sha256": sha256(data).hexdigest(),
            "bytes": len(data),
            "gzip": len(compress(data, mtime=0)),
            "triangles": sum(len(f) - 2 for f in faces),
            "bounds": [
                [round(f(v[i] for v in verts), 6) for i in range(3)] for f in (min, max)
            ],
            "origin": origin,
            "collision": collision,
        }
    )
    print(name, entries[-1]["triangles"])
    verts.clear()
    colors.clear()
    faces.clear()


timber, oak, maple, bark, brass = "683D2B", "9D5830", "CC8648", "432C28", "F2B759"
wall, glow, blue = "FFE0A2", "FFD66B", "124650"
slates = ["145963", "22717A", "23646A", "268781", "2C787D", "31706E"]
stones = ["857775", "AE917B", "A58D78", "8E7871", "B89E81"]
leaves = ["48793C", "52903D", "699A43", "82AD4A", "AEBA4A"]


def flowers(x, y, z):
    for i in range(10):
        p = (
            x + rng.uniform(-0.43, 0.43),
            y + rng.uniform(0, 0.12),
            z + rng.uniform(-0.1, 0.1),
        )
        pebble(rng.choice(leaves), p, (0.13, 0.12, 0.106), 5)
        pebble(
            rng.choice(["FFF6C7", "FFC044", "FFF6C7", "E48255"]),
            V(p) + V((0, 0.1, 0.044)),
            (0.054, 0.052, 0.052),
            5,
        )


# Mortared foundation, timber-framed plaster and recessed gables.
box(wall, 0, 1.76, 0, 4.87, 2.98, 3.9)
for side in [-1, 1]:
    for row in range(2):
        for i in range(9):
            box(
                rng.choice(stones),
                -2.22 + i * 0.555,
                0.108 + row * 0.22,
                side * 1.9,
                0.543,
                0.212,
                0.19,
            )
        for i in range(7):
            box(
                rng.choice(stones),
                side * 2.39,
                0.108 + row * 0.22,
                i * 0.535 - 1.605,
                0.205,
                0.212,
                0.516,
            )
    for x in [-2.395, -0.78, 0.78, 2.395]:
        box(timber, x, 1.78, side * 1.93, 0.19, 2.78, 0.136)
    for h in [0.46, 2.92, 3.16]:
        box(timber, 0, h, side * 1.94, 5, 0.15, 0.15)
        box(timber, side * 2.4, h, 0, 0.17, 0.15, 3.94)
    for x in [-1, 1]:
        beam(
            oak,
            (x * 2.37, 2.22, 1.99 * side),
            (x * 1.92, 2.94, 1.99 * side),
            0.12,
            0.08,
        )
        beam(
            oak,
            (x * 0.77, 3.17, 1.97 * side),
            (x * 0.21, 4.43, 1.97 * side),
            0.13,
            0.08,
        )
    for z in [-1.9, -0.69, 0.69, 1.9]:
        box(oak, side * 2.42, 1.7, z, 0.14, 2.63, 0.17)


def roof(x):
    return 3.38 + 2.27 * max(0, 1 - x / 3.04) ** 1.85


for side in [-1, 1]:
    for row in range(9):
        a = row * 0.338
        b = (row + 1) * 0.338
        ah = roof(a)
        bh = roof(b)
        left, right = (a, b) if side > 0 else (-b, -a)
        prism(
            wall,
            (0, 0, -1.944),
            (0, 0, 1.944),
            [
                V((left, 3.19, 0)),
                V((right, 3.19, 0)),
                V((right, roof(abs(right)), 0)),
                V((left, roof(abs(left)), 0)),
            ],
        )
        beam(blue, (side * a, ah, 0), (side * b, bh, 0), 0.185, 4.77)
        for end in [-1, 1]:
            beam(
                oak,
                (side * a, ah - 0.11, end * 2.39),
                (side * b, bh - 0.11, end * 2.39),
                0.23,
                0.155,
            )
            beam(
                maple,
                (side * a, ah - 0.13, end * 2.475),
                (side * b, bh - 0.13, end * 2.475),
                0.052,
                0.022,
            )
        for i in range(13):
            z = (i - 6) * 0.37 + (0.024 if row % 2 else -0.024)
            beam(
                rng.choice(slates),
                (side * a, ah + 0.09, z),
                (side * (b + 0.083), bh + 0.125 + rng.uniform(-0.014, 0.014), z),
                0.116,
                0.363,
            )
    for i in range(10):
        z = -2.16 + i * 0.48
        beam(timber, (side * 2.38, 3.23, z), (side * 2.99, 3.23, z), 0.143, 0.14)
        if i % 2 == 0 and (side < 0 or abs(z) > 1.65):
            beam(oak, (side * 2.42, 2.68, z), (side * 2.9, 3.23, z), 0.11, 0.122)
beam(timber, (0, 5.69, -2.55), (0, 5.69, 2.55), 0.31, n=8)
for z in [-2.54, 2.54]:
    beam(brass, (0, 5.69, z - 0.056), (0, 5.69, z + 0.056), 0.33, n=8)
for i in range(10):
    box(
        ["9E4B37", "BA6143", "A65236"][i % 3],
        1.46,
        3.84 + i * 0.196,
        -0.81,
        0.59,
        0.19,
        0.61,
    )
    for z in [-0.5, -1.12]:
        box("D48960", 1.41 + (-1) ** i * 0.108, 3.84 + i * 0.196, z, 0.019, 0.19, 0.012)
box(timber, 1.46, 5.77, -0.81, 0.76, 0.16, 0.75)
box("C16B48", 1.46, 5.9, -0.81, 0.78, 0.13, 0.77)
box(bark, 1.46, 5.97, -0.81, 0.55, 0.01, 0.52)
# Round loft window and flower box.
for z in [-1, 1]:
    for radius, depth, color in [
        (0.565, 2.012, timber),
        (0.474, 2.04, maple),
        (0.422, 2.06, glow),
    ]:
        beam(color, (0, 3.93, z * 1.93), (0, 3.93, z * depth), radius * 2, n=24)
    for a in [0, pi / 2]:
        beam(
            timber,
            (-0.46 * cos(a), 3.93 - 0.46 * sin(a), z * 2.09),
            (0.46 * cos(a), 3.93 + 0.46 * sin(a), z * 2.09),
            0.074,
            0.067,
        )
box(oak, 0, 3.38, 2.06, 1.3, 0.17, 0.24)
flowers(0, 3.49, 2.14)
for side in [-1, 1]:
    x = side * 1.55
    box(bark, x, 1.69, 1.978, 1.13, 1.26, 0.105)
    box(glow, x, 1.69, 2.04, 0.93, 1.03, 0.02)
    for dx in [-0.475, 0, 0.475]:
        box(timber, x + dx, 1.7, 2.06, 0.073, 1.15, 0.063)
    for y in [1.15, 1.69, 2.25]:
        box(timber, x, y, 2.06, 1.09, 0.06, 0.071)
    for dx in [-0.64, 0.64]:
        for i in range(7):
            box(blue, x + dx, 1.22 + 0.157 * i, 2.046, 0.198, 0.147, 0.062)
    box(timber, x, 1.09, 2.135, 1.28, 0.229, 0.25)
    box(maple, x, 1.21, 2.135, 1.31, 0.06, 0.29)
    flowers(x, 1.26, 2.2)
    for i in range(8):
        pebble(
            rng.choice(leaves),
            (side * (2.26 + 0.09 * sin(i)), 2.965 - 0.136 * i, 2.072),
            (0.13, 0.17, 0.1),
            6,
        )
# Door, brass latch, canopy and lamp.
box(bark, 0, 1.125, 1.985, 1.24, 2.25, 0.13)
for i in range(7):
    box([oak, "94512B"][i % 2], (i - 3) * 0.15, 1.06, 2.063, 0.142, 2.12, 0.042)
for y in [0.4, 1.93]:
    box(timber, 0, y, 2.1, 1.08, 0.12, 0.08)
pebble(brass, (0.35, 0.94, 2.155), (0.074, 0.071, 0.068))
for i in range(7):
    x = (i - 3) * 0.245
    beam(rng.choice(slates), (x, 2.64, 1.92), (x, 2.32, 2.61), 0.241, 0.088)
for x in [-0.72, 0.72]:
    beam(timber, (x, 2.1, 2.03), (x, 2.33, 2.55), 0.09, 0.08)
box(glow, -0.84, 1.82, 2.18, 0.18, 0.26, 0.18)
for h in [1.66, 1.98]:
    box(bark, -0.84, h, 2.18, 0.26, 0.072, 0.26)
export("MillHouse", "foundation-centre", ["cottage"])
# In the game the local X axle sits 1.55 m above the stream.
beam(bark, (-0.49, 0, 0), (0.49, 0, 0), 0.49, n=16)
for side in [-1, 1]:
    x = side * 0.38
    for i in range(24):
        a = tau / 24 * i
        b = tau / 24 * (i + 1)

        def rim(r, angle, x=x):
            return V((x, r * cos(angle), r * sin(angle)))

        # Exact transverse widths for the two fully enclosed hoops.
        for r, thick, color in [(1.28, 0.19, timber), (1.37, 0.074, maple)]:
            section = []
            lip = 0.075 if color == maple else 0.072
            for dx, dr in [
                (-lip, -thick / 2),
                (lip, -thick / 2),
                (lip, thick / 2),
                (-lip, thick / 2),
            ]:
                section.append((dx, dr))
            pts = [rim(r + dr, angle, x + dx) for angle in [a, b] for dx, dr in section]
            solid(
                pts,
                [
                    (3, 2, 1, 0),
                    (4, 5, 6, 7),
                    (0, 1, 5, 4),
                    (1, 2, 6, 5),
                    (2, 3, 7, 6),
                    (3, 0, 4, 7),
                ],
                color,
            )
        if i % 3 == 0:
            beam(oak, rim(0.108, a), rim(1.28, a), 0.126, 0.108)
            beam(
                brass,
                rim(1.28, a, x + 0.07 * side),
                rim(1.28, a, x + 0.096 * side),
                0.091,
                n=8,
            )
        if side == 1:
            # A warm cut edge catches the sun when viewed end-on from the ridge.
            for start, end, r, c in [
                (-0.446, 0.446, 1.419, oak if i % 2 else timber),
                (-0.459, 0.459, 1.5, brass),
            ]:
                point = rim(r, a, 0)
                section = [
                    V((0, dr * cos(a) - dt * sin(a), dr * sin(a) + dt * cos(a)))
                    for dr, dt in [
                        (-0.045, -0.086),
                        (0.045, -0.086),
                        (0.045, 0.086),
                        (-0.045, 0.086),
                    ]
                ]
                prism(c, point + X * start, point + X * end, section)
    beam(maple, (x, 0, 0), (side * 0.475, 0, 0), 0.64, n=12)
    beam(brass, (side * 0.475, 0, 0), (side * 0.5, 0, 0), 0.27, n=8)
export("Waterwheel", "axle-x", ["wheel"])

# Level wooden crossing. The rails follow the validated collision layout.
for i in range(26):
    z = -4 + (i + 0.5) * 8 / 26
    box(
        rng.choice(["C27B3D", "B57543", "D99A55", "CE904E"]),
        0,
        -0.073,
        z,
        3,
        0.146,
        8 / 26 - 0.008,
    )
    for side in [-1, 1]:
        beam(bark, (side * 1.22, 0, z), (side * 1.22, 0.003, z), 0.046, n=6)
for side in [-1, 1]:
    x = 1.42 * side
    box(timber, x, -0.209, 0, 0.16, 0.142, 8)
    for y in [0.98, 0.57]:
        box(oak, x, y, 0, 0.145, 0.139, 8)
    box(maple, x, 1.05, 0, 0.155, 0.02, 8)
    for i in range(5):
        z = -3.91 + i * 1.955
        box(timber, x, 0.51, z, 0.153, 1.034, 0.16)
        box(maple, x, 1.024, z, 0.16, 0.06, 0.171)
        for y in [0.23, 0.84, 0.91]:
            box(brass, x, y, z, 0.16, 0.043, 0.177)
export("Footbridge", "deck-centre", ["deck", "rail"])

# Faceted tree crown, shrubs and boulders.
beam(timber, (0, 0, 0), (0, 2.81, 0), 0.48, n=9)
for i in range(7):
    a = tau * i / 7
    p = V((cos(a) * 0.84, 2.27 + 0.24 * (i % 3), sin(a) * 0.84))
    beam(oak, (0, 1.44 + 0.152 * (i % 3), 0), p, 0.138, n=7)
    pebble(leaves[i % 3], p, (0.71, 0.705, 0.68), 8)
    for j in range(3):
        q = p + V(
            (
                rng.uniform(-0.36, 0.36),
                rng.uniform(0.35, 0.87),
                rng.uniform(-0.36, 0.36),
            )
        )
        pebble(rng.choice(leaves[1:]), q, (0.52, 0.52, 0.53), 7)
pebble(leaves[3], (0, 3.32, 0), (1.02, 1.08, 1.08), 10)
for i in range(7):
    a = tau * i / 7
    pebble(
        rng.choice(leaves[2:]),
        (0.55 * cos(a), 3.93 + 0.13 * sin(3 * a), 0.53 * sin(a)),
        (0.49, 0.6, 0.5),
        7,
    )
export("GroveTree", "ground-centre", ["trunk"])
for i in range(12):
    a = tau * i / 12
    pebble(
        rng.choice(leaves[:4]),
        (0.34 * cos(a), 0.2, 0.24 * sin(a)),
        (0.25, 0.256, 0.247),
        6,
    )
pebble(leaves[2], (0, 0.31, 0), (0.38, 0.32, 0.31))
export("FernBush", "ground-centre", [])
pebble("716469", (0, 0.22, 0), (0.73, 0.46, 0.6), 9)
pebble("968D83", (0.05, 0.33, 0), (0.695, 0.39, 0.593), 9)
pebble("858F52", (0.09, 0.65, -0.032), (0.46, 0.13, 0.43), 8)
export("MossStone", "ground-centre", [])
for index, obj in enumerate(scene.objects):
    obj.location.x = (index % 3) * 8
    obj.location.y = (index // 3) * 10
bpy.ops.wm.save_as_mainfile(filepath=str(out / "grove.blend"), compress=True)
catalogue = {
    "source": script.name,
    "sha256": sha256(script.read_bytes()).hexdigest(),
    "units": "metres",
    "up": "Y",
    "front": "+Z",
    "materials": ["GrovePaint"],
    "dependencies": [],
    "clips": [],
    "lod": "near",
    "seed": 42,
    "credit": "Living Islands contributors (original Codex-assisted Blender modeling)",
    "clearance": "local-review-only",
    "models": entries,
}
(out / "grove.json").write_text(json.dumps(catalogue, indent=2) + "\n")
