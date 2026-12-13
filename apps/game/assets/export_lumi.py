"""Sculpt and animate Lumi, facing Blender -Y. Distances are metres."""

import sys
from math import acos, atan2, cos, hypot, pi, sin
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from character import TAU, Character, T, around, rotation

sides = [(-1, "L"), (1, "R")]
joints = [
    ("Body", None, (0, 0, 0.225)),
    ("Head", "Body", (0, -0.155, 0.304)),
    ("Tail", "Body", (0, 0.163, 0.216)),
    ("Brush", "Tail", (0, 0.391, 0.351)),
]
legs = []
for side, s in sides:
    joints.extend(
        [
            ("Ear" + s, "Head", (0.088 * side, -0.188, 0.455)),
            ("Eye" + s, "Head", (0.070 * side, -0.327, 0.363)),
        ]
    )
    for pair, y in [("Fore", -0.125), ("Hind", 0.123)]:
        label = pair + s
        x = side * 0.071
        legs.append((label, side, x, y))
        joints.extend(
            [
                (label, "Body", (x, y, 0.238)),
                ("Knee" + label, label, (x, y, 0.135)),
                ("Paw" + label, "Knee" + label, (x, y, 0.032)),
            ]
        )

fox = Character("Lumi", joints)
oval, loft, cord = fox.oval, fox.loft, fox.cord
ivory, white, sand = "FFEBC0", "FFF9E6", "EDB36C"
teal, lagoon, ink = "126269", "30B6A1", "112635"
honey, sun = "F6A630", "FFF9A2"
oval("Body", ivory, (0, 0.011, 0.222), (0.115, 0.207, 0.112), segments=16)
oval("Body", white, (0, -0.129, 0.25), (0.125, 0.104, 0.123))
for side, s in sides:
    for i in range(3):
        oval(
            "Body",
            white,
            (side * (0.11 - 0.027 * i), -0.149, 0.273 - 0.026 * i),
            (0.025, 0.053, 0.061),
            side * (0.98 - 0.27 * i),
            8,
        )
    for i in range(3):
        oval(
            "Body",
            teal if i == 0 else honey,
            (side * 0.109, 0.03 + i * 0.031, 0.232 + i * 0.015),
            (0.008, 0.011, 0.04 - i * 0.006),
            side * 0.09,
            8,
        )
# Three crescents of fur sweep out from each cheek.
loft(
    "Head",
    ivory,
    [
        (0.24, 0.035, 0.038, 0, -0.227),
        (0.271, 0.105, 0.093, 0, -0.23),
        (0.323, 0.16, 0.124, 0, -0.214),
        (0.394, 0.153, 0.129, 0, -0.2),
        (0.452, 0.122, 0.103, 0, -0.19),
        (0.485, 0.073, 0.061, 0, -0.189),
        (0.495, 0.012, 0.014, 0, -0.182),
    ],
    20,
)
for side, s in sides:
    x = side * 0.07
    ear = "Ear" + s
    loft(
        ear,
        teal,
        [
            (0.414, 0.048, 0.049, side * 0.086, -0.192),
            (0.485, 0.069, 0.048, side * 0.123, -0.18),
            (0.557, 0.046, 0.034, side * 0.159, -0.161),
            (0.619, 0.017, 0.016, side * 0.175, -0.153),
            (0.645, 0.002, 0.003, side * 0.171, -0.164),
        ],
    )
    loft(
        ear,
        lagoon,
        [
            (0.442, 0.028, 0.019, side * 0.105, -0.218),
            (0.501, 0.048, 0.019, side * 0.131, -0.211),
            (0.562, 0.029, 0.012, side * 0.158, -0.19),
            (0.619, 0.002, 0.004, side * 0.171, -0.171),
        ],
    )
    loft(
        ear,
        sun,
        [
            (0.446, 0.019, 0.011, side * 0.111, -0.231),
            (0.498, 0.027, 0.009, side * 0.13, -0.223),
            (0.57, 0.005, 0.005, side * 0.155, -0.2),
        ],
    )
    for i in range(3):
        oval(
            "Head",
            white,
            (side * (0.102 + 0.022 * i), -0.238 + i * 0.015, 0.292 + 0.024 * i),
            (0.026, 0.056, 0.059),
            side * (1.28 - 0.098 * i),
            9,
        )
    oval(
        "Head", white, (side * 0.058, -0.301, 0.313), (0.071, 0.042, 0.036), side * 0.37
    )
    oval(
        "Head", teal, (side * 0.114, -0.283, 0.366), (0.04, 0.017, 0.018), side * -0.53
    )
    eye = "Eye" + s
    oval(eye, ink, (x, -0.323, 0.362), (0.032, 0.022, 0.041), side * 0.12, 16)
    oval(eye, lagoon, (x, -0.338, 0.353), (0.022, 0.006, 0.022))
    oval(eye, ink, (x, -0.341, 0.369), (0.019, 0.005, 0.026))
    oval(eye, "FFFFFF", (x - 0.009, -0.347, 0.378), (0.008, 0.004, 0.009), segments=8)
    oval(eye, sun, (x + 0.011, -0.344, 0.349), (0.004, 0.003, 0.004), segments=8)
    oval("Head", honey, (x, -0.301, 0.418), (0.023, 0.014, 0.009), side * 0.24)
    for i in range(2):
        oval(
            "Head",
            honey,
            (side * (0.094 + i * 0.014), -0.332 + i * 0.009, 0.314 + i * 0.006),
            (0.005, 0.012, 0.005),
            segments=7,
        )
    cord(
        "Head",
        ink,
        [
            (0, -0.371, 0.305),
            (side * 0.012, -0.367, 0.299),
            (side * 0.027, -0.36, 0.304),
        ],
        0.0023,
    )
