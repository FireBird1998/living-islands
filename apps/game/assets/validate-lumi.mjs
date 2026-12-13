import assert from "node:assert/strict";
import { AnimationMixer, Box3, Quaternion, Vector3 } from "three";
import { createPerformance } from "../src/rendering/performance.ts";
import { validateCharacter } from "./validate-character.mjs";

const clips = ["Follow", "Investigate", "LookBack", "Wait"];
export const validateLumi = () =>
  validateCharacter("lumi", clips, [], measureLumi);
export function measureLumi({ scene, animations }, catalogue) {
  assert.deepEqual(animations.map((a) => a.name).sort(), clips);
  let count = 0;
  scene.traverse((node) => {
    if (node.isMesh) count++;
  });
  assert.equal(count, 1, "expected one mesh");
  const skin = scene.getObjectByName("LumiSkin");
  assert.ok(skin?.isSkinnedMesh && skin.geometry.attributes.color);
  assert.equal(skin.geometry.index.count / 3, catalogue.triangles);
  assert.ok(catalogue.triangles <= 20000);
  assert.deepEqual([skin.material.name], catalogue.materials);
  const bounds = new Box3().setFromObject(scene, true);
  for (const [index, point] of [bounds.min, bounds.max].entries())
    assert.ok(
      point.distanceTo(new Vector3(...catalogue.bounds[index])) < 0.0001,
    );
  assert.ok(
    Math.abs(bounds.min.y) < 0.0001 && Math.abs(bounds.max.y - 0.645) < 0.001,
  );
  const joints = skin.skeleton.bones;
  const bone = (id) => {
    const node = scene.getObjectByName(id);
    assert.ok(node?.isBone && joints.includes(node), id);
    return node;
  };
  const weights = skin.geometry.attributes.skinWeight,
    indices = skin.geometry.attributes.skinIndex;
  const bound = new Set();
  for (let i = 0; i < weights.count; i++) {
    for (let j = 0; j < 4; j++) {
      assert.equal(weights.getComponent(i, j), j === 0 ? 1 : 0, "rigid weight");
      const joint = indices.getComponent(i, j);
      assert.ok(
        Number.isInteger(joint) && joint >= 0 && joint < joints.length,
        "joint index",
      );
    }
    bound.add(joints[indices.getX(i)]?.name);
  }
  const paws = ["ForeL", "ForeR", "HindL", "HindR"];
  for (const id of [
    "EarL",
    "EarR",
    "EyeL",
    "EyeR",
    "Tail",
    "Brush",
    "Head",
    ...paws.map((n) => `Paw${n}`),
  ]) {
    assert.ok(bound.has(id), id);
    if (id.startsWith("Ear") || id.startsWith("Eye"))
      assert.equal(bone(id).parent, bone("Head"));
  }
  assert.equal(bone("Brush").parent, bone("Tail"));
  const report = { ...catalogue, joints: joints.length, measurements: {} };
  const mixer = new AnimationMixer(scene);
  const rest = paws.map((s) =>
    bone(`Paw${s}`).getWorldQuaternion(new Quaternion()).normalize(),
  );
  const position = (id) => bone(id).getWorldPosition(new Vector3());
  for (const clip of animations) {
    assert.ok(clip.validate() && clip.duration > 0);
    const action = mixer.clipAction(clip).play();
    const gait = clip.name === "Follow";
    const rot = (id) => bone(id).quaternion.clone().normalize();
    const amplitude = { EarL: 0, EarR: 0, Tail: 0, Brush: 0 };
    mixer.setTime(0);
    const start = Object.fromEntries(
      Object.keys(amplitude).map((k) => [k, rot(k)]),
    );
    const eyes = ["EyeL", "EyeR"].map((k) => bone(k).position.clone());
    let maxDrift = 0,
      maxTilt = 0,
      minHeight = 1,
      extension = 0,
      earDifference = 0,
      minForward = 1,
      minPitch = 1;
    const lift = paws.map(() => 0),
      gaze = [0, 0];
    for (let i = 0; i < 120; i++) {
      const t = i / 120;
      mixer.setTime(clip.duration * t);
      scene.updateMatrixWorld(true);
      for (const joint of joints)
        assert.ok(joint.matrixWorld.elements.every(Number.isFinite));
      for (const id of Object.keys(amplitude))
        amplitude[id] = Math.max(amplitude[id], start[id].angleTo(rot(id)));
      earDifference = Math.max(
        earDifference,
        Math.abs(
          start.EarL.angleTo(rot("EarL")) - start.EarR.angleTo(rot("EarR")),
        ),
      );
      for (const [index, k] of ["EyeL", "EyeR"].entries())
        gaze[index] = Math.max(
          gaze[index],
          eyes[index].distanceTo(bone(k).position),
        );
      const forward = new Vector3(0, 0, 1).applyQuaternion(
        bone("Head").getWorldQuaternion(new Quaternion()),
      );
      minForward = Math.min(minForward, forward.z);
      minPitch = Math.min(minPitch, forward.y);
      for (const [index, suffix] of paws.entries()) {
        const point = position(`Paw${suffix}`);
        maxTilt = Math.max(
          maxTilt,
          rest[index].angleTo(
            bone(`Paw${suffix}`)
              .getWorldQuaternion(new Quaternion())
              .normalize(),
          ),
        );
        lift[index] = Math.max(lift[index], point.y - 0.032);
        minHeight = Math.min(minHeight, point.y - 0.032);
        const phase =
          ((t + ([1, 2].includes(index) ? 0.5 : 0) + 0.5) % 1) - 0.5;
        if (!gait || Math.abs(phase) <= 0.18)
          maxDrift = Math.max(
            maxDrift,
            Math.hypot(
              point.y - 0.032,
              point.z +
                (gait ? phase * 0.48 : 0) +
                (index < 2 ? -0.125 : 0.123),
              point.x - (index % 2 ? 0.071 : -0.071),
            ),
          );
        extension = Math.max(
          extension,
          Math.abs(point.distanceTo(position(`Knee${suffix}`)) - 0.103),
        );
      }
    }
    action.stop();
    assert.ok(
      Object.values(amplitude).every((a) => a > 0.1) && earDifference > 0.1,
      "independent ears and tail",
    );
    assert.ok(
      gaze.every((d) => d > 0.004),
      "eye motion",
    );
    if (clip.name === "LookBack") assert.ok(minForward < -0.1, "look back");
    if (clip.name === "Investigate") assert.ok(minPitch < -0.7, "investigate");
    if (gait)
      assert.ok(
        lift.every((d) => d > 0.05),
        "paw lift",
      );
    assert.ok(
      maxDrift < 0.002 && minHeight > -0.002,
      `paw contact ${maxDrift}`,
    );
    assert.ok(maxTilt < 0.04, `paw tilt ${maxTilt}`);
    assert.ok(extension < 0.003, `leg reach ${extension}`);
    report.measurements[clip.name] = {
      seconds: clip.duration,
      amplitude,
      earDifference,
      gaze,
      minForward,
      minPitch,
      maxDrift,
      minHeight,
      maxTilt,
      extension,
      lift,
    };
  }
  const player = createPerformance(mixer, scene);
  const play = (name) => player.play(animations.find((a) => a.name === name));
  let jump = 0,
    minPaw = Infinity,
    peak = 0;
  const pose = () => joints.map((j) => j.getWorldPosition(new Vector3()));
  const delta = (prev) =>
    Math.max(...pose().map((p, i) => p.distanceTo(prev[i])));
  play("Wait");
  player.update(0);
  for (const [name, count] of [
    ["Follow", 43],
    ["Wait", 24],
    ["Follow", 5],
    ["Wait", 18],
  ]) {
    const before = pose();
    play(name);
    player.update(0);
    jump = Math.max(jump, delta(before));
    for (let i = 0; i < count; i++) {
      const prev = pose();
      player.update(1 / 60);
      peak = Math.max(peak, delta(prev));
      for (const suffix of paws)
        minPaw = Math.min(minPaw, position(`Paw${suffix}`).y - 0.032);
    }
  }
  assert.ok(jump < 0.00001 && peak < 0.04, `transition ${jump} / ${peak}`);
  assert.ok(minPaw >= -0.002, `blended contact ${minPaw}`);
  return { ...report, transition: { jump, peak, minPaw } };
}
