import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import catalogue from "../assets/lumi.json" with { type: "json" };
import { measureLumi, validateLumi } from "../assets/validate-lumi.mjs";

test("Lumi keeps contact and switches wait, follow and an interrupted fade without a pose jump", async () => {
  const report = await validateLumi();
  assert.equal(report.joints, 20);
  assert.equal(report.transition.jump, 0);
  assert.ok(report.measurements.Follow.maxDrift < 0.002);
});
async function tamper(joint, property) {
  const data = await readFile(new URL("../assets/lumi.glb", import.meta.url));
  const asset = await new GLTFLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    "",
  );
  const clip = asset.animations.find((c) => c.name === "Follow");
  const track = clip.tracks.find((t) => t.name === `${joint}.${property}`);
  assert.ok(track);
  const size = track.getValueSize();
  for (let i = size; i < track.values.length; i += size)
    track.values.copyWithin(i, 0, size);
  return () => measureLumi(asset, catalogue);
}
test("a frozen ear, tail, gaze or paw cannot pass handoff", async () => {
  for (const joint of ["EarL", "EarR", "Brush", "Tail"])
    assert.throws(await tamper(joint, "quaternion"), /ears and tail/);
  assert.throws(await tamper("EyeR", "position"), /eye motion/);
  assert.throws(await tamper("PawForeR", "quaternion"), /paw tilt/);
});