oval("Head", white, (0, -0.336, 0.317), (0.056, 0.039, 0.034))
oval("Head", ink, (0, -0.372, 0.334), (0.023, 0.013, 0.015))
oval("Head", white, (-0.006, -0.384, 0.338), (0.006, 0.002, 0.003))
loft(
    "Head",
    honey,
    [
        (0.381, 0.002, 0.003, 0, -0.34),
        (0.426, 0.02, 0.006, 0, -0.322),
        (0.47, 0.003, 0.004, 0, -0.275),
    ],
    8,
)
# Full plume, narrow root, turquoise band and a pale gold flame.
loft(
    "Tail",
    ivory,
    [
        (0.165, 0.045, 0.057, 0, 0.177),
        (0.219, 0.072, 0.115, 0, 0.242),
        (0.277, 0.098, 0.145, 0, 0.323),
        (0.346, 0.102, 0.131, 0, 0.394),
        (0.39, 0.078, 0.084, 0, 0.42),
        (0.406, 0.032, 0.044, 0, 0.414),
    ],
    16,
)
loft(
    "Brush",
    teal,
    [
        (0.299, 0.082, 0.094, 0, 0.391),
        (0.365, 0.105, 0.127, 0, 0.406),
        (0.426, 0.094, 0.10, 0, 0.427),
        (0.473, 0.065, 0.067, 0, 0.42),
    ],
    16,
)
loft(
    "Brush",
    lagoon,
    [
        (0.385, 0.091, 0.102, 0, 0.411),
        (0.416, 0.1, 0.11, 0, 0.427),
        (0.461, 0.081, 0.082, 0, 0.42),
        (0.49, 0.051, 0.062, 0, 0.41),
    ],
    16,
)
loft(
    "Brush",
    sun,
    [
        (0.433, 0.077, 0.086, 0, 0.421),
        (0.463, 0.083, 0.089, 0, 0.421),
        (0.512, 0.061, 0.066, 0, 0.389),
        (0.551, 0.023, 0.04, 0, 0.34),
        (0.565, 0.002, 0.002, 0, 0.292),
    ],
    16,
)
for label, side, x, y in legs:
    oval(label, ivory, (x, y, 0.194), (0.049, 0.056, 0.088))
    knee = "Knee" + label
    loft(
        knee,
        ivory,
        [
            (0.038, 0.024, 0.022, x, y),
            (0.09, 0.031, 0.03, x, y),
            (0.145, 0.038, 0.038, x, y),
            (0.165, 0.029, 0.028, x, y),
        ],
    )
    loft(
        knee,
        teal,
        [
            (0.024, 0.03, 0.033, x, y),
            (0.065, 0.032, 0.032, x, y),
            (0.082, 0.031, 0.032, x, y),
            (0.109, 0.018, 0.02, x, y),
        ],
    )
    loft(knee, honey, [(0.068, 0.033, 0.034, x, y), (0.078, 0.033, 0.034, x, y)])
    loft(
        "Paw" + label,
        ink,
        [
            (0, 0.032, 0.045, x, y - 0.012),
            (0.014, 0.037, 0.052, x, y - 0.014),
            (0.033, 0.033, 0.042, x, y - 0.012),
            (0.046, 0.02, 0.023, x, y),
        ],
    )
