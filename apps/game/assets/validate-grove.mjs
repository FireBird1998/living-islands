import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Box3, LoadingManager, Triangle, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const root = new URL("./grove/", import.meta.url);
const sha = (data) => createHash("sha256").update(data).digest("hex");
const contract = {
  MillHouse: ["foundation-centre", ["cottage"]],
  Waterwheel: ["axle-x", ["wheel"]],
  Footbridge: ["deck-centre", ["deck", "rail"]],
  GroveTree: ["ground-centre", ["trunk"]],
  FernBush: ["ground-centre", []],
  MossStone: ["ground-centre", []],
};
export async function validateGrove(catalogue) {
  const c =
    catalogue ?? JSON.parse(await readFile(new URL("grove.json", root)));
  assert.equal(c.source, "export_grove.py");
  assert.equal(
    c.sha256,
    sha(await readFile(new URL("../export_grove.py", root))),
  );
  assert.ok(
    c.credit.trim() && ["local-review-only", "CC-BY-4.0"].includes(c.clearance),
  );
  assert.deepEqual(
    [
      c.units,
      c.up,
      c.front,
      c.materials,
      c.dependencies,
      c.clips,
      c.lod,
      c.seed,
    ],
    ["metres", "Y", "+Z", ["GrovePaint"], [], [], "near", 42],
  );
  assert.deepEqual(
    c.models.map((m) => m.id).sort(),
    Object.keys(contract).sort(),
    "model identities",
  );
  const loader = new GLTFLoader(
    new LoadingManager().setURLModifier(() => {
      throw Error("External resource");
    }),
  );
  const results = [];
  for (const entry of c.models) {
    const { file, id, origin, collision, revision } = entry;
    assert.equal(revision, 1);
    assert.deepEqual([origin, collision], contract[id], "origin or collision");
    assert.equal(file, `${id}.glb`);
    const data = await readFile(new URL(file, root));
    assert.equal(data.length, entry.bytes);
    assert.equal(sha(data), entry.sha256);
    const { scene, animations } = await loader.parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
      "",
    );
    assert.equal(animations.length, 0);
    const report = measureScenery(scene, entry);
    results.push(report);
  }
  return results;
}
export function measureScenery(scene, entry) {
  const { id } = entry;
  assert.equal(scene.children.length, 1, "one mesh");
  const mesh = scene.children[0];
  assert.ok(mesh.isMesh && mesh.name === id && !mesh.children.length);
  assert.ok(
    mesh.position.length() < 0.00001 &&
      mesh.scale.distanceTo(new Vector3(1, 1, 1)) < 0.00001 &&
      Math.abs(mesh.quaternion.w) > 0.999999,
    "identity transform",
  );
  const geometry = mesh.geometry;
  assert.equal(mesh.material.name, "GrovePaint");
  assert.equal(geometry.index.count / 3, entry.triangles);
  assert.equal(
    geometry.attributes.color.count,
    geometry.attributes.position.count,
  );
  for (const attr of Object.values(geometry.attributes))
    assert.ok(attr.array.every(Number.isFinite));
  assert.ok(
    geometry.index.array.every((i) => i < geometry.attributes.position.count),
  );
  const bounds = new Box3().setFromObject(mesh, true);
  for (const [i, p] of [bounds.min, bounds.max].entries())
    assert.ok(
      p.distanceTo(new Vector3(...entry.bounds[i])) < 0.0001,
      "unexpected bounds",
    );
  const positions = geometry.attributes.position;
  let radius = 0;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    if (id === "Waterwheel") radius = Math.max(radius, Math.hypot(y, z));
    if (id === "MillHouse" && y < 0.41)
      assert.ok(Math.abs(x) <= 2.501 && Math.abs(z) <= 2.17, "foundation");
    if (id === "MillHouse" && x > 2.501 && Math.abs(z) < 1.55)
      assert.ok(y > 3.1, "wheel clearance");
  }
  if (id === "Footbridge") {
    // Board vertices can lie entirely beneath the rails while their faces
    // span the lane. Check clearance above the flush 3 mm nail heads.
    const lane = new Box3(
      new Vector3(-1.339, 0.0031, -4),
      new Vector3(1.339, 2, 4),
    );
    const triangle = new Triangle();
    for (let i = 0; i < geometry.index.count; i += 3) {
      triangle.setFromAttributeAndIndices(
        positions,
        geometry.index.getX(i),
        geometry.index.getX(i + 1),
        geometry.index.getX(i + 2),
      );
      assert.ok(!lane.intersectsTriangle(triangle), "deck obstruction");
    }
    assert.ok(bounds.min.distanceTo(new Vector3(-1.5, -0.28, -4)) < 0.0001);
    assert.ok(bounds.max.distanceTo(new Vector3(1.5, 1.06, 4)) < 0.0001);
  }
  if (id === "Waterwheel") {
    assert.ok(
      radius > 1.5 &&
        radius <= 1.55 &&
        bounds.getCenter(new Vector3()).length() < 0.0001,
      "axle",
    );
    assert.ok(bounds.max.x <= 0.5);
  }
  if (id === "GroveTree" || id === "MillHouse")
    assert.ok(Math.abs(bounds.min.y) < 0.0001);
  return {
    id,
    sha256: entry.sha256,
    triangles: entry.triangles,
    bytes: entry.bytes,
    bounds,
    radius: radius || undefined,
  };
}
