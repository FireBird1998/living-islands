import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import expected from "../src/fixtures/training-ground.json" with {
  type: "json",
};
import { activateFixture } from "../src/world/fixture.ts";

const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const source = read("../src/fixtures/training-ground.openui");
const broken = read("../src/fixtures/missing-reference.openui");

test("Lang Core resolves named forward references to the seeded fixture", () => {
  const initial = activateFixture(null, source, 0);
  assert.ok(initial.accepted, initial.diagnostic);
  assert.deepEqual(initial.active.scenario, expected);
  assert.equal(initial.active.program, source);
  assert.equal(initial.active.revision, 1);
  const next = activateFixture(
    initial.active,
    source.replace("1, -2", "2, -2"),
    1,
  );
  assert.ok(next.accepted, next.diagnostic);
  assert.equal(next.active.revision, 2);
  assert.deepEqual(next.active.scenario.entities[1].position, [2, 0, -2]);
  assert.deepEqual(initial.active.scenario, expected);
});

test("invalid documents and stale edits preserve the last good scenario and revision", () => {
  const { active } = activateFixture(null, source, 0);
  for (const [label, program, reason, revision = 1] of [
    ["truncated", source.trimEnd().slice(0, -1), /complete/],
    ["skipped tail", `${source}unfinished =`, /complete/],
    ["unknown component", source.replace("Landmark", "Shrine"), /Shrine/],
    [
      "duplicate entity",
      source.replace("stone", "start"),
      /entities\[1\]\.id: duplicate/,
    ],
    ["missing reference", broken, /missing reference absent/],
    [
      "duplicate binding",
      `${source}marker = Landmark("new", 1, 1)`,
      /duplicate binding/,
    ],
    ["out of bounds", source.replace("1, -2", "4, 4"), /4.5 metres/],
    ["implicit entry", source.replace("root", "world"), /root/],
    ["excess argument", source.replace("1, -2", "1, -2, 7"), /excess/],
    ["unreachable", `${source}orphan = Landmark("extra", 0, 2)`, /unused/],
    ["unexpected expression", source.replace("1, -2", "1+1, -2"), /marker/],
    ["stale edit", source, /revision/, 0],
  ]) {
    const result = activateFixture(active, program, revision);
    assert.equal(result.accepted, false, label);
    assert.match(result.diagnostic, reason, label);
    assert.equal(result.active, active);
    assert.equal(active.revision, 1);
    assert.deepEqual(active.scenario, expected);
    console.log(label, result.diagnostic);
  }
  assert.equal(activateFixture(null, broken, 0).active, null);
});

test("only a complete, bounded static document can activate", () => {
  const { active } = activateFixture(null, source, 0);
  for (const program of [
    source.replace("arrival, marker", "arrival, root"),
    source.replace("1, -2", "marker, -2"),
    source.replace("1, -2", "1, @Sum([1, 2])"),
    source.replace("1, -2", "1, -2) garbage("),
    source.replace("arrival, marker", Array(17).fill("arrival").join(",")),
    source.padEnd(4097),
  ]) {
    const result = activateFixture(active, program, 1);
    assert.equal(result.accepted, false, program.slice(0, 80));
    assert.equal(result.active, active);
  }
  assert.throws(() => {
    active.revision = 4;
  }, TypeError);
  assert.throws(() => {
    active.scenario.entities[0].position[1] = 1;
  }, TypeError);
});

test("a rejected edit reports its original line after blank lines", () => {
  const { active } = activateFixture(null, source, 0);
  const program = `\n\n${source.trimEnd().slice(0, -1)}`;
  const result = activateFixture(active, program, 1);
  assert.equal(result.accepted, false);
  assert.match(result.diagnostic, /^line 5:/);
  assert.equal(result.active, active);
});
