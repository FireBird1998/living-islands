import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Scene,
  SphereGeometry,
  TorusGeometry,
} from "three";
import type { CliffLayout, Solid } from "../simulation/cliff-layout";
import type { FirstLight } from "../world/first-light";
import { atmosphere } from "./atmosphere";
import { channels, onWater } from "./channels";
import type { Grove } from "./grove";
import { plantMeadow } from "./meadow";
import { type Detail, meadowPlan } from "./meadow-plan";
import { paintVeil } from "./veil";
import { paintWater } from "./water";

// Keep the blockout as a matched reference. Both views share the physics layout.
export function createCliff(
  sceneData: FirstLight,
  layout: CliffLayout,
  scaleStudy = false,
  grove?: Grove,
  detail?: Detail,
  effects?: Detail,
) {
  const scene = new Scene();

  scene.fog = new Fog(0xffefce, 12, 114);
  scene.add(
    detail
      ? new HemisphereLight(0xc2deff, 0xe5bb92, 1.94)
      : new HemisphereLight(0xfff6d8, 0x86aeae, 1.75),
  );
  const sun = new DirectionalLight(0xffe4ac, 2.3);
  sun.position.set(-16, 26, -10);
  sun.target.position.set(2, 0, -20);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -29,
    right: 29,
    bottom: -29,
    top: 29,
    near: 0.1,
    far: 85,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.025;
  if (detail) {
    scene.fog = new Fog(0xffdbba, 11, 130);
    sun.position.set(-30, 24, -24);
    sun.color.setHex(0xffd393);
    sun.intensity = 3.25;
    sun.castShadow = detail === "high";
    sun.shadow.radius = 2.4;
  }
  const air = atmosphere(sun);
  const streams = effects ? channels(layout) : undefined;
  const plan = meadowPlan(layout, streams ? onWater(streams.mill) : undefined);
  // Only these GPU resources vary with detail. Keep the camera, rigs,
  // scene anchors, simulation and active audio graph in place.
  function populate(level?: Detail, fx?: Detail) {
    const first = scene.children.length;
    const water = streams
      ? paintWater(scene, air, streams, fx === "high")
      : undefined;
    const veil = fx ? paintVeil(scene, air, fx === "high") : undefined;
    const meadow = level ? plantMeadow(scene, layout, plan, level) : undefined;
    const nodes = scene.children.slice(first);
    return {
      meadow,
      dispose() {
        for (const node of nodes) node.removeFromParent();
        water?.();
        veil?.();
        meadow?.dispose();
      },
    };
  }
  let decoration = populate(detail, effects);
  let quality = detail;
  const meadow = !!detail;
  scene.add(sun, sun.target);

  const cube = new BoxGeometry(),
    stone = new DodecahedronGeometry(0.5),
    round = new SphereGeometry(0.5, 12, 8),
    pole = new CylinderGeometry(0.5, 0.5, 1, 9),
    cone = new CylinderGeometry(0.08, 0.5, 1, 8),
    rim = new TorusGeometry(1.33, 0.12, 6, 24);
  const mat = new MeshStandardMaterial({ flatShading: true });
  const transform = new Object3D();
  type Shape =
    | typeof cube
    | typeof stone
    | typeof round
    | typeof pole
    | typeof cone
    | typeof rim;
  const batches = new Map<
    Shape,
    { color: number; matrix: typeof transform.matrix }[]
  >();
  function place(
    shape: Shape,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
    group?: Group,
  ) {
    transform.position.set(x, y, z);
    transform.scale.set(w, h, d);
    transform.rotation.set(0, 0, angle);
    if (group) {
      const mesh = new Mesh(shape, material(color));
      mesh.position.copy(transform.position);
      mesh.scale.copy(transform.scale);
      mesh.rotation.copy(transform.rotation);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      return;
    }
    transform.updateMatrix();
    if (!batches.has(shape)) batches.set(shape, []);
    batches.get(shape)?.push({ color, matrix: transform.matrix.clone() });
  }
  const paints = new Map<number, MeshStandardMaterial>();
  function material(color: number) {
    const existing = paints.get(color);
    if (existing) return existing;
    const paint = new MeshStandardMaterial({ color, flatShading: true });
    paints.set(color, paint);
    return paint;
  }
  let seed = sceneData.seed;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const wood = 0x86452a,
    lightWood = 0xd59757,
    leaf = 0x79ad59;
  const [wx, , wz] = sceneData.landmarks.Waterfall.position;
  function bank({ x, y, z, w, h, d }: Solid) {
    place(cube, leaf, x, y, z, w, h, d);
    place(cube, 0x776259, x, -4, z, w - 0.12, 7, d - 0.12);
    for (let i = 0; i < 35; i++) {
      place(
        stone,
        i % 2 ? 0x64566a : 0x92755c,
        x + (random() - 0.5) * w * 0.9,
        -5 - random() * 3,
        z + (random() - 0.5) * d * 0.88,
        3,
        9,
        4,
      );
    }
    for (let i = 0; i < w * d * 1.2; i++) {
      const px = x + (random() - 0.5) * w,
        pz = z + (random() - 0.5) * d;
      const dist = plan.distance(px, pz);
      if (meadow) {
        if (dist < 0.98 && (dist > 0.54 || i % 4 === 0)) {
          const r = 0.04 + (0.11 * (i % 7)) / 6;
          place(
            stone,
            [0xc0875f, 0xf4ca95, 0xa07861][i % 3],
            px,
            0.01,
            pz,
            r,
            0.036,
            r * 0.82,
          );
        }
      }
      if (dist < 1.06 || (px > wx - 1 && Math.abs(pz - wz) < 2)) continue;
      if (meadow) {
        // Preserve the reference seed sequence for distant shapes.
        random();
        random();
        continue;
      }
      place(
        cone,
        i % 2 ? 0x357447 : 0xb6c749,
        px,
        0.07,
        pz,
        0.12,
        0.12 + random() * 0.23,
        0.16,
        random() - 0.5,
      );
    }
  }
  function house({ x, z, w, h, d }: Solid) {
    const g = new Group();
    g.position.set(x, 0, z);
    g.userData.occludes = true;
    scene.add(g);
    const part = (
      color: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      angle = 0,
    ) => place(cube, color, x, y, z, w, h, d, angle, g);
    part(0xffdc9a, 0, h / 2, 0, w, h, d);
    part(0x796359, 0, 0.23, 0, w + 0.12, 0.46, d + 0.12);
    part(wood, 0, 1, 2.06, 1.18, 2.1, 0.14);
    for (const side of [-1, 1]) {
      part(wood, side * 2.42, 1.65, 2, 0.22, 3.3, 0.2);
      part(wood, side * 1.5, 1.7, 2.07, 1.06, 1.23, 0.18);
      part(0xffb633, side * 1.5, 1.7, 2.17, 0.84, 0.99, 0.04);
      part(0x126572, side * 1.42, 4.18, 0, 3.73, 0.25, 4.92, -side * 0.66);
    }
    part(0xe9af6e, 0, 3.32, 0, 2.78, 2.78, 3.95, Math.PI / 4);
    place(round, wood, 0, 3.8, 2, 0.96, 0.96, 0.2, 0, g);
    place(round, 0xffb633, 0, 3.8, 2.07, 0.74, 0.74, 0.17, 0, g);
    part(wood, 0, 3.8, 2.16, 0.07, 0.8, 0.06);
    part(wood, 0, 3.8, 2.16, 0.8, 0.07, 0.06);
    part(0x995641, 1.6, 4.8, -1, 0.6, 2, 0.65);
  }
  function wheel({ x, z }: Solid) {
    const g = new Group();
    g.position.set(x, 1.55, z);
    g.rotation.y = Math.PI / 2;
    g.userData.occludes = true;
    scene.add(g);
    for (const side of [-1, 1])
      place(rim, wood, 0, 0, side * 0.42, 1, 1, 1, 0, g);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      place(
        cube,
        lightWood,
        Math.cos(a) * 1.42,
        Math.sin(a) * 1.42,
        0,
        0.26,
        0.45,
        1,
        a,
        g,
      );
      if (i < 6) place(cube, wood, 0, 0, 0, 0.16, 2.7, 0.35, a, g);
    }
  }
  grove?.attach(scene, layout);
  for (const s of layout.solids) {
    if (
      grove &&
      ["cottage", "wheel", "deck", "rail", "trunk"].includes(s.kind)
    ) {
      // Keep the blockout random sequence for matched scenery comparisons.
      if (s.kind === "trunk") random();
      continue;
    }
    const { x, y, z, w, h, d } = s;
    const occluder = ["trunk", "cascade", "barrier"].includes(s.kind)
      ? new Group()
      : undefined;
    if (occluder) {
      occluder.userData.occludes = true;
      scene.add(occluder);
    }
    switch (s.kind) {
      case "bank":
        bank(s);
        break;
      case "deck":
        for (let i = 0; i < 20; i++)
          place(
            cube,
            i % 2 ? 0xcd8641 : 0xb97a3f,
            x,
            y,
            z - d / 2 + ((i + 0.5) * d) / 20,
            w,
            h,
            d / 20 - 0.015,
          );
        break;
      case "rail":
        place(cube, wood, x, h - 0.09, z, w, 0.18, d);
        for (let i = 0; i <= 4; i++)
          place(cube, wood, x, y, z - d / 2 + i * 2, 0.2, h + 0.18, 0.2);
        break;
      case "trunk":
        place(pole, wood, x, y, z, w, h, d, 0, occluder);
        place(
          stone,
          random() > 0.45 ? 0x286448 : 0x428553,
          x,
          h + 0.65,
          z,
          2.7,
          3.2,
          2.6,
          0,
          occluder,
        );
        break;
      case "cottage":
        house(s);
        break;
      case "wheel":
        wheel(s);
        break;
      case "cascade":
        if (streams) {
          place(cube, 0x79685b, x, y, z, w, h, d, 0, occluder);
          for (const side of [-1, 1]) {
            for (let i = 0; i < 5; i++) {
              place(
                stone,
                i % 2 ? 0x645968 : 0x897866,
                x + side * 1.27,
                0.46 + i * 0.94,
                z + 0.76,
                0.8,
                1.52,
                1.48,
                side * 0.15,
                occluder,
              );
            }
            place(
              stone,
              leaf,
              x + side * 1.3,
              h + 0.03,
              z + 0.42,
              0.97,
              0.44,
              1.9,
              0,
              occluder,
            );
          }
          break;
        }
        place(cube, 0x747679, x, y, z, w, h, d, 0, occluder);
        place(cube, leaf, x, h, z, w + 0.08, 0.22, d + 0.08, 0, occluder);
        for (let i = 0; i < 9; i++) {
          place(
            cube,
            i % 3 === 0 ? 0xd0ffff : 0x58c5dc,
            x - 0.88 + 0.22 * i,
            y,
            z + d / 2 + 0.09,
            0.23,
            h + 0.2,
            0.23,
            0,
            occluder,
          );
          place(
            round,
            0xe2fff6,
            x - 0.88 + 0.22 * i,
            0.12,
            z + d / 2 + 0.25,
            0.48,
            0.3 + random() * 0.4,
            0.59,
          );
        }
        break;
      case "barrier":
        place(cube, 0xa33321, x, y, z, w, h, d, 0, occluder);
        for (const side of [-1, 1])
          place(
            cube,
            0xffe498,
            x,
            y,
            z + 0.22,
            2.65,
            0.18,
            0.08,
            side * 0.65,
            occluder,
          );
        break;
    }
  }
  if (!meadow)
    for (let i = 1; i < layout.trail.length; i++) {
      const [a, b] = layout.trail[i - 1],
        [x, z] = layout.trail[i];
      const n = Math.ceil(Math.hypot(a - x, b - z) * 6);
      for (let j = 0; j <= n; j++) {
        const px = a + ((x - a) * j) / n,
          pz = b + ((z - b) * j) / n;
        if (Math.abs(pz - sceneData.landmarks.Bridge.position[2]) < 4.72)
          continue;
        place(pole, 0xd7ae70, px, 0.009, pz, 1.96, 0.018, 1.73);
      }
    }
  const [fx, , fz] = sceneData.landmarks.Observation.position;
  for (let i = 0; i < 55; i++) {
    const x = fx + random() * 1.8 - 0.9,
      z = fz + random() * 1.9 - 0.95,
      h = 0.28 + random() * 0.45;
    if (meadow) {
      place(pole, 0x397643, x, h / 2, z, 0.019, h, 0.019);
      for (const side of [-1, 1])
        place(
          stone,
          side > 0 ? 0x57963e : 0x78a750,
          x + side * 0.065,
          0.13 + h * 0.22,
          z,
          0.082,
          0.29,
          0.094,
          -side * 0.86,
        );
      for (let j = 0; j < 5; j++) {
        const r = 0.086 - 0.008 * j;
        const a = j * 2.4 + i;
        const tint =
          i % 4 === 0
            ? 0xfff6d6
            : [0x623eac, 0x9867d2, 0xae81e9, 0xdcb0ff, 0xffdcff][j];
        place(
          stone,
          tint,
          x + Math.sin(a) * r * 0.39,
          h - 0.12 + 0.043 * j,
          z + Math.cos(a) * r * 0.39,
          r * 1.3,
          r * 1.1,
          r * 1.25,
        );
      }
      continue;
    }
    place(pole, 0x397643, x, h / 2, z, 0.045, h, 0.045);
    place(
      stone,
      [0xb776ea, 0xfff4dc, 0x815cca][i % 3],
      x,
      h,
      z,
      0.18,
      0.27,
      0.18,
    );
  }
  // The same specimen the sightline test uses.
  place(round, 0x263b34, fx, 0.86, fz, 0.046, 0.19, 0.046);
  for (const sign of [-1, 1]) {
    place(
      round,
      0x183e43,
      fx + sign * 0.145,
      0.938,
      fz,
      0.17,
      0.36,
      0.041,
      -sign * 1.02,
    );
    place(
      round,
      0xffba32,
      fx + sign * 0.115,
      0.92,
      fz + 0.012,
      0.14,
      0.26,
      0.04,
      -sign * 1.02,
    );
    place(
      round,
      0xea7824,
      fx + sign * 0.09,
      0.803,
      fz,
      0.16,
      0.125,
      0.035,
      sign * 0.5,
    );
  }
  // Presentation only. The companion never adds a player collider.
  const companion = new Group(),
    head = new Group();
  companion.name = "Companion";
  head.name = "CompanionHead";
  companion.add(head);
  scene.add(companion);
  head.position.set(0, 0.36, 0.2);
  const ivory = 0xfff3c7;
  place(round, ivory, 0, 0.21, 0, 0.34, 0.32, 0.57, 0, companion);
  place(round, ivory, 0, 0, 0, 0.31, 0.29, 0.3, 0, head);
  for (const side of [-1, 1]) {
    place(
      cone,
      0x207373,
      side * 0.1,
      0.16,
      0,
      0.12,
      0.22,
      0.13,
      -side * 0.36,
      head,
    );
    place(round, 0x222632, side * 0.072, 0, 0.126, 0.04, 0.052, 0.042, 0, head);
    for (const z of [-0.13, 0.13])
      place(
        pole,
        ivory,
        side * 0.085,
        0.105,
        z,
        0.08,
        0.21,
        0.08,
        0,
        companion,
      );
  }
  place(round, ivory, 0, 0.255, -0.37, 0.18, 0.2, 0.52, 0, companion);
  place(round, 0xffb536, 0, 0.29, -0.59, 0.18, 0.18, 0.19, 0, companion);

  if (streams) {
    const [cx, , cz] = sceneData.landmarks.Cottage.position;
    // Tufts along the bank end before the mill race.
    for (let i = 5; i < streams.mill.length - 1; i++) {
      const [x, , z, w, d] = streams.mill[i];
      for (const side of [-1, 1]) {
        const a = x + side * w,
          b = z + side * d;
        if (Math.abs(cx - a) < 2.72 && Math.abs(cz - b) < 2.1) continue;
        place(
          stone,
          i % 2 ? 0x77646a : 0x7c745e,
          a,
          0.07,
          b,
          0.5,
          0.35,
          0.69,
          i * 0.32,
        );
        place(stone, 0x759d42, a, 0.18, b, 0.41, 0.18, 0.54, i * 0.21);
      }
    }
    const [lip, , mid] = streams.crossing[0];
    for (let j = 0; j < 13; j++) {
      const h = 0.46 + 0.15 * Math.sin(j * 1.4);
      place(
        stone,
        j % 2 ? 0x988171 : 0x755f5b,
        lip - 0.05,
        -0.66,
        mid - 3.8 + j * 0.626,
        0.99,
        1.32 + h,
        0.96,
        0,
      );
      place(
        stone,
        0x709849,
        lip - 0.02,
        h / 2 - 0.08,
        mid - 3.8 + j * 0.626,
        0.94,
        0.24,
        0.92,
      );
    }
    // Vary the silhouette all the way around the outlook.
    for (let i = 0; i < 22; i++) {
      const angle = i * 2.4;
      const radius = 57 + random() * 34;
      const x = i === 0 ? -7 : Math.sin(angle) * radius;
      const z = i === 0 ? -90 : -19 - Math.cos(angle) * radius;
      if (i > 0 && x > -22 && x < 56 && z < -44) continue;
      const size = i === 0 ? 18 : 3 + random() * 9;
      const y = i === 0 ? 0.35 : random() * 10 - 7;
      place(stone, 0x535373, x, y - size * 0.43, z, size, size, size * 0.9);
      place(stone, 0x519375, x, y, z, size * 1.1, size * 0.2, size);
      for (let j = 0; j < 8; j++) {
        const a = x + size * 0.38 * Math.sin(j * 2.4),
          b = z + size * 0.35 * Math.cos(j * 2.4);
        place(
          stone,
          j % 2 ? 0x605878 : 0x484969,
          a,
          y - size * 0.38,
          b,
          size * 0.33,
          size * (0.51 + random() * 0.34),
          size * 0.34,
        );
        place(
          stone,
          0x5c9766,
          a,
          y + 0.15,
          b,
          size * 0.4,
          size * 0.15,
          size * 0.4,
        );
        if (j % 3 === 0)
          place(
            stone,
            0x338077,
            a,
            y + size * 0.12,
            b,
            size * 0.19,
            size * 0.27,
            size * 0.17,
          );
      }
      if (i === 0) {
        place(pole, wood, x, 4, z, 1.7, 6, 1.7);
        for (let j = 0; j < 38; j++) {
          const r = Math.sqrt(j / 38);
          const dx = Math.cos(j * 2.4) * r * 8.3;
          const dz = Math.sin(j * 2.4) * r * 4.6;
          const h = 9.6 - r * r * 3 + 0.7 * random();
          place(
            stone,
            [0xffad27, 0xffcc31, 0xffd655, 0xffa637][j % 4],
            x + dx,
            h,
            z + dz,
            4.7,
            2.9,
            4.3,
          );
          if (j % 4 === 0)
            place(
              pole,
              wood,
              x + dx * 0.47,
              5,
              z + dz * 0.44,
              0.6,
              Math.hypot(5, dx),
              0.65,
              -Math.atan2(dx, 5),
            );
        }
      }
    }
  } else {
    const [bx, , bz] = sceneData.landmarks.Bridge.position;
    place(cube, 0x51bbcc, bx - 1, -0.45, bz, 16, 0.42, 8);
    place(cube, 0x44b9d1, wx + 0.7, 0.02, wz, 2.7, 0.08, 2.6);
    for (let i = 0; i < 13; i++) {
      const t = i * 0.21;
      place(
        cube,
        i % 3 === 0 ? 0xccffff : 0x5bceda,
        14.1,
        -5,
        wz - 1.3 + t,
        0.35,
        10,
        0.23,
      );
      place(
        cube,
        i % 3 === 0 ? 0xccffff : 0x5bceda,
        8,
        -5.7,
        bz - 4 + t * 3,
        0.4,
        11,
        0.68,
      );
      place(cube, 0x6ccddc, -8, -5.7, bz - 4 + t * 3, 0.4, 11, 0.68);
    }
    // The canopy and the floating cliffs are distance references only.
    for (let i = 0; i < 15; i++) {
      const x = i === 0 ? 0 : random() * 150 - 75,
        z = i === 0 ? -80 : -76 - random() * 42;
      const size = i === 0 ? 17 : 6 + random() * 7;
      const y = i === 0 ? 1 : random() * 15 - 10;
      place(cone, 0x696c86, x, y - size * 0.5, z, size, size, size, Math.PI);
      place(pole, 0x498876, x, y, z, size, 0.55, size);
      if (i === 0) {
        place(pole, wood, x, 4, z, 1.8, 8, 1.8);
        for (let j = -2; j <= 2; j++)
          place(
            stone,
            j % 2 ? 0xffb027 : 0xffd13a,
            x + j * 3,
            11 - Math.abs(j) * 1.5,
            z,
            9,
            7,
            8,
          );
      }
    }
    for (let i = 0; i < 85; i++) {
      place(
        round,
        0xfff4ed,
        random() * 160 - 80,
        -8 + random() * 5,
        -55 - random() * 47,
        9 + random() * 17,
        6 + random() * 4,
        11,
      );
    }
    for (let i = 0; i < 140; i++)
      place(
        round,
        0xfff5ee,
        random() * 160 - 80,
        -10 - random() * 6,
        random() * 160 - 100,
        12 + random() * 15,
        10,
        15,
      );
  }
  if (scaleStudy) {
    // Static silhouette only. Keep the open sky clear in normal traversal.
    const x = 26,
      y = 5,
      z = -88;
    place(stone, 0x244677, x, y, z, 21, 5, 5, 0.17);
    place(stone, 0x244677, x - 10, y - 0.8, z, 10, 2, 2, -0.19);
    for (const side of [-1, 1]) {
      place(
        stone,
        0x254e78,
        x - 14,
        y + 0.55 + side * 0.85,
        z,
        5,
        1.3,
        2,
        side * 0.5,
      );
      place(stone, 0x34537d, x + 2, y - 2.1, z + side * 2, 10, 1, 1.9, 0.48);
    }
  }
  for (const [shape, parts] of batches) {
    const mesh = new InstancedMesh(shape, mat, parts.length);
    parts.forEach(({ color, matrix }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new Color(color));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
  return {
    scene,
    wake: air.wake.value,
    setDetail(next: Detail) {
      if (!quality || quality === next) return;
      const replacement = populate(next, effects ? next : undefined);
      decoration.dispose();
      decoration = replacement;
      sun.castShadow = next === "high";
      quality = next;
    },
    environment(seconds: number, reduced: boolean, x: number, z: number) {
      decoration.meadow?.update(seconds, reduced, x, z);
      air.seconds.value = reduced ? 0 : seconds;
    },
    dispose() {
      decoration.dispose();
      scene.traverse((o) => {
        if (o instanceof InstancedMesh) o.dispose();
      });
      for (const resource of [
        cube,
        stone,
        round,
        pole,
        cone,
        rim,
        mat,
        ...paints.values(),
      ])
        resource.dispose();
      grove?.dispose();
      sun.shadow.dispose();
    },
  };
}
