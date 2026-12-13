import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { AnimationMixer, Box3, LoadingManager, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const files = new URL("./", import.meta.url);
const name = "explorer";
const clips = ["Idle", "Walk", "Run", "Turn", "Jump", "Fall", "Land", "Look"];
const sorted = (items) => items.slice().sort();
export function validateExplorer() {
  return validateCharacter(name, clips, ["Pack", "Emblem"], measureExplorer);
}
export async function validateCharacter(
  name,
  clips,
  sockets,
  measure,
  origin = "ground-centre",
) {
  const catalogue = JSON.parse(await readFile(new URL(`${name}.json`, files)));
  const binary = await readFile(new URL(`${name}.glb`, files));

  assert.equal(catalogue.id, name);
  assert.equal(catalogue.revision, 1);
  assert.equal(catalogue.file, `${name}.glb`);
  assert.equal(catalogue.sha256, digest(binary));
  assert.equal(catalogue.bytes, binary.length);
  assert.ok(catalogue.credit.trim());
  assert.ok(["local-review-only", "CC-BY-4.0"].includes(catalogue.clearance));
  assert.deepEqual(
    [catalogue.units, catalogue.up, catalogue.front, catalogue.origin],
    ["metres", "Y", "+Z", origin],
  );
  assert.deepEqual(catalogue.dependencies, []);
  assert.deepEqual(sorted(catalogue.clips), sorted(clips));
  assert.deepEqual(catalogue.sockets, sockets);
  for (const file of ["character.py", `export_${name}.py`])
    assert.equal(
      catalogue.sources[file],
      digest(await readFile(new URL(file, files))),
    );
  const loader = new GLTFLoader(
    new LoadingManager().setURLModifier(() => {
      throw Error("External asset");
    }),
  );
  const { scene, animations } = await loader.parseAsync(
    binary.buffer.slice(binary.byteOffset, binary.byteOffset + binary.length),
    "",
  );
  return {
    ...measure({ scene, animations }, catalogue),
    gzip: gzipSync(binary).length,
  };
}
export function measureExplorer({ scene, animations }, catalogue) {
  assert.deepEqual(sorted(animations.map((a) => a.name)), sorted(clips));
  scene.updateMatrixWorld(true);
  const skins = [];
  scene.traverse((o) => {
    if (o.isSkinnedMesh) skins.push(o);
  });
  assert.equal(skins.length, 1);
  const [skin] = skins;
  assert.ok(
    scene.getObjectByName("ExplorerSkin") === skin,
    "Expected ExplorerSkin",
  );
  assert.deepEqual([skin.material.name], catalogue.materials);
  assert.ok(skin.geometry.attributes.color);
  assert.equal(skin.geometry.index.count / 3, catalogue.triangles);
  const joints = skin.skeleton.bones;
  assert.equal(new Set(joints.map((b) => b.name)).size, joints.length);
  const bone = (id) => {
    const node = scene.getObjectByName(id);
    assert.ok(node?.isBone, id);
    return node;
  };
  const position = (id) => bone(id).getWorldPosition(new Vector3());
  for (const id of [
    "Hips",
    "Spine",
    "Head",
    "Cape",
    "ArmL",
    "ArmR",
    "ThighL",
    "ThighR",
    "ShinL",
    "ShinR",
    "BootL",
    "BootR",
    ...catalogue.sockets,
  ])
    bone(id);
  assert.equal(bone("Pack").parent, bone("Spine"));
  assert.equal(bone("Emblem").parent, bone("Pack"));
  checkSkin(skin);
  const bounds = new Box3().setFromObject(scene, true);
  for (const [i, point] of [bounds.min, bounds.max].entries())
    assert.ok(point.distanceTo(new Vector3(...catalogue.bounds[i])) < 0.0001);
  assert.ok(
    Math.abs(bounds.min.y) < 0.0001 && Math.abs(bounds.max.y - 1.46) < 0.002,
  );
  assert.ok(position("Emblem").z < -0.33);
  const report = {
    id: name,
    revision: catalogue.revision,
    sha256: catalogue.sha256,
    credit: catalogue.credit,
    clearance: catalogue.clearance,
    joints: joints.length,
    bounds,
    triangles: catalogue.triangles,
    bytes: catalogue.bytes,

    clips: {},
  };
  const mixer = new AnimationMixer(scene);
  const attachments = catalogue.sockets.map((id) => {
    const b = bone(id);
    return {
      position: b.position.clone(),
      rotation: b.quaternion.clone(),
      scale: b.scale.clone(),
    };
  });
  for (const clip of animations) {
    assert.ok(clip.validate() && clip.duration > 0);
    const action = mixer.clipAction(clip).play();
    const stride = clip.name === "Walk" ? 1.44 : clip.name === "Run" ? 1.84 : 0;
    const support = clip.name === "Walk" ? 0.17 : 0.13;
    let drift = 0,
      attachment = 0,
      separation = 0;
    const initial = position("Head");
    let travel = 0;
    for (let i = 0; i < 120; i++) {
      const t = i / 120;
      mixer.setTime(t * clip.duration);
      scene.updateMatrixWorld(true);
      for (const b of joints)
        assert.ok(b.matrixWorld.elements.every(Number.isFinite));
      travel = Math.max(travel, initial.distanceTo(position("Head")));
      for (const [index, id] of catalogue.sockets.entries())
        attachment = Math.max(
          attachment,
          bone(id).position.distanceTo(attachments[index].position),
          bone(id).quaternion.angleTo(attachments[index].rotation),
          bone(id).scale.distanceTo(attachments[index].scale),
        );
      for (const [index, suffix] of ["L", "R"].entries()) {
        const boot = position(`Boot${suffix}`);
        const phase = ((t + index / 2 + 0.5) % 1) - 0.5;
        if (stride && Math.abs(phase) < support - 0.02)
          drift = Math.max(
            drift,
            Math.hypot(boot.y - 0.082, boot.z + phase * stride),
          );
        separation = Math.max(
          separation,
          Math.abs(position(`Shin${suffix}`).distanceTo(boot) - 0.257),
        );
      }
    }
    report.clips[clip.name] = {
      seconds: clip.duration,
      travel,
      attachment,
      drift: stride ? drift : null,
      separation,
    };
    action.stop();
  }

  for (const data of Object.values(report.clips)) {
    assert.ok(data.travel > 0.0001);
    assert.ok(data.attachment < 0.001, "socket transform drift");
    if (data.drift !== null) assert.ok(data.drift < 0.003);
    assert.ok(data.separation < 0.002);
  }

  return report;
}

export function checkSkin(skin) {
  const joints = skin.skeleton.bones;
  assert.equal(
    new Set(joints.map((b) => b.name)).size,
    joints.length,
    "duplicate joint",
  );
  const {
    skinIndex: indices,
    skinWeight: weights,
    position,
  } = skin.geometry.attributes;
  assert.equal(weights.count, position.count);
  assert.equal(indices.count, position.count);
  assert.equal(weights.itemSize, 4);
  assert.equal(indices.itemSize, 4);
  for (let i = 0; i < weights.count; i++) {
    let total = 0;
    for (let j = 0; j < 4; j++) {
      const k = indices.getComponent(i, j),
        w = weights.getComponent(i, j);
      assert.ok(
        Number.isInteger(k) && k >= 0 && k < joints.length,
        "joint index",
      );
      assert.ok(w >= 0 && w <= 1, "skin weight");
      total += w;
    }
    assert.ok(Math.abs(total - 1) < 0.00001, "weight total");
  }
}
