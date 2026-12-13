"""A sky swimmer facing Blender -Y. The origin is the centre of buoyancy."""

import json
import sys
from itertools import pairwise
from math import cos, pi, sin
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from character import TAU, Character, around, rotation

sides = [(-1, "L"), (1, "R")]
bones = [("Chest", None, (0, 0, 0))]
for j in range(1, 9):
    bones.append(
        (f"Spine{j}", f"Spine{j - 1}" if j > 1 else "Chest", (0, 1 + (j - 1) * 1.4, 0))
    )
for side, label in sides:
    bones.extend(
        [
            ("Sail" + label, "Chest", (side * 2, -3.4, -0.44)),
            ("Tip" + label, "Sail" + label, (side * 5.3, 0.15, -1.46)),
        ]
    )
whale = Character("Driftwhale", bones)

# Elliptical sections along the body, with a shallow arch in the peduncle.
stations = [
    (-11, 0.06, 0.07, 0.53),
    (-10.6, 1.22, 0.65, 0.54),
    (-9.2, 2.15, 1.25, 0.39),
    (-7, 2.97, 2.01, 0.15),
    (-4.5, 3.24, 2.48, 0),
    (-2.4, 3.19, 2.61, 0),
    (0, 2.91, 2.45, -0.06),
    (3, 2.21, 1.89, -0.27),
    (6, 1.34, 1.17, -0.33),
    (9, 0.61, 0.69, -0.1),
    (11.3, 0.51, 0.46, 0.39),
    (12.5, 0.23, 0.14, 0.43),
]


def section(y):
    for a, b in pairwise(stations):
        if y <= b[0] + 1e-6:
            t = (y - a[0]) / (b[0] - a[0])
            return tuple(i + (j - i) * t for i, j in zip(a[1:], b[1:]))
    raise ValueError(y)


def skin(y, a):
    w, h, z = section(y)
    return w * cos(a), y, z + h * sin(a)


def spine(y):
    return "Chest" if y < 1 else "Spine" + str(min(8, 1 + int((y - 1) / 1.4)))


def strip(joint, point, tint, rows, segments, flip=False):
    start = len(whale.vertices)
    for i in range(rows + 1):
        t = i / rows
        for j in range(segments):
            a = TAU * j / segments
            k = whale.vertex(point(t, a), tint(t, a), joint(t))
            if i:
                n = k + 1 if j + 1 < segments else k + 1 - segments
                f = (k - segments, k, n, n - segments)
                whale.faces.append(f[::-1] if flip else f)
    end = len(whale.vertices)
    for cap in [
        tuple(range(start, start + segments)),
        tuple(reversed(range(end - segments, end))),
    ]:
        whale.faces.append(cap[::-1] if flip else cap)


def body(t, a):
    s = sin(a)
    if s < -0.24 - 0.22 * t:
        return "949abc" if round(a / TAU * 72) % 3 == 0 else "dfdfeb"
    if s < -0.19 - 0.22 * t:
        return "87d7e5"
    if s < 0.18 + sin(17 * t) * 0.08:
        return "365486"
    if s < 0.45 + sin(16 * t) * 0.07:
        return "2e518b"
    if s < 0.77:
        return "345fa1"
    return "487fbb"


strip(
    lambda t: spine(-11 + 23.5 * t), lambda t, a: skin(-11 + 23.5 * t, a), body, 104, 72
)
for side, label in sides:
    # Swept pectoral fins with a raised leading edge and two articulated sections.
    def sail(t, a, side=side):
        chord = (0.02 + sin(pi * t) ** 0.7) * (3.2 - 1.53 * t)
        return (
            side * (1.95 + 6.69 * t),
            -3.9 + 6.89 * t + chord * cos(a),
            -0.46 - 2.6 * t + 1.52 * t * t + 0.25 * t * cos(a) + chord * 0.19 * sin(a),
        )

    def paint(t, a):
        if cos(a) < -0.82:
            return "ffe39b"
        if sin(a) < 0:
            return "afbede"
        return "5287bb" if t < 0.76 else "71bbce"

    strip(
        lambda t, label=label: ("Sail" if t < 0.5 else "Tip") + label,
        sail,
        paint,
        36,
        28,
        side > 0,
    )

    def fluke(t, a, side=side):
        chord = 0.02 + sin(pi * t) ** 0.68 * (2.08 - 0.69 * t)
        return (
            side * (0.12 + 4.77 * t),
            11.26 + 2.95 * t + chord * cos(a),
            0.34 + 1.35 * t * t + 0.48 * chord * sin(a),
        )

    strip(lambda t: "Spine8", fluke, paint, 33, 28, side > 0)
    # A gold iris, brow, and a thin spiral of warm markings following the cheek.
    for color, scale, offset in [
        ("14264a", 0.30, 0),
        ("e6bd6d", 0.185, 0.18),
        ("061b33", 0.136, 0.22),
        ("ebffff", 0.047, 0.28),
    ]:
        whale.oval(
            "Chest",
            color,
            ((2.71 + offset) * side, -7.55, 0.5 + (0.055 if scale < 0.1 else 0)),
            (scale * 0.73, scale, scale * 0.93),
            segments=12,
        )

    def marking(y, a, side=side):
        x, y, z = skin(y, a)
        return side * (x + 0.045), y, z + 0.02

    line = []
    for i in range(70):
        t = i / 69
        a = 0.33 + (0.23 * t) * sin(t * TAU * 1.24)
        y = -4.48 + 1.22 * t * cos(t * TAU * 1.24)
        line.append(marking(y, a))
    whale.cord("Chest", "ffd473", line, 0.057)
    for i in range(36):
        y = -9.7 + 0.54 * i
        a = 0.26 + 0.17 * sin(0.94 * y) + 0.05 * sin(2 * y)
        r = 0.085 if i % 4 == 0 else 0.048
        whale.oval(
            spine(y),
            "ffdb85" if i % 4 == 0 else "9af6fc",
            marking(y, a),
            (r, r * 1.4, r),
            segments=6,
        )
    whale.cord(
        "Chest",
        "182f5c",
        [marking(-10.84 + i * 0.089, -0.12 - 0.005 * i) for i in range(37)],
        0.046,
    )

whale.bind()


def swing(joint, axis, a):
    return around(whale.pivots[joint], rotation(axis, a))


def swim(t):
    phase = t * TAU
    chest = swing("Chest", "Y", 0.42 * sin(phase)) @ swing(
        "Chest", "X", -0.043 * cos(phase)
    )
    poses = {"Chest": chest}
    parent = chest
    for j in range(1, 9):
        joint = f"Spine{j}"
        parent = (
            parent
            @ swing(joint, "X", 0.091 * sin(2 * phase - j * 0.47))
            @ swing(joint, "Z", 0.035 * cos(phase - j * 0.35))
        )
        poses[joint] = parent
    for side, label in sides:
        fin = "Sail" + label
        tip = "Tip" + label
        poses[fin] = chest @ swing(fin, "Y", side * (0.23 * sin(phase + 0.3 * side)))
        poses[tip] = poses[fin] @ swing(tip, "Y", side * 0.28 * sin(phase - 0.8))
    return poses


whale.clip("Bank", 300, swim)
whale.export(__file__, 1, [])
catalogue = Path(__file__).resolve().parents[3] / ".workspace/models/driftwhale.json"
entry = json.loads(catalogue.read_text())
entry.update(origin="buoyancy-centre", lod="distant", collision="none")
catalogue.write_text(json.dumps(entry, indent=2) + "\n")
