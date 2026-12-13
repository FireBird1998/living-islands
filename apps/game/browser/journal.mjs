import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { cpus, platform, release } from "node:os";
import { chromium } from "playwright";
import { createServer } from "vite";

const dir = "../../.workspace/l11";
await mkdir(dir, { recursive: true });
const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch(
    process.env.LOCAL_CHROME
      ? { channel: "chrome", args: ["--enable-gpu"] }
      : { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
  );
  const viewport = { width: 1280, height: 720 };
  const p = await browser.newPage({
    viewport,
    recordVideo: { dir, size: viewport },
    reducedMotion: "reduce",
  });
  const failures = [],
    trace = [];
  p.on("pageerror", (err) => {
    console.error(err);
    failures.push(String(err));
  });
  p.on("console", (m) => {
    if (m.type() === "error") {
      console.error(m.text());
      failures.push(m.text());
    }
  });
  p.setDefaultTimeout(12000);
  await p.addInitScript(() => {
    window.pad = {
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
    };
    Object.defineProperty(navigator, "getGamepads", {
      value: () => [window.pad],
    });
  });
  const frame = () =>
    p.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r())),
        ),
    );
  async function pad(index) {
    for (const pressed of [true, false]) {
      await p.evaluate(
        ([index, pressed]) => {
          window.pad.buttons[index].pressed = pressed;
        },
        [index, pressed],
      );
      await frame();
    }
  }
  const canvas = p.locator("canvas[data-pose]");
  const read = () => canvas.evaluate((c) => JSON.parse(c.dataset.pose));
  const until = (k, v) =>
    p.waitForFunction(
      ([k, v]) =>
        JSON.parse(document.querySelector("canvas").dataset.pose)[k] === v,
      [k, v],
    );
  const dialog = p.getByRole("dialog", { name: "Field journal" });
  const shot = (name) => p.screenshot({ path: `${dir}/${name}.png` });
  const base = server.resolvedUrls.local[0];
  const id = (
    await (await p.request.get(`${base}workbench.html`)).text()
  ).match(/id="build">([a-f0-9]{12})</)?.[1];
  assert.ok(id);
  const reader = await readFile(
    new URL(import.meta.resolve("@guidepup/virtual-screen-reader/browser.js")),
    "utf8",
  );
  async function open(state, controller) {
    const before = await read();
    if (state !== "empty") assert.ok(Math.abs(before.yaw) > 0.04);
    if (controller) await pad(8);
    else await p.keyboard.press("j");
    await dialog.locator(`[data-state="${state}"]`).waitFor();
    await until("paused", true);
    assert.equal(await p.evaluate(() => document.activeElement.tagName), "H1");
    const reading = await dialog.ariaSnapshot();
    console.log(state, reading);
    const ordered = [
      'heading "Field journal"',
      "article:",
      "level=2",
      "paragraph:",
      'button "Back to the trail"',
    ];
    let cursor = -1;
    for (const marker of ordered) {
      const next = reading.indexOf(marker);
      assert.ok(next > cursor, reading);
      cursor = next;
    }
    assert.equal(reading.includes("New observation"), state === "new");
    assert.equal(
      reading.includes("Illustration unavailable"),
      state === "missing",
    );
    const pose = await read();
    await p.waitForTimeout(830);
    assert.deepEqual(await read(), pose);
    const spoken = await dialog.evaluate(async (container, source) => {
      const url = URL.createObjectURL(
        new Blob([source], { type: "text/javascript" }),
      );
      try {
        const { virtual } = await import(url);
        await virtual.start({ container });
        try {
          for (let i = 0; i < 48; i++) {
            if (
              (await virtual.lastSpokenPhrase()).includes("Back to the trail")
            )
              break;
            await virtual.next();
          }
          return await virtual.spokenPhraseLog();
        } finally {
          await virtual.stop();
        }
      } finally {
        URL.revokeObjectURL(url);
      }
    }, reader);
    console.log(spoken.join(" / "));
    assert.match(
      spoken.join(" "),
      state === "empty"
        ? /first sighting.*Back to the trail/i
        : /Meadow butterfly.*golden wings.*Back to the trail/i,
    );
    if (state !== "empty") {
      assert.equal(
        await dialog.getByRole("heading", { name: "Meadow butterfly" }).count(),
        1,
      );
      assert.equal(pose.discoveries, 1);
      assert.equal(pose.revision, 1);
      if (state !== "missing") assert.ok(reading.includes("golden wings"));
    }
    await shot(state);
    if (controller) await pad(1);
    else await p.keyboard.press("Escape");
    await until("paused", false);
    assert.equal(
      await p.evaluate(() => document.activeElement.tagName),
      "CANVAS",
    );
    await p.waitForTimeout(180);
    const after = await read();
    assert.ok(
      Math.hypot(before.x - after.x, before.z - after.z, before.y - after.y) <
        0.003 &&
        before.yaw === pose.yaw &&
        before.yaw === after.yaw &&
        before.heading === after.heading,
    );
    trace.push({ state, controller, before, pose, after, reading, spoken });
  }
  for (const controller of [false, true]) {
    await p.goto(
      `${base}cliff.html?trace&seed=42${controller ? "&missing-media&quality=low" : ""}`,
    );
    await canvas.waitFor();
    await open("empty", controller);
    if (controller) {
      await p.evaluate(() => {
        window.pad.axes = [-0.36, -1, 0, 0];
      });
    } else {
      await p.keyboard.down("a");
      await p.keyboard.down("w");
      await p.waitForFunction(
        () =>
          JSON.parse(document.querySelector("canvas").dataset.pose).x < -1.75,
      );
      await p.keyboard.up("a");
    }
    await until("sighting", "visible");
    if (controller)
      await p.evaluate(() => {
        window.pad.axes = [0, 0, 0, 0];
      });
    else await p.keyboard.up("w");
    await frame();
    await shot(controller ? "pad-cue" : "cue");
    if (controller) await pad(2);
    else await p.keyboard.press("e");
    await until("discoveries", 1);
    await p.getByText("Meadow butterfly added to your journal").waitFor();
    await shot("discovered");
    if (controller) await pad(2);
    else await p.keyboard.press("e");
    await frame();
    if (controller)
      await p.evaluate(() => {
        window.pad.axes[2] = -0.7;
      });
    else await p.keyboard.down("ArrowLeft");
    await p.waitForFunction(
      () =>
        JSON.parse(document.querySelector("canvas").dataset.pose).yaw > 0.22,
    );
    if (controller)
      await p.evaluate(() => {
        window.pad.axes[2] = 0;
      });
    else await p.keyboard.up("ArrowLeft");
    await frame();
    await open(controller ? "missing" : "new", controller);
    await open(controller ? "missing" : "known", controller);
    await open(controller ? "missing" : "known", controller);
    await p.getByRole("button", { name: /Field journal/ }).click();
    await dialog.waitFor();
    await p.keyboard.press("Tab");
    await p.keyboard.press("Enter");
    await dialog.waitFor({ state: "hidden" });
    assert.match(
      await p.evaluate(() => document.activeElement.textContent),
      /^Field journal/,
    );
    if (!controller) {
      await p.setViewportSize({ width: 390, height: 740 });
      await p.addStyleTag({ content: "html{font-size:150%}" });
      await p.keyboard.press("j");
      await dialog.locator("article").waitFor();
      assert.ok(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      );
      await shot("large-text");
      await pad(13);
      assert.ok(await dialog.evaluate((el) => el.scrollTop > 0));
      await shot("scrolled");
      await p.keyboard.press("Escape");
      await p.setViewportSize(viewport);
    }
  }
  // Force both edges through the same task, before the next simulation tick.
  await p.goto(`${base}cliff.html?trace&seed=42`);
  await canvas.waitFor();
  await p.evaluate(() => {
    window.pad.axes = [-0.36, -1, 0, 0];
  });
  await until("sighting", "visible");
  await p.evaluate(() => {
    window.pad.axes = [0, 0, 0, 0];
    for (const code of ["KeyE", "KeyJ"])
      for (const type of ["keydown", "keyup"])
        window.dispatchEvent(
          new KeyboardEvent(type, { code, cancelable: true }),
        );
  });
  await dialog.locator("article").waitFor();
  assert.equal(
    await dialog.locator("article").getAttribute("data-state"),
    "new",
  );
  await p.keyboard.press("Escape");
  await until("paused", false);
  assert.equal((await read()).discoveries, 1);
  assert.deepEqual(failures, []);
  const report = {
    build: id,
    commit:
      process.env.LI_GAME_REVISION ??
      execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    browser: browser.version(),
    machine: cpus()[0].model,
    os: [platform(), release()],
    viewport,
    seed: 42,
    trace,
  };
  await writeFile(`${dir}/journal.json`, JSON.stringify(report, null, 2));
  const video = p.video();
  await p.close();
  await video.saveAs(`${dir}/journal.webm`);
  await video.delete();
} finally {
  await browser?.close();
  await server.close();
}
