"""Author the First Light explorer, in metres, facing Blender -Y."""

import sys
from math import asin, atan2, cos, pi, sin, sqrt
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from character import TAU, Character, T, around, rotation

hip = 0.596
ankle = 0.082
sides = [(-1, "L"), (1, "R")]
joints = [
    ("Hips", None, (0, 0, hip)),
    ("Spine", "Hips", (0, 0, hip + 0.04)),
    ("Head", "Spine", (0, 0, 1.075)),
    ("Pack", "Spine", (0, 0.19, 0.88)),
    ("Emblem", "Pack", (0, 0.349, 0.827)),
    ("Cape", "Spine", (0, 0.155, 0.805)),
]
for side, s in sides:
    joints += [
        ("Arm" + s, "Spine", (side * 0.188, 0, 0.969)),
        ("Elbow" + s, "Arm" + s, (side * 0.243, 0, 0.772)),
        ("Thigh" + s, "Hips", (side * 0.097, 0, hip)),
        ("Shin" + s, "Thigh" + s, (side * 0.097, 0, 0.339)),
        ("Boot" + s, "Shin" + s, (side * 0.097, 0, ankle)),
    ]

actor = Character("Explorer", joints)
oval, loft, cord = actor.oval, actor.loft, actor.cord
ink, cloth, ocean = "292335", "344254", "236466"
teal, trim, brass = "23918c", "ffdd87", "ec9d39"
umber, leather, boot = "522d2a", "975339", "6d3930"
orange, rust, sun = "f56120", "b83519", "ff922f"
skin, cheek, hair = "b76642", "d87a4d", "3e2229"
oval("Hips", cloth, (0, 0, 0.595), (0.187, 0.126, 0.115))
loft(
    "Spine",
    ocean,
    [
        (0.534, 0.197, 0.145, 0, 0),
        (0.69, 0.163, 0.113, 0, 0),
        (0.92, 0.20, 0.137, 0, 0),
        (1.005, 0.169, 0.112, 0, 0),
    ],
)
loft("Spine", boot, [(0.641, 0.186, 0.135, 0, 0), (0.691, 0.182, 0.13, 0, 0)])
oval("Spine", brass, (0, -0.134, 0.665), (0.039, 0.015, 0.031))
oval("Spine", skin, (0, 0, 1.057), (0.074, 0.076, 0.105))
# A swept fringe, round cheeks, amber irises and a tied tuft.
oval("Head", skin, (0, -0.021, 1.214), (0.157, 0.151, 0.157), segments=20)
oval("Head", hair, (0, 0.020, 1.271), (0.18, 0.173, 0.156), segments=20)
oval("Head", boot, (0.032, 0.146, 1.371), (0.065, 0.063, 0.055))
oval("Head", hair, (0.036, 0.17, 1.39), (0.075, 0.078, 0.07))
for j in range(-3, 4):
    oval(
        "Head",
        "5a2d29" if j % 2 else "48232b",
        (0.046 * j, -0.125 + 0.007 * j * j, 1.337 - 0.005 * j * j + 0.005 * j),
        (0.056, 0.049, 0.08 + 0.009 * (j % 2)),
        0.48,
    )
for side, s in sides:
    oval("Head", skin, (0.154 * side, -0.01, 1.185), (0.034, 0.027, 0.046))
    oval("Head", brass, (0.162 * side, -0.022, 1.155), (0.014, 0.013, 0.019))
    oval("Head", ink, (0.062 * side, -0.159, 1.205), (0.021, 0.012, 0.031))
    oval("Head", "fff4cd", (0.062 * side + 0.004, -0.17, 1.217), (0.006, 0.005, 0.008))
    oval("Head", cheek, (0.087 * side, -0.138, 1.171), (0.029, 0.008, 0.012))
    oval(
        "Head", hair, (0.063 * side, -0.156, 1.249), (0.029, 0.009, 0.008), 0.08 * side
    )
    oval(
        "Head", hair, (0.151 * side, -0.069, 1.246), (0.023, 0.041, 0.065), -0.21 * side
    )
cord(
    "Head",
    umber,
    [(-0.023, -0.156, 1.151), (0, -0.158, 1.145), (0.024, -0.156, 1.152)],
    0.004,
)

