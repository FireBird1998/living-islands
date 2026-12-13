import assert from "node:assert/strict";
import test from "node:test";
import valid from "../src/fixtures/training-ground.json" with { type: "json" };
import {
  checkRevision,
  createSession,
  decodeScenario,
} from "../src/simulation/scenario.ts";
import invalid from "./fixtures/duplicate-id.json" with { type: "json" };

test("a given seed and revision decode to identical, detached records", () => {
  const copy = structuredClone(valid);
  const scenario = decodeScenario({ ...copy, temporary: true });
  assert.deepEqual(scenario, decodeScenario(valid));
  copy.entities[1].position[0] = 77;
  assert.deepEqual(scenario, valid);
});

test("a duplicate at the end reports its exact path without replacing the active session", () => {
  const first = createSession("run-1", valid);
  let active = first;
  assert.throws(() => {
    active = createSession("run-2", invalid);
  }, /entities\[1\]\.id: duplicate ID 'start'/);
  assert.equal(active, first);
  assert.deepEqual(active.scenario, valid);
});

test("session identity and revision must both match", () => {
  const active = createSession("run-2", valid);
  assert.equal(
    checkRevision(active, { sessionId: "run-1", expectedRevision: 0 }),
    "stale-session",
  );
  assert.equal(
    checkRevision(active, { sessionId: "run-2", expectedRevision: 1 }),
    "stale-revision",
  );
  assert.equal(
    checkRevision(active, { sessionId: "run-2", expectedRevision: 0 }),
    null,
  );
});

test("invalid values and ambiguous spawn positions fail before activation", () => {
  for (const [patch, path] of [
    [{ id: " " }, /id:/],
    [{ seed: -1 }, /seed:/],
    [{ contentRevision: 1.5 }, /contentRevision:/],
    [{ entities: [] }, /expected one spawn/],
    [
      { entities: valid.entities.map((e) => ({ ...e, kind: "spawn" })) },
      /expected one spawn/,
    ],
    [
      { entities: [{ ...valid.entities[0], position: [0, NaN, 0] }] },
      /entities\[0\]\.position/,
    ],
    [
      { entities: [{ ...valid.entities[0], kind: "unknown" }] },
      /entities\[0\]\.kind/,
    ],
  ])
    assert.throws(() => decodeScenario({ ...valid, ...patch }), path);
});

test("the accepted record uses the same coordinates that passed validation", () => {
  const source = structuredClone(valid);
  let reads = 0;
  Object.defineProperty(source.entities[0].position, 0, {
    get: () => (++reads === 1 ? 0 : NaN),
  });
  assert.deepEqual(decodeScenario(source), valid);
});

test("decoding uses the entity list that passed the array check", () => {
  const source = structuredClone(valid);
  let reads = 0;
  Object.defineProperty(source, "entities", {
    get: () => (++reads === 1 ? valid.entities : null),
  });
  assert.deepEqual(decodeScenario(source), valid);
});