fox.bind()


def swing(name, axis, angle):
    return around(fox.pivots[name], rotation(axis, angle))


def pose(clip, t):
    phase = t * TAU
    trot = clip == "Follow"
    hold = sin(pi * t) ** 2
    glance = hold if clip == "LookBack" else 0
    sniff = hold if clip == "Investigate" else 0
    bounce = 0.017 * cos(2 * phase) if trot else 0.003 * sin(phase)
    body = (
        T((0, 0, -0.023 + bounce))
        @ swing("Body", "X", 0.1 * sniff)
        @ swing("Body", "Z", 0.14 * glance)
    )
    head = (
        body
        @ swing("Head", "Z", 1.65 * glance + 0.04 * sin(phase))
        @ swing("Head", "X", 1.13 * sniff - 0.18 * glance + 0.04 * sin(2 * phase))
        @ swing("Head", "Y", 0.21 * glance + 0.06 * sin(phase))
    )
    tail = (
        body
        @ swing("Tail", "Z", 0.37 * sin(phase) + 0.47 * glance)
        @ swing("Tail", "X", -0.31 + 0.13 * sin(2 * phase) + 0.3 * sniff)
    )
    result = {
        "Body": body,
        "Head": head,
        "Tail": tail,
        "Brush": tail
        @ swing("Brush", "Y", 0.37 * sin(phase - 1.1))
        @ swing("Brush", "X", 0.17 * cos(phase)),
    }
    for side, s in sides:
        ear = "Ear" + s
        flick = (0.5 + 0.5 * cos(phase - side * 0.9)) ** 11
        result[ear] = (
            head
            @ swing(ear, "Y", side * (0.39 * flick + 0.19 * sniff - 0.15 * glance))
            @ swing(ear, "X", 0.15 * sin(phase + side) + (0.29 if trot else 0))
        )
        eye = "Eye" + s
        result[eye] = head @ T((0.006 * sin(phase + 1), 0, -0.004 * sniff))
    for label, side, x, y in legs:
        q = (t + (0.5 if side * y < 0 else 0) + 0.5) % 1 - 0.5
        offset = lift = 0
        if trot:
            stride = 0.48
            if abs(q) <= 0.2:
                offset = stride * q
            else:
                u = (q % 1 - 0.2) / 0.6
                offset = stride * (0.2 + 0.6 * u - u * u * (3 - 2 * u))
                lift = 0.064 * sin(pi * u) ** 2
        # Solve in the sagittal plane from the moving shoulder or hip.
        hip = body @ T(fox.pivots[label])
        point = hip.translation
        dy = y + offset - point.y
        height = point.z - 0.032 - lift
        bend = acos(min(1, hypot(dy, height) / 0.206)) * (1 if y < 0 else -1)
        angle = atan2(dy, height)
        upper = T(point) @ rotation("X", angle + bend) @ T((-x, -y, -0.238))
        knee = "Knee" + label
        result[label] = upper
        result[knee] = upper @ swing(knee, "X", -2 * bend)
        result["Paw" + label] = T((0, offset, lift))
    return result


for name, frames in [
    ("Wait", 84),
    ("Follow", 30),
    ("LookBack", 60),
    ("Investigate", 72),
]:
    fox.clip(name, frames, lambda t, clip=name: pose(clip, t))
fox.export(__file__, 1, [])
