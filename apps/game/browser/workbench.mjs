import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "vite";

const evidence = "../../.workspace/l03";
await mkdir(evidence, { recursive: true });
const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch();
  const viewport = { width: 1360, height: 900 };
  const page = await browser.newPage({
    viewport,
    recordVideo: { dir: evidence, size: viewport },
  });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  const profile = '{"slot":1, "location":"dock", "notes":"★"}';
  await page.addInitScript((value) => {
    localStorage.setItem("synthetic-player", value);
    window.storageAccess = [];
    const original = Storage.prototype.getItem;
    window.profile = () => original.call(localStorage, "synthetic-player");
    for (const name of ["clear", "getItem", "removeItem", "setItem"]) {
      const method = Storage.prototype[name];
      Storage.prototype[name] = function (...args) {
        if (args[0] === "synthetic-player" || name !== "getItem")
          window.storageAccess.push(name);
        return method.apply(this, args);
      };
    }
    for (const name of ["open", "deleteDatabase"]) {
      const method = IDBFactory.prototype[name];
      IDBFactory.prototype[name] = function (...args) {
        window.storageAccess.push(name);
        return method.apply(this, args);
      };
    }
    window.pad = -1;
    Object.defineProperty(navigator, "getGamepads", {
      value: () => [
        {
          connected: true,
          mapping: "standard",
          buttons: Array.from({ length: 16 }, (_, n) => ({
            pressed: window.pad === n,
          })),
        },
      ],
    });
  }, profile);
  await page.goto(`${server.resolvedUrls.local[0]}workbench.html`);
  await page.locator('[data-state="ready"]').waitFor();
  const text = (id) => page.locator(`#${id}`).textContent();
  const trace = [];
  async function snapshot(action, phase) {
    await page.locator(`#phase[data-state="${phase}"]`).waitFor();
    const step = await page.evaluate(() =>
      Object.fromEntries(
        ["description", "activeSeed", "revision", "run", "phase", "tick"].map(
          (id) => [id, document.getElementById(id).textContent],
        ),
      ),
    );
    assert.equal(step.phase, phase);
    assert.equal(step.revision, "1");
    trace.push({ action, ...step });
    return step;
  }
  const pad = async (index) =>
    page.evaluate(async (i) => {
      const frame = () =>
        new Promise((resolve) => requestAnimationFrame(resolve));
      window.pad = i;
      await frame();
      await frame();
      await frame();
      window.pad = -1;
      await frame();
      await frame();
    }, index);
  const shot = (label) =>
    page.screenshot({ path: `${evidence}/${label}.png`, fullPage: true });
  const key = (name) => page.keyboard.press(name);
  const build = await text("build");
  assert.match(build, /^[0-9a-f]{12}$/);
  assert.equal(await text("description"), "Restored grove");
  await key("ArrowUp");
  await key("s");
  const first = await snapshot("start", "running");
  assert.equal(first.activeSeed, "43");
  await page.waitForFunction(
    () => Number(document.querySelector("#tick").textContent) > 15,
  );
  await shot("running");
  await key("p");
  const paused = await snapshot("keyboard pause", "paused");
  await page.waitForTimeout(250);
  assert.equal(await text("tick"), paused.tick);
  await key("p");
  await snapshot("keyboard resume", "running");
  const ids = new Set([first.run]);
  for (let i = 0; i < 10; i++) {
    await key("r");
    const state = await snapshot("reset", "running");
    assert.equal(state.activeSeed, "43");
    ids.add(state.run);
  }
  assert.equal(ids.size, 11);
  await key("ArrowRight");
  assert.equal((await snapshot("switch", "ready")).run, "—");
  assert.equal(await text("description"), "Dense woodland");
  assert.match(await text("map"), /64 trees/);
  await pad(0);
  await snapshot("dense start", "running");
  await pad(2);
  await snapshot("dense reset", "running");
  assert.match(await text("map"), /64 trees/);
  await pad(15);
  assert.equal(await text("title"), "Training ground");
  await pad(13);
  await pad(0);
  assert.equal((await snapshot("pad start", "running")).activeSeed, "41");
  await pad(9);
  await snapshot("pad pause", "paused");
  await shot("paused");
  await pad(9);
  const resumed = await snapshot("pad resume", "running");
  await pad(2);
  assert.notEqual((await snapshot("pad reset", "running")).run, resumed.run);
  await pad(1);
  assert.equal((await snapshot("pad abort", "aborted")).tick, "0");
  await pad(14);
  await pad(14);
  assert.equal(await text("description"), "Restored grove");
  await page.locator("#seed").fill("-1");
  assert.equal(await page.locator("#start").isDisabled(), true);
  await page.locator("#seed").fill("0");
  await key("s");
  assert.equal((await snapshot("zero seed", "running")).activeSeed, "0");
  await key("Escape");
  await snapshot("keyboard abort", "aborted");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("narrow");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), [
    "synthetic-player",
  ]);
  const stored = await page.evaluate(() => ({
    profile: window.profile(),
    access: window.storageAccess,
  }));
  assert.deepEqual(stored, { profile, access: [] });
  assert.deepEqual(errors, []);
  await writeFile(
    `${evidence}/trace.json`,
    JSON.stringify(
      {
        build,
        browser: browser.version(),
        trace,
        storageAccess: stored.access,
      },
      null,
      2,
    ),
  );
  const video = page.video();
  await page.close();
  await video.saveAs(`${evidence}/controls.webm`);
  await video.delete();
  console.log(
    build,
    browser.version(),
    ids.size,
    "unique keyboard runs, pad controls and storage isolation passed",
  );
} finally {
  await browser?.close();
  await server.close();
}
