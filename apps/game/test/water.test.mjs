import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { channels, onWater } from "../src/rendering/channels.ts";
import { surface } from "../src/rendering/water.ts";
import { cliffLayout } from "../src/simulation/cliff-layout.ts";
import { activateFirstLight } from "../src/world/first-light.ts";

const source = readFileSync(
  new URL("../src/fixtures/first-light.openui", import.meta.url),
  "utf8",
);
const layout = cliffLayout(activateFirstLight(null, source, 0).active.scenario);
test("the cascade feeds the axle and exits at the stream under the deck", () => {
  const { mill, crossing, bridgeX } = channels(layout);
  const deck = layout.solids.find((s) => s.kind === "deck"),
    wheel = layout.solids.find((s) => s.kind === "wheel");
  const wet = onWater(mill);
  assert.ok(wet(wheel.x, wheel.z));
  assert.equal(bridgeX, deck.x);
  const [x, y, z, w] = mill.at(-1);
  assert.ok(x + w <= crossing[0][0] && x - w >= crossing[3][0]);
  assert.equal(y, crossing[0][1]);
  assert.ok(y < 0 && Math.abs(z - deck.z) < deck.d / 2);
  assert.ok(crossing.at(-1)[1] < -10);
  for (const [a, b] of layout.trail) assert.equal(wet(a, b), false);
});
test("adjacent sections share edges and downstream distances across both drops", () => {
  const { mill, crossing } = channels(layout);
  for (const rows of [mill, crossing]) {
    const geo = surface(rows),
      { position, uv } = geo.attributes;
    assert.equal(position.count, rows.length * 2);
    assert.equal(geo.index.count, (rows.length - 1) * 6);
    for (let i = 2; i < position.count; i += 2) {
      assert.ok(position.getY(i) <= position.getY(i - 2));
      assert.ok(uv.getY(i) > uv.getY(i - 2));
      assert.equal(uv.getY(i), uv.getY(i + 1));
      assert.deepEqual(
        [...geo.index.array.slice(3 * i - 6, 3 * i)],
        [i - 2, i - 1, i, i, i - 1, i + 1],
      );
    }
    geo.dispose();
  }
});