for side, s in sides:
    x = side * 0.097
    thigh, shin, foot = "Thigh" + s, "Shin" + s, "Boot" + s
    oval(thigh, cloth, (x, 0, 0.477), (0.089, 0.098, 0.183))
    oval(shin, ink, (x, 0, 0.251), (0.068, 0.076, 0.145))
    loft(shin, leather, [(0.099, 0.071, 0.072, x, 0), (0.245, 0.082, 0.087, x, 0)])
    loft(shin, boot, [(0.218, 0.088, 0.094, x, 0), (0.264, 0.089, 0.092, x, 0)])
    oval(shin, brass, (x, -0.093, 0.239), (0.017, 0.008, 0.017))
    loft(foot, ink, [(0, 0.074, 0.108, x, -0.03), (0.036, 0.079, 0.119, x, -0.03)])
    loft(
        foot,
        boot,
        [
            (0.027, 0.079, 0.118, x, -0.03),
            (0.074, 0.08, 0.113, x, -0.031),
            (0.116, 0.069, 0.077, x, 0),
            (0.143, 0.06, 0.066, x, 0),
        ],
    )
    arm, elbow = "Arm" + s, "Elbow" + s
    oval(arm, orange, (side * 0.218, 0, 0.876), (0.079, 0.091, 0.145), -0.24 * side)
    oval(elbow, cloth, (side * 0.25, -0.021, 0.712), (0.057, 0.063, 0.113))
    oval(elbow, leather, (side * 0.26, -0.04, 0.655), (0.067, 0.068, 0.057))
    oval(elbow, boot, (side * 0.26, -0.054, 0.592), (0.056, 0.067, 0.079))
    oval(elbow, leather, (side * 0.224, -0.097, 0.606), (0.03, 0.035, 0.041))
    cord(
        "Spine",
        leather,
        [
            (side * 0.125, 0.134, 0.895),
            (side * 0.145, 0, 1.01),
            (side * 0.123, -0.104, 0.926),
            (side * 0.109, -0.107, 0.69),
        ],
        0.022,
    )
# High scarf and a pleated, scalloped travelling cape with woven hem.
for z, width, y, color in [
    (1.005, 0.234, 0, rust),
    (1.043, 0.205, 0, orange),
    (1.07, 0.167, -0.009, sun),
]:
    oval("Spine", color, (0, y, z), (width, 0.168, 0.061))
oval("Spine", brass, (0.116, -0.145, 1.023), (0.032, 0.021, 0.032))
for t0, t1, color in [
    (0, 0.22, orange),
    (0.22, 0.39, orange),
    (0.39, 0.88, orange),
    (0.88, 0.921, sun),
    (0.921, 0.945, trim),
    (0.945, 1, rust),
]:

    def hem(t, j):
        u = j / 32
        a = (u - 0.5) * 3.36
        return (
            (0.223 + 0.171 * t) * sin(a),
            0.018 + (0.132 + 0.105 * t) * cos(a) + 0.019 * t * cos(12 * pi * u),
            1.024 - 0.586 * t + 0.122 * t * abs(sin(a)) + 0.014 * t * cos(12 * pi * u),
        )

    for j in range(33):
        for t in (t0, t1):
            k = actor.vertex(hem(t, j), color, "Cape" if t > 0.39 else "Spine")
        if j:
            actor.faces.append((k - 3, k - 1, k, k - 2))

loft(
    "Pack",
    ocean,
    [
        (0.66, 0.128, 0.061, 0, 0.24),
        (0.702, 0.164, 0.087, 0, 0.24),
        (0.922, 0.168, 0.091, 0, 0.24),
        (0.999, 0.131, 0.058, 0, 0.239),
    ],
    18,
)
oval("Pack", teal, (0, 0.30, 0.90), (0.164, 0.043, 0.091))
oval("Pack", leather, (0, 0.237, 1.0), (0.191, 0.075, 0.065))
for side, s in sides:
    oval("Pack", boot, (0.099 * side, 0.243, 1.0), (0.024, 0.079, 0.069))
    oval("Pack", brass, (0.10 * side, 0.329, 0.886), (0.021, 0.017, 0.026))
    oval("Pack", teal, (0.155 * side, 0.243, 0.771), (0.047, 0.068, 0.076))
