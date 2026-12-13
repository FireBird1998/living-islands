import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isDeepStrictEqual } from "node:util";
import { activateFirstLight } from "../src/world/first-light.ts";
import { activateFixture } from "../src/world/fixture.ts";

const read = (name) =>
  readFileSync(
    new URL(`../src/fixtures/${name}.openui`, import.meta.url),
    "utf8",
  );
const source = read("first-light");
const variant = read("first-light-dense");
function load() {
  const result = activateFirstLight(null, source, 0);
  assert.ok(result.accepted, result.diagnostic);
  return result.active;
}

test("First Light resolves named roles independently of declaration and list order", () => {
  const active = load();
  assert.equal(active.program, source);
  assert.equal(active.scenario.id, "first-light");
  assert.equal(active.scenario.seed, 42);
  assert.equal(active.scenario.contentRevision, 1);
  const { landmarks, forest } = active.scenario;
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(landmarks).map(([role, e]) => [role, e.id]),
    ),
    {
      Spawn: "ridge",
      Observation: "flower-patch",
      Bridge: "footbridge",
      Cottage: "mill-house",
      Waterfall: "falls",
      Lookout: "outlook",
    },
  );
  assert.deepEqual(landmarks.Bridge.position, [1, 0, -17]);
  assert.equal(forest.count, 32);
  assert.equal(forest.id, "woodland");
  const reordered = activateFirstLight(
    null,
    source
      .replace("ridge, flowers", "flowers, ridge")
      .replace(/^(crossing = .+)\n(mill = .+)$/m, "$2\n$1"),
    0,
  );
  assert.ok(reordered.accepted, reordered.diagnostic);
  assert.deepEqual(reordered.active.scenario.landmarks, landmarks);
  assert.throws(() => {
    landmarks.Bridge.position[0] = 88;
  }, TypeError);
  assert.throws(() => {
    landmarks.Lookout = forest;
  }, TypeError);
  assert.throws(() => {
    forest.count = 0;
  }, TypeError);
  assert.throws(() => {
    active.scenario.entities.pop();
  }, TypeError);
  assert.throws(() => {
    active.program = "";
  }, TypeError);
});

test("a bounded density edit changes only the count and the local revision", () => {
  const current = load();
  const next = activateFirstLight(current, variant, 1);
  assert.ok(next.accepted, next.diagnostic);
  assert.equal(next.active.revision, 2);
  assert.equal(next.active.program, variant);
  const before = current.scenario,
    after = next.active.scenario;
  assert.equal(after.forest.count, 64);
  assert.deepEqual(after, {
    ...before,
    forest: { ...before.forest, count: 64 },
  });
  assert.equal(before.forest.count, 32);
  console.log(
    "Normalized First Light",
    JSON.stringify({
      landmarks: after.landmarks,
      changedLandmarks: Object.keys(before.landmarks).filter(
        (role) =>
          !isDeepStrictEqual(before.landmarks[role], after.landmarks[role]),
      ),
      counts: [before.forest.count, after.forest.count],
    }),
  );
  for (const count of [1, 96]) {
    assert.ok(
      activateFirstLight(current, source.replace(", 32)", `, ${count})`), 1)
        .accepted,
    );
  }
});

test("invalid First Light edits never replace the accepted world", () => {
  const current = load();
  for (const [label, bad, reason, revision = 1] of [
    [
      "unresolved",
      source.replace("ridge, flowers", "ridge, unknown"),
      /missing reference unknown/,
    ],
    ["clipped", source.trim().slice(0, -1), /complete/],
    ["stale", variant, /revision/, 0],
    ["duplicate ID", source.replace("footbridge", "ridge"), /duplicate ID/],
    ["duplicate role", source.replace("Cottage(", "Bridge("), /Bridge/],
    [
      "missing role",
      source.replace("vista, ", "").replace(/^vista = .+$/m, ""),
      /Lookout/,
    ],
    [
      "unsupported",
      source.replace("Waterfall(", "Portal("),
      /schema.*cascade.*Portal.*use .*Waterfall/,
    ],
    ["wrong terrain", source.replace("first-light", "other"), /first-light/],
    ["expression", source.replace(", 32)", ", 12+20)"), /woods/],
    ["far", source.replace("-38", "-300"), /metres/],
    ["orphan", `${source}spare = Bridge("spare", 2, 3)`, /unused/],
    [
      "double bind",
      `${source}mill = Cottage("copy", 2, 3)`,
      /duplicate binding/,
    ],
    ["missing count", source.replace(", 32)", ")"), /woods/],
    ["dangling", source.replace("ridge, flowers", "ridge, root"), /root/],
    ["cross-fixture", read("training-ground"), /FirstLight/],
    ...[0, -1, 1.5, 97].map((n) => [
      `density ${n}`,
      source.replace(", 32)", `, ${n})`),
      /woods/,
    ]),
  ]) {
    const result = activateFirstLight(current, bad, revision);
    assert.equal(result.accepted, false, label);
    assert.equal(result.active, current, label);
    assert.match(result.diagnostic, reason, label);
    console.log(label, result.diagnostic);
  }
  assert.equal(activateFirstLight(null, "", 0).active, null);
  assert.equal(activateFixture(null, source, 0).accepted, false);
});
