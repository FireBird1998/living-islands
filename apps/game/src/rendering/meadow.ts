import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  type Scene,
  Vector2,
} from "three";
import type { CliffLayout } from "../simulation/cliff-layout";
import { wind } from "./atmosphere";
import type { Detail, meadowPlan } from "./meadow-plan";

// Local Y is the flex weight. Root vertices remain at the soil surface.
function tuft(bloom: boolean) {
  const xyz: number[] = [],
    rgb: number[] = [],
    indices: number[] = [];
  function vertex(x: number, y: number, z: number, color: Color) {
    xyz.push(x, y, z);
    rgb.push(color.r, color.g, color.b);
  }
  const low = new Color(0x738673),
    middle = new Color(0xc2dca5),
    tip = new Color(0xfffcc4);
  for (let i = 0; i < (bloom ? 1 : 6); i++) {
    const a = i * 2.4,
      s = Math.sin(a),
      c = Math.cos(a),
      n = xyz.length / 3;
    const h = bloom ? 1 : 0.67 + 0.33 * Math.cos(i * 4);
    const spread = bloom ? 0 : 0.24,
      width = bloom ? 0.023 : 0.093;
    for (const side of [-1, 1])
      vertex(
        s * spread + c * side * width,
        0,
        c * spread - s * side * width,
        low,
      );
    for (const side of [-1, 1])
      vertex(
        s * spread * 1.5 + c * side * width * 0.62,
        h * 0.6,
        c * spread * 1.5 - s * side * width * 0.62,
        middle,
      );
    vertex(s * spread * 2.4, h, c * spread * 2.4, tip);
    indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3, n + 2, n + 3, n + 4);
  }
  if (bloom) {
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4,
        n = xyz.length / 3;
      vertex(0, 1, 0, new Color(0xffa02a));
      for (const offset of [-0.54, 0, 0.54]) {
        const r = offset ? 0.102 : 0.167;
        vertex(
          Math.sin(a + offset) * r,
          1.05 + Math.cos(a) * 0.04,
          Math.cos(a + offset) * r,
          new Color(0xffffff),
        );
      }
      indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(xyz, 3));
  g.setAttribute("color", new Float32BufferAttribute(rgb, 3));
  g.setIndex(indices);
  // A meadow catches the sun as a continuous surface.
  const normal = new Float32Array(xyz.length);
  for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
  g.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  return g;
}

export function plantMeadow(
  scene: Scene,
  layout: CliffLayout,
  plan: ReturnType<typeof meadowPlan>,
  detail: Detail,
) {
  const grass = new MeshLambertMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  const clock = { value: 0 },
    strength = { value: 1 },
    walker = { value: new Vector2(100, 100) };
  grass.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      groveTime: clock,
      breeze: { value: wind },
      windStrength: strength,
      walkerXZ: walker,
    });
    shader.vertexShader =
      "uniform float groveTime, windStrength; uniform vec2 walkerXZ, breeze;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `vec2 ground = instanceMatrix[3].xz;
 float phase = dot(ground,breeze) - 2.3*groveTime;
 float gust = 0.16 + windStrength*(0.13*sin(phase)+0.055*sin(phase*2.1+ground.y));
 vec2 away = ground - walkerXZ;
 vec2 part = away * (1.0-smoothstep(0.15,0.7,length(away)));
 vec4 mvPosition = instanceMatrix * vec4(transformed,1.);
 mvPosition.xz += position.y*position.y*(breeze*gust*mvPosition.y + part*0.47);
 mvPosition = modelViewMatrix*mvPosition;
 gl_Position = projectionMatrix*mvPosition;`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\n normal *= faceDirection;",
    );
  };
  const ground = new MeshLambertMaterial({ vertexColors: true });
  const geometries: BufferGeometry[] = [];
  const instances: InstancedMesh[] = [];
  const patches = [...plan.patches(detail)];
  const pose = new Object3D();
  for (const bloom of [false, true]) {
    const items = bloom ? patches.filter((p) => p.flower) : patches;
    const geometry = tuft(bloom);
    geometries.push(geometry);
    const mesh = new InstancedMesh(geometry, grass, items.length);
    instances.push(mesh);
    mesh.name = bloom ? "MeadowFlowers" : "MeadowGrass";
    mesh.receiveShadow = true;
    const shade = new Color(0x328357),
      gold = new Color(0xd2db64);
    items.forEach(({ x, z, height, turn, patch, variation }, i) => {
      pose.position.set(x, 0.008, z);
      pose.rotation.y = turn;
      pose.scale.setScalar(bloom ? height * 1.18 : height);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      const colour = bloom
        ? new Color(variation > 0.6 ? 0xffce46 : 0xfff7ec)
        : shade
            .clone()
            .lerp(gold, Math.max(0, patch * 0.8 + variation * 0.28 - 0.21));
      mesh.setColorAt(i, colour);
    });
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) mesh.boundingSphere.radius += 0.35;
    scene.add(mesh);
  }
  // Colour the two continuous bank surfaces. Feather the trail in world space.
  for (const { x, z, w, d } of layout.solids.filter((s) => s.kind === "bank")) {
    let state = layout.source.seed;
    const surface = new PlaneGeometry(w, d, Math.ceil(w * 6), Math.ceil(d * 6));
    surface.rotateX(-Math.PI / 2);
    const positions = surface.attributes.position,
      colors = [];
    const trail = new Color(0xe4af7b),
      earth = new Color(0xbe875c),
      grassBase = new Color(0x458064),
      moss = new Color(0xa6be55);
    for (let i = 0; i < positions.count; i++) {
      const u = positions.getX(i) + x,
        v = positions.getZ(i) + z;
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      const grain = state / 4294967296;
      const tint =
        0.47 +
        0.21 * Math.sin(u * 1.4 - v * 0.68) +
        0.17 * Math.cos(v * 2 + u * 0.66) +
        grain * 0.14;
      const edge =
        plan.distance(u, v) + 0.22 * grain + 0.06 * Math.sin(6 * u + 2 * v);
      const soil = earth.clone().lerp(trail, grain * 0.8 + 0.08);
      const color = grassBase
        .clone()
        .lerp(moss, tint)
        .lerp(soil, Math.min(1, Math.max(0, (1.12 - edge) * 5.2)));
      colors.push(color.r, color.g, color.b);
    }
    surface.setAttribute("color", new Float32BufferAttribute(colors, 3));
    geometries.push(surface);
    const plane = new Mesh(surface, ground);
    plane.position.set(x, 0.006, z);
    plane.receiveShadow = true;
    scene.add(plane);
  }
  return {
    update(seconds: number, reduced: boolean, x: number, z: number) {
      clock.value = seconds;
      strength.value = reduced ? 0 : 1;
      walker.value.set(x, z);
    },
    dispose() {
      for (const mesh of instances) mesh.dispose();
      for (const g of geometries) g.dispose();
      grass.dispose();
      ground.dispose();
    },
  };
}
