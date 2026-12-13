import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cliffLayout } from "../src/simulation/cliff-layout.ts";
import { FixedSession } from "../src/simulation/fixed-session.ts";
import { projectJournal } from "../src/simulation/journal.ts";
import { observationSite } from "../src/simulation/observation.ts";
import { activateFirstLight } from "../src/world/first-light.ts";

const program = readFileSync(
  new URL("../src/fixtures/first-light.openui", import.meta.url),
  "utf8",
);
const scene = activateFirstLight(null, program, 0).active.scenario;
const intent = {
  action: "observe",
  sessionId: "walk",
  actor: "ridge",
  target: "flower-patch",
  requestId: "first",
  expectedRevision: 0,
  args: {},
};
function fixture() {
  const position = { x: 0, y: 0, z: 0 };
  const layout = cliffLayout(scene);
  layout.solids.push({
    kind: "trunk",
    x: -3,
    y: 1,
    z: -8,
    w: 0.4,
    d: 0.4,
    h: 2,
  });
  const site = observationSite(scene, layout, () => position);
  return { position, driver: new FixedSession("walk", scene, site) };
}
test("ignore the cue, leave, approach behind cover and retry from the path", () => {
  const { position, driver } = fixture();
  assert.deepEqual(projectJournal(driver.discovery), []);
  Object.assign(position, { x: -1.6, z: -8 });
  assert.equal(driver.sighting, "visible");
  driver.frame(0, () => {});
  driver.frame(50, () => {});
  assert.equal(driver.events.length, 0);
  position.z = 0;
  assert.equal(
    driver.apply({ ...intent, args: { visible: true, distance: 0 } }).reason,
    "out-of-range",
  );
  Object.assign(position, { x: -3, z: -7 });
  assert.equal(driver.apply(intent).reason, "occluded");
  assert.equal(driver.session.revision, 0);
  Object.assign(position, { x: -1.6, z: -8 });
  assert.equal(driver.apply(intent).accepted, true);
  assert.equal(driver.discovery.tick, 3);
  assert.equal(
    driver.apply({ ...intent, expectedRevision: 1 }).reason,
    "invalid-or-duplicate-request",
  );
  assert.equal(
    driver.apply({ ...intent, expectedRevision: 1, requestId: "again" }).reason,
    "already-observed",
  );
  assert.equal(driver.session.revision, 1);
  assert.deepEqual(driver.events, [driver.discovery]);
  const journal = projectJournal(driver.discovery, "hi-IN");
  assert.equal(journal.length, 1);
  assert.equal(journal[0].locale, "en");
  assert.ok(journal[0].illustration.includes("wings"));
  assert.deepEqual(projectJournal(driver.discovery, "en-US"), journal);
  assert.throws(() => {
    journal[0].title = "";
  });
  assert.throws(() =>
    projectJournal({ ...driver.discovery, species: "other" }),
  );
  assert.throws(() => projectJournal({ ...driver.discovery, tick: NaN }));
  console.log(
    "Seed",
    scene.seed,
    "revision",
    scene.contentRevision,
    driver.events,
    journal,
  );
  const next = driver.reset(
    observationSite(scene, cliffLayout(scene), () => position),
  );
  assert.equal(driver.discovery, undefined);
  assert.equal(next.discovery, undefined);
  assert.equal(next.apply(intent).reason, "stale-session");
  assert.equal(
    next.apply({ ...intent, sessionId: next.session.id }).accepted,
    true,
  );
});
test("invalid targets, nonfinite poses, stale input and pause never award a sighting", () => {
  const { position, driver } = fixture();
  Object.assign(position, { x: NaN, z: -8 });
  assert.equal(driver.apply(intent).reason, "out-of-range");
  position.x = -1.6;
  for (const patch of [
    { actor: "nobody" },
    { target: "mill-house" },
    { sessionId: "old" },
    { expectedRevision: 8 },
  ])
    assert.equal(driver.apply({ ...intent, ...patch }).accepted, false);
  driver.pause();
  assert.equal(driver.apply(intent).reason, "paused");
  driver.resume();
  assert.equal(driver.events.length, 0);
  assert.equal(new FixedSession("walk", scene).apply(intent).accepted, false);
  assert.equal(driver.apply({ ...intent, action: "inspect" }).accepted, true);
  assert.equal(driver.discovery, undefined);
  assert.equal(
    driver.apply({ ...intent, expectedRevision: 1, requestId: "observe" })
      .accepted,
    true,
  );
  assert.equal(driver.events.length, 2);
});

test("the real motion controller can discover the specimen at the path on both fixtures", async () => {
  const { physicsReady } = await import("../src/simulation/controller.ts");
  const { createMotion } = await import("../src/simulation/motion.ts");
  await physicsReady;
  for (const file of ["first-light", "first-light-dense"]) {
    const source = readFileSync(
      new URL(`../src/fixtures/${file}.openui`, import.meta.url),
      "utf8",
    );
    const fixture = activateFirstLight(null, source, 0).active.scenario;
    const layout = cliffLayout(fixture);
    const motion = createMotion(fixture, layout.solids);
    try {
      const site = observationSite(fixture, layout, motion.pose);
      const session = new FixedSession("walk", fixture, site);
      assert.equal(session.sighting, "out-of-range");
      session.queue({
        action: "forward",
        source: "keyboard",
        phase: "press",
        value: 1,
      });
      session.queue({
        action: "left",
        source: "keyboard",
        phase: "press",
        value: 1,
      });
      session.queue({
        action: "left",
        source: "keyboard",
        phase: "release",
        value: 0,
        tick: 39,
      });
      session.queue({
        action: "forward",
        source: "keyboard",
        phase: "release",
        value: 0,
        tick: 145,
      });
      for (let i = 0; i <= 150; i++)
        session.frame((i * 1000) / 60, (data) => motion.step(data));
      assert.equal(session.sighting, "visible");
      assert.equal(session.apply(intent).accepted, true);
      assert.equal(session.discovery.tick, 150);
      assert.equal(session.events.length, 1);
      assert.throws(
        () =>
          new FixedSession(
            "wrong",
            { ...fixture, seed: fixture.seed + 1 },
            site,
          ),
        /site/,
      );
    } finally {
      motion.dispose();
    }
  }
});
test("the validated target cannot change or enter a second command during commit", () => {
  const site = observationSite(scene, cliffLayout(scene), () => ({
    x: -1.6,
    y: 0,
    z: -8,
  }));
  let driver,
    armed = false;
  const wrapped = Object.freeze({
    ...site,
    get target() {
      if (armed) {
        armed = false;
        driver.apply({ ...intent, requestId: "nested", action: "inspect" });
      }
      return site.target;
    },
  });
  driver = new FixedSession("walk", scene, wrapped);
  armed = true;
  assert.equal(driver.apply(intent).accepted, true);
  assert.equal(driver.events.length, 1);
  assert.equal(driver.session.revision, 1);
  const copy = { ...site };
  const next = new FixedSession("walk", scene, copy);
  copy.target = "mill-house";
  assert.equal(next.apply({ ...intent, target: "mill-house" }).accepted, false);
  assert.equal(next.apply(intent).accepted, true);
});
