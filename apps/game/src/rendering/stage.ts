import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  Scene,
} from "three";
import type { Scenario } from "../simulation/scenario";

// Reuse a handful of primitives in this disposable scale and lighting fixture.
export function createStage(scenario: Scenario) {
  const scene = new Scene();
  const slab = new CylinderGeometry(1, 1, 1, 12);
  const rock = new DodecahedronGeometry(1);
  const pine = new ConeGeometry(1, 1, 7);
  const block = new BoxGeometry();
  const jewel = new OctahedronGeometry(1);
  const materials = new Map<number, MeshStandardMaterial>();
  function place(
    shape: BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
  ) {
    let material = materials.get(color);
    if (!material) {
      material = new MeshStandardMaterial({ color, flatShading: true });
      materials.set(color, material);
    }
    const mesh = new Mesh(shape, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  const light = new DirectionalLight(0xffe1ac, 2.65);
  light.position.set(-6, 9, 4);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.normalBias = 0.02;
  scene.add(light, new HemisphereLight(0xfff9ef, 0xb9b4eb, 1.65));

  // A level, five metre radius landing surrounded by a broken rock rim.
  place(slab, 0x9abb61, 0, -0.16, 0, 5, 0.32, 5);
  place(rock, 0x514c62, 0, -2.65, 0, 4.9, 2.55, 4.9);
  let state = scenario.seed;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8;
    const x = 3.9 * Math.sin(angle),
      z = 3.9 * Math.cos(angle);
    const height = 0.8 + random() * 1.4;
    place(
      rock,
      i % 3 === 0 ? 0x736579 : 0x61596a,
      x,
      -height - 0.14,
      z,
      1.15,
      height,
      1.22,
    ).rotation.y = angle;
    place(rock, i % 2 ? 0x91af57 : 0x74994e, x, -0.25, z, 1.25, 0.33, 1.16);
    if (i % 4 === 0)
      place(rock, 0x605b70, x * 1.42, -height - 1, z * 1.42, 0.37, 0.52, 0.34);
  }
  for (const [x, z, h] of [
    [-3.6, 0, 2.8],
    [-3, -1.8, 4.2],
    [-2, -2.9, 2.45],
    [3.6, -1.3, 3.6],
    [4, 0.1, 1.9],
    [-2.7, 2.55, 1.4],
  ]) {
    place(slab, 0x755442, x, h * 0.22, z, 0.105, h * 0.44, 0.105);
    for (let i = 0; i < 3; i++) {
      const radius = (0.26 - i * 0.045) * h;
      place(
        pine,
        [0x165350, 0x21735a, 0x509453][i],
        x,
        h * (0.45 + i * 0.17),
        z,
        radius,
        h * 0.52,
        radius,
      );
    }
  }

  for (const {
    kind,
    position: [x, y, z],
  } of scenario.entities) {
    if (kind === "spawn") {
      place(slab, 0xffecb0, x, y + 0.03, z, 0.81, 0.06, 0.81);
      place(slab, 0xc58141, x, y + 0.07, z, 0.54, 0.03, 0.54);
      continue;
    }
    for (const side of [-1, 1]) {
      const px = x + side * 1.1;
      place(block, 0x978b7a, px, y + 0.22, z, 0.86, 0.44, 0.91);
      place(block, 0xe0c9a4, px, y + 1.42, z, 0.55, 2.1, 0.6);
      place(block, 0x926039, px, y + 2.18, z, 0.64, 0.16, 0.68);
    }
    place(block, 0xe4ceab, x, y + 2.67, z, 3.45, 0.5, 0.9);
    place(block, 0x65994e, x, y + 2.98, z, 3.55, 0.16, 1);
    place(jewel, 0xff9526, x, y + 1.42, z, 0.42, 0.77, 0.42);
  }
  for (let i = 0; i < 5; i++) {
    place(
      slab,
      0xe1c088,
      0.24 * Math.sin(i),
      0.028,
      1.35 + i * 0.68,
      0.69,
      0.07,
      0.27,
    );
  }
  for (let i = 0; i < 32; i++) {
    const x = (i % 2 ? 1 : -1) * (1.3 + random() * 2.2);
    const z = random() * 4.1 - 1;
    const size = 0.13 + random() * 0.34;
    place(
      rock,
      i % 3 ? 0x648f42 : 0xe7ab38,
      x,
      0.1,
      z,
      size,
      size * 0.81,
      size,
    );
  }
  return {
    scene,
    dispose() {
      light.shadow.dispose();
      for (const shape of [slab, rock, pine, block, jewel]) shape.dispose();
      for (const material of materials.values()) material.dispose();
      scene.clear();
    },
  };
}