oval("Emblem", umber, (0, 0.338, 0.823), (0.079, 0.017, 0.079))
cord(
    "Emblem",
    trim,
    [
        (0.063 * cos(i * TAU / 32), 0.351, 0.823 + 0.063 * sin(i * TAU / 32))
        for i in range(33)
    ],
    0.006,
)
cord(
    "Emblem",
    brass,
    [
        (0.0015 * i * cos(i * 0.29), 0.36, 0.823 + 0.0015 * i * sin(i * 0.29))
        for i in range(32)
    ],
    0.008,
)
actor.bind()


def swing(joint, axis, angle):
    return around(actor.pivots[joint], rotation(axis, angle))


def pose(clip, t):
    phase = TAU * t
    gait = clip in ("Walk", "Run")
    running = clip == "Run"
    landing = sin(pi * t) if clip == "Land" else 0
    lift = (
        t
        if clip == "Jump"
        else 1
        if clip == "Fall"
        else (1 - t) ** 3
        if clip == "Land"
        else 0
    )
    turn = sin(pi * t) if clip == "Turn" else 0
    look = sin(pi * t) ** 2 if clip == "Look" else 0
    stride, contact = (1.84, 0.26) if running else (1.44, 0.34)
    drop = 0.073 * landing + 0.027 * turn
    # At each end of stance shorten the hip height so the leg can reach
    # without stretching. Both boots remain level during contact.
    if gait:
        drop = 0.035 + (0.102 if running else 0.056) * sin(phase) ** 2
    hips = T((0, 0, -drop))
    lean = (0.175 if running else 0.08 if gait else 0.012 * sin(phase)) + 0.2 * landing
    spine = (
        hips
        @ swing("Spine", "X", lean)
        @ swing(
            "Spine",
            "Z",
            0.37 * turn + 0.19 * look + (0.095 * sin(phase) if gait else 0),
        )
    )
    result = {
        "Hips": hips,
        "Spine": spine,
        "Head": spine
        @ swing("Head", "Z", 0.56 * look + 0.16 * turn)
        @ swing("Head", "X", -0.66 * lean + 0.033 * sin(phase)),
        "Cape": spine
        @ swing(
            "Cape", "X", 0.06 + 0.058 * sin(phase) + 0.25 * lift + (0.29 if gait else 0)
        ),
    }
    for side, s in sides:
        q = ((t + (0 if side < 0 else 0.5) + 0.5) % 1) - 0.5
        bend = 0.5 if running else 0.28
        arm_angle = (-bend * sin(TAU * q) if gait else 0.03 * sin(phase)) + 0.32 * lift
        arm = (
            spine
            @ swing("Arm" + s, "X", arm_angle)
            @ swing("Arm" + s, "Y", -side * (0.07 + 0.86 * lift + 0.22 * turn))
        )
        result["Arm" + s] = arm
        result["Elbow" + s] = arm @ swing(
            "Elbow" + s, "X", -0.16 - (0.62 if running else 0.08)
        )
        y, z = 0, 0
        if gait:
            if abs(q) <= contact / 2:
                y = q * stride
            else:
                # Cubic swing with stance-matched endpoint velocities.
                f = (q % 1 - contact / 2) / (1 - contact)
                y = stride * (contact / 2 + f * (1 - contact) - f * f * (3 - 2 * f))
                z = (0.225 if running else 0.152) * sin(pi * f) ** 2
        else:
            y = side * (lift * 0.145 + 0.049 * turn)
            z = lift * (0.135 + 0.065 * side) + (0.062 * turn if side > 0 else 0)
        h = hip - ankle - drop - z
        pitch = atan2(y, h)
        knee = pi / 2 - asin(min(1, sqrt(y * y + h * h) / (hip - ankle)))
        result["Thigh" + s] = hips @ swing("Thigh" + s, "X", pitch - knee)
        result["Shin" + s] = result["Thigh" + s] @ swing("Shin" + s, "X", 2 * knee)
        result["Boot" + s] = T((0, y, z))
    return result


for clip, frames in [
    ("Idle", 72),
    ("Walk", 48),
    ("Run", 48),
    ("Turn", 12),
    ("Jump", 10),
    ("Fall", 24),
    ("Land", 9),
    ("Look", 48),
]:
    actor.clip(clip, frames, lambda t, name=clip: pose(name, t))
actor.export(__file__, 1, ["Pack", "Emblem"])
