import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { cpus, platform, release } from "node:os";
import { chromium } from "playwright";
import { createServer } from "vite";

const dir = "../../.workspace/l18";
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
  const viewport = { width: 1440, height: 960 };
  const page = await browser.newPage({
    viewport,
    recordVideo: { dir, size: viewport },
  });
  page.setDefaultTimeout(25000);
  const errors = [],
    events = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
    if (m.text().startsWith("Input "))
      events.push(JSON.parse(m.text().slice(6)));
  });
  const url = `${server.resolvedUrls.local[0]}cliff.html?seed=42&inspect&trace`;
  const commit =
    process.env.LI_GAME_REVISION ??
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const env = {
    commit,
    browser: browser.version(),
    viewport,
    cpu: cpus()[0].model,
    os: [platform(), release()],
    variant: "high",
    input: "keyboard",
  };
  const sessions = new Set();
  async function attempt(name, expected) {
    events.length = 0;
    await page.locator("#run-route").click();
    await page.locator('#journey[data-result="running"]').waitFor();
    if (expected === "aborted") {
      await page.waitForFunction(
        () =>
          JSON.parse(document.querySelector("canvas").dataset.pose ?? "{}").z <
          -2,
      );
      await page.locator("#stop-route").click();
    }
    await page.waitForFunction(
      () =>
        ["failed", "passed", "aborted"].includes(
          document.querySelector("#journey").dataset.result,
        ),
      null,
      { timeout: 110000 },
    );
    await page.waitForTimeout(200);
    const report = await page
      .locator("#report")
      .evaluate((link) => fetch(link.href).then((r) => r.json()));
    const pose = await page
      .locator("canvas")
      .evaluate((c) => JSON.parse(c.dataset.pose));
    console.log(
      name,
      report.result,
      report.tick,
      report.step,
      report.failure ?? "",
      report.inputs.length,
      "inputs",
      events.length,
      "consumed",
    );
    await page.screenshot({ path: `${dir}/${name}.png` });
    await writeFile(
      `${dir}/${name}.json`,
      JSON.stringify({ env, report, events, pose, errors }, null, 2),
    );
    if (report.failure) {
      const src = await page.locator("#failure").getAttribute("href");
      assert.ok(src.startsWith("data:image/png;base64,") && src.length > 10000);
      await writeFile(
        `${dir}/first-divergence.png`,
        Buffer.from(src.split(",")[1], "base64"),
      );
    }
    assert.equal(report.result, expected, JSON.stringify(report.failure));
    assert.equal(pose.sessionId, report.session);
    assert.ok(!sessions.has(report.session));
    sessions.add(report.session);
    assert.equal(report.seed, 42);
    assert.equal(report.revision, 1);
    assert.ok(
      events.length > 0 && events.every((e) => e.source === "keyboard"),
    );
    assert.ok(
      events.some((e) => e.action === "forward" && e.phase === "press"),
    );
    if (expected === "passed") {
      assert.equal(report.discoveries, 1);
      assert.equal(report.passed.length, 14);
      assert.ok(report.bankResponse >= 0.24);
      for (const cue of ["rise", "bank", "gone"])
        assert.ok(report.cues.includes(cue));
      assert.equal(pose.passage.cue, "gone");
      assert.equal(pose.returns, 0);
      assert.ok(
        events.some((e) => e.action === "observe" && e.phase === "press"),
      );
      for (const code of ["KeyJ", "Escape", "KeyE", "ArrowRight"])
        assert.ok(report.inputs.some((e) => e.code === code && e.down));
    } else if (expected === "failed") {
      assert.equal(report.failure.step, "Cross bridge");
      assert.equal(report.failure.reason, "No forward progress");
      assert.equal(report.failure.collision, "barrier");
      assert.equal(report.failure.tick, report.tick);
      assert.ok(pose.z > -17 && pose.z < -16);
    } else {
      assert.equal(report.discoveries, 0);
      await page.waitForTimeout(300);
      const stopped = await page
        .locator("canvas")
        .evaluate((c) => JSON.parse(c.dataset.pose));
      assert.ok(Math.hypot(stopped.x - pose.x, stopped.z - pose.z) < 0.005);
    }
    return report;
  }
  await page.goto(url);
  await attempt("abort", "aborted");
  const first = await attempt("first", "passed");
  const second = await attempt("second", "passed");
  assert.deepEqual(
    first.passed.map((s) => s.name),
    second.passed.map((s) => s.name),
  );
  await page.goto(`${url}&blocked`);
  await attempt("blocked", "failed");
  // Loss stops the animation loop, so cleanup cannot wait for a frame.
  await page.locator("#run-route").click();
  await page.locator('#journey[data-result="running"]').waitFor();
  await page
    .locator("canvas")
    .evaluate((c) =>
      c.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext(),
    );
  await page.getByText("Graphics lost. Reload to restart.").waitFor();
  assert.equal(await page.locator("#journey,canvas").count(), 0);
  assert.deepEqual(errors, []);
  const video = page.video();
  await page.close();
  await video.saveAs(`${dir}/journey.webm`);
  await video.delete();
} finally {
  await browser?.close();
  await server.close();
}
