import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { preview } from "vite";
import scenario from "../src/fixtures/training-ground.json" with {
  type: "json",
};
import { physicsReady } from "../src/simulation/controller.ts";
import { createMotion } from "../src/simulation/motion.ts";

// Replay every consumed edge on an independent headless Rapier world.
async function replay(inputs, samples) {
  await physicsReady;
  const motion = createMotion(scenario);
  try {
    let tick = 0;
    for (const expected of samples) {
      if (expected.label === "Reset") break;
      while (tick < expected.tick) {
        tick++;
        motion.step({
          tick,
          inputs: inputs.filter((item) => item.tick === tick),
        });
      }
      const pose = motion.pose();
      const delta = Math.hypot(
        pose.x - expected.x,
        pose.y - expected.y,
        pose.z - expected.z,
      );
      assert.ok(
        delta < 0.002,
        `Replay drift at ${expected.label}, tick ${tick}: ${delta} m`,
      );
      assert.equal(pose.returns, expected.returns);
      assert.equal(pose.grounded, expected.grounded);
      assert.ok(Math.abs(motion.yaw - expected.yaw) < 0.001);
      if (expected.paused) motion.clear();
    }
    console.log("Replay passed", tick, "ticks", inputs.length, "input edges");
  } finally {
    motion.dispose();
  }
}
const evidence = "../../.workspace/f07";
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
let server;
try {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  const viewport = { width: 960, height: 540 };
  const page = await browser.newPage({
    viewport,
    recordVideo: { dir: evidence, size: viewport },
  });
  page.setDefaultTimeout(15000);
  const errors = [],
    inputs = [],
    samples = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
    if (message.text().startsWith("Input "))
      inputs.push(JSON.parse(message.text().slice(6)));
  });
  await page.addInitScript(() => {
    window.pad = null;
    Object.defineProperty(navigator, "getGamepads", {
      value: () => {
        if (window.denyPad)
          throw new DOMException("Gamepads disabled", "SecurityError");
        return [window.pad];
      },
    });
  });
  const origin = new URL(server.resolvedUrls.local[0]).origin;
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    errors.push(`Unexpected network request to ${url.origin}`);
    return route.abort();
  });
  await page.goto(`${server.resolvedUrls.local[0]}?trace`);
  console.log("Chromium", browser.version());
  const enter = page.getByRole("button", { name: "Explore" });
  const read = () =>
    page
      .locator("canvas")
      .evaluate((canvas) => JSON.parse(canvas.dataset.pose));
  const shot = (label) => page.screenshot({ path: `${evidence}/${label}.png` });
  async function until(label, condition) {
    const end = Date.now() + 14000;
    let pose;
    do {
      pose = await read();
      if (condition(pose)) {
        console.log(label, JSON.stringify(pose));
        samples.push({ label, ...pose });
        return pose;
      }
      await page.waitForTimeout(25);
    } while (Date.now() < end);
    assert.fail(
      `${label} timed out at ${JSON.stringify(pose)} ${errors.join(", ")}`,
    );
  }
  async function still() {
    const before = await read();
    const after = await until("Stopped", (p) => p.tick >= before.tick + 15);
    assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < 0.015);
  }
  const identity = page.locator("#identity");
  const description = "training-ground · seed 42 · edit 1 · start, stone";
  assert.equal(await identity.innerText(), description);
  const original = await page.locator("canvas").elementHandle();
  await page.getByRole("button", { name: "Try invalid edit" }).click();
  assert.match(
    await page.locator("#diagnostic").innerText(),
    /Kept edit 1.*missing reference absent/,
  );
  assert.equal(await identity.innerText(), description);
  assert.ok(await original.evaluate((canvas) => canvas.isConnected));
  await original.dispose();
  await shot("rejected");
  console.log("OpenUI", description, "invalid edit rejected, canvas retained");
  await enter.click();
  await page.locator("canvas[data-pose]").waitFor();
  await until("Start", (p) => p.tick >= 8);
  await shot("ready");
  const keys = page.keyboard;
  await keys.down("w");
  await until("Pillar", (p) => p.tick >= 48 && p.z < -1.15 && p.z > -1.31);
  await keys.up("w");
  await still();
  await shot("pillar");
  for (let i = 0; i < 2; i++) {
    await keys.press("Space");
    await until("Airborne", (p) => !p.grounded && p.y > 0.55);
    if (!i) await shot("jump");
    await until("Landed", (p) => p.grounded && p.y < 0.05);
  }
  for (let i = 1; i <= 2; i++) {
    await keys.down("s");
    await until("Fall", (p) => p.y < -0.6);
    await until("Return", (p) => p.returns === i);
    await keys.up("s");
    await still();
  }
  await keys.down("ArrowLeft");
  await until("Turn", (p) => p.yaw > 0.55);
  await keys.up("ArrowLeft");
  await keys.down("w");
  await until("Camera-relative", (p) => p.x < -0.45);
  await keys.press("Escape");
  const paused = await until("Pause", (p) => p.paused);
  await shot("paused");
  assert.equal((await read()).tick, paused.tick);
  await keys.press("Escape");
  await until("Resume", (p) => !p.paused);
  await still();
  await keys.up("w");
  // Feed a standard-layout pad through the browser's ordinary Gamepad API.
  const setPad = (x, jump = false, menu = false) =>
    page.evaluate(
      ({ x, jump, menu }) => {
        window.pad =
          x === null
            ? null
            : {
                connected: true,
                axes: [x, 0, 0, 0],
                buttons: Array.from({ length: 10 }, (_, i) => ({
                  pressed: i === 0 ? jump : i === 9 && menu,
                })),
              };
      },
      { x, jump, menu },
    );
  await setPad(1, true);
  await until("Pad movement", (p) => p.x > paused.x + 0.25 && p.y > 0.3);
  await setPad(1, false, true);
  await until("Pad pause", (p) => p.paused);
  await setPad(1);
  await page.waitForTimeout(400);
  await setPad(1, false, true);
  await until("Pad resume", (p) => !p.paused);
  await still();
  await setPad(0);
  await until("Pad neutral", (p) => p.grounded);
  const neutral = await read();
  await setPad(1);
  await until("Pad right", (p) => p.x > neutral.x + 0.25);
  await setPad(null);
  await until("Disconnect", (p) => p.tick > neutral.tick + 22);
  await still();
  const stopped = await read();
  await setPad(-1);
  await until("Pad reconnected", (p) => p.x < stopped.x - 0.2);
  await page.evaluate(() => {
    window.denyPad = true;
  });
  await until("Permission denied", (p) => p.tick > stopped.tick + 14);
  await still();
  const denied = await read();
  await keys.down("s");
  await until("Keyboard fallback", (p) => p.z > denied.z + 0.35);
  await keys.up("s");
  await still();
  await shot("end");
  await page.getByRole("button", { name: "Restart scene" }).click();
  await enter.waitFor();
  await page.evaluate(() => {
    window.denyPad = false;
    window.pad = null;
    Object.defineProperty(document, "hidden", {
      value: true,
      configurable: true,
    });
    Object.defineProperty(document, "hasFocus", {
      value: () => false,
      configurable: true,
    });
  });
  await enter.click();
  await page.locator("canvas[data-pose]").waitFor();
  const reset = await until("Reset", (p) => p.paused);
  assert.equal(reset.tick, 0);
  await page.evaluate(() => {
    delete document.hidden;
  });
  await setPad(0, false, true);
  await page.waitForTimeout(400);
  assert.equal((await read()).tick, 0);
  await page.evaluate(() => {
    delete document.hasFocus;
  });
  await setPad(null);
  await keys.press("Escape");
  await until("Focused resume", (p) => p.tick >= 5);
  assert.ok(
    Math.hypot(reset.x, reset.y, reset.z) < 0.04 && reset.returns === 0,
  );
  assert.deepEqual(errors, []);
  assert.ok(
    inputs.some((i) => i.source === "keyboard") &&
      inputs.some((i) => i.source === "gamepad"),
  );
  await writeFile(
    `${evidence}/route.json`,
    JSON.stringify({ seed: 42, contentRevision: 1, inputs, samples }, null, 2),
  );
  const video = page.video();
  await page.close();
  await video.saveAs(`${evidence}/route.webm`);
  await video.delete();
  await replay(inputs, samples);
} finally {
  await browser.close();
  await server?.close();
}
