import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { cpus, platform, release } from "node:os";
import { chromium } from "playwright";
import { createServer } from "vite";

const dir = "../../.workspace/l22";
await mkdir(dir, { recursive: true });
const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch(
    process.env.LOCAL_CHROME
      ? { channel: "chrome", args: ["--enable-gpu"] }
      : { args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] },
  );
  const viewport = { width: 1280, height: 720 };
  const page = await browser.newPage({
    viewport,
    recordVideo: { dir, size: viewport },
  });
  page.setDefaultTimeout(15000);
  const url = `${server.resolvedUrls.local[0]}cliff.html?trace&seed=42`;
  const errors = [],
    rejected = [],
    expected = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    if (m.text().includes("404") && m.location().url.endsWith("/lumi.glb"))
      expected.push(m.text());
    else errors.push(m.text());
  });
  page.on("response", (r) => {
    if (r.status() >= 400)
      rejected.push([new URL(r.url()).pathname, r.status()]);
  });
  const shot = (name) => page.screenshot({ path: `${dir}/${name}.png` });
  const asset = "**/lumi.glb";
  await page.route(asset, (r) =>
    r.fulfill({ status: 404, body: "Unavailable" }),
  );
  await page.goto(url);
  const error = page.locator("output");
  await error.filter({ hasText: /Lumi|404/i }).waitFor();
  const message = await error.textContent();
  assert.deepEqual(rejected, [["/assets/lumi.glb", 404]]);
  assert.equal(await page.locator("canvas,dialog").count(), 0);
  assert.ok(await page.getByRole("link", { name: "Workbench" }).isVisible());
  assert.ok(await page.locator("nav button").isHidden());
  await shot("missing-model");
  await page.unroute(asset);
  await page.reload();
  const canvas = page.locator("canvas[data-pose]");
  const read = () => canvas.evaluate((el) => JSON.parse(el.dataset.pose));
  await canvas.waitFor();
  const start = await read();
  const build = await page.locator("body").getAttribute("data-build");
  assert.match(build, /^[a-f0-9]{12}$/);
  await page.keyboard.down("w");
  await page.waitForFunction(
    () => JSON.parse(document.querySelector("canvas").dataset.pose).z < -2,
  );
  await page.keyboard.up("w");
  await page.mouse.move(570, 360);
  await page.mouse.down();
  await page.mouse.move(705, 360, { steps: 10 });
  await page.mouse.up();
  await page.waitForFunction(
    () => JSON.parse(document.querySelector("canvas").dataset.pose).yaw < -0.4,
  );
  const turned = await read();
  assert.equal(start.sessionId, turned.sessionId);
  await shot("turn");
  await page.getByRole("button", { name: "Pause & controls" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  const frozen = await read();
  await page.mouse.move(90, 360);
  await page.mouse.down();
  await page.mouse.move(280, 360, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const paused = await read();
  assert.ok(paused.paused);
  assert.equal(paused.yaw, frozen.yaw);
  await dialog.getByRole("button", { name: "Resume" }).click();
  await page.waitForFunction(
    () => !JSON.parse(document.querySelector("canvas").dataset.pose).paused,
  );
  const resumed = await read();
  assert.equal(resumed.yaw, turned.yaw);
  assert.equal(resumed.sessionId, start.sessionId);
  assert.equal(resumed.discoveries, 0);
  assert.deepEqual(errors, []);
  const commit =
    process.env.LI_GAME_REVISION ??
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  await writeFile(
    `${dir}/recovery.json`,
    JSON.stringify(
      {
        commit,
        build,
        seed: 42,
        machine: cpus()[0].model,
        os: [platform(), release()],
        browser: browser.version(),
        viewport,
        errors,
        rejected,
        expected,
        message,
        start,
        turned,
        paused,
        resumed,
      },
      null,
      2,
    ),
  );
  const video = page.video();
  await page.close();
  await video.saveAs(`${dir}/recovery.webm`);
  await video.delete();
  console.log(commit, build, message, turned.yaw, resumed.yaw);
} finally {
  await browser?.close();
  await server.close();
}
